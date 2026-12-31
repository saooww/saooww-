import { useId } from "react";
import { NamedIcon } from "../../ui/icons";
import { Facet } from "../../ui/Facet";

// Each silhouette is cut from two independent faces so the highlight stays
// recognisable at 20px. An imported custom icon still uses its saved symbol.
const shapes: Record<string, readonly [string, string]> = {
  Plane: [
    "M2 21 45 4 17 26Z M17 28 24 31 16 41Z",
    "M19 27 45 4 35 43 26 33Z"
  ],
  Car: [
    "M3 30 5 23 10 20 15 11Q24 8 33 11L39 21 45 24 45 33 39 33 38 38 32 38 32 33 16 33 15 38 9 38 8 33 3 33ZM13 20 34 19 30 14 17 14Z M8 24 10 28 18 28Z M40 24 31 28 39 28Z",
    "M5 22 17 12 13 20 26 20 16 24Z M21 29 28 27 32 29 28 30 19 30Z"
  ],
  LifeBuoy: [
    "M5 12 A22 22 0 0 1 36 5L29 14A11 11 0 0 0 14 19ZM43 36A22 22 0 0 1 12 43L19 34A11 11 0 0 0 34 29Z",
    "M38 7A22 22 0 0 1 43 34L34 27A11 11 0 0 0 31 15ZM10 41A22 22 0 0 1 5 14L14 21A11 11 0 0 0 17 33Z"
  ],
  House: ["M2 23 25 4 46 23 38 22 24 13 10 22Z M9 25 23 16 19 42 9 42Z","M25 16 39 25 39 42 28 42 28 28 22 28Z"],
  Laptop: ["M7 8 41 8 41 32 7 32ZM11 12V28H37V12Z M1 35H47L42 40H6Z","M12 27 36 13 36 27ZM1 35 24 40 6 40Z"],
  GraduationCap: ["M1 17 24 6 47 17 24 28ZM10 24 23 30 23 40 10 34Z","M1 17 24 6 35 12 14 22ZM25 30 38 24 38 34 25 40ZM41 22 44 20 45 34 40 34Z"],
  Gem: ["M3 19 12 8 20 8 14 19ZM17 19 24 8 31 19ZM28 8 36 8 45 19H34ZM16 21 32 21 24 42Z","M3 21H13L21 40ZM35 21H45L27 40Z M24 8 31 19 24 19Z"],
  Mountain: ["M2 40 22 5 42 40 24 40 19 30 16 35 12 33Z","M22 5 24 22 17 19 13 22Z M26 42 38 20 47 42Z"],
  Gift: ["M5 23H21V43H7Z M3 14H21V21H3ZM22 12Q8 15 10 7Q14 -1 22 12ZM18 10Q12 4 13 9Z","M26 23H43L41 43H26ZM26 14H45V21H26ZM26 12Q39 15 38 7Q34 -1 26 12ZM30 10Q36 4 35 9Z"],
  Sofa: ["M9 10Q9 7 13 7H35Q39 7 39 10L38 19Q33 20 33 27H15Q15 20 10 19Z","M3 24Q7 17 12 24L13 30H35L36 24Q41 17 45 24L43 38H39V41H34V38H14V41H9V38H5Z"],
  Baby: ["M8 16Q12 8 21 8Q18 3 24 2Q23 6 30 8Q35 9 38 15L15 25ZM16 15A2 2 0 1 0 20 15 2 2 0 1 0 16 15ZM25 14A2 2 0 1 0 29 14 2 2 0 1 0 25 14Z","M7 19 34 38Q21 55 10 33ZM17 26 41 17Q44 26 35 36Z"]
};

export function GoalMark({ name, size=24, active=true }: { name: string; size?: number; active?: boolean }) {
  const id = "goal" + useId().replace(/:/g, "");
  if (name === "Target") return <Facet name="goal" size={size} tone={active ? "red" : "silver"}/>;
  const shape = shapes[name];
  if (!Array.isArray(shape)) return <NamedIcon name={name} size={size} aria-hidden />;
  return <svg className="goal-mark" data-active={active} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" fillRule="evenodd">
    <defs>
      <linearGradient id={id} x1="0" y1="1" x2=".95" y2="0">
        <stop stopColor="var(--goal-deep)"/>
        <stop offset=".38" stopColor="var(--goal-core)"/>
        <stop offset=".62" stopColor="var(--goal-sheen)"/>
        <stop offset="1" stopColor="var(--goal-core)"/>
      </linearGradient>
      <linearGradient id={id+"b"} x1="0" y1="0" x2=".65" y2="1">
        <stop stopColor="var(--goal-deep)"/>
        <stop offset=".66" stopColor="var(--goal-core)"/>
        <stop offset="1" stopColor="var(--goal-sheen)"/>
      </linearGradient>
    </defs>
    <path d={shape[0]} fill={"url(#"+id+")"}/>
    <path d={shape[1]} fill={"url(#"+id+"b)"}/>
  </svg>;
}
