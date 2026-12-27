/// <reference lib="dom" />

import type { Plugin } from "vite";

/** Runs in the page as is, so it must not use anything from the outside. */
function retryFailedLoad() {
  const STORAGE_KEY = "embroiderly-dev-load-retry";
  const MAX_ATTEMPTS = 5;
  const RESET_AFTER_MS = 60_000;

  const isMounted = () => !!document.querySelector("#app")?.childElementCount;

  let scheduled = false;
  const retry = () => {
    if (scheduled || isMounted()) return;

    const last = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as { attempt: number; time: number } | null;
    const attempt = last && Date.now() - last.time < RESET_AFTER_MS ? last.attempt + 1 : 1;
    if (attempt > MAX_ATTEMPTS) return;

    scheduled = true;
    setTimeout(
      () => {
        scheduled = false;
        if (isMounted()) return;
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ attempt, time: Date.now() }));
        location.reload();
      },
      1000 * 2 ** (attempt - 1),
    );
  };

  const isFailedFetch = (reason: unknown) => reason instanceof TypeError && /fetch/iu.test(reason.message);

  // A module script reports a failure to load anything it imports. These events don't bubble, so capture them.
  window.addEventListener(
    "error",
    (event) => {
      if (event.target instanceof HTMLScriptElement || isFailedFetch((event as ErrorEvent).error)) retry();
    },
    true,
  );
  // The Wasm module is fetched by the application itself.
  window.addEventListener("unhandledrejection", (event) => {
    if (isFailedFetch(event.reason)) retry();
  });
}

/**
 * Reloads the page if the application could not be loaded from the dev server.
 *
 * After the computer wakes up, Vite reloads the page as soon as the server responds.
 * If any of the module requests fails at that moment, the application never starts and the window stays blank.
 */
export function devLoadRetry(): Plugin {
  return {
    name: "embroiderly:dev-load-retry",
    apply: "serve",
    transformIndexHtml: () => [{ tag: "script", children: `(${retryFailedLoad})();`, injectTo: "head-prepend" }],
  };
}
