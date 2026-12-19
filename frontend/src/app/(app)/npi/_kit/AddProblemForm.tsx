"use client";

import { useState } from "react";
import { MenuSelect } from "@/components/dropdowns/MenuSelect";
import { DateField } from "@/components/forms/DateField";
import { useLookups } from "./npiApi";

const f = "h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

/** TITLE + ACTION + OWNER + DUE; onAdd gets the NpiProblemIn fields (dueDate yyyy-MM-dd). `lead` = extra control (e.g. AREA) rendered first. */
export default function AddProblemForm({ onAdd, lead, placeholder = "ปัญหาใหม่" }: { onAdd: (b: { title: string; action: string | null; ownerUserId: string | null; dueDate: string | null }) => Promise<boolean | void>; lead?: React.ReactNode; placeholder?: string }) {
  const users = useLookups()?.users ?? [];
  const [title, setTitle] = useState("");
  const [action, setAction] = useState("");
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const t = title.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      if ((await onAdd({ title: t, action: action.trim() || null, ownerUserId: owner || null, dueDate: due.slice(0, 10) || null })) !== false) { setTitle(""); setAction(""); setOwner(""); setDue(""); }
    } finally { setBusy(false); }
  };
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {lead}
      <input className={`${f} min-w-40 flex-1`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={placeholder} aria-label="ปัญหาใหม่" />
      <input className={`${f} min-w-40 flex-1`} value={action} onChange={(e) => setAction(e.target.value)} placeholder="ACTION" aria-label="ACTION" />
      <MenuSelect ariaLabel="OWNER" compact value={owner} onChange={setOwner} options={[{ value: "", label: "OWNER" }, ...users.map((u) => ({ value: u.userID, label: u.fullName }))]} />
      <DateField label="DUE DATE" value={due} onChange={setDue} />
      <button type="submit" disabled={!title.trim() || busy} className="h-9 rounded-full bg-indigo-600 px-4 text-xs font-extrabold text-white disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2">ADD</button>
    </form>
  );
}
