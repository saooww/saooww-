import { useId } from "react";
import type { LucideProps } from "./glyphs";

// A compact silhouette and a light-facing plane. Keep the saved category
// colour as the pigment, even when the owner edits the category in Settings.
const motor=["M4 23 10 20 15 11Q24 8 33 11L39 20 44 24V37H37V33H11V37H4ZM14 20H34L30 14H18ZM8 27 16 28 14 25 8 24ZM32 28 40 27V24L34 25Z","M4 24 11 19 15 11 21 10Q19 19 4 24M34 33H44V37H37Z"];
const shapes:Record<string,string[]>={
  ShoppingBasket:["M2 19H46L44 24H4ZM6 27H43L38 42H10ZM14 30 16 39H19L18 30ZM23 30V39H26V30ZM32 30 30 39H33L36 30Z","M7 17 18 4 22 6 14 17ZM26 6 30 4 41 17H34Z"],
  Coffee:["M4 18 35 15V30Q35 40 24 40H15Q5 40 5 28ZM36 19Q46 17 46 24Q46 32 36 33V29Q46 24 36 23Z","M11 15Q9 9 23 3L20 9C33 2 35 4 35 4L24 12Q17 10 11 15M4 41H40L33 44H10Z"],
  ShoppingBag:["M6 17 42 13 45 42 3 44ZM12 14Q13 3 24 3Q36 3 36 12L31 13Q30 7 24 7Q18 7 17 14Z","M4 41Q27 38 42 14L45 42 3 44Z"],
  TramFront:["M7 14Q7 7 15 7H33Q41 7 41 14V35H7ZM12 14V23L36 19V14ZM11 27V31H17V27ZM31 27V31H37V27Z","M11 37H19L13 44H6ZM29 37H37L42 44H36ZM15 2H33V5H15Z"],
  Car:motor,CarTaxiFront:[...motor,"M19 3H29L31 8H17Z"],
  House:["M2 23 24 3 46 21 38 22 24 12 6 28Z","M8 28 24 16 40 27V42H28V28L20 32V42H8Z"],
  Wifi:["M1 15Q21-4 47 13L41 20Q25 6 6 21ZM10 25Q25 12 38 24L32 31Q25 24 16 32Z","M18 36Q24 29 30 35L24 43Z"],
  Repeat:["M4 25A19 19 0 0 1 36 10L43 4V20L27 19 32 14Q16 3 4 25","M44 23A19 19 0 0 1 12 38L5 44V28L21 29 16 34Q32 45 44 23"],
  HeartPulse:["M4 24C-3 6 13-1 24 12C35-1 52 6 44 23H32L28 16 22 26 18 11 12 24Z","M6 28H14L17 23 21 36 28 23 30 27H42L24 44Z"],
  Dumbbell:["M4 13 12 13 12 36H4ZM15 8H21V40H15ZM22 21H26V27H22ZM27 8H33V40H27ZM36 13H44V36H36Z","M4 17 12 13V36H4ZM27 26 33 20V40H27Z"],
  Shirt:["M3 12 15 5Q24 15 33 5L45 12 41 22 35 20V43H13V20L7 22Z","M13 40Q30 32 35 14V43H13Z"],
  Ticket:["M4 13 40 5 43 15Q34 20 45 25L47 34 9 43 7 33Q17 27 5 23ZM28 11 29 17 33 16 32 10ZM32 25 34 34 38 33 36 24Z","M3 13 26 8 15 16 5 23Z"],
  Plane:["M2 21 45 4 17 26Z M17 28 24 31 16 41Z","M19 27 45 4 35 43 26 33Z"],
  GraduationCap:["M1 16 24 5 47 15 23 26ZM9 24 22 30V42L9 36Z","M25 30 39 22V36L25 42ZM42 20 45 18V32L42 35Z"],
  Gift:["M4 15H21V23H4ZM7 26H21V43H7ZM22 12Q6 16 9 7Q13-3 22 12M18 10Q12 4 13 9Z","M25 15H44V23H25ZM25 26H41V43H25ZM25 12Q42 16 39 7Q34-3 25 12M29 10Q35 4 35 9Z"],
  Sparkles:["M3 25Q23 19 26 2Q25 17 43 20Q27 24 20 45Q22 28 3 25","M35 10 40 1 42 7 48 9 40 11 38 17Z"],
  PawPrint:["M9 33Q23 7 39 33Q47 47 25 40Q2 47 9 33","M3 19a4 6 0 1 0 8 0 4 6 0 1 0-8 0M13 10a5 7 0 1 0 10 0 5 7 0 1 0-10 0M25 10a5 7 0 1 0 10 0 5 7 0 1 0-10 0M37 19a4 6 0 1 0 8 0 4 6 0 1 0-8 0"],
  BriefcaseBusiness:["M3 14 45 11V23L28 27V23H20V27L3 25ZM14 11V4H33V10H28V8H19V11Z","M3 28 20 30V33H28V30L45 26V41H3Z"],
  Laptop:["M6 6H42V33H6ZM11 11V28H37V11ZM1 36H47L41 42H7Z","M13 27 36 13V27ZM1 36 24 36 8 42Z"],
  TrendingUp:["M2 33 16 17 24 23 35 9H28L45 4 44 22 39 15 25 33 17 26 4 40Z","M4 39Q27 42 42 27V42H3Z"],
  BadgePercent:["M6 37 37 5H44L12 42H4ZM7 13a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 13a3 3 0 1 0 6 0 3 3 0 1 0-6 0","M25 35a8 8 0 1 0 16 0 8 8 0 1 0-16 0M30 35a3 3 0 1 0 6 0 3 3 0 1 0-6 0"],
  Tag:["M2 26 24 4H43V23L21 45ZM28 15A4 4 0 1 0 36 15 4 4 0 1 0 28 15","M6 29 22 43 14 36 37 26 21 45Z"],
  CircleDashed:["M4 24a5 5 0 1 0 10 0 5 5 0 1 0-10 0M19 24a5 5 0 1 0 10 0 5 5 0 1 0-10 0M34 24a5 5 0 1 0 10 0 5 5 0 1 0-10 0"]
};

export function CategoryMark({name,size=24,...rest}:{name:string} & LucideProps) {
  const id="cat"+useId().replace(/:/g,"");
  return <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false" fillRule="evenodd" {...rest} className={"category-mark "+(rest.className??"")}>
    <defs>
      <linearGradient id={id} x1=".16" y1="1" x2=".82" y2="0">
        <stop stopColor="currentColor" stopOpacity=".5"/><stop offset=".35" stopColor="currentColor"/>
        <stop offset=".57" stopColor="color-mix(in srgb,currentColor 55%,white)"/>
        <stop offset=".74" stopColor="currentColor"/><stop offset="1" stopColor="currentColor" stopOpacity=".75"/>
      </linearGradient>
    </defs>
    {shapes[name].map((d,i)=><path key={i} d={d} fill={i===1?"currentColor":"url(#"+id+")"}/>)}
  </svg>;
}
export const hasCategoryMark = (name:string) => Array.isArray(shapes[name]);
