// self-check: npx tsx src/lib/thaiKeyboard.check.ts - a scanner typing on the Thai layout, key by key
import assert from "node:assert";
import { thaiLayoutFixer } from "./thaiKeyboard";
const KEYS: Record<string, string> = { "|": "ฅ", "2": "/", "3": "-", "4": "ภ", "0": "จ", "-": "ข", B: "ฺ", " ": " ", P: "ญ", i: "ร", e: "ำ", c: "แ", "1": "ๅ", "8": "ค", ".": "ใ" };
for (const code of ["|2B224-00030 18.00 Piece", "2324-3"]) {
  const fix = thaiLayoutFixer();
  let box = "";
  for (const ch of code) box = fix(box + KEYS[ch]);
  assert.equal(box, code);
}
const fix = thaiLayoutFixer();
assert.equal(fix("A2-3"), "A2-3"); // English layout untouched
console.log("thaiKeyboard ok");
