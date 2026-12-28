import { tr } from "../../i18n/i18n";
import type { Report } from "./statement";

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const base = "http://schemas.openxmlformats.org/";
const main = base + "spreadsheetml/2006/main";
const rel = base + "officeDocument/2006/relationships";
const content = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
const encoded = new TextEncoder();
const strings = (s:string) => s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, "")
  .replace(/_x([0-9a-f]{4})_/gi, "_x005F_x$1_").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

// Seven small UTF-8 OOXML parts, stored uncompressed in a standard ZIP container.
function pack(parts:Record<string,string>) {
  const local:Uint8Array[] = [], directory:Uint8Array[] = [];
  let offset = 0, size = 0;
  for (const [file,body] of Object.entries(parts)) {
    const name=encoded.encode(file), payload=encoded.encode(xml+body);
    let crc = -1;
    for (const byte of payload) {
      crc ^= byte;
      for (let i=0;i<8;i++) crc = (crc>>>1) ^ ((crc&1) ? 0xedb88320 : 0);
    }
    const header = new Uint8Array(30), view=new DataView(header.buffer);
    view.setUint32(0,0x04034b50,true);
    view.setUint16(4,20,true);
    view.setUint16(12,33,true); // 1980-01-01
    view.setUint32(14,~crc,true);
    view.setUint32(18,payload.length,true);
    view.setUint32(22,payload.length,true);
    view.setUint16(26,name.length,true);
    const central=new Uint8Array(46), index=new DataView(central.buffer);
    index.setUint32(0,0x02014b50,true);
    index.setUint16(4,20,true);
    central.set(header.subarray(4),6);
    index.setUint32(42,offset,true);
    local.push(header,name,payload);
    directory.push(central,name);
    offset+=header.length+name.length+payload.length;
    size+=central.length+name.length;
  }
  const end = new Uint8Array(22), view=new DataView(end.buffer);
  view.setUint32(0,0x06054b50,true);
  view.setUint16(8,directory.length/2,true);
  view.setUint16(10,directory.length/2,true);
  view.setUint32(12,size,true);
  view.setUint32(16,offset,true);
  const bytes=new Uint8Array(size+offset+end.length);
  let p=0;
  for(const block of [...local,...directory,end]) {bytes.set(block,p);p+=block.length;}
  return bytes;
}

const styles = '<styleSheet xmlns="'+main+'">'+
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'+
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF13233C"/><bgColor indexed="64"/></patternFill></fill></fills>'+
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="4">'+[0,1,2,3].map(i=>'<xf xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" numFmtId="'+((i&1)?4:0)+'" fontId="'+(i>>1)+'" fillId="'+(i>=2?2:0)+'" borderId="0"/>').join("")+
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

type Cell = string | {amount:number; formula?:string} | null;
const number = (amount:number|null,formula?:string) => amount===null ? null : {amount,formula};
function sheet() {
  const body:string[]=[];
  const next=()=>body.length+1;
  function row(cells:Cell[],header=false) {
    const i=next(), style=header ? 2 : 0;
    body.push('<row r="'+i+'" ht="'+(header?26:21)+'" customHeight="1">'+cells.map((v,j)=>{
      const address=String.fromCharCode(65+j)+i;
      if (v===null) return "";
      // User category names always remain strings, including =, @, +, - prefixes.
      if (typeof v==="string") return '<c r="'+address+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+strings(v)+'</t></is></c>';
      return '<c r="'+address+'" s="'+(style+1)+'">'+(v.formula ? '<f>ROUND('+v.formula+',2)</f>' : "")+'<v>'+(v.amount/100).toFixed(2)+'</v></c>';
    }).join("")+'</row>');
  }
  return {row,next,finish:()=>'<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<cols><col min="1" max="1" width="44" customWidth="1"/><col min="2" max="4" width="30" customWidth="1"/></cols><sheetData>'+body.join("")+'</sheetData></worksheet>'};
}

export function workbook(report:Report) {
  const summary=sheet(), detail=sheet();
  const labels={income:tr("Доходы"),expense:tr("Расходы")};
  const delta=tr("Разница");
  summary.row(["ARDESSA",report.currency,report.label,""],true);
  summary.row([tr("Категория"),tr("За период"),report.previous ? report.compared : "—",delta],true);
  const totals:number[]=[];
  for(const kind of ["income","expense"] as const) {
    const start=summary.next();
    for(const entry of report[kind]){
      const i=summary.next();
      summary.row([entry.name,number(entry.amount),number(entry.previous),
        number(entry.previous===null ? null : entry.amount-entry.previous,"B"+i+"-C"+i)]);
    }
    const total=summary.next();
    totals.push(total);
    const sum=(c:string)=>total===start ? undefined : "SUM("+c+start+":"+c+(total-1)+")";
    summary.row([labels[kind],number(report.current[kind],sum("B")),number(report.previous?.[kind]??null,sum("C")),
      number(report.previous?report.current[kind]-report.previous[kind]:null,"B"+total+"-C"+total)],true);
  }
  const net=summary.next();
  summary.row([tr("Доходы минус расходы"),number(report.current.net,"B"+totals[0]+"-B"+totals[1]),
    number(report.previous?.net??null,"C"+totals[0]+"-C"+totals[1]),
    number(report.previous?report.current.net-report.previous.net:null,"B"+net+"-C"+net)],true);
  if (!report.previous) summary.row([tr("Недостаточно данных для сравнения")]);
  detail.row(["ARDESSA",report.currency,report.label,""],true);
  detail.row([tr("Период"),labels.income,labels.expense,delta],true);
  for(const bucket of report.series) {
    const i=detail.next();
    detail.row([bucket.tip,number(bucket.income),number(bucket.expense),number(bucket.income-bucket.expense,"B"+i+"-C"+i)]);
  }
  const last=detail.next()-1;
  detail.row([tr("Всего"),number(report.current.income,"SUM(B3:B"+last+")"),number(report.current.expense,"SUM(C3:C"+last+")"),number(report.current.net,"SUM(D3:D"+last+")")],true);
  const rels=(list:string[][])=>'<Relationships xmlns="'+base+'package/2006/relationships">'+
    list.map(([type,target],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join("")+'</Relationships>';
  // Use the same short, translated headings as the report screen.
  const sheetName=(title:string)=>strings(title.replace(/[:\\/?*\[\]]/g," ").trim().slice(0,31)).replace(/"/g,"&quot;");
  return pack({
    "[Content_Types].xml":'<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
      [["workbook","sheet.main"],["styles","styles"],["worksheets/sheet1","worksheet"],["worksheets/sheet2","worksheet"]].map(([path,type])=>'<Override PartName="/xl/'+path+'.xml" ContentType="'+content+type+'+xml"/>').join("")+'</Types>',
    "_rels/.rels":rels([["officeDocument","xl/workbook.xml"]]),
    "xl/workbook.xml":'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="'+sheetName(tr("Категории"))+'" sheetId="1" r:id="rId1"/><sheet name="'+sheetName(tr("Динамика"))+'" sheetId="2" r:id="rId2"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
    "xl/_rels/workbook.xml.rels":rels([["worksheet","worksheets/sheet1.xml"],["worksheet","worksheets/sheet2.xml"],["styles","styles.xml"]]),
    "xl/styles.xml":styles,
    "xl/worksheets/sheet1.xml":summary.finish(),
    "xl/worksheets/sheet2.xml":detail.finish()
  });
}

export const xlsxBlob=(report:Report)=>new Blob([workbook(report)], {type:content+"sheet"});
