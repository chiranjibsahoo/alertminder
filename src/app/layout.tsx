import React, { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { AppShell } from "@/components/AppShell";
// UI-V2 START
import "@/styles/v2/v2.css";
import { UiModeShell } from "@/components/v2/UiModeShell";
import { AppShellSwitch } from "@/components/v2/AppShellSwitch";
// UI-V2 END

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#2563EB",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "AlertMinder — Smart Alerts. Daily Tools.",
  description:
    "Synced Personal Alert, Quick Custom Time Reminder & Daily Utility PWA + Mobile App.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/logo.svg",
    apple: "/icons/icon-192.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* UI-V2 START */}
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem('am_v2_theme')||'light';var h=new Date().getHours();var t=m==='dark'||(m==='clock'&&(h>=19||h<6))?'dark':'light';document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`,
          }}
        />
      </head>
      {/* UI-V2 END */}
      <body className="min-h-full text-slate-900">
        <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
          {/* UI-V2 START */}
          <UiModeShell>
          {/* UI-V2 END */}
            <AuthProvider>
              {/* UI-V2 START */}
              <AppShellSwitch classic={<AppShell>{children}</AppShell>}>
                {children}
              </AppShellSwitch>
              {/* UI-V2 END */}
            </AuthProvider>
          {/* UI-V2 START */}
          </UiModeShell>
          {/* UI-V2 END */}
        </Suspense>
      </body>
    </html>
  );
}
