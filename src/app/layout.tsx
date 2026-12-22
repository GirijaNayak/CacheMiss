import type { Metadata } from "next";
import { JetBrains_Mono, Silkscreen, Space_Grotesk } from "next/font/google";
import "./globals.css";

const silkscreen = Silkscreen({
  variable: "--font-silkscreen",
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  weight: ["500", "700"],
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "CacheMiss — Daily Rarity Trivia for Software Engineers",
  description:
    "Common answers stay on the surface. Rarer answers dive deeper down the pixel-art computing stack before the 25-second clock runs dry.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${silkscreen.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} min-h-screen bg-[#070b14] text-[#E6EDF3] antialiased selection:bg-[#38BDF8]/30 selection:text-[#E6EDF3]`}
      >
        {children}
        <div aria-hidden="true" className="crt-scanlines" />
      </body>
    </html>
  );
}
