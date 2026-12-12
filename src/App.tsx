import { GraduationCap, MonitorPlay, Moon, Settings2, Stethoscope, Sun, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "./components/Brand";
import { Nurse } from "./screens/Nurse";
import { Patient } from "./screens/Patient";
import { PermissionHelp } from "./screens/PermissionHelp";
import { Record } from "./screens/Record";
import { Setup } from "./screens/Setup";

export type Route = "setup" | "patient" | "stage" | "nurse" | "record" | "permissions";
const ROUTES: Route[] = ["setup", "patient", "stage", "nurse", "record", "permissions"];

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
  permissions: "Camera and microphone",
};

const NAV: { route: Route; label: string; Icon: typeof UserRound }[] = [
  { route: "patient", label: "Patient", Icon: UserRound },
  { route: "stage", label: "Stage", Icon: MonitorPlay },
  { route: "nurse", label: "Nurse", Icon: Stethoscope },
  { route: "record", label: "Teach", Icon: GraduationCap },
  { route: "setup", label: "Setup", Icon: Settings2 },
];

export function App() {
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [night, setNight] = useState(() => document.documentElement.dataset.theme === "night");

  useEffect(() => {
    const onHash = () => {
      setRoute(routeFromHash());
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
        {route === "patient" && <Patient />}
        {route === "stage" && <Patient stage />}
        {route === "nurse" && <Nurse />}
        {route === "record" && <Record />}
        {route === "permissions" && <PermissionHelp />}
      </main>
    </div>
  );
}
