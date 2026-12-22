import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CREDIT_BY } from "@/lib/edition";

// the one line of lib/edition.ts that may name the source company, as written there
const CREDIT_LINE = "export const CREDIT_BY = `BY CH. RADIATORS CO., LTD. • ${CREDIT_NAME}`;";
const SRC = fileURLToPath(new URL("..", import.meta.url));
// rough comment strip: block comments, and // at line start or after a space (URLs keep their "://")
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

describe("company edition", () => {
  it("shows no old company name or logo outside comments, except the credit line", () => {
    const bad = (readdirSync(SRC, { recursive: true }) as string[])
      .filter((f) => /\.(tsx?|css|json)$/.test(f) && !/\.test\.tsx?$/.test(f))
      .filter((f) => {
        let text = code(readFileSync(join(SRC, f), "utf8"));
        if (f.replaceAll("\\", "/") === "lib/edition.ts") text = text.replace(CREDIT_LINE, "");
        return /RADIATORS|เรดิเอเตอร์|ch-logo\.png/i.test(text);
      });
    expect(bad).toEqual([]);
    expect(CREDIT_BY).toBe("BY CH. RADIATORS CO., LTD. • Pongpakorn");
  });
});
