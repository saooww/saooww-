import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import "./styles/index.css";
import "./styles/horizon.css";
import "./styles/nightfall.css";
import "./styles/terrace.css";
import "./styles/skyline.css";
import "./styles/collection.css";
import "./styles/menus36.css";
import "./styles/panel36.css";
import "./styles/material36.css";
import { prefetchScreens } from "./app/register";
import "./styles/refine37.css";
import { App } from "./App";
import "./styles/facets37.css";
import "./styles/pulse37.css";
import "./styles/prism37.css";
import "./styles/agenda37.css";
import "./styles/flow37.css";
import "./styles/receipt37.css";
import "./styles/sail37.css";
import "./styles/redCore.css";
import "./styles/redGoals.css";
import "./styles/redAnalytics.css";
import "./styles/redTasks.css";
import "./styles/redAccounts.css";
import "./styles/redCreate.css";
import "./styles/redPlans.css";
import "./styles/redProfile.css";
import "./styles/redPersonal.css";
import "./styles/redReviews.css";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { startWidgetSync } from "./store/widgetSync";
import { startBoot } from "./store/boot";

// An installed app on iPhone can stay suspended for days; when it comes back
// after a while, ask for a newer version (it installs and reloads on its own).
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    let hiddenAt = 0;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 10 * 60_000) void registration.update().catch(() => {});
    });
  }
});
startBoot();
startWidgetSync();

// Once the first screen is up, fetch the rest of the app in the background.
window.setTimeout(() => {
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (idle) idle(prefetchScreens);
  else prefetchScreens();
}, 700);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
