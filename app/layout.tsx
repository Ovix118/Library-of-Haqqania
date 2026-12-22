import type { Metadata, Viewport } from "next";
import { Noto_Nastaliq_Urdu, Noto_Naskh_Arabic, IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AppUpdateBanner from "@/components/AppUpdateBanner";
import OpeningSplash from "@/components/OpeningSplash";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { OfflineNotice } from "@/components/PWAInstallButton";

const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-nastaliq-v", display: "swap" });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], weight: ["400", "600", "700"], variable: "--font-naskh-v", display: "swap" });
const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-arabic-v", display: "swap" });
const latin = Inter({ subsets: ["latin"], variable: "--font-latin-v", display: "swap" });

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://haqqanialibrary.edu.pk");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "کتب خانہ دار العلوم حقانیہ | Darul Uloom Haqqania Central Library Catalogue",
    template: "%s | کتب خانہ دار العلوم حقانیہ",
  },
  description:
    "Official digital catalogue and reference portal for the Central Library of Jamia Darul Uloom Haqqania, Akora Khattak. Search classical Islamic texts, Hadith, Fiqh, Tafsir, rare manuscripts, and available library copies in Urdu, Arabic, and English.",
  keywords: [
    "Darul Uloom Haqqania",
    "Haqqania Library",
    "Akora Khattak",
    "Islamic Library",
    "Hadith",
    "Fiqh",
    "Tafsir",
    "Islamic Manuscripts",
    "کتب خانہ دار العلوم حقانیہ",
    "جامعہ حقانیہ",
    "ماہنامہ الحق",
  ],
  openGraph: {
    type: "website",
    locale: "ur_PK",
    alternateLocale: ["ar_SA", "en_US"],
    url: siteUrl,
    siteName: "کتب خانہ دار العلوم حقانیہ",
    title: "کتب خانہ دار العلوم حقانیہ | Library Catalogue",
    description: "Search 25,000+ classical and contemporary Islamic texts at Jamia Darul Uloom Haqqania Central Library, Akora Khattak.",
  },
  twitter: {
    card: "summary_large_image",
    title: "کتب خانہ دار العلوم حقانیہ",
    description: "Official digital catalogue for Darul Uloom Haqqania Central Library, Akora Khattak.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/favicon.ico" }],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Haqqania Library",
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#134E3A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const libraryStructuredData = {
    "@context": "https://schema.org",
    "@type": "Library",
    name: "کتب خانہ دار العلوم حقانیہ",
    alternateName: "Central Library, Darul Uloom Haqqania",
    url: siteUrl,
    logo: `${siteUrl}/icon.svg`,
    image: `${siteUrl}/icons/icon-512x512.png`,
    description:
      "Official digital library catalogue of Jamia Darul Uloom Haqqania, Akora Khattak, preserving classical and contemporary Islamic scholarship since 1947.",
    address: {
      "@type": "PostalAddress",
      streetAddress: "GT Road",
      addressLocality: "Akora Khattak",
      addressRegion: "Khyber Pakhtunkhwa",
      postalCode: "24050",
      addressCountry: "PK",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: 33.9961,
      longitude: 72.2289,
    },
    founder: {
      "@type": "Person",
      name: "Maulana Abdul Haq",
    },
    foundingDate: "1947",
    sameAs: ["https://alhaq.jamiahaqqania.edu.pk/"],
    availableLanguage: ["Urdu", "Arabic", "English", "Persian", "Pashto"],
  };

  const faqStructuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "How can I search the Darul Uloom Haqqania Library catalogue?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "You can search the digital catalogue instantly by book title, author, publisher, subject, or rack number in Urdu, Arabic, or English using the search bar on the homepage.",
        },
      },
      {
        "@type": "Question",
        name: "What collection subjects are available in the library?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "The library houses over 25,000 volumes across Tafsir, Usul al-Tafsir, Hadith commentaries, Fiqh, Fatawa, Aqaid, Islamic History, Arabic grammar, literature, and rare manuscripts.",
        },
      },
      {
        "@type": "Question",
        name: "How can I donate books or Waqf to the library?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "You can submit a book donation request online via the 'Book Donation / Waqf' page by providing donor details and book specifications for librarian review.",
        },
      },
      {
        "@type": "Question",
        name: "What are the library opening hours?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "The library is open Saturday through Thursday across morning, afternoon, and evening sessions (closed on Fridays).",
        },
      },
    ],
  };

  return (
    <html
      lang="ur"
      dir="rtl"
      suppressHydrationWarning
      className={`${nastaliq.variable} ${naskh.variable} ${arabic.variable} ${latin.variable}`}
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(libraryStructuredData) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqStructuredData) }}
        />
      </head>
      <body suppressHydrationWarning className="flex min-h-screen flex-col">
        <I18nProvider>
          <OpeningSplash />
          <AnalyticsTracker />
          <ServiceWorkerRegister />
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
