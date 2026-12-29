import { Loading } from "./components/Loading";
import { createRoot } from "react-dom/client";
import { lazy, Suspense, Component, type ReactNode } from "react";
import "./styles/app.css";
import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/lora/latin-400.css";
import App from "./App";
const viewport = window.visualViewport;
if (viewport && matchMedia("(pointer:coarse)").matches) {
  const fit = () => document.body.classList.toggle("soft-input", viewport.height < innerHeight * 0.75);
  viewport.addEventListener("resize", fit);
  fit();
}
class Recovery extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="min-h-svh grid place-content-center gap-4 px-6 text-center" role="alert">
        <h1 className="text-xl font-semibold">mantistype couldn’t load this view.</h1>
        <p>Check your connection and reload the app. Reloading keeps your saved tests intact.</p>
        <button className="primary mx-auto" onClick={() => window.location.reload()}>
          Reload mantistype
        </button>
      </main>
    );
  }
}
const Studio = lazy(() => import("./learn/Studio"));
createRoot(document.getElementById("root")!).render(
  <Recovery>
    {/^\/(learn|account|u|r|c|cert|privacy|terms)(\/|$)/.test(location.pathname) ? (
      <Suspense fallback={<Loading overlay>Opening mantistype…</Loading>}>
        <Studio />
      </Suspense>
    ) : (
      <App />
    )}
  </Recovery>,
);
