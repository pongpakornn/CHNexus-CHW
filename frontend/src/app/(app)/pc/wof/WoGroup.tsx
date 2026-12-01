"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { RowAction } from "@/components/button-action/RowAction";
import { ApprovalFlowButton } from "@/components/flow/ApprovalFlowPreview";
import { DOW, dowOf, f0, thisMonth } from "@/lib/pp";
import { PLAN_ROWS, ROWS, currentStep, daysIn, manualDays, rowTotal, statusTone, type PcItem, type PcWo } from "@/lib/pcwof";

// One W/O of the plan-month: header (W/O NO., status, actions) + approvals + its own grid.
// Memoised: typing in one W/O never re-renders the others.
export type WoActs = {
  cell: (seq: number, item: PcItem, rowKey: string, day: number, raw: string) => void;
  rename: (seq: number, v: string) => void;
  flow: (seq: number, path: "send" | "approve" | "reject") => void;
  del: (seq: number) => void;
  template: (seq: number) => void;
  importFile: (seq: number) => void;
  delivery: (seq: number) => void;
  patchItem: (it: PcItem, p: { remark?: string | null }) => void;
  move: (i: number, dir: -1 | 1) => void;
  delItem: (it: PcItem) => void;
  zoom: (url: string) => void;
  warn: (m: string) => void;
};
type Props = {
  w: PcWo;
  idx: number; // position in wos[] (0 = first group: owns the part management controls)
  items: PcItem[];
  shown: PcItem[];
  pgStart: number;
  days: number[];
  month: string;
  today: number;
  autoRows: string[];
  autoOn: boolean;
  partEdit: boolean;
  me: string;
  busy: boolean;
  isNew: boolean;
  act: WoActs;
};

export const WoGroup = memo(function WoGroup({ w, idx, items, shown, pgStart, days, month, today, autoRows, autoOn, partEdit, me, busy, isNew, act }: Props) {
  const [wo, setWo] = useState<string | null>(null); // typed W/O no (null = show saved)
  const [openId, setOpenId] = useState<number | null>(null); // part popover (phone)
  const editable = w.canEdit;
  const tone = statusTone(w.status);
  const cur = currentStep(w.approvals);
  const canSign = w.status === "SENT" && !!cur && cur.users.some((u) => u.userId.toLowerCase() === me);
  const first = idx === 0;
  const autoGrp = w.seq === 1;
  const nd = daysIn(month);
  const sums = useMemo(() => {
    const all = Object.values(w.cells);
    const at = (n: number, keys: string[]) => all.reduce((a, c) => a + keys.reduce((b, k) => b + (Number(c[k]?.[n]) || 0), 0), 0);
    return [
      { k: "ORDER", label: "สั่งผลิต", keys: ["ORDER"] },
      { k: "PROD", label: "ผลิตได้ Day+Night", keys: ["PROD_D", "PROD_N"] },
      { k: "DEL", label: "Delivery", keys: ["DEL"] },
    ].map((r) => ({ ...r, by: Object.fromEntries(Array.from({ length: nd }, (_, i) => [i + 1, at(i + 1, r.keys)])) as Record<number, number> }));
  }, [w.cells, nd]);

  function nav(e: React.KeyboardEvent<HTMLTableElement>) {
    const el = e.target as HTMLInputElement;
    if (el.tagName !== "INPUT" || el.dataset.r === undefined) return;
    const r = Number(el.dataset.r),
      c = Number(el.dataset.c);
    let to: [number, number] | null = null;
    if (e.key === "Enter" || e.key === "ArrowDown") to = [r + 1, c];
    else if (e.key === "ArrowUp") to = [r - 1, c];
    else if (e.key === "ArrowLeft" && el.selectionStart === 0 && el.selectionEnd === 0) to = [r, c - 1];
    else if (e.key === "ArrowRight" && el.selectionStart === el.value.length) to = [r, c + 1];
    if (!to) return;
    const n = e.currentTarget.querySelector<HTMLInputElement>(`input[data-r="${to[0]}"][data-c="${to[1]}"]`); // scoped to this W/O's table
    if (!n) return;
    e.preventDefault();
    n.focus();
    n.select();
  }
  function saveWo() {
    if (wo !== null && wo.trim() !== (w.workOrderNo ?? "")) act.rename(w.seq, wo.trim());
    setWo(null);
  }

  return (
    <section id={`wof-wo-${w.seq}`} className={`wof-grp ${isNew ? "is-new" : ""}`} aria-label={`W/O #${w.seq}`}>
      <header className="wof-grp-h">
        <span className="wof-grp-no">W/O #{w.seq}</span>
        <label className="wof-wo">
          <span>W/O NO.</span>
          <input value={wo ?? w.workOrderNo ?? ""} disabled={!editable} placeholder="เลขที่ Work Order" onChange={(e) => setWo(e.target.value)} onBlur={saveWo} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        </label>
        <i className={`wof-chip is-${tone}`}>{w.status}</i>
        <div className="wof-np wof-info-act">
          {w.canDelete && (
            <button type="button" className="cta-btn is-sm is-red" onClick={() => act.del(w.seq)}>
              DELETE W/O
            </button>
          )}
        </div>
      </header>
      {w.status === "SENT" && <div className="wof-lock">⏳ ส่งลายเซ็นแล้ว · รออนุมัติ · ล็อกการแก้ไขตัวเลข</div>}
      {w.status === "APPROVED" && <div className="wof-lock is-ok">🔒 W/O นี้ APPROVE แล้ว · ล็อกการแก้ไข</div>}
      {w.status === "REJECTED" && <div className="wof-lock is-bad">↩ ถูกส่งกลับ · แก้ไขแล้วกด SEND FOR SIGN อีกครั้ง</div>}
      {!autoGrp && <div className="wof-grp-note">W/O นี้กรอกยอดเอง (AUTO ลงเฉพาะ W/O แรก)</div>}
      {autoGrp && autoOn && <div className="wof-grp-hint">STOCK เติมอัตโนมัติจากสแกนรับเข้า STORE-FG · พิมพ์แก้เองได้ (ช่องที่แก้เองมีจุดสีส้ม · AUTO ไม่ทับ)</div>}

      {w.approvals.length > 0 && (
        <section className="wof-flow" aria-label="APPROVALS">
          {[...w.approvals]
            .sort((a, b) => a.stepNo - b.stepNo)
            .map((s) => (
              <div key={s.stepNo} className={`wof-step ${s.signedBy ? "is-done" : cur?.stepNo === s.stepNo && w.status === "SENT" ? "is-cur" : ""}`}>
                <small>STEP {s.stepNo}</small>
                <b>{s.title}</b>
                <span>{s.users.map((u) => u.name).join(" / ") || "-"}</span>
                {s.signedBy && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="wof-sig" src={`/api/signature/${encodeURIComponent(s.signedBy.userId)}/image`} alt={`ลายเซ็น ${s.signedBy.name}`} draggable={false} />
                )}
                <i className={`wof-chip is-${s.signedBy ? "ok" : s.status === "REJECTED" ? "bad" : "none"}`}>{s.signedBy ? `SIGNED · ${s.signedBy.name}` : s.status || "รอ"}</i>
                {s.signedAt && <small>{new Date(s.signedAt).toLocaleString("th-TH")}</small>}
              </div>
            ))}
          <div className="wof-flow-act wof-np">
            <ApprovalFlowButton
              title={`W/O ${w.workOrderNo || w.seq}`}
              doc={{ started: w.status !== "DRAFT", finished: w.status === "APPROVED", label: "SEND FOR SIGN" }}
              steps={[...w.approvals]
                .sort((a, b) => a.stepNo - b.stepNo)
                .map((s) => ({
                  key: s.stepNo,
                  title: s.title,
                  users: s.users.map((u) => u.name),
                  signed: s.signedBy ? { name: s.signedBy.name, at: s.signedAt } : null,
                  rejected: s.status === "REJECTED",
                }))}
            />
          </div>
          {canSign && (
            <div className="wof-flow-act wof-np">
              <button type="button" className="cta-btn is-sm is-green" onClick={() => act.flow(w.seq, "approve")}>
                ✍ APPROVE
              </button>
              <button type="button" className="cta-btn is-sm is-red" onClick={() => act.flow(w.seq, "reject")}>
                REJECT
              </button>
            </div>
          )}
        </section>
      )}

      <div className={`wof-wrap ${busy ? "is-busy" : ""}`}>
        <table className="wof-table" onKeyDown={nav} style={{ "--nd": days.length } as React.CSSProperties}>
          <colgroup>
            <col className="wof-c1" />
            <col className="wof-cg" />
            <col className="wof-c2" />
            {days.map((n) => (
              <col key={n} className="wof-cd" />
            ))}
            <col className="wof-ct" />
          </colgroup>
          <thead>
            <tr>
              <th className="wof-s1" rowSpan={2}>
                PART
              </th>
              <th className="wof-sg" rowSpan={2} />
              <th className="wof-s2" rowSpan={2} />
              <th className="wof-band" colSpan={days.length}>
                {month} · W/O {w.workOrderNo || "-"}
              </th>
              <th className="wof-tot" rowSpan={2}>
                TOTAL
              </th>
            </tr>
            <tr className="wof-h2">
              {days.map((n) => {
                const d = dowOf(month, n);
                return (
                  <th key={n} data-day={n} className={`${d === 0 || d === 6 ? "is-we" : ""} ${month === thisMonth() && n === today ? "is-today" : ""}`}>
                    {n}
                    <small>{DOW[d]}</small>
                  </th>
                );
              })}
            </tr>
          </thead>
          {shown.map((it, si) => {
            const ii = pgStart + si; // index in the whole plan (order buttons)
            const cells = w.cells[it.itemId] ?? {};
            const mset = new Set(manualDays(w, it.itemId, "ST"));
            return (
              <tbody key={it.itemId} className="wof-item" style={{ "--i": si } as React.CSSProperties}>
                {[...ROWS.map((r) => r.key), "ST"].map((rk, ri) => {
                  const isAuto = autoGrp && rk !== "ST" && autoRows.includes(rk); // PROD_D / PROD_N read-only while AUTO fills them
                  const info = ROWS.find((r) => r.key === rk);
                  return (
                    <tr key={rk}>
                      {ri === 0 && (
                        <td rowSpan={7} className={`wof-s1 wof-part ${openId === it.itemId ? "is-open" : ""}`}>
                          <div className="wof-part-h">
                            {it.imageUrl && (
                              <button type="button" className="wof-part-imgbtn wof-np-keep" onClick={() => act.zoom(it.imageUrl!)} aria-label="ขยายรูป" title="คลิกเพื่อขยายรูป">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img className="wof-part-img" src={it.imageUrl ?? ""} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} />
                              </button>
                            )}
                            <span className="wof-part-id">
                              <b>{it.partNo}</b>
                              <span className="wof-part-n" title={it.partName} onClick={() => setOpenId((o) => (o === it.itemId ? null : it.itemId))}>
                                {it.partName}
                              </span>
                            </span>
                          </div>
                          <div className="wof-part-tags">
                            <i className="wof-tag is-b" title="Part B">
                              B · {it.partB || "-"}
                            </i>
                            <i className="wof-tag is-pack" title="PACK / BOX">
                              PACK/BOX · {it.packSize ?? "-"}
                            </i>
                          </div>
                          <div className="wof-part-more">
                            <div className="wof-part-m">A: {it.partA || "-"} · CODE: {it.partCode || "-"}</div>
                            <label className="wof-part-f">
                              PACKING
                              <b>{it.packSize ?? "-"}</b>
                            </label>
                            <label className="wof-part-f">
                              REMARK
                              {first && partEdit ? <input defaultValue={it.remark ?? ""} onBlur={(e) => e.target.value !== (it.remark ?? "") && act.patchItem(it, { remark: e.target.value })} /> : <b>{it.remark || "-"}</b>}
                            </label>
                            {first && partEdit && (
                              <div className="wof-part-act wof-np">
                                <button type="button" className="wof-mv" disabled={ii === 0} onClick={() => act.move(ii, -1)} aria-label="ย้ายขึ้น" title="ย้ายขึ้น">
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                    <path d="M6 15l6-6 6 6" />
                                  </svg>
                                </button>
                                <button type="button" className="wof-mv" disabled={ii === items.length - 1} onClick={() => act.move(ii, 1)} aria-label="ย้ายลง" title="ย้ายลง">
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                    <path d="M6 9l6 6 6-6" />
                                  </svg>
                                </button>
                                <RowAction kind="delete" onClick={() => act.delItem(it)} title="ลบชิ้นงาน" />
                              </div>
                            )}
                          </div>
                        </td>
                      )}
                      {ri === 0 && (
                        <td rowSpan={PLAN_ROWS} className="wof-sg wof-pl">
                          <span>PL</span>
                        </td>
                      )}
                      {ri === PLAN_ROWS && <td rowSpan={7 - PLAN_ROWS} className="wof-sg" />}
                      <td className="wof-s2 wof-rl" title={(info?.th ?? "Stock = ยอดสแกนรับเข้า STORE-FG ต่อวัน (AUTO เติมให้ · พิมพ์แก้เองได้)") + (isAuto ? " · AUTO" : "")}>
                        {info?.label ?? "Stock"}
                        {isAuto && <i className="wof-auto-b">AUTO</i>}
                      </td>
                      {days.map((n) => {
                        const d = dowOf(month, n);
                        const v = cells[rk]?.[n];
                        const man = rk === "ST" && mset.has(n);
                        const cls = `${d === 0 || d === 6 ? "is-we" : ""} ${isAuto ? "wof-ro" : ""} ${man ? "is-manual" : ""}`;
                        return (
                          <td key={n} className={cls} title={man ? "แก้ไขเอง · ไม่กระทบยอดในคลัง · AUTO จะไม่ทับ" : undefined}>
                            {editable && !isAuto ? (
                              <input
                                key={v ?? ""}
                                className="wof-cell"
                                inputMode="decimal"
                                data-r={si * 6 + ri}
                                data-c={n}
                                defaultValue={v ?? ""}
                                aria-label={`${it.partNo} ${rk} วันที่ ${n}`}
                                onFocus={(e) => e.target.select()}
                                onBlur={(e) => act.cell(w.seq, it, rk, n, e.target.value)}
                              />
                            ) : (
                              (v ?? "")
                            )}
                          </td>
                        );
                      })}
                      <td className="wof-tot">{f0(rowTotal(cells, rk))}</td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
          <tfoot>
            {sums.map((r, i) => (
              <tr key={r.k} className="wof-sum">
                {i === 0 && (
                  <td className="wof-s1 wof-sumlab" rowSpan={3}>
                    TOTAL · ทุกชิ้นงาน
                  </td>
                )}
                {i === 0 && <td className="wof-sg" rowSpan={3} />}
                <td className="wof-s2 wof-rl">{r.label}</td>
                {days.map((n) => {
                  const d = dowOf(month, n);
                  return (
                    <td key={n} className={d === 0 || d === 6 ? "is-we" : ""}>
                      {r.by[n] ? f0(r.by[n]) : ""}
                    </td>
                  );
                })}
                <td className="wof-tot">{f0(Object.values(r.by).reduce((a, b) => a + b, 0))}</td>
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
    </section>
  );
});

// Header action tile: same look as the EXCEL fab (round coloured tile + two-line caption)
export function WofTile({ tone, caption, label, onClick, className = "", children }: { tone: "teal" | "purple" | "green"; caption: [string, string]; label: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" className={`wof-tile is-${tone} ${className}`} aria-label={label} title={label} onClick={onClick}>
      <span className="wof-tile-fab">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {children}
        </svg>
      </span>
      <span className="wof-tile-cap">
        {caption[0]}
        <br />
        <small>{caption[1]}</small>
      </span>
    </button>
  );
}

// SEND FOR SIGN: pen that writes a signature stroke (hover = loop once, click = play while sending, success = check). Reduced motion = static (see wof.css)
export function SignTile({ title, onSend, className = "" }: { title: string; onSend: () => Promise<boolean>; className?: string }) {
  const [st, setSt] = useState<"idle" | "busy" | "done">("idle");
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  async function go() {
    if (st === "busy") return;
    setSt("busy");
    const ok = await onSend().catch(() => false);
    setSt(ok ? "done" : "idle");
    if (ok) t.current = setTimeout(() => setSt("idle"), 2200);
  }
  return (
    <button type="button" className={`wof-tile wof-sign is-green is-${st} ${className}`} aria-label={title} title={title} aria-busy={st === "busy"} onClick={() => void go()}>
      <span className="wof-tile-fab">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path className="wof-pen" d="M15.5 3.5 20 8l-9 9-4.5.8.8-4.5z" />
          <path className="wof-ink" pathLength={1} d="M3 21c2.5-3 3.5-1 5-1.5s1.5 1.5 4 1 3-1.5 5-1" />
          <path className="wof-ok" pathLength={1} d="m6.5 12.5 3.5 3.5 7.5-8" />
        </svg>
      </span>
      <span className="wof-tile-cap">
        SIGN
        <br />
        <small>SEND</small>
      </span>
    </button>
  );
}
