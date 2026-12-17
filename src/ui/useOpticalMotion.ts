import { useReducedMotion } from "framer-motion";
import { useData } from "../store/store";

/** App setting and system motion preference are both authoritative. */
export function useOpticalMotion() {
  const enabled = useData((s) => s.settings.animations);
  const reduce = useReducedMotion();
  return enabled && !reduce;
}
