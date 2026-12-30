// What a text is written in, as far as its letters tell: for its direction, its typeface and the voice that reads it.
const SCRIPTS: [RegExp, string][] = [
  [/[\u0590-\u05ff]/g, "he"], [/[\u0900-\u097f]/g, "hi"], [/[\u0980-\u09ff]/g, "bn"], [/[\u0a00-\u0a7f]/g, "pa"], [/[\u0a80-\u0aff]/g, "gu"],
  [/[\u0b80-\u0bff]/g, "ta"], [/[\u0c00-\u0c7f]/g, "te"], [/[\u0c80-\u0cff]/g, "kn"], [/[\u0d00-\u0d7f]/g, "ml"], [/[\u0e00-\u0e7f]/g, "th"],
  [/[\u3040-\u30ff]/g, "ja"], [/[\uac00-\ud7af]/g, "ko"], [/[\u4e00-\u9fff]/g, "zh"], [/[\u0400-\u04ff]/g, "ru"], [/[\u0370-\u03ff]/g, "el"],
];
const ARABIC = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/g;

const OWN: [RegExp, string][] = [
  [/[۽۾ڀٺٿڦڃڇڌڊڏڙڪ]/, "sd"], [/[ٲۄؠ]/, "ks"], [/[ۈۋڭ]/, "ug"], [/[ێڵڕڤ]/, "ckb"], [/[ځڅډړږښټڼۍ]/, "ps"], [/[ٻڄڳڱݙڋ]|(?:^|\s)(?:میکوں|تیکوں|ساکوں|تہاکوں|کوں)(?=\s)/, "skr"],
  [/(?:^|\s)(?:نوں|مینوں|تینوں|سانوں|تہانوں)(?=\s)/, "pnb"], [/[ٹڈڑںےھہ]/, "ur"], [/[پچژگ]/, "fa"],
];

/** lang is missing when the letters are Latin or unknown. */
export function scriptOf(text: string): { lang?: string; rtl: boolean } {
  const start = text.slice(0, 700), letters = start.match(/\p{L}/gu)?.length ?? 0;
  const most = (r: RegExp) => (start.match(r)?.length ?? 0) > letters * 0.3;
  if (!letters) return { rtl: false };
  // Languages that share the Arabic letters differ in a few of their own.
  if (most(ARABIC)) return { rtl: true, lang: OWN.find(([r]) => r.test(start))?.[1] ?? "ar" };
  const found = SCRIPTS.find(([r, lang]) => (lang === "ja" ? r.test(start) : most(r)));
  if (found) found[0].lastIndex = 0;
  return { lang: found?.[1], rtl: found?.[1] === "he" };
}
