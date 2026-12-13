import { Cpu, GraduationCap, Hand, MonitorPlay, Moon, Settings2, Stethoscope, Sun, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "./components/Brand";
import { Alerts } from "./screens/Alerts";
import { Collect } from "./screens/Collect";
import { Inside } from "./screens/Inside";
import { Nurse } from "./screens/Nurse";
import { Patient } from "./screens/Patient";
import { PermissionHelp } from "./screens/PermissionHelp";
import { Record } from "./screens/Record";
import { Setup } from "./screens/Setup";
import { SimpleSettings } from "./screens/SimpleSettings";
import { Talk } from "./screens/Talk";

export type Route = "talk" | "alerts" | "collect" | "settings" | "setup" | "patient" | "stage" | "nurse" | "record" | "inside" | "permissions";
const ROUTES: Route[] = ["talk", "alerts", "collect", "settings", "setup", "patient", "stage", "nurse", "record", "inside", "permissions"];
/** The two simple screens: the patient's one big button, and the nurse's phone that just buzzes. */
/** Screens with their own minimal top bar (no app header). */
const BARE: Route[] = ["talk", "alerts", "settings"];
const SIMPLE: Route[] = ["talk", "alerts", "collect", "settings"];

// "#/nurse?room=..." (pairing link) -> "nurse": the query part is not part of the route.
const routeFromHash = (): Route => {
  const r = window.location.hash.replace(/^#\/?/, "").split("?")[0] as Route;
  return ROUTES.includes(r) ? r : "talk";
};

export const go = (r: Route) => (window.location.hash = `/${r}`);

const TITLES: Record<Route, string> = {
  talk: "Patient",
  alerts: "Nurse alerts",
  collect: "Lip library",
  settings: "Settings",
  setup: "Setup",
  patient: "Patient",
  stage: "Stage view",
  nurse: "Nurse panel",
  record: "Teach",
  inside: "Inside Ankahi",
  permissions: "Camera and microphone",
};

const NAV: { route: Route; label: string; Icon: typeof UserRound }[] = [
  { route: "talk", label: "Simple", Icon: Hand },
  { route: "patient", label: "Patient", Icon: UserRound },
  { route: "stage", label: "Stage", Icon: MonitorPlay },
  { route: "nurse", label: "Nurse", Icon: Stethoscope },
  { route: "record", label: "Teach", Icon: GraduationCap },
  { route: "inside", label: "Inside", Icon: Cpu },
  { route: "setup", label: "Setup", Icon: Settings2 },
];

export function App() {
  const [route, setRoute] = useState<Route>(routeFromHash);
  // The bedside starts afresh when its options change ("#/patient?try=1" <-> "#/patient").
  const [query, setQuery] = useState(() => window.location.hash.split("?")[1] ?? "");
  const [night, setNight] = useState(() => document.documentElement.dataset.theme === "night");

  useEffect(() => {
    const onHash = () => {
      setRoute(routeFromHash());
      setQuery(window.location.hash.split("?")[1] ?? "");
      window.scrollTo(0, 0); // each screen starts at the top
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    document.title = `${TITLES[route]} · Ankahi`;
  }, [route]);

  useEffect(() => {
    const theme = night ? "night" : "day";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ankahi-theme", theme);
  }, [night]);

  return (
    <div className={`app ${BARE.includes(route) ? "bare" : ""}`}>
      {!BARE.includes(route) && (
      <header className="bar">
        <a className="brand" href="#/talk" aria-label="Ankahi home">
          <BrandMark />
          <span className="brand-name">Ankahi</span>
          <span className="brand-gloss" lang="hi">अनकही · the unsaid</span>
        </a>
        {SIMPLE.includes(route) ? (
          <span className="simple-spacer" />
        ) : (
        <nav className="tabs" aria-label="Screens">
          {NAV.map(({ route: r, label, Icon }) => (
            <a key={r} href={`#/${r}`} aria-current={route === r ? "page" : undefined}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        )}
        <button
          className="theme-toggle"
          onClick={() => setNight((n) => !n)}
          aria-label={night ? "Switch to day mode" : "Switch to night mode for a dark ward"}
          title={night ? "Day mode" : "Night mode"}
        >
          {night ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </button>
      </header>
      )}
      <main>
        {route === "talk" && <Talk />}
        {route === "alerts" && <Alerts />}
        {route === "collect" && <Collect />}
        {route === "settings" && <SimpleSettings />}
        {route === "setup" && <Setup />}
        {route === "patient" && <Patient key={`patient?${query}`} />}
        {route === "stage" && <Patient stage key={`stage?${query}`} />}
        {route === "nurse" && <Nurse />}
        {route === "record" && <Record />}
        {route === "inside" && <Inside />}
        {route === "permissions" && <PermissionHelp />}
      </main>
    </div>
  );
}
