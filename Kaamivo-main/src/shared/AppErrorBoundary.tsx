import { Component, type ReactNode } from "react";
import { log } from "./log";

export default class AppErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    log("error", "app.render_failed");
  }

  render() {
    if (this.state.failed)
      return (
        <main
          role="alert"
          style={{ padding: "80px 24px", textAlign: "center" }}
        >
          <h1>Let’s try that again.</h1>
          <p>The page couldn’t load. Please refresh to continue.</p>
          <a href="/">Reload Kaamivo</a>
        </main>
      );
    return this.props.children;
  }
}
