import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.fulbopay.com"),
  applicationName: "FulboPay",
  title: "FulboPay | Pagá la cancha sin vueltas",
  description:
    "Organizá pagos de partidos de fútbol amateur con resumen en tiempo real.",
  manifest: "/manifest.webmanifest",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "FulboPay | Pagá la cancha sin vueltas",
    description:
      "Organizá pagos de partidos de fútbol amateur con resumen en tiempo real.",
    url: "https://www.fulbopay.com/",
    siteName: "FulboPay",
    locale: "es_PY",
    type: "website",
    images: [
      {
        url: "/fulbopay-football.png",
        width: 512,
        height: 512,
        alt: "FulboPay",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "FulboPay | Pagá la cancha sin vueltas",
    description:
      "Organizá pagos de partidos de fútbol amateur con resumen en tiempo real.",
    images: ["/fulbopay-football.png"],
  },
  appleWebApp: {
    capable: true,
    title: "FulboPay",
    statusBarStyle: "default",
  },
  verification: {
    google: "31SPtTIEmkZDZ-VKIKZP8q1FW0tiUHPviYgIYs8lpcc",
  },
  icons: {
    icon: "/fulbopay-football.png",
    apple: "/fulbopay-football.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#064e3b",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
