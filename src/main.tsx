import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);

if ("serviceWorker" in navigator) {
  const registerAndUpdate = async () => {
    try {
      const serviceWorkerUrl = new URL("./sw.js", document.baseURI);
      const registration = await navigator.serviceWorker.register(serviceWorkerUrl, {
        updateViaCache: "none"
      });

      // Check for a newly published version whenever the app starts or returns
      // to the foreground. This also works for an app launched from the iPhone
      // Home Screen.
      await registration.update();
    } catch {
      // The app remains usable if update checks are temporarily unavailable.
    }
  };

  let hasReloadedForController = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hasReloadedForController) return;
    hasReloadedForController = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    void registerAndUpdate();
  });

  window.addEventListener("focus", () => {
    void registerAndUpdate();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void registerAndUpdate();
    }
  });

  // A fallback check for long-running sessions.
  window.setInterval(() => {
    if (document.visibilityState === "visible") {
      void registerAndUpdate();
    }
  }, 60 * 60 * 1000);
}
