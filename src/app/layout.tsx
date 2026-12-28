import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk } from "next/font/google";
import "./globals.css";

const main = Familjen_Grotesk({ variable: "--font-main", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "Askable: can AI answer questions about your business?",
  description: "Check whether your website answers the questions customers ask AI assistants, see what is missing, and get the fixes written for you.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f2fa" },
    { media: "(prefers-color-scheme: dark)", color: "#190e2b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${main.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
