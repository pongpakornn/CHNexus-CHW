import type { MetadataRoute } from "next";
import { APP_NAME, COMPANY_SHORT } from "@/lib/edition";

// ติดตั้งเป็นแอป / สร้าง Shortcut จาก Chrome / Edge / Safari = ใช้ชื่อระบบและโลโก้
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: `${APP_NAME} - ระบบกลางของ ${COMPANY_SHORT} (Inventory Management)`,
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#1c1c1e",
    icons: [
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
