import { DiceStyle, TableColor, TablePattern } from "./types";

export const AI_MESSAGES = {
  idle: [
    "Ты уснул там?",
    "Моя бабушка бросает быстрее...",
    "Я пока биты посчитаю...",
    "Эй, твой ход!",
    "Не тяни кота за хвост.",
    "Может, чаю выпьешь пока думаешь?"
  ],
  player_farkle: [
    "Ахаха! Бывает!",
    "Ой, как неловко вышло.",
    "Спасибо за ход!",
    "Ну ты даешь...",
    "Риск - дело благородное, но не сегодня.",
    "Упс!"
  ],
  ai_farkle: [
    "Да как так-то?!",
    "Кости кривые!",
    "Это баг в матрице.",
    "Проклятье!",
    "Не может быть...",
    "Ай, зараза!"
  ],
  player_big_score: [
    "Ничего себе!",
    "Тебе просто везет.",
    "Хм, неплохо.",
    "Я все равно отыграюсь.",
    "Читер?",
    "Вау, полегче!"
  ],
  ai_big_score: [
    "Учись, пока я жив!",
    "Вот это я понимаю - мастерство.",
    "Я тебя победю... побежу... выиграю!",
    "Бум! Получай.",
    "Искусственный интеллект - сила.",
    "Смотри и плачь."
  ],
  greeting: [
    "Готов проиграть?",
    "Удачи, кожаный мешок.",
    "Поиграем?",
    "Пусть победит сильнейший алгоритм."
  ]
};

export const TABLE_STYLES: Record<TableColor, string> = {
  green: "bg-[#2d5a27]",
  red: "bg-[#5a1a1a]",
  blue: "bg-[#1e3a5f]",
  black: "bg-[#1a1a1a]",
  purple: "bg-[#2e1a36]"
};

export const PATTERN_STYLES: Record<TablePattern, string> = {
  plain: "",
  felt: "bg-[url('https://www.transparenttextures.com/patterns/felt.png')]",
  wood: "bg-[url('https://www.transparenttextures.com/patterns/wood-pattern.png')]",
  leather: "bg-[url('https://www.transparenttextures.com/patterns/black-scales.png')]"
};

export const DICE_STYLES: Record<DiceStyle, { bg: string, pip: string, border: string, ring: string }> = {
  classic: { bg: "bg-white", pip: "bg-black", border: "border-gray-300", ring: "ring-blue-500" },
  bone: { bg: "bg-[#f4e4bc]", pip: "bg-[#3d3126]", border: "border-[#d1c4a5]", ring: "ring-[#8b0000]" },
  gold: { bg: "bg-gradient-to-br from-[#ffd700] to-[#b8860b]", pip: "bg-[#2a1a00]", border: "border-[#ffd700]", ring: "ring-white" },
  neon: { bg: "bg-black", pip: "bg-[#00ff00] shadow-[0_0_5px_#00ff00]", border: "border-[#003300]", ring: "ring-[#ff00ff]" }
};

export const WIN_SCORES = [500, 1000, 2000, 3000, 5000, 10000];