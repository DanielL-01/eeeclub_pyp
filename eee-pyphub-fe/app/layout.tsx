import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "./components/providers";
import { NavBar } from "./components/nav-bar";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EEE PYP Hub",
  description: "Past year papers and student-written solutions, curated by NTU EEE Club",
  icons: { icon: "/eee-club-logo.png" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <Providers>
          <NavBar />
          {/* Each page owns its container so it can render full-bleed bands (banner, page headers). */}
          <main>{children}</main>
        </Providers>
      </body>
    </html>
  );
}
