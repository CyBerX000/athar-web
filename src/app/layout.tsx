import type { Metadata, Viewport } from "next";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "./globals.css";
import DemoBar from "@/components/DemoBar";
import LiveNotify from "@/components/LiveNotify";
import ThyonFloat from "@/components/ThyonFloat";
import { SITE_URL } from "@/lib/site";

const DESC = "سيرة ذاتية متوافقة مع ATS ورسالة تغطية على مقاس الوظيفة، بالعربية والإنجليزية.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "أثر | ATHAR",
  description: DESC,
  applicationName: "أثر",
  openGraph: {
    type: "website",
    locale: "ar_SA",
    siteName: "أثر | ATHAR",
    title: "أثر | ATHAR — اترك أثرك في وظيفتك القادمة",
    description: DESC,
    url: "/",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "أثر | ATHAR — سيرة متوافقة مع ATS ورسالة تغطية" }],
  },
  twitter: { card: "summary_large_image", title: "أثر | ATHAR — اترك أثرك في وظيفتك القادمة", description: DESC, images: ["/og.jpg"] },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "أثر", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/icon-32.png", sizes: "32x32" }, { url: "/icons/icon-192.png", sizes: "192x192" }],
    apple: "/icons/icon-180.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A1A33",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// يطبّق الوضع المحفوظ أو وضع الجهاز قبل الرسم لمنع الوميض
const swScript = `if('serviceWorker' in navigator&&location.hostname!=='localhost'){addEventListener('load',function(){navigator.serviceWorker.register('/sw.js')})}`;
const themeScript = `(function(){try{var t=localStorage.getItem('athar-theme');if(!t){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <DemoBar />
        <LiveNotify />
        <ThyonFloat />
        {children}
        <script dangerouslySetInnerHTML={{ __html: swScript }} />
      </body>
    </html>
  );
}
