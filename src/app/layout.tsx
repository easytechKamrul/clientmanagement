import type { Metadata } from "next";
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
  metadataBase: new URL("https://www.easytech.org.uk"),
  title: {
    default: "EASY TECH LONDON LTD | UK Delivery Driver Account & Support",
    template: "%s | EASY TECH LONDON LTD",
  },
  description:
    "EASY TECH LONDON LTD supports UK delivery drivers, taxi operators and working professionals with delivery account creation and recovery, Just Eat zone change, driver sick pay and injury claims guidance, insurance and flexible vehicle rental.",
  keywords: [
    "UK delivery driver account support",
    "Just Eat account recovery",
    "Deliveroo account support",
    "Uber Eats driver support",
    "Just Eat zone change",
    "driver sick pay claims UK",
    "delivery driver injury claims",
    "driver insurance UK",
    "vehicle rental for drivers London",
    "Easy Tech London",
  ],
  authors: [{ name: "EASY TECH LONDON LTD" }],
  creator: "EASY TECH LONDON LTD",
  publisher: "EASY TECH LONDON LTD",
  category: "Business Services",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: "https://www.easytech.org.uk/",
    siteName: "EASY TECH LONDON LTD",
    title: "EASY TECH LONDON LTD | UK Delivery Driver Account & Support",
    description:
      "Delivery driver account recovery, Just Eat zone change, sick pay and injury claims guidance, insurance and vehicle rental support across the UK.",
    images: [{ url: "/Easy%20Tech%20solution%20logo.png", alt: "EASY TECH LONDON LTD logo" }],
  },
  twitter: {
    card: "summary",
    title: "EASY TECH LONDON LTD | UK Delivery Driver Account & Support",
    description:
      "Delivery driver account recovery, Just Eat zone change, sick pay and injury claims guidance, insurance and vehicle rental support across the UK.",
    images: ["/Easy%20Tech%20solution%20logo.png"],
  },
  icons: {
    icon: "/Easy%20Tech%20solution%20logo.png",
    shortcut: "/Easy%20Tech%20solution%20logo.png",
    apple: "/Easy%20Tech%20solution%20logo.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en-GB"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Facebook Domain Verification Tag */}
        <meta name="facebook-domain-verification" content="zntplbbc60432ad01mr1o4v2gy1njv" />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}