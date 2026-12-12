import type { ChannelMessage } from "../lib/channel";

export type Entry = ChannelMessage & { at: number; bed?: string; room?: string };

interface Row {
  at: number;
  key: string;
  lines: Entry[];
}

const VIA: Record<string, string> = { lips: "lips", eyes: "blinks", whisper: "whisper", tap: "a tap" };
const CATEGORY_QUESTION: Record<string, string> = {
  needs: "Do you need something?",
  body: "Where does it hurt?",
  people: "Who should I call?",
  feelings: "How do you feel?",
  answers: "Yes or no question",
  urgent: "Is it urgent?",
};
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Groups a nurse question with the answers that follow it into one woven row (per bed, on a ward). */
function weave(entries: Entry[], byBed: boolean): Row[] {
  const rows: Row[] = [];
  const lastFor = new Map<string, Row>();
  for (const e of [...entries].sort((a, b) => a.at - b.at)) {
    if (e.type === "status") continue;
    const key = byBed ? (e.room ?? e.bed ?? "") : "";
    const last = lastFor.get(key);
    if (e.type === "question" || !last) {
      const row = { at: e.at, key, lines: [e] };
      rows.push(row);
      lastFor.set(key, row);
    } else last.lines.push(e);
  }
  return rows.reverse();
}

/**
 * The conversation drawn as cloth: the nurse's voice is an indigo thread, the
 * patient's a turmeric thread. A dashed thread means "not yet confirmed";
 * a doubled madder thread means urgent.
 */
export function Weave({ entries, empty, limit, beds }: { entries: Entry[]; empty: string; limit?: number; beds?: Record<string, string> }) {
  const rows = weave(entries, !!beds).slice(0, limit ?? Infinity);
  if (!rows.length) return <p className="weave-empty">{empty}</p>;
  return (
    <div className="weave">
      {rows.map((row, i) => (
        <div className="weave-row" key={`${row.at}-${i}`}>
          <time dateTime={new Date(row.at).toISOString()}>
            {time(row.at)}
            {beds && row.key && <span className="weave-bed">{beds[row.key] ?? row.lines.find((l) => l.bed)?.bed ?? "Bed"}</span>}
          </time>
          <div className="weave-body">
            {row.lines.map((m, j) => {
              if (m.type === "question") {
                return (
                  <div className="weave-line by-nurse" key={j}>
                    <span className="thread" aria-hidden="true" />
                    <p>
                      <span className="sr-only">Nurse asked: </span>
                      {m.from === "category" ? `${CATEGORY_QUESTION[m.text] ?? m.text} (quick question)` : `“${m.text}”`}
                    </p>
                  </div>
                );
              }
              if (m.type === "reply") {
                return (
                  <div className="weave-line by-nurse" key={j}>
                    <span className="thread" aria-hidden="true" />
                    <p>
                      <span className="sr-only">Nurse replied: </span>
                      {m.text} <em>reply to the patient</em>
                    </p>
                  </div>
                );
              }
              if (m.type === "answer") {
                const cls = m.urgent ? "thread urgent" : m.confirmed ? "thread weft" : "thread dashed";
                return (
                  <div className="weave-line by-patient" key={j}>
                    <span className={cls} aria-hidden="true" />
                    <p>
                      <span className="sr-only">Patient said: </span>
                      {m.nurseText}
                      {m.text !== m.nurseText && <em lang="und">{m.text}</em>}
                      <em>via {VIA[m.via]}</em>
                      {m.urgent && <span className="pill bad">Urgent</span>}
                      {!m.urgent && m.call && <span className="pill warn">Calling the nurse</span>}
                      {!m.confirmed && <span className="pill warn">{m.via === "lips" && m.p ? `Read from lips, not confirmed (${Math.round(m.p * 100)}%)` : "Not confirmed"}</span>}
                    </p>
                  </div>
                );
              }
              if (m.type === "resolve") {
                return (
                  <div className="weave-line by-patient" key={j}>
                    <span className="thread dashed" aria-hidden="true" />
                    <p className="muted">Not urgent after all: the patient chose “{m.text}”</p>
                  </div>
                );
              }
              return (
                <div className="weave-line by-patient" key={j}>
                  <span className="thread dashed" aria-hidden="true" />
                  <p className="muted">Patient said that was wrong: “{m.type === "undo" ? m.text : ""}”</p>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
