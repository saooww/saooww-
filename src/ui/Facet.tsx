import { useId } from "react";
import { MARK } from "./brandPaths";
import { MONTHS_SHORT_NOM } from "../lib/dates";

/** ARDESSA's 48 unit icon grid. The rising edge catches the light, then folds
 * back towards the baseline, as in the two blades of the original mark. */
const faces = {
  home:["M2 25 21 5Q24 2 27 5L46 25Q36 22 24 11L4 30Z","M8 28 24 15 40 28V37Q40 43 34 43H28V29L20 34V43H13Q8 43 8 38Z"],
  wallet:["M4 20Q4 14 10 12L37 4Q38 11 34 13L9 20Z","M4 23Q4 17 10 17H37Q44 17 44 24H34Q27 24 27 31Q27 37 34 37H44Q44 43 37 43H11Q4 43 4 36Z","M35 27H45V34H35Q30 34 30 30.5Q30 27 35 27M35 29a1.5 1.5 0 1 0 .1 0"],
  profile:["M14 14A10 10 0 1 1 34 14 10 10 0 0 1 14 14","M4 44C6 27 18 29 28 26C35 24 39 21 41 18C36 33 17 32 4 44","M18 41Q29 36 36 29Q43 33 44 41Z"],
  tasks:["M6 20Q7 19 18 27Q27 13 46 5Q32 17 19 40Z","M6 20 19 40 21 31 16 26Z","M5 10 29 7 22 13H5Z"],
  analytics:["M4 40V29L13 24V40ZM18 40V24L27 17V40ZM32 40V16L41 6V40Z","M2 26Q8 15 22 13Q34 11 42 1Q36 14 21 18Q10 20 2 26Z"],
  goal:["M41 24A18 18 0 1 1 24 6L20 12A12.6 12.6 0 1 0 35 28Z","M29 27A6.6 6.6 0 1 1 21 19L19 29Z","M22 25Q30 16 32 8L38 2 39 10 46 11 40 17Q31 18 22 25"],
  flag:["M5 45 14 6 18 5 11 42Z","M21 7C31 0 36 13 46 5L39 26C29 32 24 20 16 27Z"],
  debt:["M4 21C9 10 18 8 31 9V3L45 14 31 24V17C17 16 10 17 4 21","M44 27C39 38 30 40 17 39V45L3 34 17 24V31Q35 33 44 27"],
  diary:["M7 11Q7 5 13 5H23L16 43H12Q7 43 7 38Z","M26 5H40L33 41Q24 38 19 44ZM25 16H35L36 12H26ZM24 23H32L33 20H25Z"],
  settings:["M19 3H28L30 9 35 11 41 9 46 17 41 22V26L46 31 41 39 35 37 30 39 28 45H19L17 39 12 37 7 39 2 31 7 26V22L2 17 7 9 12 11 17 9ZM24 14a10 10 0 1 0 .01 0","M18 29Q17 16 30 19Q28 29 18 29"],
  spark:["M4 26C19 21 22 18 27 2C29 16 31 18 44 21C28 25 25 29 20 46Q19 27 4 26","M34 10 40 2 42 8 48 9 41 12 38 18Z"],
  card:["M3 16Q3 7 11 7H37Q45 7 45 15Z","M3 21 45 17V33Q45 40 37 40H10Q3 40 3 33ZM9 34H22L25 30H9Z"],
  money:["M4 29C15 29 25 23 37 5C35 19 25 29 4 34Z","M5 39Q19 29 36 26L44 24C35 29 29 33 26 41Q18 38 5 39Z","M32 25Q41 16 41 8Q46 17 42 21Z"],
  budget:["M21 5A19 19 0 1 0 43 27H21Z","M26 1V22L46 17Q42 3 26 1Z","M4 39 36 31Q22 54 4 39"],
  calendar:["M4 17V13Q4 8 10 8H12V3H16V8H32V3H36V8H38Q44 8 44 14V15Z","M4 21 44 18V35L34 44H10Q4 44 4 38ZM11 26V30H16V26ZM21 25V29H26V25ZM31 24V28H36V24ZM11 34V38H16V34ZM21 33V37H26V33Z"],
  repeat:["M4 25A19 19 0 0 1 36 10L43 4V20L27 19 32 14Q16 3 4 25","M44 23A19 19 0 0 1 12 38L5 44V28L21 29 16 34Q32 45 44 23"],
  check:["M3 20Q12 21 18 27Q31 10 46 6Q32 19 18 41Z","M3 20 18 41 20 31 16 26Z"],
  plus:["M20 5H29L27 20H43V28H26L25 43H17L19 28H4V20H20Z"],
  transfer:["M4 16Q14 8 32 10L31 3 46 16 30 23 33 17Q20 21 4 16","M44 32Q34 40 16 38L17 45 2 32 18 25 15 31Q28 27 44 32"],
  income:[],expense:[],
  palette:["M4 36 10 4 24 7 16 39Q14 46 6 42Z","M20 35 26 14 41 12Z","M21 41 34 28H44V41Z"],
  widgets:["M4 8Q4 4 8 4H44V17L4 20ZM4 24 20 23V43H4Z","M24 23 44 21V39Q44 43 40 43H24Z"],
  plans:["M6 10 32 4 28 12 6 17ZM6 22 24 17 21 25 6 29ZM6 34 18 31 15 39 6 42Z","M18 43Q25 23 42 11Q35 21 35 36L29 32Z"],
  bell:["M4 36C15 27 5 9 21 7L23 3H28L29 7C46 13 32 18 44 33Z","M17 39 31 38Q25 51 17 39Z"],
  lock:["M11 20V14A13 13 0 0 1 37 14V17L31 18V14A7 7 0 0 0 17 14V19Z","M6 24 42 20V38Q42 44 36 44H12Q6 44 6 38ZM21 38H27L26 33A4 4 0 1 0 22 33Z"],
  search:["M19 3A16 16 0 1 0 19 35 16 16 0 1 0 19 3M19 9A10 10 0 1 1 19 29 10 10 0 0 1 19 9","M27 33 33 27 46 45Q39 46 27 33"],
  moon:["M32 3A21 21 0 1 0 45 30Q17 35 32 3","M31 19 36 8 38 15 45 17 36 20 34 26Z"],
  globe:["M22 3A21 21 0 0 0 4 20L13 19Q14 8 22 3M27 3Q35 10 35 17L44 16Q40 6 27 3M24 6Q18 9 17 19L31 17Q31 12 24 6","M3 24 13 23Q14 37 21 45A21 21 0 0 1 3 24M17 23 31 21Q30 37 24 42Q18 36 17 23M35 21 45 20Q45 37 28 45Q35 34 35 21"]
} as const;
export type FacetName=keyof typeof faces;
const colors={
  red:["#960221","#fb0922","#ff5060","#ffd0b5"],
  ice:["#384187","#8a9eff","#b3d4ff","#f0f9ff"],
  mint:["#006e71","#00cdaf","#64efcc","#d0fff3"],
  amber:["#98361b","#f58b3a","#ffc979","#ffefd2"],
  silver:["#535e73","#929fb7","#c3cddc","#eef6ff"]
};
export type FacetTone=keyof typeof colors;

function Glint({id,tone}:{id:string;tone:FacetTone}) {
  const [deep,base,edge,tip]=colors[tone];
  return <defs>
    <linearGradient id={id} x1=".2" y1="1" x2=".82" y2=".04">
      <stop stopColor={deep}/><stop offset=".24" stopColor={base}/><stop offset=".48" stopColor={edge}/>
      <stop offset=".62" stopColor={tip}/><stop offset=".78" stopColor={base}/><stop offset="1" stopColor={deep}/>
    </linearGradient>
    <linearGradient id={id+"r"} x1="0" x2=".98" y1=".82" y2=".14">
      <stop stopColor={tip}/><stop offset=".24" stopColor={edge}/><stop offset=".58" stopColor={base}/>
      <stop offset=".93" stopColor={deep}/><stop offset="1" stopColor={edge}/>
    </linearGradient>
  </defs>;
}

export function Facet({name,size=32,tone="red",className}:{name:FacetName;size?:number;tone?:FacetTone;className?:string}) {
  const id="af"+useId().replace(/:/g,"");
  return <svg className={("ard-facet "+(className??"")).trim()} data-facet={name} data-tone={tone} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" fillRule="evenodd">
    <Glint id={id} tone={tone}/>
    {name==="expense"||name==="income"
      ? <path fill={"url(#"+id+")"} d={MARK.d} transform={(name==="expense"?"rotate(180 24 24) ":"")+"translate(7.43 2) scale(.44)"}/>
      : faces[name].map((d,i)=><path key={i} d={d} fill={"url(#"+id+(i%2?"r":"")+")"}/>)}
  </svg>;
}

/** Each instance is a complete, local calendar day. No Date conversion or UTC shift. */
export function DateMark({date,size=44,tone="red",className}:{date:string;size?:number;tone?:FacetTone;className?:string}) {
  const id="day"+useId().replace(/:/g,"");
  const month=MONTHS_SHORT_NOM[Number(date.slice(5,7))-1]?.replace(/\.$/,"").toLocaleUpperCase() ?? "";
  const day=Number(date.slice(8,10));
  if(!month || !day || day>31) return <Facet name="calendar" size={size} tone={tone} className={className}/>;
  return <svg className={("ard-date "+(className??"")).trim()} data-date={date.slice(0,10)} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <Glint id={id} tone={tone}/>
    <path d="M4 14Q4 8 10 7L40 2Q44 2 44 7V35L34 45H10Q4 45 4 39Z" fill="#141820"/>
    <path d="M4 20V13Q4 7 10 6L44 1Q42 7 36 8L12 12Q6 13 4 20Z" fill={"url(#"+id+")"}/>
    <path d="M44 6V32Q44 36 41 39L36 43Q33 46 28 46H10Q3 46 3 39V21L5 18V38Q5 44 11 44H28Q33 44 33 39V35L38 34Q42 33 42 30V9Z" fill={"url(#"+id+"r)"}/>
    <g fontFamily="'Kapital Manrope',system-ui,sans-serif" textAnchor="middle">
      <text x="23.5" y="30" fill="#fff" fontSize="21" fontWeight="680" letterSpacing="-.7">{day}</text>
      <text x="22.5" y="40" fill="#ffb5b7" fontSize={month.length>3?8:9} fontWeight="700" letterSpacing=".35">{month.slice(0,4)}</text>
    </g>
  </svg>;
}
