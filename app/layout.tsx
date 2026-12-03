import type { Metadata } from "next";
import { Inter, Bebas_Neue } from "next/font/google";
import "./globals.css";

import Loader from "@/components/Loader";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const bebas = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-bebas",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://roshan-zamry.vercel.app"),
  title: {
    default: "Roshan Zamry | Software Engineer",
    template: "%s | Roshan Zamry",
  },
  description:
    "Roshan Zamry is a software engineer based in Dubai, specializing in web development and design.",
  keywords: [
    "Roshan Zamry",
    "Software Engineer",
    "Web Development",
    "Design",
    "Dubai",
    "Bodybuilding",
    "Cross Training",
  ],
  authors: [{ name: "Roshan Zamry" }],
  creator: "Roshan Zamry",
  publisher: "Roshan Zamry",
  openGraph: {
    title: "Roshan Zamry",
    description: "Software Engineer based in Dubai.",
    url: "https://roshanzamry.com",
    siteName: "Roshan Zamry",
    locale: "en_US",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/icons/favicon.ico",
    shortcut: "/icons/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`
          ${inter.variable}
          ${bebas.variable}
          antialiased
          bg-black
          text-white
          overflow-x-hidden
        `}
      >
        {/* Initial Website Loader (Digital Desk) */}
        <Loader />

        {/* Main Content */}
        <main className="relative min-h-screen">{children}</main>
      </body>
    </html>
  );
}
