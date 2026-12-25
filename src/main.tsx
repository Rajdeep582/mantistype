import { createRoot } from "react-dom/client";
import { Component, type ReactNode } from "react";
import "./styles/app.css";
import App from "./App";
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
createRoot(document.getElementById("root")!).render(
  <Recovery>
    <App />
  </Recovery>,
);
