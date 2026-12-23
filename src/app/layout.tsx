import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "IHSG Scanner — Analisa Teknikal, BOW, Volume & Elliott Wave BEI",
  description:
    "Screener saham IHSG (BEI) untuk mendeteksi peluang entry teknikal: Buy on Weakness (BOW), Buy on Breakout (BOB), Akumulasi, estimasi Elliott Wave, dan kalkulator lot Rupiah.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans bg-[#F7F8FA] text-[#111827] antialiased selection:bg-[#00AA5B]/15 selection:text-[#008A49]">
        {children}
      </body>
    </html>
  );
}
