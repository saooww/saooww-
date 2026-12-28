import { tr } from "../../i18n/i18n";
import { SlidersHorizontal, ShieldCheck, Database, Moon, WalletCards } from "../../ui/glyphs";
import { nav } from "../../store/ui";

export function profileShortcuts() {
  return [
    {key:"home", title:tr("Главный экран"), icon:SlidersHorizontal, go:()=>nav.sheet("homeLayout")},
    {key:"lock", title:tr("Защита"), icon:ShieldCheck, go:()=>nav.push("settings",{section:"lock"})},
    {key:"data", title:tr("Копии"), icon:Database, go:()=>nav.push("data")},
    {key:"sleep", title:tr("Режим сна"), icon:Moon, go:()=>nav.push("sleep")},
    {key:"wallets", title:tr("Мои счета"), icon:WalletCards, go:()=>nav.tab("wallets")}
  ] as const;
}
