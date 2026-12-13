// Patient screen <-> nurse panel messaging, over two transports:
//  1. BroadcastChannel: tabs of the same browser (no network at all).
//  2. An end-to-end encrypted relay for the nurse's own phone. Messages are AES-GCM encrypted in
//     the browser with a room key that exists only in the pairing QR code / link (the part after
//     "#", which browsers never send to any server). The relay (ntfy, open source) only ever sees
//     ciphertext under a random topic name. A hospital can run its own ntfy server instead.
//
// Rooms: each bedside screen owns one room. A nurse's phone can join many (a ward): every bed it
// has paired with, each with its own key. Messages arriving from a room are tagged with it, so a
// reply goes back to the bed that asked.
export type ChannelMessage =
  | { type: "question"; text: string; from: "voice" | "typed" | "category" }
  | {
      type: "answer";
      text: string; // in the patient's language
      nurseText: string; // in the nurse's language
      en?: string; // English, for anyone reading along
      phraseId?: string;
      urgent: boolean;
      call?: boolean; // asks for the nurse (an alert below urgent)
      confirmed: boolean; // false: read from the lips (or offered) but not confirmed by the patient
      p?: number; // how sure the lip reading was, when not confirmed
      via: "lips" | "eyes" | "whisper" | "tap";
    }
  /** An unconfirmed urgent alert turned out wrong: the patient chose something else. */
  | { type: "resolve"; phraseId: string; text: string }
  | { type: "undo"; text: string }
  | { type: "status"; text: string }
  /** The nurse answers the patient: a preset reply (spoken in the patient's language) or free text (translated). */
  | { type: "reply"; id?: string; text: string };
/** On the wire: when it was sent, a unique id, the sender's bed name (bedside messages), and, on
 *  arrival from the relay, which room it came through. */
export type Wire = ChannelMessage & { at: number; uid: string; bed?: string; room?: string };

const RELAY = (import.meta.env.VITE_ANKAHI_RELAY as string | undefined) || "https://ntfy.sh";
const ROOM_KEY = "ankahi-room"; // this bedside's own room
const WARD_KEY = "ankahi-ward"; // the beds this nurse device has paired with

const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("ankahi") : null;
// Messages this tab has already handled. Kept across a reload (sessionStorage), so the relay's
// catch-up after a reload delivers only what was missed: an acknowledged alert never sounds again.
const SEEN_KEY = "ankahi-seen";
const seen = new Set<string>(
  (() => {
    try {
      return JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? "[]") as string[];
    } catch {
      return [];
    }
  })(),
);
function markSeen(uid: string) {
  seen.add(uid);
  try {
    sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-300)));
  } catch {
    /* private mode or storage full: duplicates are still dropped within this page */
  }
}
const listeners = new Set<(m: Wire) => void>();
const states = new Set<(s: RelayState) => void>();
export type RelayState = "off" | "connecting" | "on" | "error";

function deliver(w: Wire) {
  if (!w?.uid || seen.has(w.uid)) return;
  markSeen(w.uid);
  listeners.forEach((fn) => fn(w));
}
bc?.addEventListener("message", (e) => deliver(e.data as Wire));

// ---------------------------------------------------------------- rooms (pairing)
export interface Room { id: string; key: string; bed?: string } // id and key: base64url
const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const read = <T,>(k: string, fallback: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) || "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
};

/** This bedside's own room, if it has been paired. */
export function getRoom(): Room | null {
  const r = read<Room | null>(ROOM_KEY, null);
  return r?.id && r?.key ? r : null;
}
export function newRoom(): Room {
  const room = { id: b64u(randomBytes(16)), key: b64u(randomBytes(32)) };
  localStorage.setItem(ROOM_KEY, JSON.stringify(room));
  connect();
  return room;
}
export function leaveRoom() {
  localStorage.removeItem(ROOM_KEY);
  connect();
}
export const roomLink = (r: Room, bed?: string, route = "nurse") =>
  `${location.origin}/#/${route}?room=${r.id}.${r.key}${bed ? `&bed=${encodeURIComponent(bed)}` : ""}`;

/** The beds this nurse device has paired with. */
export const getWard = (): Room[] => read<Room[]>(WARD_KEY, []).filter((r) => r?.id && r?.key);
function saveWard(ward: Room[]) {
  localStorage.setItem(WARD_KEY, JSON.stringify(ward));
  wardFns.forEach((fn) => fn(ward));
}
const wardFns = new Set<(w: Room[]) => void>();
export function onWard(fn: (w: Room[]) => void): () => void {
  wardFns.add(fn);
  fn(getWard());
  return () => {
    wardFns.delete(fn);
  };
}
export function removeBed(id: string) {
  saveWard(getWard().filter((r) => r.id !== id));
  connect();
}
/** A bed's name changed (it is sent with every bedside message). */
export function renameBed(id: string, bed: string) {
  const ward = getWard();
  const r = ward.find((x) => x.id === id);
  if (r && bed && r.bed !== bed) {
    r.bed = bed;
    saveWard(ward);
  }
}

/** If the page was opened from a pairing link (#/...?room=ID.KEY&bed=NAME), add that bed to the ward. */
export function joinFromLink(): Room | null {
  const m = location.hash.match(/[?&]room=([\w-]{16,})\.([\w-]{40,})/);
  if (!m) return null;
  const bed = decodeURIComponent(location.hash.match(/[?&]bed=([^&]+)/)?.[1] ?? "");
  const ward = getWard().filter((r) => r.id !== m[1]);
  const room: Room = { id: m[1], key: m[2], bed: bed || `Bed ${ward.length + 1}` };
  saveWard([...ward, room]);
  history.replaceState(null, "", location.pathname + location.hash.replace(/[?&](room|bed)=[^&]+/g, ""));
  connect();
  return room;
}

// ---------------------------------------------------------------- encryption
const keys = new Map<string, CryptoKey>();
async function cryptoKey(room: Room): Promise<CryptoKey> {
  let k = keys.get(room.id);
  if (!k) {
    k = await crypto.subtle.importKey("raw", unb64u(room.key), "AES-GCM", false, ["encrypt", "decrypt"]);
    keys.set(room.id, k);
  }
  return k;
}
async function seal(room: Room, w: Wire): Promise<string> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cryptoKey(room), new TextEncoder().encode(JSON.stringify(w))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64u(out);
}
async function open(room: Room, text: string): Promise<Wire | null> {
  try {
    const bytes = unb64u(text);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await cryptoKey(room), bytes.slice(12));
    return JSON.parse(new TextDecoder().decode(pt)) as Wire;
  } catch {
    return null; // not ours, or tampered with
  }
}

// ---------------------------------------------------------------- relay connections (one per room)
// ntfy only streams messages published after a subscription is up, so a message sent while this
// device was still connecting (or reconnecting after a network blip) would be lost. Every
// subscription therefore asks for what it missed ("since": the last message it got, or the last
// 30 s on first connect), and polls once after connecting. Duplicates are dropped by their uid.
const CATCH_UP_S = 30;
type Conn = { es: EventSource | null; state: RelayState; since: string; fails: number; timer?: ReturnType<typeof setTimeout> };
const conns = new Map<string, Conn>();
let relayState: RelayState = "off";
function updateState() {
  const all = [...conns.values()].map((c) => c.state);
  const s: RelayState = !all.length ? "off" : all.includes("error") ? "error" : all.includes("connecting") ? "connecting" : "on";
  if (s === relayState) return;
  relayState = s;
  states.forEach((fn) => fn(s));
}
const rooms = (): Room[] => {
  const own = getRoom();
  const ward = getWard();
  return own && !ward.some((r) => r.id === own.id) ? [own, ...ward] : ward;
};

/** One relay message (from the live stream or a catch-up poll): decrypt and deliver it. */
async function receive(room: Room, c: Conn, raw: string) {
  try {
    const data = JSON.parse(raw) as { id?: string; event?: string; message?: string };
    if (data.event && data.event !== "message") return;
    if (data.id) c.since = data.id; // a reconnect asks for everything after this one
    if (!data.message) return;
    const w = await open(room, data.message);
    if (w) deliver({ ...w, room: room.id });
  } catch {
    /* keepalives and noise */
  }
}

function subscribe(room: Room, c: Conn) {
  const since = c.since;
  const es = new EventSource(`${RELAY}/ankahi-${room.id}/sse?since=${encodeURIComponent(since)}`);
  c.es = es;
  es.onopen = () => {
    c.fails = 0;
    c.state = "on";
    updateState();
    // Belt and braces: anything published just before the stream was registered.
    void fetch(`${RELAY}/ankahi-${room.id}/json?poll=1&since=${encodeURIComponent(since)}`)
      .then((r) => (r.ok ? r.text() : ""))
      .then(async (text) => {
        for (const line of text.split("\n")) if (line.trim()) await receive(room, c, line);
      })
      .catch(() => {});
  };
  es.onerror = () => {
    // Reconnect ourselves (the browser's own retry would ask for the stale "since").
    es.close();
    if (conns.get(room.id) !== c) return;
    c.fails++;
    c.state = c.fails >= 3 ? "error" : "connecting";
    updateState();
    clearTimeout(c.timer);
    c.timer = setTimeout(() => conns.get(room.id) === c && subscribe(room, c), Math.min(1000 * 2 ** c.fails, 15000));
  };
  es.onmessage = (ev) => void receive(room, c, ev.data);
}

/** Connects to every room this device belongs to (its own bed, and the beds it nurses). */
export function connect() {
  if (typeof EventSource === "undefined") return;
  const want = new Map(rooms().map((r) => [r.id, r]));
  for (const [id, c] of conns) {
    if (!want.has(id)) {
      clearTimeout(c.timer);
      c.es?.close();
      conns.delete(id);
    }
  }
  for (const room of want.values()) {
    if (conns.has(room.id)) continue;
    const c: Conn = { es: null, state: "connecting", since: String(Math.floor(Date.now() / 1000) - CATCH_UP_S), fails: 0 };
    conns.set(room.id, c);
    subscribe(room, c);
  }
  updateState();
}
export const getRelayState = () => relayState;
export function onRelayState(fn: (s: RelayState) => void): () => void {
  states.add(fn);
  fn(relayState);
  return () => {
    states.delete(fn);
  };
}

/** Sends through the relay, retrying twice (after 1 s and 3 s) before reporting the relay as down. */
async function relaySend(room: Room, w: Wire) {
  const body = await seal(room, w);
  for (const wait of [0, 1000, 3000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      const r = await fetch(`${RELAY}/ankahi-${room.id}`, { method: "POST", body });
      if (r.ok) return;
    } catch {
      /* network hiccup: try again */
    }
  }
  {
    const c = conns.get(room.id);
    if (c) {
      c.state = "error";
      updateState();
    }
  }
}

// ---------------------------------------------------------------- public API
/** Sends to the other tabs of this browser and through the relay: to one bed (`to`), or else to
 *  this bedside's own room, or else (a nurse device with no bed chosen) to every paired bed. */
export function send(msg: ChannelMessage, opts: { to?: string; bed?: string } = {}) {
  const w = { ...msg, at: Date.now(), uid: b64u(randomBytes(9)), ...(opts.bed ? { bed: opts.bed } : {}) } as Wire;
  markSeen(w.uid); // our own message, echoed back by the relay
  bc?.postMessage(w);
  const own = getRoom();
  const targets = opts.to ? rooms().filter((r) => r.id === opts.to) : own ? [own] : getWard();
  for (const room of targets) void relaySend(room, w);
}

export function listen(fn: (msg: Wire) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// Earlier versions kept a nurse's single pairing under ROOM_KEY on the nurse device; the bedside
// screen is the only one that creates its own room now, so nothing to migrate for bedsides.
if (rooms().length) connect();

/** Live check (Inside screen): publishes a random token to a fresh topic and times how long the
 *  relay takes to bring it back. Nothing about any patient is sent. */
export function relayRoundTrip(timeoutMs = 10000): Promise<number> {
  return new Promise((resolve, reject) => {
    const topic = `ankahi-check-${b64u(randomBytes(9))}`;
    const token = b64u(randomBytes(6));
    const t0 = performance.now();
    const es = new EventSource(`${RELAY}/${topic}/sse?since=${Math.floor(Date.now() / 1000) - 5}`);
    const finish = (fn: () => void) => {
      clearTimeout(timer);
      es.close();
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error("no reply from the relay"))), timeoutMs);
    es.onopen = () => void fetch(`${RELAY}/${topic}`, { method: "POST", body: token }).catch(() => {});
    es.onmessage = (ev) => {
      try {
        if ((JSON.parse(ev.data) as { message?: string }).message === token) finish(() => resolve(Math.round(performance.now() - t0)));
      } catch {
        /* keepalives */
      }
    };
  });
}
