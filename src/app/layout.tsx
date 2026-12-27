import type { Metadata } from "next";
import { Cairo, Space_Grotesk } from "next/font/google";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
});

export const metadata: Metadata = {
  title: "EduVault | Private Learning",
  description: "Secure, personalized learning sessions.",
};

const RootLayout = ({ children }: Readonly<{ children: React.ReactNode }>) => (
  <html lang="ar" dir="rtl">
    <head>
      <meta
        httpEquiv="Content-Security-Policy"
        content="default-src * 'unsafe-inline' 'unsafe-eval'; img-src * data: blob: https://drive.google.com https://*.google.com https://*.googleusercontent.com; frame-src * https://drive.google.com https://*.google.com;"
      />
    </head>
    <body className={`${cairo.variable} ${spaceGrotesk.variable}`}>{children}</body>
  </html>
);

export default RootLayout;
