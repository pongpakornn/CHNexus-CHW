"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { Card, Loading, PageBody } from "@/components/layout/Page";
import { api } from "@/lib/api";
import { StockCards } from "./StockCards";
import { StockTable } from "./StockTable";

// ?code= (sidebar entries: STORE-FG …) -> stock id, through the same list the cards use (only stocks this user may see)
type Found = { code: string; stkId?: number; error?: string; failed?: boolean }; // failed = the API gave an error, trying again may help
function useStockId(code: string): [Found | null, () => void] {
  const [found, setFound] = useState<Found | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!code) return;
    let off = false;
    api<{ stocks: { stkId: number; code: string }[] }>("/store/stocks")
      .then((r) => {
        const stkId = r.stocks.find((s) => s.code.trim().toUpperCase() === code)?.stkId;
        if (!off) setFound(stkId ? { code, stkId } : { code, error: `ไม่พบคลัง ${code} หรือบัญชีนี้ไม่มีสิทธิ์ดูคลังนี้ กรุณาติดต่อ Admin` });
      })
      .catch((e) => !off && setFound({ code, failed: true, error: `เปิดคลัง ${code} ไม่สำเร็จ\n${(e as Error).message}` }));
    return () => {
      off = true;
    };
  }, [code, tries]);
  const retry = () => {
    setFound(null);
    setTries((n) => n + 1);
  };
  return [found?.code === code ? found : null, retry];
}

// 🏬 Store (Max-Min): /store = การ์ดคลัง / /store?stk=<id> หรือ ?code=<รหัสคลัง> = ตารางของคลังนั้น
function StorePage() {
  const params = useSearchParams();
  const router = useRouter();
  const id = Number(params.get("stk")) || null;
  const code = id ? "" : (params.get("code") ?? "").trim().toUpperCase();
  const [found, retry] = useStockId(code);
  const stk = id ?? found?.stkId;
  const back = useCallback(() => router.push("/cims/store"), [router]);
  if (stk) return <StockTable key={stk} stkId={stk} onBack={back} initialFilter={params.get("f") ?? ""} openMinReport={params.get("mr") === "pending"} />;
  if (!code) return <StockCards onOpen={(s) => router.push(`/cims/store?stk=${s}`)} />;
  if (!found) return <Loading />;
  return (
    <PageBody>
      <Card>
        <div className="grid justify-items-center gap-4 p-6 text-center">
          <p role="alert" className="whitespace-pre-line text-sm font-bold text-danger">
            {found.error}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {found.failed && (
              <button type="button" className="cta-btn is-purple" onClick={retry}>
                ลองอีกครั้ง
              </button>
            )}
            <button type="button" className="fill-btn" onClick={back}>
              ดูคลังทั้งหมด
            </button>
          </div>
        </div>
      </Card>
    </PageBody>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <StorePage />
    </Suspense>
  );
}
