import { FlowBuilder } from "../components/FlowBuilder";

// 🗂 PC › MIFC SYSTEMS › canvas (/pc/mifc/<chartId>) - repo FlowBuilder
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = /^\d{1,9}$/.test(id) ? Number(id) : 0;
  return <FlowBuilder key={n} id={n} />;
}
