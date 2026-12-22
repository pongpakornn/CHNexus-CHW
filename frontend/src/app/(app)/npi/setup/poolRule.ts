// RESPONSE POOL rule: mirrors the backend so SETUP can preview who matches before SAVE.
export type PoolKind = "DIVISION" | "SECTION" | "UNIT" | "POSITION";
export type PoolItem = { kind: PoolKind; value: string };
export type PoolOption = { value: string; count: number };
export type PoolUser = { userID: string; fullName: string; position: string | null; division: string | null; section: string | null; department: string | null };
export type PoolData = {
  items: PoolItem[];
  options: { divisions: PoolOption[]; sections: PoolOption[]; units: PoolOption[]; positions: PoolOption[] };
  users: PoolUser[];
};

export const norm = (s: string | null | undefined) => (s ?? "").replace(/เเ/g, "แ").replace(/ /g, "").trim().toLowerCase();

export function matchesPool(u: Pick<PoolUser, "position" | "division" | "section" | "department">, items: PoolItem[]): boolean {
  const set = (k: PoolKind) => items.filter((i) => i.kind === k).map((i) => norm(i.value));
  const [dv, sc, un, ps] = [set("DIVISION"), set("SECTION"), set("UNIT"), set("POSITION")];
  const org = !dv.length && !sc.length && !un.length ? true : dv.includes(norm(u.division)) || sc.includes(norm(u.section)) || un.includes(norm(u.department));
  const p = norm(u.position);
  const pos = ps.length ? ps.includes(p) : p.includes("หัวหน้า") || p.includes("ผู้จัดการ");
  return org && pos;
}
