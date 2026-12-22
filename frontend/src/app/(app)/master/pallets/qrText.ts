import { hasThai } from "../../../../lib/thaiKeyboard";

export type QrFmt = "CODE" | "FULL";
type QrPallet = { palletCode: string; palletType: string; customer: string };

// The scan box reads the WHOLE text as Thai keyboard layout once it holds one Thai letter, which would break the pallet code
export const needsCodeOnly = (c: QrPallet) => hasThai(c.palletType) || hasThai(c.customer);
export const qrText = (c: QrPallet, f: QrFmt) => (f === "CODE" || needsCodeOnly(c) ? c.palletCode : `${c.palletCode};${c.palletType};${c.customer}`);
