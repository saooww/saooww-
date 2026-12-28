import { useState, useEffect, type CSSProperties } from "react";
import { materialFor, type CardMaterial, type CardLook } from "../store/catalog";
import { photoUrl } from "../store/photos";
import { tr } from "../i18n/i18n";
import { Palette } from "./glyphs";
import { nav } from "../store/ui";
import "../styles/card-studio.css";

/** Keep Object URLs out of persisted data. Ignore late responses on a fast swipe. */
export function useFace(m?: CardMaterial) {
  const id = m?.design?.photo;
  const [file, setFile] = useState<{id:string; url:string|null}>();
  useEffect(() => {
    if (!id || !/^p-[\w-]+$/.test(id)) return;
    let active = true;
    void photoUrl(id).then(url => { if (active) setFile({id,url}); });
    return () => { active = false; };
  },[id]);
  const url = file && file.id === id ? file.url : undefined;
  const art = m?.design?.art || id;
  return { missing: !!id && url === null, style: {
    "--art-photo": url ? 'url("' + url + '")' : undefined,
    "--edge": m?.accent,
    "--foil": m?.light ? "#fff6" : "#fcfaff28",
    color: m?.ink,
    background: m?.id === "ardessa" && !art && !m.design ? "linear-gradient(90deg, #03090ec2, transparent), var(--art-metal) center / cover" : m?.background,
    textShadow: art && !m?.light ? "0 1px 5px #000b, 0 0 16px #0007" : "none"
  } as CSSProperties };
}

export function CardThumb({ look }: {look: CardLook}) {
  const material = materialFor(look);
  const {style} = useFace(material);
  return <span aria-hidden="true" className="card-thumb" style={style}><i/></span>;
}

export function EditFace({id, onEdit}:{id?:string; onEdit?:()=>void}) {
  return <button type="button" className="face-edit" onClick={onEdit ?? (()=>nav.sheet("cardStudio",{id}))}>
    <Palette size={17} />{tr("Дизайн карты")}
  </button>;
}
