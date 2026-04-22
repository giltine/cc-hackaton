import type { Metadata, Viewport } from "next";
import { Inconsolata, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/lib/components";
import { Toaster } from "@/lib/components/shadcn/sonner";
import { getToken } from "@/lib/auth-server";
import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-sans",
});

const fontMono = Inconsolata({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Giltinė Command Canvas",
  description: "System monitoring for Giltinė apps",
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const token = await getToken();
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${jetbrainsMono.variable} ${fontMono.variable} antialiased`}
      >
        <Providers initialToken={token ?? null}>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
