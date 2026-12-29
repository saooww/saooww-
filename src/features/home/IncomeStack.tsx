import { useId } from "react";

/** One continuous column. The plan is the mint section, the excess rises
 * above it in champagne. The clip, not rounding the number of layers,
 * determines the fill height. */
export function IncomeStack({ expected, covered, surplus }: {
  expected: number; covered: number; surplus: number;
}) {
  const id = "income" + useId().replace(/:/g, "");
  const total = expected + surplus;
  const depth = 78;
  const target = 96 - expected / total * depth;
  const actual = 96 - covered / total * depth;
  const material = (name:string, colors:string[]) =>
    <linearGradient id={id+name} x2="1" y2=".1">
      {colors.map((c,i) => <stop key={i} offset={i/(colors.length-1)} stopColor={c}/>)}
    </linearGradient>;
  const layer = (i:number) => <g key={i} transform={`translate(0 ${96-i*6})`}>
    <path d="M7 0 V-5 Q7 -7 11 -7 H89 Q93 -7 93 -5 V0 C91 10 10 10 7 0" stroke="#030d17" strokeWidth=".85"/>
    <ellipse cx="50" cy="-5" rx="43" ry="7.5" stroke="#d7fafd" strokeOpacity=".47" strokeWidth=".8" />
    <ellipse cx="50" cy="-5" rx="36" ry="5.6" fill="#081727" fillOpacity=".37" stroke="#fff" strokeWidth=".5" strokeOpacity=".53" />
  </g>;
  return <svg className="income-stack" viewBox="0 0 100 110" aria-hidden="true">
    <defs>
      {material("mint",["#308c82","#93efd8","#206b61","#74e1c3","#163638","#328577","#bcffed"])}
      {material("gold",["#ad7230","#fff7d4","#805222","#e2ad62","#805933","#f5d69c","#fffade"])}
      {material("base",["#233342","#4e6073","#0b1626","#233345","#132031","#42516a","#445975"])}
      <g id={id+"layers"}>{Array.from({length:13},(_,i) => layer(i))}</g>
      <clipPath id={id+"fill"}><rect x="0" y={actual} width="100" height={Math.max(0,96-actual)+7.5}/></clipPath>
      <clipPath id={id+"excess"}><rect width="100" height={target}/></clipPath>
    </defs>
    <use href={"#"+id+"layers"} fill={"url(#"+id+"base)"} opacity=".46"/>
    {covered > 0 && covered < expected && <use href={"#"+id+"layers"} fill={"url(#"+id+"mint)"} clipPath={"url(#"+id+"fill)"} />}
    {covered === expected && <use href={"#"+id+"layers"} fill={"url(#"+id+"mint)"}/>}
    {surplus > 0 && <use href={`#${id}layers`} fill={`url(#${id}gold)`} clipPath={`url(#${id}excess)`} />}
  </svg>;
}
