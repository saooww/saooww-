import { Facet, type FacetName, type FacetTone } from "../../ui/Facet";
import type { LucideIcon } from "../../ui/glyphs";

// One identity for the same destination in the toolbar, full list and search.
const symbols: Record<string,[FacetName,FacetTone]> = {
  palette:["palette","red"], widgets:["widgets","ice"], home:["home","red"],
  lock:["lock","red"], backup:["repeat","ice"], data:["repeat","ice"],
  sleep:["moon","ice"], wallets:["wallet","mint"], wallet:["wallet","mint"],
  categories:["calendar","red"], language:["globe","silver"],
  debt:["debt","red"], analytics:["budget","ice"], recurring:["repeat","red"],
  forecast:["plans","mint"], categoryList:["widgets","silver"]
};

export function ShortcutMark({ name, icon: Icon, size=32 }: {name:string; icon?:LucideIcon; size?:number}) {
  const shape=symbols[name];
  if (!shape && Icon) return <Icon size={size-6}/>;
  return <Facet name={shape?.[0] ?? "settings"} tone={shape?.[1] ?? "silver"} size={size}/>;
}
