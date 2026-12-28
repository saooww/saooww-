/** A separate, volatile session. It must not read the user's store, even
 * after a refresh, a failed database open or a legacy-data migration. */
export const showcase = typeof location !== "undefined" &&
  new URLSearchParams(location.search).get("demo") === "1";

export const exitShowcase = () => window.location.replace(window.location.pathname);
