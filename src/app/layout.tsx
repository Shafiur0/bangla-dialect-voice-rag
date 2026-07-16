import type { Metadata } from "next";
import { Hind_Siliguri, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const hindSiliguri = Hind_Siliguri({
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["bengali"],
  variable: "--font-hind-siliguri",
});

export const metadata: Metadata = {
  title: "DialectSathi - বাংলা উপভাষা-সচেতন এআই সহকারী",
  description: "একটি চ্যাট ইন্টারফেস যা স্ট্যান্ডার্ড বাংলা এবং বিভিন্ন আঞ্চলিক উপভাষা বুঝতে ও কথা বলতে পারে।",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" className="dark">
      <body
        className={`${inter.variable} ${hindSiliguri.variable} font-sans antialiased bg-slate-950 text-slate-100 min-h-screen`}
      >
        {children}
      </body>
    </html>
  );
}
