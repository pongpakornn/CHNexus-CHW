// สแกนเนอร์ส่งบาร์โค้ดเป็น "ปุ่มกด" ถ้าแป้นเป็นภาษาไทย (เกษมณี) จะได้ตัวอักษรไทยแทน -> แปลงกลับเป็นปุ่มภาษาอังกฤษ
// (เหมือน Helpers/ThaiKeyboard.cs ของ WPF)
const THAI = "ๅภถุึคตจขชๆไำพะัีรนยบลฃฟหกดเ้่าสวงผปแอิืทมใฝ" + "๑๒๓๔ู฿๕๖๗๘๙๐ฎฑธํ๊ณฯญฐฅฤฆฏโฌ็๋ษศซฉฮฺ์ฒฬฦ";
const ENG = "14567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./" + "@#$%^&*()_+QERTYUIOP{|ASDFGHJKL:CVBN<>?";

const MAP = new Map<string, string>();
for (let i = 0; i < THAI.length && i < ENG.length; i++) if (!MAP.has(THAI[i])) MAP.set(THAI[i], ENG[i]);

export const hasThai = (s: string) => /[฀-๿]/.test(s);

export function toEnglish(s: string) {
  let out = "";
  for (const c of s) out += MAP.get(c) ?? c;
  return out;
}

// keys that type ASCII on the Thai layout (2 -> "/", 3 -> "-" ...) - only safe when the text surely came from the Thai layout
const ASCII: Record<string, string> = { "/": "2", "-": "3", _: "`", "%": "~", "+": "!", '"': "W", ",": "}", ".": '"', "(": "Z", ")": "X", "?": "M" };
export function fromThaiLayout(s: string) {
  let out = "";
  for (const c of s) out += MAP.get(c) ?? ASCII[c] ?? c;
  return out;
}

// scan box onChange: keeps the raw keys typed so far; once any Thai char shows up, the WHOLE raw text is read as Thai layout
//   (so "2" / "3" typed as "/" / "-" before or after it come back too) - converting on each change alone lost them
export function thaiLayoutFixer() {
  let raw = "", shown = "";
  return (v: string) => {
    raw = shown && v.startsWith(shown) ? raw + v.slice(shown.length) : v;   // edited in the middle / cleared = start over
    shown = hasThai(raw) ? fromThaiLayout(raw) : raw;
    return shown;
  };
}
