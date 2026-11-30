import type { Metadata } from "next";
import { Inter, Bebas_Neue } from "next/font/google";
import "./globals.css";

import Navbar from "@/components/layout/navbar/Navbar";
import LoaderWrapper from "@/components/layout/LoaderWrapper";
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
  metadataBase: new URL("https://fuelhousedxb.com"),
  title: {
    default: "Fuel House | Premium Fitness Club",
    template: "%s | Fuel House",
  },
  description:
    "Fuel House is Dubai's premium destination for strength, performance, transformation, and personal training.",
  keywords: [
    "Fuel House",
    "Gym Dubai",
    "Fitness",
    "Personal Training",
    "Strength",
    "Bodybuilding",
    "Cross Training",
  ],
  authors: [{ name: "Fuel House" }],
  creator: "Fuel House",
  publisher: "Fuel House",
  openGraph: {
    title: "Fuel House",
    description:
      "Premium Fitness Experience in Dubai.",
    url: "https://fuelhousedxb.com",
    siteName: "Fuel House",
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
        {/* Initial Website Loader */}
        <LoaderWrapper />

        {/* Main Navigation */}
        {/* <Navbar /> */}

        {/* Main Content */}
        <main className="relative min-h-screen">
          {children}
        </main>
      </body>
    </html>
  );
}