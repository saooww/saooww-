import { Suspense } from "react";
import type { ComponentType } from "react";
import { AnimatePresence } from "framer-motion";
import { useUI } from "../store/ui";
import { SheetContext } from "../ui/Sheet";
import { useOpticalMotion } from "../ui/useOpticalMotion";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REGISTRY: Record<string, ComponentType<any>> = {};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function registerSheets(map: Record<string, ComponentType<any>>) {
  Object.assign(REGISTRY, map);
}

export function SheetHost() {
  const sheets = useUI((s) => s.sheets);
  const close = useUI((s) => s.closeSheet);
  const animate = useOpticalMotion();
  const panels = sheets.map((s, i) => {
    const C = REGISTRY[s.type];
    if (!C) return null;
    return (
      <SheetContext.Provider key={s.id} value={{ id: s.id, depth: sheets.length - 1 - i, index: i, close: () => close(s.id) }}>
        <Suspense fallback={null}>
          <C {...s.props} />
        </Suspense>
      </SheetContext.Provider>
    );
  });
  // In reduced motion, remove closed dialogs synchronously. A zero-duration
  // exit would still keep an outgoing layer alive until the next frame.
  return animate ? <AnimatePresence>{panels}</AnimatePresence> : <>{panels}</>;
}
