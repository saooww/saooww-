import { tr } from "../../i18n/i18n";
import { formatNumber } from "../../lib/money";
import type { Report } from "./statement";

const width=1240, height=1754;
const encoder=new TextEncoder();
// A4 pages rasterized with the device's fonts so Cyrillic and custom category
// names remain legible on a reader without the same fonts or network access.
export function pdfDocument(pages:Uint8Array[]) {
  const parts:Uint8Array[]=[], offsets=[0];
  let length=0;
  function push(block:string|Uint8Array) {
    const bytes=typeof block==="string" ? encoder.encode(block) : block;
    length+=bytes.length;
    parts.push(bytes);
  }
  function object(id:number,body:string,stream?:Uint8Array) {
    offsets.push(length);
    push(id+" 0 obj\n<< "+body+(stream?" /Length "+stream.length:"")+" >>\n");
    if(stream) {push("stream\n");push(stream);push("\nendstream\n");}
    push("endobj\n");
  }
  push("%PDF-1.4\n%âãÏÓ\n");
  object(1,"/Type /Catalog /Pages 2 0 R");
  object(2,"/Type /Pages /Count "+pages.length+" /Kids ["+pages.map((_,i)=>(i*3+3)+" 0 R").join(" ")+"]");
  for (const [i,page] of pages.entries()) {
    const n=i*3+3;
    object(n,"/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Summary "+(n+1)+" 0 R >> >> /Contents "+(n+2)+" 0 R");
    object(n+1,"/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Width "+width+" /Height "+height,page);
    object(n+2,"",encoder.encode("q\n595 0 0 842 0 0 cm\n/Summary Do\nQ"));
  }
  const start=length;
  push("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for(const offset of offsets.slice(1)) push(String(offset).padStart(10,"0")+" 00000 n \n");
  push("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}

const money=(n:number)=>formatNumber(n,{kopecks:"always"});
const ink="#162337", muted="#495b74", green="#097055", red="#cb393f";
export function pdfBlob(report:Report) {
  const canvas=document.createElement("canvas");
  canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext("2d",{alpha:false});
  if (!ctx) throw Error("Canvas unavailable");
  const pages:Uint8Array[]=[];
  const rows=(["expense","income"] as const).flatMap(kind=>report[kind].map(row=>({...row,kind})));
  const count=1+Math.ceil(Math.max(0,rows.length-11)/21);
  const write=(text:string,x:number,y:number,size:number,color=ink,bold=false,max=1080,right=false)=>{
    ctx.fillStyle=color;
    ctx.font=(bold?"bold ":"")+size+"px -apple-system, system-ui, sans-serif";
    ctx.textAlign=right ? "right" : "left";
    ctx.fillText(text.replace(/[\x00-\x1f]/g," "),x,y,max);
  };
  const rect=(x:number,y:number,w:number,h:number,color:string)=>{
    ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
  };
  for(let page=0;page<count;page++){
    const first=!page;
    rect(0,0,width,height,"#fff");
    rect(0,0,width,first?418:168,ink);
    rect(80,57,9,38,"#ff132d");
    write("ARDESSA",110,92,42,"white",true);
    write(report.label+"   /   "+report.currency,1160,90,30,"white",false,735,true);
    if(first){
      write(tr("Доходы минус расходы"),80,178,30,"#cfdbed");
      write(money(report.current.net),80,274,84,"#fff",true);
      write(tr("Доходы")+"   "+money(report.current.income),80,361,34,"#81f1c8",true,505);
      write(tr("Расходы")+"   "+money(report.current.expense),635,361,34,"#ffa49e",true,520);
      write(tr("Динамика"),80,486,36,ink,true);
      write(tr("Доходы"),837,483,26,green,true,244,true);
      write(tr("Расходы"),1160,483,26,red,true,270,true);
      const n=report.series.length, pitch=1080/n, w=Math.min(34,pitch*.36);
      const max=Math.max(1,...report.series.flatMap(s=>[s.income,s.expense]));
      rect(80,673,1080,2,"#ced8e7");
      report.series.forEach((s,i)=>{
        const x=80+(i+0.5)*pitch;
        for(const [key,color,margin] of [["income",green,-w-1],["expense",red,1]] as const) {
          const h=s[key] ? Math.max(2,155*s[key]/max) : 0;
          rect(x+margin,673-h,w,h,color);
        }
        if(i%Math.ceil(n/10)===0) write(s.label,x-w,709,23,muted,false,86);
      });
    }
    const header=first?788:225;
    write(tr("Категория"),80,header,27,muted,true,450);
    write(tr("За период"),816,header,26,muted,true,298,true);
    write(report.previous?report.compared:"—",1160,header,25,muted,true,324,true);
    const start=first?0:11+(page-1)*21;
    rows.slice(start,start+(first?11:21)).forEach((row,i)=>{
      const y=header+65+i*63;
      if(!(i%2)) rect(62,y-43,1116,62,"#f0f4f9");
      const income=row.kind==="income";
      write(income?"+":"−",80,y,30,income?green:red,true);
      write(row.name,126,y,28,ink,false,378);
      write(money(row.amount),816,y,28,ink,true,296,true);
      write(row.previous===null?"—":money(row.previous),1160,y,28,muted,false,312,true);
    });
    rect(80,1610,1080,2,"#ced8e7");
    write(report.previous ? tr("Все счета")+" · "+tr("По вашим курсам") : tr("Недостаточно данных для сравнения"),80,1669,26,muted,false,905);
    write((page+1)+" / "+count,1160,1669,26,ink,true,130,true);
    const jpg=canvas.toDataURL("image/jpeg",.92);
    if (!jpg.startsWith("data:image/jpeg;base64,")) throw Error("JPEG encoding failed");
    pages.push(Uint8Array.from(atob(jpg.slice(jpg.indexOf(",")+1)),v=>v.charCodeAt(0)));
  }
  canvas.width=canvas.height=0;
  return pdfDocument(pages);
}
