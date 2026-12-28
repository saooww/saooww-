import { useRef, useState, type ReactNode } from "react";
import { useReducedMotion, motion } from "framer-motion";
import { tr } from "../../i18n/i18n";
import { haptic } from "../../lib/haptics";
import { ARTWORK, CARD_MATERIALS, materialFor, walletKindInfo, type CardLook } from "../../store/catalog";
import { useBalances } from "../../store/hooks";
import { photosSupported, savePhoto } from "../../store/photos";
import { useData } from "../../store/store";
import type { CardDesign, Wallet } from "../../store/types";
import { nav } from "../../store/ui";
import { Camera, Check, RotateCcw, Sparkles } from "../../ui/glyphs";
import { iconByName } from "../../ui/icons";
import { Segmented } from "../../ui/primitives";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { WalletCard } from "../../ui/WalletCard";
import { useFace } from "../../ui/cardFace";

interface StudioProps {
  id?:string;
  draft?:CardLook & Pick<Wallet,"name"|"kind"|"currency"|"ident"> & {amount:number};
  onApply?:(look:CardLook)=>void;
}

function Shade({value, label, onChange}:{value?:string; label:string; onChange:(v:string)=>void}) {
  return <label className="shade-control">
    <i style={{background:value ?? "conic-gradient(#ff5757,#ffe567,#5ace86,#6dccf2,#9e7ae4,#ff579a,#ff5757)"}} />
    {label}
    <input type="color" aria-label={label} value={value ?? "#385d9c"} onChange={e=>onChange(e.currentTarget.value)}/>
  </label>;
}

function Option({label, children}:{label:string; children:ReactNode}) {
  return <section className="space-y-2"><h3 className="text-subhead font-semibold">{label}</h3>{children}</section>;
}

// Re-encode raster uploads, so the cover carries neither GPS metadata nor an external URL.
async function localCover(file:File) {
  if (file.size > 18*1024*1024 || !/^image\/(png|jpeg|webp)$/i.test(file.type)) throw new Error();
  const img = await createImageBitmap(file);
  const c = document.createElement("canvas");
  try {
    const scale = Math.min(1,1600/Math.max(img.width,img.height));
    c.width = Math.max(1,Math.round(img.width*scale));
    c.height = Math.max(1,Math.round(img.height*scale));
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error();
    ctx.drawImage(img,0,0,c.width,c.height);
  } finally { img.close(); }
  const blob = await new Promise<Blob>((ok,no)=>c.toBlob(b=>b ? ok(b) : no(), "image/jpeg",.88));
  return savePhoto(blob);
}

export function CardStudio({id, draft, onApply}:StudioProps) {
  const { close } = useSheet();
  const wallet = useData(s=>s.wallets.find(w=>w.id===id));
  const {hideAmounts, animations, baseCurrency} = useData(s=>s.settings);
  const balances = useBalances();
  const reduced = useReducedMotion();
  const source = draft ?? wallet;
  const [initial] = useState<CardLook>(()=>({
    style:source?.style ?? "obsidian",customColor:source?.customColor,pattern:source?.pattern,design:source?.design
  }));
  const [look,setLook] = useState(initial);
  const [tab,setTab] = useState<"art"|"tone"|"details">("art");
  const [busy,setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const material = materialFor(look);
  const {missing} = useFace(material);
  if (!source) return <Sheet title={tr("Дизайн карты")}><button className="p-5" onClick={close}>{tr("Закрыть")}</button></Sheet>;
  const style = look.design ?? {};
  const update = (patch:Partial<CardDesign>)=>setLook({...look, design:{...style,...patch}});
  const art = (item:typeof ARTWORK[number])=>{
    haptic();
    setLook({...look, pattern:"none", customColor:undefined,design:{...style,art:item.id,photo:undefined,crop:undefined}});
  };
  const solid = (base:CardLook)=>{
    setLook({...base,pattern:style.art || style.photo ? "sail" : look.pattern,design:{...style,art:undefined,photo:undefined,crop:undefined}});
  };
  const apply = ()=>{
    if (busy) return;
    if (onApply) onApply(look);
    else if (wallet) {
      useData.getState().updateWallet(wallet.id,look);
      nav.toast(tr("Дизайн карты сохранён"), {action:{label:tr("Отменить"),run:()=>{
        const st=useData.getState();
        if (st.wallets.find(w=>w.id===wallet.id)?.design === look.design) st.updateWallet(wallet.id,initial);
      }}});
    }
    haptic("success");
    close();
  };
  const pick = async(file?:File)=>{
    if (!file || busy) return;
    setBusy(true);
    try {
      const photo = await localCover(file);
      setLook({...look, pattern:"none", customColor:undefined, design:{...style, art:undefined,photo,crop:50}});
    } catch { nav.toast(tr("Выберите JPG, PNG или WebP до 18 МБ"),{tone:"warning"}); }
    finally { setBusy(false); }
  };
  const kind=walletKindInfo(source.kind);
  return <Sheet tall title={tr("Дизайн карты")} contentClassName="card-studio"
    left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>}
    right={<SheetAction strong disabled={busy} onClick={apply}>{tr("Готово")}</SheetAction>}>
    <div className="studio-top">
      <div className="studio-stage" style={{background:"radial-gradient(closest-side,"+material.glow+",transparent 100%)"}}>
        <motion.div key={style.art ?? style.photo ?? look.style} initial={animations&&!reduced ? {scale:.96,rotateX:9,opacity:.65}:false}
          animate={{scale:1,rotateX:0,opacity:1}} transition={{duration:.26}}>
          <WalletCard title={source.name || tr("Название")} icon={iconByName(kind.icon)} subtitle={kind.label} ident={source.ident}
            amount={draft?.amount ?? balances[id!] ?? 0} currency={source.currency} material={material}
            hidden={hideAmounts} badge={source.currency===baseCurrency ? undefined : source.currency}/>
        </motion.div>
      </div>
      <div className="studio-strip">
        <button type="button" disabled={busy} aria-label={tr("Вернуть исходный дизайн")} onClick={()=>setLook(initial)}><RotateCcw size={17}/></button>
        <span aria-live="polite">{missing ? tr("Фото недоступно") : material.name}</span>
        <button type="button" disabled={busy} aria-label={tr("Случайная обложка")} onClick={()=>{
          const pool=ARTWORK.filter(x=>x.id!==style.art);art(pool[Math.floor(Math.random()*pool.length)]);
        }}><Sparkles size={18}/></button>
      </div>
      <Segmented value={tab} onChange={setTab} options={[
        {value:"art",label:tr("Обложки")},{value:"tone",label:tr("Цвет")},{value:"details",label:tr("Детали")}
      ]}/>
    </div>
    <div className="studio-controls" aria-busy={busy}>
      {tab==="art" && <>
        {photosSupported() && <div>
          <button type="button" className="photo-pick" disabled={busy} onClick={()=>input.current?.click()}><Camera size={19}/>{busy?tr("Загрузка…"):tr("Выбрать своё фото")}</button>
          <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{void pick(e.target.files?.[0]);e.target.value="";}}/>
          {style.photo && <label className="mt-2 flex items-center gap-3 text-footnote">{tr("Положение фото")}
            <input className="h-11 min-w-0 flex-1" type="range" min="0" max="100" value={style.crop ?? 50} onChange={e=>update({crop:e.target.valueAsNumber})}/></label>}
        </div>}
        <div className="studio-grid">{ARTWORK.map(item=>{
          const checked = item.id === style.art;
          return <button key={item.id} type="button" aria-pressed={checked} disabled={busy} onClick={()=>art(item)}>
            <span style={{background:item.pos+" no-repeat"}}>{checked && <i><Check size={14} strokeWidth={3}/></i>}</span>
            {item.name}
          </button>;
        })}</div>
      </>}
      {tab==="tone" && <>
        <Option label={tr("Цвет вместо обложки")}>
          <div className="studio-grid studio-tones">{CARD_MATERIALS.map(m=>{
            const checked = !style.art && !style.photo && look.style===m.id && !look.customColor;
            return <button key={m.id} type="button" onClick={()=>solid({style:m.id})} aria-pressed={checked}>
              <span style={{background:m.background}}>{checked && <i><Check size={14}/></i>}</span>{m.name}
            </button>;
          })}</div>
          <Shade label={tr("Свой цвет")} value={look.customColor} onChange={customColor=>solid({style:"graphite",customColor})}/>
        </Option>
        <Option label={tr("Подсветка карты")}>
          <Shade label={tr("Цвет акцента")} value={material.accent} onChange={accent=>update({accent})}/>
          <button type="button" className="min-h-11 text-footnote text-ink-2" onClick={()=>update({accent:undefined})}>{tr("Подобрать по обложке")}</button>
        </Option>
      </>}
      {tab==="details" && <>
        <Option label={tr("Композиция")}><Segmented value={style.layout ?? "standard"} onChange={layout=>update({layout})}
          options={[{value:"standard",label:tr("Баланс")},{value:"classic",label:tr("Название")},{value:"minimal",label:tr("Минимализм")}]}/></Option>
        <Option label={tr("Покрытие")}><Segmented value={style.finish ?? "silk"} onChange={finish=>update({finish})}
          options={[{value:"silk",label:tr("Сатин")},{value:"foil",label:tr("Фольга")},{value:"matte",label:tr("Матовое")}]}/></Option>
        <Option label={tr("Узор")}><Segmented value={material.pattern ?? "sail"} onChange={pattern=>setLook({...look,pattern,design:style})}
          options={[{value:"sail",label:tr("Парус")},{value:"waves",label:tr("Волны")},{value:"dots",label:tr("Точки")},{value:"none",label:tr("Нет")}]}/></Option>
      </>}
    </div>
  </Sheet>;
}
