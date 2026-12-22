// ⚙️ OEE alerts in chat (sent by "OEE" to Admins + chosen heads, backend OeeAlertService; cards sent before that came from SYSTEM and still work):
//   [[OEE:m:<machineKey>]] = open that machine · [[OEE:dash]] = OEE DASHBOARD · [[OEE:release:<version>]] = what changed in the new OEE release
// only cards from this sender are OEE alerts (anyone can type [[OEE:dash]] in a chat - from them it stays plain text)
export const OEE_SENDER = "OEE";
/** OEE_SENDER, or SYSTEM = the older cards (history is never rewritten) */
export const isOeeSender = (from?: string) => from === OEE_SENDER || from === "SYSTEM";
export const OEE_TOKEN = /\[\[OEE:(m|dash|release|go)(?::([^\]\s]+))?\]\]/;
const OEE_ALL = new RegExp(OEE_TOKEN.source, "g");

export type OeePart = { text: string; href: string | null; label: string };

/** [[OEE:go:<encoded path>]] -> the path, only when it stays inside /master/production-plan (no external URL, no other page) */
export function oeeGoPath(arg?: string): string | null {
  try {
    const p = decodeURIComponent(arg ?? "");
    return /^\/master\/production-plan(\/|\?|$)/.test(p) && !p.includes("//") && !/[\s\\]/.test(p) ? p : null;
  } catch {
    return null;
  }
}

function goLabel(path: string) {
  return /[?&]edit=/.test(path) ? "✏ EDIT CT" : path.split("?")[0].endsWith("/products") ? "➕ ADD CT" : "➕ ADD MACHINE";
}

export function oeeHref(kind: string, arg?: string): string {
  if (kind === "go") return oeeGoPath(arg) ?? "/oee/dashboard";
  return kind === "m" && arg ? `/oee/machine?m=${encodeURIComponent(arg)}` : "/oee/dashboard";
}

/** text before each token + its button (label / href); trailing text has href null */
export function oeeParts(body: string): OeePart[] {
  const parts: OeePart[] = [];
  let at = 0;
  for (const m of body.matchAll(OEE_ALL)) {
    const path = m[1] === "go" ? oeeGoPath(m[2]) : null;
    if (m[1] === "go" && !path) {
      at = (m.index ?? 0) + m[0].length; // bad path: drop the button
      continue;
    }
    parts.push({ text: body.slice(at, m.index).trim(), href: oeeHref(m[1], m[2]), label: path ? goLabel(path) : m[1] === "m" ? "👁 เปิดดูเครื่องนี้" : "📊 เปิดดู OEE DASHBOARD" });
    at = (m.index ?? 0) + m[0].length;
  }
  const tail = body.slice(at).trim();
  if (tail) parts.push({ text: tail, href: null, label: "" });
  return parts;
}

/** for the toast: the text without tokens + where a click goes (first button) */
export function oeeToast(body: string): { text: string; href: string } | null {
  const m = OEE_TOKEN.exec(body ?? "");
  return m ? { text: body.replace(OEE_ALL, "").replace(/\n{2,}/g, "\n").trim(), href: oeeHref(m[1], m[2]) } : null;
}
