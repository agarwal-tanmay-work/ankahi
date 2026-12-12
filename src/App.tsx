import { Cpu, GraduationCap, MonitorPlay, Moon, Settings2, Stethoscope, Sun, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "./components/Brand";
import { Inside } from "./screens/Inside";
import { Nurse } from "./screens/Nurse";
import { Patient } from "./screens/Patient";
import { PermissionHelp } from "./screens/PermissionHelp";
import { Record } from "./screens/Record";
import { Setup } from "./screens/Setup";

export type Route = "setup" | "patient" | "stage" | "nurse" | "record" | "inside" | "permissions";
const ROUTES: Route[] = ["setup", "patient", "stage", "nurse", "record", "inside", "permissions"];

// "#/nurse?room=..." (pairing link) -> "nurse": the query part is not part of the route.
const routeFromHash = (): Route => {
  const r = window.location.hash.replace(/^#\/?/, "").split("?")[0] as Route;
  return ROUTES.includes(r) ? r : "setup";
};

export const go = (r: Route) => (window.location.hash = `/${r}`);

const TITLES: Record<Route, string> = {
  setup: "Setup",
  patient: "Patient",
  stage: "Stage view",
  nurse: "Nurse panel",
  record: "Teach",
  inside: "Inside Ankahi",
  permissions: "Camera and microphone",
};

const NAV: { route: Route; label: string; Icon: typeof UserRound }[] = [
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
    <div className="app">
      <header className="bar">
        <a className="brand" href="#/setup" aria-label="Ankahi home">
          <BrandMark />
          <span className="brand-name">Ankahi</span>
          <span className="brand-gloss" lang="hi">अनकही · the unsaid</span>
        </a>
        <nav className="tabs" aria-label="Screens">
          {NAV.map(({ route: r, label, Icon }) => (
            <a key={r} href={`#/${r}`} aria-current={route === r ? "page" : undefined}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        <button
          className="theme-toggle"
          onClick={() => setNight((n) => !n)}
          aria-label={night ? "Switch to day mode" : "Switch to night mode for a dark ward"}
          title={night ? "Day mode" : "Night mode"}
        >
          {night ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </button>
      </header>
      <main>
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
