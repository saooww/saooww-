/**
 * ARDESSA's optical marks. Each cut is drawn at the final 24-unit grid.
 * Labels and hit areas belong to the parent button; layers inherit its colour.
 * No document IDs, filters, animation loops or external assets.
 */
export type OpticalGlyphName = "expense" | "income" | "transfer" | "home" | "wallet" | "plus" | "tasks" | "profile"
  | "accounts" | "history" | "analytics" | "categories" | "target" | "debt" | "forecast" | "recurring"
  | "calendar" | "notes" | "planner" | "task" | "lock" | "palette" | "settings" | "search" | "backup"
  | "empty" | "close" | "chevron" | "filter" | "card";

type Mark = { key: string; echo?: string; fill: string };

const marks: Record<OpticalGlyphName, Mark> = {
  // A ticket with a clipped shoulder. Money leaving and entering use opposite
  // arrowheads, not a zone colour alone.
  expense: {
    fill: "M3 9.5h8l-1.6 3H5v5h9v-3.3l3-1.4v5.1A2.1 2.1 0 0 1 15.3 20H4.8A1.8 1.8 0 0 1 3 18.2Z",
    key: "M9.6 8.7H5a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h10.2a2 2 0 0 0 2-2v-3.1 M9.6 14.5 20.1 4 M14.4 4h5.7v5.7",
    echo: "M5.9 17.4h4.5"
  },
  income: {
    fill: "m3.3 13 3.2-5h3.8l-1.2 2.5H7.7l-1.9 3.3 2.9.4 1.6 2h4.3l1.5-2 4.3-.5v4.6a1.8 1.8 0 0 1-1.8 1.8H5.1a1.8 1.8 0 0 1-1.8-1.8Z",
    key: "M9.5 8H7.7a2 2 0 0 0-1.7 1l-2.7 4.4v4.9a1.8 1.8 0 0 0 1.8 1.8h13.8a1.8 1.8 0 0 0 1.8-1.8v-4.9L18 10.1 M3.7 13.6h4.5l1.6 2.3h4.4l1.6-2.3h4.4 M19 3.5l-7.5 7.6 M11.5 6.4v4.7h4.8",
    echo: "M6.5 17.7h2.1"
  },
  transfer: {
    fill: "M3.3 6.5h9.1l-2.1 3H3.3zm17.4 11h-9.1l2.1-3h7z",
    key: "M3.2 7.1h16.4l-3.7-3.7 M20.3 16.9H3.9l3.7 3.7 M19.6 7.1 16 10.7 M3.9 16.9l3.5-3.5",
    echo: "M3.2 10h5.1 M20.3 14h-5.1"
  },
  home: {
    fill: "m3.2 10.8 8.1-7.7a1 1 0 0 1 1.4 0l8.1 7.7V19a1.5 1.5 0 0 1-1.5 1.5h-5v-6.2H9.7v6.2h-5a1.5 1.5 0 0 1-1.5-1.5Z",
    key: "m3.1 10.7 8.1-7.3a1.2 1.2 0 0 1 1.6 0l8.1 7.3v7.9a1.8 1.8 0 0 1-1.8 1.8h-4.6v-6h-5v6H4.9a1.8 1.8 0 0 1-1.8-1.8Z",
    echo: "m6 11.6 5-4.4"
  },
  wallet: {
    fill: "m3.3 8.1 12.2-4.4a1.5 1.5 0 0 1 2 .9l.7 2.4H5.8v10.9h12.5v-2.1l2.5-.5v3.2a1.8 1.8 0 0 1-1.8 1.8H5.1a1.8 1.8 0 0 1-1.8-1.8Z",
    key: "M3.2 9a2 2 0 0 1 1.3-1.9l10.6-3.8a1.8 1.8 0 0 1 2.3 1.1l1 2.8 M18 7.2H5.2a2 2 0 0 0-2 2v9.1a2 2 0 0 0 2 2h13.5a2 2 0 0 0 2-2v-2.5h-4.2a2 2 0 0 1 0-4h4.2V9.2a2 2 0 0 0-2-2Z",
    echo: "M6.3 17.3h4.2"
  },
  plus: {
    fill: "M10.6 3.7 13 3v7.6H21l-.7 2.5h-7.2v7.2l-2.5.7v-8H3l.7-2.4h6.9Z",
    key: "M12 3.8v16.4 M3.8 12h16.4",
    echo: "M14.7 4.2v3.5 M4.2 14.7h3.5"
  },
  tasks: {
    fill: "M5.4 3.4h10.7l3.3 3.4v2h-3.8l-1-2.4H7.5v11.1h11.8v1.2a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2.1-2.1Z",
    key: "M19.5 9.1V7.3l-3.8-3.9H5.9a2 2 0 0 0-2 2v13.2a2 2 0 0 0 2 2h11.6a2 2 0 0 0 2-2V17 M8.1 13.3l3.1 3.1 8.9-9 M8.1 8.1h4.7",
    echo: "m14.7 16.5 3.4-3.4"
  },
  profile: {
    fill: "M7.6 7.9a4.4 4.4 0 1 1 8.8 0 4.4 4.4 0 0 1-8.8 0ZM3.8 20c.7-4.4 4.3-6.3 8.2-6.3s7.5 1.9 8.2 6.3l-2.3.8H6.1Z",
    key: "M7.7 7.5a4.3 4.3 0 1 1 8.6 0 4.3 4.3 0 1 1-8.6 0ZM3.6 20c.6-3.7 3.9-6.3 8.4-6.3s7.8 2.6 8.4 6.3 M7 20.5h10",
    echo: "M7.2 17.7a7.3 7.3 0 0 1 3.2-1.5"
  },
  // Account pillars and a balance line, distinct from the dock wallet silhouette.
  accounts: {
    fill: "M5 8.5 12 4l7 4.5ZM5 15.8h14l1.5 3.2h-17Z",
    key: "M3.3 8.8 12 3.8l8.7 5H3.3ZM3.3 19.8h17.4 M6.3 11.6v5.3 M12 11.6v5.3 M17.7 11.6v5.3",
    echo: "M7 17.1h1.7 M12.7 17.1h1.7"
  },
  history: {
    fill: "M4 13a8.4 8.4 0 0 1 11-8.3l-2 2.5a5.9 5.9 0 0 0-6.2 6.1L9 16.9 7 19a8.2 8.2 0 0 1-3-6Z",
    key: "M4 11.4a8.2 8.2 0 1 1 1.1 5 M4 6.7v4.7h4.7 M12.1 7.6v4.8l3 1.9",
    echo: "M16.1 17.6a5.8 5.8 0 0 0 2.2-3"
  },
  analytics: {
    fill: "m5.7 16 3.1-1.6v4H5.7Zm5.3-3.1 3.1-1.7v7.2H11Zm5.3-3.4 3.1-1.6v10.5h-3.1Z",
    key: "M3.5 4v14.8a1.7 1.7 0 0 0 1.7 1.7h15.2 M7.6 16.8v-3.2 M12.5 16.8V10.1 M17.5 16.8V6.6",
    echo: "m6.3 8.7 3.5-2.1"
  },
  categories: {
    fill: "M4.6 4.6h5.7v5.7H4.6ZM4.6 13.7h5.7v5.7H4.6ZM13.7 13.7h5.7v5.7h-5.7Zm3-10.4L21 7.6l-4.3 4.3-4.3-4.3Z",
    key: "M4.5 4.5h5.5V10H4.5ZM4.5 14h5.5v5.5H4.5ZM14 14h5.5v5.5H14ZM16.7 3.5l4.1 4.1-4.1 4.1-4.1-4.1Z",
    echo: "M6.5 16.4h1.4"
  },
  target: {
    fill: "M12 3.4c3.4 0 6.3 2 7.7 4.9l-2.7 1a5.7 5.7 0 1 0-3.3 8l1 2.7A8.6 8.6 0 1 1 12 3.4Z",
    key: "M18 5.9a8.6 8.6 0 1 0 2.3 5 M15.1 9a4.4 4.4 0 1 0 1.2 2.8 M12 12l8-8 M16.7 4H20v3.3",
    echo: "M7.3 14.8c.5 1 1.3 1.7 2.4 2.1"
  },
  debt: {
    fill: "M4.5 8.6h14.2v4h-7.9L8 16.5H4.5Zm0 10.1h13.7v1.5H4.5Z",
    key: "M18.5 11.7V6.4a1.7 1.7 0 0 0-1.7-1.7H6a1.7 1.7 0 0 0-1.7 1.7v11.2A1.7 1.7 0 0 0 6 19.3h4.3 M7.5 9.2h7.7 M7.5 12.6h4 M13.7 16.2h6.1 M16.8 13.2l3 3-3 3",
    echo: "M7.5 16h1.3"
  },
  forecast: {
    fill: "m5 17 4.5-5 3 2.5 6-7.2 1.6 1.1V20H5Z",
    key: "M3.7 4.5v14.2a1.7 1.7 0 0 0 1.7 1.7h15 M6.9 16.1l3.3-4.1 3 2.4 M15.2 12.2l1.3-1.6 M18.1 8.7l2-2.4m-3.2.2 3.2-.3.2 3.3",
    echo: "M7 7h3.3"
  },
  recurring: {
    fill: "M4.3 6.2h12.5l2.2 2.3H4.3Zm15.4 11.6H7.2L5 15.5h14.7Z",
    key: "M4.2 10.9v-1a3 3 0 0 1 3-3h12.5 M16.4 3.6l3.3 3.3-3.3 3.3 M19.8 13.1v1a3 3 0 0 1-3 3H4.3 M7.6 13.8l-3.3 3.3 3.3 3.3",
    echo: "M9.8 7h2.1 M12.1 17h2.1"
  },
  calendar: {
    fill: "M4 6h16v6H4Zm2.9 9.2h3.5v3.4H6.9Z",
    key: "M6 5.8h12a2 2 0 0 1 2 2v10.8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.8a2 2 0 0 1 2-2ZM7.9 3.6v4 M16.1 3.6v4 M4.1 10.6h15.8 M8 14.2h1 M12 14.2h1 M16 14.2h1 M8 17.3h1 M12 17.3h1",
    echo: "M17 17.4h.3"
  },
  notes: {
    fill: "M5.2 4.2h11.3l2.6 3.1v3.5l-3-1.4v-3H7.7v12.1h6.5l-1.3 2H5.2Z",
    key: "M18.5 10.1V7.4l-3.3-3.6H6.7a2 2 0 0 0-2 2v12.5a2 2 0 0 0 2 2h5.8 M8.1 8.7h5.7 M8.1 12h4.8 M14.4 19.6l.5-3.3 4.5-4.5 2 2-4.6 4.6Z",
    echo: "M8.2 15.2h2"
  },
  planner: {
    fill: "M4.5 5.5h15V9h-15Zm1.9 6.7h4.8v2.6H6.4Zm5.5 4.4h6v2h-6Z",
    key: "M3.8 7.2a2 2 0 0 1 2-2h12.4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5.8a2 2 0 0 1-2-2ZM4 9.4h16 M7.4 13.2h5.2 M11.4 16.8h5.2",
    echo: "M7.4 16.8h.4 M16.2 13.2h.4"
  },
  task: {
    fill: "M4.4 4.7h14.4l-2.6 2.6H7v10.9h12v1.5H4.4Z",
    key: "M20.1 12.2v5.5a2 2 0 0 1-2 2H6.4a2 2 0 0 1-2-2V6.4a2 2 0 0 1 2-2h10.8 M8.5 11.7l3.2 3.2 8.7-8.7",
    echo: "M8.5 8.4h3.9"
  },
  lock: {
    fill: "M5.2 10.3h13.6v7.9a2 2 0 0 1-2 2H7.2a2 2 0 0 1-2-2Z",
    key: "M7.8 10.2V7.8a4.2 4.2 0 0 1 8.4 0v2.4 M7.1 10.3h9.8a2 2 0 0 1 2 2v5.9a2 2 0 0 1-2 2H7.1a2 2 0 0 1-2-2v-5.9a2 2 0 0 1 2-2ZM12 14.5v2.1",
    echo: "M7.9 17.2v-3.3"
  },
  palette: {
    fill: "M3.7 11.8C3.7 7 7.3 4 12.4 4c3 0 6.1 1.6 7.3 3.7l-2.1 1.4C16.4 7.3 14.6 6.5 12 6.5c-3.5 0-5.7 2.4-5.7 5.4 0 3.3 2.9 5.5 5.5 5.5l1 2.7c-5.5.4-9.1-3.2-9.1-8.3Z",
    key: "M12.1 3.9c4.8 0 8.2 2.8 8.2 6.2a3.1 3.1 0 0 1-3.1 3.2h-2.4a1.5 1.5 0 0 0-1.2 2.3c.4.6.7 1.3.7 2a2.1 2.1 0 0 1-2.2 2.3 8.1 8.1 0 1 1 0-16ZM7.9 9.6h.1 M11.6 7.5h.1 M15.7 8.9h.1",
    echo: "M7.6 13.9h.1"
  },
  settings: {
    fill: "M9.6 3.6h4.8l.6 2.1 2 .9 2-.8 2.4 4.1-1.4 1.5v1.3l1.4 1.5-2.4 4.1-2-.8-2 .9-.6 2.1H9.6L9 18.4l-2-.9-2 .8-2.4-4.1L4 12.7v-1.4L2.6 9.9 5 5.8l2 .8 2-.9Zm2.4 5.1a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z",
    key: "M9.6 3.6h4.8l.6 2.1 2 .9 2-.8 2.4 4.1-1.4 1.5v1.3l1.4 1.5-2.4 4.1-2-.8-2 .9-.6 2.1H9.6L9 18.4l-2-.9-2 .8-2.4-4.1L4 12.7v-1.4L2.6 9.9 5 5.8l2 .8 2-.9ZM12 8.8a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4Z",
    echo: "M10.6 18.1h2.8"
  },
  search: {
    fill: "M9.9 4.2a5.7 5.7 0 0 0-.2 11.4 5.4 5.4 0 0 0 2.8-.7l-1.3-1.9a3.5 3.5 0 0 1-1.6.3 3.3 3.3 0 0 1 .3-6.6 3.1 3.1 0 0 1 1.6.4l1.3-2.1a5.5 5.5 0 0 0-2.9-.8Z",
    key: "M4.1 9.8a5.8 5.8 0 1 1 11.6 0 5.8 5.8 0 0 1-11.6 0Zm9.9 4.4 5.9 5.8",
    echo: "M7 9.6a3 3 0 0 1 2.4-2.5"
  },
  backup: {
    fill: "M4 5.5h16v4H4ZM6 10h3v7.8h9v2H6Z",
    key: "M5.2 5h13.6a1.3 1.3 0 0 1 1.3 1.3V9H3.9V6.3A1.3 1.3 0 0 1 5.2 5ZM5.8 9v8.4a2.1 2.1 0 0 0 2.1 2.1h8.2a2.1 2.1 0 0 0 2.1-2.1V9 M9.6 12.8h4.8",
    echo: "M8.8 16.5h2.3"
  },
  empty: {
    fill: "m3.3 12.6 8.7 4.2 8.7-4.2v5l-8.7 4-8.7-4Z",
    key: "m3.7 12.2 8.3 4 8.3-4v5.7L12 21.3l-8.3-3.4Zm0 0 3.7-4.1 4.6 2 4.6-2 3.7 4.1 M12 16.3v4.6 M12 2.9v3 M7.8 4.6l1.5 1.5 M16.2 4.6l-1.5 1.5",
    echo: "m6.5 16.6 2.4 1.1"
  },
  close: {
    fill: "M5.3 7.1 7 5.4l5 4.5 5-4.4 1.7 1.7-4.5 4.9 4.5 4.8-1.7 1.7-5-4.4L7 18.7l-1.7-1.8 4.5-4.8Z",
    key: "m6.4 6.4 11.2 11.2m0-11.2L6.4 17.6",
    echo: "m15.9 5.3 1.4-1.4"
  },
  chevron: {
    fill: "m8.6 4.5 8.1 7.5-8.1 7.5 2.8-7.5Z",
    key: "m9.2 5.7 6.3 6.3-6.3 6.3",
    echo: "m15.7 6.1 2.3 2.3"
  },
  filter: {
    fill: "M7.3 4.7h4.2v6.6H7.3ZM13.5 12.7h4.2v6.6h-4.2Z",
    key: "M3.8 8h3.3m4.5 0h8.6 M3.8 16h9.6m4.4 0h2.4 M7.2 5.2h4.3v5.6H7.2ZM13.5 13.2h4.3v5.6h-4.3Z",
    echo: "M14.4 5.6h3 M6.6 18.5h3"
  },
  card: {
    fill: "M3.8 6.4h16.4v4.1H3.8Zm2.6 7.3h5v2.9h-5Z",
    key: "M5.1 5.4h13.8a2 2 0 0 1 2 2v9.2a2 2 0 0 1-2 2H5.1a2 2 0 0 1-2-2V7.4a2 2 0 0 1 2-2ZM3.3 9.7h17.4 M6.7 14.5h4.6 M14.7 14.5h2.6",
    echo: "M7.1 16.4h2.9"
  }
};

export function OpticalGlyph({ name, size = 24, active = false, className }: {
  name: OpticalGlyphName; size?: number; active?: boolean; className?: string;
}) {
  const shape = marks[name];
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="none"
    aria-hidden="true" focusable="false" className={["af-optical-glyph", className].filter(Boolean).join(" ")}>
    <path className="af-glyph-fill" d={shape.fill} fill="currentColor" opacity={active ? 0.3 : 0.15} />
    <path className="af-glyph-key" d={shape.key} fill="none" stroke="currentColor"
      strokeWidth={active ? 1.95 : 1.75} strokeLinecap="round" strokeLinejoin="round" />
    {shape.echo && <path className="af-glyph-echo" d={shape.echo} fill="none" stroke="currentColor"
      opacity={active ? 0.78 : 0.62} strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" />}
  </svg>;
}
