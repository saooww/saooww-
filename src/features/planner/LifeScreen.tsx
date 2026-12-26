import { Screen as BaseScreen, type ScreenProps } from "../../nav/Screen";
import { cn } from "../../lib/cn";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { LogoMark } from "../../ui/Brand";
import "./life-optics.css";
import "../../styles/nightfall-personal.css";

/** Feature-scoped light: navigation, scrolling and all state still belong to Screen. */
export function LifeScreen({ className, ...props }: ScreenProps) {
  const animate = useOpticalMotion();
  return <BaseScreen {...props} className={cn("optics-view af-life", animate ? "af-life-motion" : "af-life-still", className)} />;
}

/** The master brand contour, rendered as foil; purely decorative, never over the copy. */
export function FoilMark() {
  return <span aria-hidden="true" className="af-life-foil"><LogoMark size={170} color="currentColor" /></span>;
}
