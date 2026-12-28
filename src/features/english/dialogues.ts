import { tr } from "../../i18n/i18n";
import { phrases } from "../../lib/travelEnglish";

// The guest always speaks first. Quiz prompts come from the second speaker only.
export interface Conversation {
  title: string;
  lines: readonly (readonly [string, string])[];
  quiz: { line: 1 | 3; question: string; answers: readonly [string, string, string] };
}

function phrase(id: typeof phrases[number][0]): [string, string] {
  const [, english, russian] = phrases.find(([key]) => key === id)!;
  return [english, russian];
}

export function conversations(): Conversation[] {
  return [
    {
      title: tr("В аэропорту"),
      lines: [
        phrase("gate"),
        ["Gate sixteen, just past the café.", "Выход шестнадцать, сразу за кафе."],
        phrase("boarding"),
        ["In twenty minutes. You have time for a coffee.", "Через двадцать минут. На кофе время есть."]
      ],
      quiz: {
        line: 1, question: "Какой номер выхода вы услышали?",
        answers: ["Шестнадцать", "Шестьдесят", "Шесть"]
      }
    },
    {
      title: tr("В отеле"),
      lines: [
        phrase("hotel"),
        ["Welcome. May I see your passport?", "Добро пожаловать. Можно ваш паспорт?"],
        ["Here you are. Can I check in now?", "Вот, пожалуйста. Можно заселиться сейчас?"],
        ["Your room will be ready at half past two.", "Ваш номер будет готов в половине третьего."]
      ],
      quiz: {
        line: 3, question: "Когда будет готов номер?",
        answers: ["В 14:30", "В 15:30", "В 14:15"]
      }
    },
    {
      title: tr("В ресторане"),
      lines: [
        phrase("table"),
        ["Yes, but it's reserved from eight.", "Да, но с восьми он забронирован."],
        ["That's fine. Could we see the menu?", "Нам подходит. Можно меню?"],
        ["Of course. Would you like some water?", "Конечно. Принести вам воды?"]
      ],
      quiz: {
        line: 1, question: "Что сказали о столике?",
        answers: ["Он свободен до восьми", "Он свободен после восьми", "Он занят весь вечер"]
      }
    },
    {
      title: tr("На вокзале"),
      lines: [
        phrase("train"),
        ["No, take the express from platform three.", "Нет, садитесь на экспресс с третьей платформы."],
        ["When does it leave?", "Когда он отправляется?"],
        ["At a quarter to nine. You have ten minutes.", "Без четверти девять. У вас десять минут."]
      ],
      quiz: {
        line: 3, question: "Во сколько отправляется экспресс?",
        answers: ["В 8:45", "В 9:15", "В 9:10"]
      }
    },
    {
      title: tr("В магазине"),
      lines: [
        phrase("size"),
        ["We have a small in blue or green.", "В маленьком размере есть синий и зелёный."],
        ["I'll take the blue one. Can I pay by card?", "Возьму синий. Можно оплатить картой?"],
        ["Yes, just tap your card here.", "Да, просто приложите карту сюда."]
      ],
      quiz: {
        line: 1, question: "Какие цвета есть в маленьком размере?",
        answers: ["Синий и зелёный", "Зелёный и серый", "Синий и чёрный"]
      }
    },
    {
      title: tr("В городе"),
      lines: [
        phrase("bus"),
        ["Take the number fifteen from across the street.", "Садитесь на пятнадцатый на другой стороне улицы."],
        ["How many stops is it?", "Сколько ехать остановок?"],
        ["Four stops. Get off at the library.", "Четыре. Выходите у библиотеки."]
      ],
      quiz: {
        line: 1, question: "Какой автобус вам нужен?",
        answers: ["Пятнадцатый", "Пятидесятый", "Пятый"]
      }
    },
    {
      title: tr("В такси"),
      lines: [
        ["Could you take me to the station?", "Довезёте меня до вокзала?"],
        ["Sure. Shall I drop you off at the main entrance?", "Конечно. Высадить вас у главного входа?"],
        ["Yes, please. How long will it take?", "Да, пожалуйста. Сколько времени займёт дорога?"],
        ["About thirty minutes, depending on traffic.", "Около тридцати минут, зависит от пробок."]
      ],
      quiz: {
        line: 3, question: "Сколько примерно займёт поездка?",
        answers: ["Тридцать минут", "Тринадцать минут", "Три минуты"]
      }
    },
    {
      title: tr("В кафе"),
      lines: [
        ["A small latte, please.", "Маленький латте, пожалуйста."],
        ["We're out of oat milk. Would almond milk be okay?", "У нас закончилось овсяное молоко. Миндальное подойдёт?"],
        ["Yes, thank you. Could I get this to go?", "Да, спасибо. Можно взять с собой?"],
        ["Of course. Your coffee will be ready in a minute.", "Конечно. Кофе будет готов через минуту."]
      ],
      quiz: {
        line: 1, question: "Какое молоко предложил бариста?",
        answers: ["Миндальное", "Овсяное", "Кокосовое"]
      }
    }
  ];
}

// Shuffle the scenarios and the answer slots independently. The source deck
// is immutable so a practice round cannot advance the scheduled daily course.
function shuffle<T>(values: readonly T[], random: () => number) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function listeningRound(deck: Conversation[], random = Math.random) {
  return shuffle(deck, random).slice(0, 5).map(({ title, lines, quiz }) => ({
    title, prompt: lines[quiz.line], question: quiz.question, correct: quiz.answers[0],
    options: shuffle(quiz.answers, random)
  }));
}

export function localEnglish<T extends { lang: string; localService: boolean }>(voices: readonly T[]) {
  return voices.filter(v => v.localService === true && /^en(?:[-_]|$)/i.test(v.lang));
}
