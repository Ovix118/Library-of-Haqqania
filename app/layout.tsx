import type { Metadata, Viewport } from "next";
import { Noto_Nastaliq_Urdu, Noto_Naskh_Arabic, IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AppUpdateBanner from "@/components/AppUpdateBanner";
import OpeningSplash from "@/components/OpeningSplash";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import { OfflineNotice } from "@/components/PWAInstallButton";

const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-nastaliq-v", display: "swap" });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], weight: ["400", "600", "700"], variable: "--font-naskh-v", display: "swap" });
const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-arabic-v", display: "swap" });
const latin = Inter({ subsets: ["latin"], variable: "--font-latin-v", display: "swap" });

export const metadata: Metadata = {
  title: "کتب خانہ دار العلوم حقانیہ | Library Catalogue",
  description: "Search the Darul Uloom Haqqania library catalogue and see which books are available.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Haqqania Library",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#134E3A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ur"
      dir="rtl"
      suppressHydrationWarning
      className={`${nastaliq.variable} ${naskh.variable} ${arabic.variable} ${latin.variable}`}
    >
      <body suppressHydrationWarning className="flex min-h-screen flex-col">
        <I18nProvider>
          <OpeningSplash />
          <AnalyticsTracker />
          <AppUpdateBanner />
          <Header />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">{children}</main>
          <Footer />
          <OfflineNotice />
        </I18nProvider>
      </body>
    </html>
  );
}
