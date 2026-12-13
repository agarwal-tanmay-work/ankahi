import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/500.css";
import "@fontsource/mukta/600.css";
import "@fontsource/mukta/700.css";
import "@fontsource/mukta-malar/400.css";
import "@fontsource/mukta-malar/500.css";
import "@fontsource/mukta-malar/600.css";
import "@fontsource/mukta-malar/700.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

// Apply the saved day/night theme before the first paint.
document.documentElement.dataset.theme = localStorage.getItem("ankahi-theme") === "night" ? "night" : "day";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline support in production builds (service workers need localhost or https).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
