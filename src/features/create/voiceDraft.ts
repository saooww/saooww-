import { parseTask } from "../../lib/quickParse";
import { parseSmart, type SmartContext } from "../../lib/smart";
import { addDays, addMonths, capitalize, formatDate } from "../../lib/dates";
import { parseBalance, CURRENCIES } from "../../lib/money";
import { tr } from "../../i18n/i18n";
import type { Wallet } from "../../store/types";

export type VoiceContext = SmartContext & { wallets: Wallet[]; walletId?: string };
type Draft = {
  sheet:"composer"|"goalMoney"|"plan"|"debt"|"quickAdd";
  props: Record<string,unknown>;
  label:string; title:string; date?:string; amount?:number; wallet?: Wallet;
};
export type VoiceDraft = Draft | {error:string};

const units: Record<string,number> = {
  ноль:0, один:1, одна:1, одну:1, два:2, две:2, три:3, четыре:4, пять:5, шесть:6, семь:7, восемь:8, девять:9,
  десять:10, одиннадцать:11, двенадцать:12, тринадцать:13, четырнадцать:14, пятнадцать:15, шестнадцать:16,
  семнадцать:17, восемнадцать:18, девятнадцать:19, двадцать:20, тридцать:30, сорок:40, пятьдесят:50,
  шестьдесят:60, семьдесят:70, восемьдесят:80, девяносто:90, сто:100, двести:200, триста:300,
  четыреста:400, пятьсот:500, шестьсот:600, семьсот:700, восемьсот:800, девятьсот:900
};
const scale = /^(тысяч[аиу]?|тыс\.?|миллион(?:а|ов)?|млн\.?)$/iu;
const tidy = (s:string) => s.replace(/\s+/g," ").replace(/^[,.:!? ]+|[,.:!? ]+$/g,"").trim();

// Handle both recognizer outputs, e.g. «сто двадцать тысяч» and «120 тысяч».
// Keep independent number groups apart. Multiple values require a correction.
function digits(text:string) {
  const tokens = text.split(" ");
  const out:string[] = [];
  for (let i=0;i<tokens.length;) {
    let n=0, previous=1000;
    const start=i;
    while (i<tokens.length) {
      const first= tokens[i].toLowerCase();
      const v=units[first];
      if (typeof v!=="number" || v>=previous) break;
      previous = v>=100 ? 100 : v>=20 ? 10 : 0;
      n+=v;
      i++;
    }
    if(i>start) out.push(String(n));
    else out.push(tokens[i++]);
  }
  return out.join(" ");
}

const debt = /(?:^|\s)(должен|должна|должны|одолжил[аи]?|дал[аи]? в долг|взял[аи]? в долг|занял[аи]?)(?=\s|$)/iu;
const saved = /(?:^|\s)(отлож|накоп|копил|в цель|на цель|пополн|save\b)/iu;
const planned = /(?:^|\s)(?:ожида\p{L}*|жду|запланир\p{L}*|прид[её]т|поступит)(?=\s|$)/iu;
const reminder = /(?:^|\s)(?:напомни(?:ть)?(?: мне)?|добавь дело|создай задачу|запиши дело|remind me)(?=\s|$)/iu;
const moneyWords = /зарплат|аванс|фриланс|доход|потрат|заплатил|получил|расход|рубл|[₽$€]/iu;

function ordinalDay(n:number,today:string) {
  for (let i=0;i<3;i++) {
    const next=addMonths(today,i,n);
    if (Number(next.slice(-2))===n && next>=today) return next;
  }
}

// Only build props for an existing editor. The voice UI never posts an entry.
export function voiceDraft(input:string, ctx: VoiceContext):VoiceDraft {
  let text=tidy(input.replace(/,(?!\d)/g," ").replace(/(\d)([.])(\d{1,2})(?![\d.])/g,"$1,$3"));
  const invalid = {error:tr("Укажите одну сумму и проверьте дату.")};
  const day=text.match(/(?:^|\s)(?:на |до |к )?(\d{1,2})(?:\s+числ[оа]|-?(?:го|е))(?=\s|$)/iu);
  const preset=day && ordinalDay(Number(day[1]),ctx.today);
  if(day && !preset) return invalid;
  if(day) text=tidy(text.replace(day[0]," "));
  const isTask=reminder.test(text);
  text=tidy(text.replace(reminder," ").replace(/^(?:добавь|запиши|создай)\s+/iu,""));
  const parsedTask=parseTask(text,ctx.today,{projects:ctx.projects,defaultDue:preset || undefined});
  const due=preset || parsedTask.due;
  const task = ():VoiceDraft => parsedTask.title ? {
    sheet:"quickAdd",props:{initialText:text, due:preset || undefined},label:tr("Дело"),
    title:parsedTask.title,date:[due && formatDate(due,{year:"auto"}),parsedTask.time].filter(Boolean).join(" ")
  } : {error:tr("Введите название дела")};
  if (isTask) return task();
  let title=digits(parsedTask.title);
  const date=due ?? (/позавчера/iu.test(title)?addDays(ctx.today,-2):/вчера/iu.test(title)?addDays(ctx.today,-1):undefined);
  title=tidy(title.replace(/(?:поза)?вчера/iu,""));
  const numbers = [...title.matchAll(/(?<![\d.,\p{L}])([−-]?\d{1,3}(?: \d{3})+|[−-]?\d+)([.,]\d{1,2})?(?![\d.,])/gu)];
  if (!numbers.length && !/\d/.test(title) && !moneyWords.test(title) && !debt.test(title) && !saved.test(title) && !planned.test(title)) return task();
  if (numbers.length!==1 || (preset && parsedTask.tokens.some(t=>t.kind==="date"))) return invalid;
  const raw=numbers[0];
  const rest=title.slice(raw.index!+raw[0].length).trimStart();
  const mult=rest.split(" ")[0];
  const factor=!scale.test(mult)?1:/^м/iu.test(mult)?1_000_000:1000;
  let amount=(parseBalance(raw[0]) ?? 0)*factor;
  title=tidy(title.slice(0,raw.index)+" "+(factor===1?rest:rest.slice(mult.length)));
  if (/\d/.test(title) || amount<=0 || !Number.isSafeInteger(amount) || /копе[йе]/iu.test(title)) return invalid;
  const currency = /₽|рубл|руб(?:\.|$|\s)/iu.test(title)?"RUB":/доллар/iu.test(title)?"USD":/евро/iu.test(title)?"EUR":
    CURRENCIES.find(c=>title.includes(c.symbol) || title.toUpperCase().split(" ").includes(c.code))?.code;
  const cash=/(?:^|\s)(?:наличными|наличные|из наличных)(?=\s|$)/iu;
  const card=/(?:^|\s)(?:с основной карты|на основную карту|основная карта)(?=\s|$)/iu;
  const live=ctx.wallets.filter(w=>!w.archived);
  const wallet=cash.test(title)?live.find(w=>w.kind==="cash"):card.test(title)?live.find(w=>/^Основная карта$/iu.test(w.name)):live.find(w=>w.id===ctx.walletId);
  if (!wallet || (currency && currency!==wallet.currency)) return {error:tr("Проверьте счёт и валюту суммы.")};
  const walletId=wallet.id;
  title=tidy(title.replace(cash," ").replace(card," ").replace(/₽|руб(?:л[яй]|лей|ь)?|[$€]|доллар(?:а|ов)?|евро|\b(?:RUB|USD|EUR)\b/iu," "));
  const when=date ? formatDate(date,{year:"auto"}) : undefined;
  const loan=title.match(debt);
  if(loan) {
    const mine=/(?:^|\s)я\s+долж|взял|занял/iu.test(title);
    const counterparty=tidy(title.replace(loan[0]," ").replace(/(?:^|\s)(?:мне|я|нам|мы|у)(?=\s|$)/giu," "));
    if (!counterparty || counterparty.length>40 || (date && date<ctx.today)) return {error:tr("Укажите имя и проверьте срок возврата.")};
    return {sheet:"debt",label:mine?tr("Вы должны"):tr("Вам должны"),title:counterparty,date:when,wallet,amount,
      props:{counterparty,currency:wallet.currency,direction:mine?"i_owe":"owed_to_me",draft:{amount,walletId,dueDate:date}}};
  }
  const plan=planned.test(title) || (!!date && date>ctx.today);
  const goal=saved.test(title);
  const cleaned=tidy(title.replace(planned," ").replace(/^(?:потратил[аи]?|заплатил[аи]?|расход)\s*/iu,"").replace(/^(?:на|за)\s+/iu,""));
  // Supply an integer placeholder to the classifier so decimal amounts never
  // become a date. Keep the separately validated minor units for the editor.
  const result=parseSmart("100 "+cleaned,ctx);
  if(goal || result.kind==="goal") {
    if(result.kind!=="goal") return {error:tr("Уточните название существующей цели.")};
    const target=ctx.goals.find(g=>g.id===result.goalId && !g.archived);
    if(!target || target.currency!==wallet.currency || target.walletId===walletId) return {error:tr("Выберите другой счёт в валюте цели.")};
    return {sheet:"goalMoney",label:tr("В цель"),title:target.name,amount,wallet,
      props:{goalId:target.id,walletId,amount,direction:"deposit"}};
  }
  if(result.kind!=="expense" && result.kind!=="income")return invalid;
  const kind=result.kind;
  const label=kind==="income"?tr("Доход"):tr("Расход");
  const categoryId=result.categoryId;
  const name=capitalize(result.title || label);
  if(plan) return {sheet:"plan",label:kind==="income"?tr("Ожидаемый доход"):tr("Запланировать расход"),title:name,date:when ?? tr("Уточните дату"),wallet,amount,
    props:{kind,date,draft:{amount,walletId,title:name,categoryId}}};
  return {sheet:"composer",label,title:ctx.categories.find(c=>c.id===categoryId)?.name ?? name,date:when,amount,wallet,
    props:{kind,walletId,categoryId,note:result.title,amount,day:date}};
}
