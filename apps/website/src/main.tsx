import { createRoot, hydrateRoot } from "react-dom/client";
import "./shared/context-theme.css";
import Root from "./Root";
import { initializeErrorTracking } from "./shared/errorTracking";

initializeErrorTracking();

const container = document.getElementById("root")!;
const app = <Root path={window.location.pathname} />;
if (container.hasChildNodes()) hydrateRoot(container, app);
else createRoot(container).render(app);
