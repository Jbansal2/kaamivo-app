import Brand from "./shared/Brand";
import AgentIcon from "./landing/AgentIcon";
import "./not-found.css";

export default function NotFound() {
  return (
    <div className="not-found-page">
      <header className="not-found-header">
        <a href="/" aria-label="Kaamivo home">
          <Brand />
        </a>
        <a className="not-found-header-link" href="/">
          Back to home <span aria-hidden="true">↗</span>
        </a>
      </header>
      <main id="main" className="not-found-main">
        <div className="not-found-art" aria-hidden="true">
          <span>4</span>
          <div className="not-found-zero">
            <i className="not-found-orbit" />
            <span className="not-found-mascot">
              <AgentIcon
                color="#7da8ff"
                active
                moods={["sad", "thinking", "surprised", "sad", "wink"]}
              />
            </span>
            <i className="not-found-spark">✦</i>
          </div>
          <span>4</span>
        </div>
        <p className="not-found-eyebrow">
          <span /> ERROR 404 · A SMALL DETOUR
        </p>
        <h1>We couldn’t find that page.</h1>
        <p className="not-found-description">
          Looks like this page took a different route.
          <br />
          Let’s get you back to your team.
        </p>
        <div className="not-found-actions">
          <a className="button primary" href="/">
            <span aria-hidden="true">←</span> Back to home
          </a>
          <a className="not-found-agents" href="/#agents">
            Meet your agents <span aria-hidden="true">↗</span>
          </a>
        </div>
      </main>
      <footer className="not-found-bottom">
        <span>AI agents. Human ambition.</span>
        <span>Even good teams take a wrong turn sometimes.</span>
      </footer>
    </div>
  );
}
