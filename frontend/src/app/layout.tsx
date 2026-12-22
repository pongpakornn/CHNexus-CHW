import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { Providers } from "@/components/layout/Providers";
import { Splash } from "@/components/splash/Splash";
import "./globals.css";
import { APP_NAME, COMPANY_SHORT } from "@/lib/edition";

const thai = Noto_Sans_Thai({
  variable: "--font-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: `${APP_NAME} - ระบบกลางของ ${COMPANY_SHORT} (Inventory Management)`,
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // iPad / iPhone: ไม่ซูมเข้าเองตอนแตะช่องกรอก (ยังถ่างนิ้วซูมได้ตามปกติบน iOS)
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${thai.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Splash />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
