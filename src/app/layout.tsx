import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "StackTrace — Daily Engineering Trivia",
  description:
    "Give the rarest valid answer to open-ended software engineering prompts before the 25-second timer expires. Dig deeper down the production stack trace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} min-h-screen bg-[#0D1117] text-[#E6EDF3] antialiased selection:bg-[#58A6FF]/30 selection:text-[#E6EDF3]`}
      >
        {children}
      </body>
    </html>
  );
}
