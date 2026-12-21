import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Grot Bot · 自動發文",
  description: "連接 X 與你的寫作模型，自動整理熱門討論、起草並發布原創觀點。",
  icons: { icon: "/radar-icon.png" }
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
