import { Inter } from "next/font/google";
import type { Metadata } from "next";
import Script from "next/script";
import { AuthProvider } from "@/context/AuthContext";
import { LocaleProvider } from "@/components/providers/LocaleProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import "@/lib/fontawesome";
import "./globals.css";
import {
  CHUNK_RELOAD_KEY,
  LOCALE_STORAGE_KEY,
  THEME_STORAGE_KEY,
} from "@/lib/storage-keys";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pika · Painel administrativo",
  description: "Gestão de corridas, motoristas e passageiros Pika.",
  icons: {
    icon: [{ url: "/pika.png", type: "image/png" }],
    shortcut: "/pika.png",
    apple: "/pika.png",
  },
};

const themeInitScript = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var t=localStorage.getItem(k);if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark");}catch(e){}})();`;

const localeInitScript = `(function(){try{var k=${JSON.stringify(LOCALE_STORAGE_KEY)};var l=localStorage.getItem(k);if(l==="en")document.documentElement.lang="en";}catch(e){}})();`;

const chunkRecoveryScript = `(function(){var KEY=${JSON.stringify(CHUNK_RELOAD_KEY)};function bad(msg){msg=String(msg||"");return msg.indexOf("ChunkLoadError")>=0||msg.indexOf("Loading chunk")>=0||msg.indexOf("Failed to fetch dynamically imported module")>=0||msg.indexOf("Importing a module script failed")>=0||msg.indexOf("error loading dynamically imported module")>=0;}function reload(){try{if(sessionStorage.getItem(KEY)==="1")return;sessionStorage.setItem(KEY,"1");}catch(e){return;}var url=new URL(window.location.href);url.searchParams.set("_pika",String(Date.now()));window.location.replace(url.toString());}window.addEventListener("error",function(e){if(bad(e&&e.message))reload();var t=e&&e.target;if(t&&t.src&&String(t.src).indexOf("/_next/static/")>=0)reload();},true);window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;var msg=(r&&(r.message||r.name))||r||"";if(bad(msg))reload();});})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full font-sans">
        <Script id="pika-theme-init" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
        <Script id="pika-locale-init" strategy="beforeInteractive">
          {localeInitScript}
        </Script>
        <Script id="pika-chunk-recovery" strategy="beforeInteractive">
          {chunkRecoveryScript}
        </Script>
        <ThemeProvider>
          <LocaleProvider>
            <AuthProvider>{children}</AuthProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
