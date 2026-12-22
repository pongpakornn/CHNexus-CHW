// NPI sign: open one task for review (preview files + APPROVE / REJECT) from the bell / Toast / chat card. NpiSignHost in Shell listens.
export const NPI_SIGN_EVENT = "nexus:npisign";
// chat body: [[NPISIGN:123]] (123 = TaskID) -> card with an open button
export const NPI_TOKEN = /\[\[NPISIGN:(\d+)\]\]/;

export function openNpiSign(taskId: number) {
  window.dispatchEvent(new CustomEvent<number>(NPI_SIGN_EVENT, { detail: taskId }));
}

/** split a chat body into text + task id (none = null) */
export function npiTokenOf(body: string): { text: string; id: number } | null {
  const m = NPI_TOKEN.exec(body ?? "");
  return m ? { text: body.replace(NPI_TOKEN, "").trim(), id: Number(m[1]) } : null;
}
