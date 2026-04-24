import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Inconsolata, VT323 } from "next/font/google";
import { Providers } from "@/lib/components";
import { Toaster } from "@/lib/components/shadcn/sonner";
import { getToken } from "@/lib/auth-server";
import "./globals.css";

const rasterForge = localFont({
  src: [
    {
      path: "../lib/assets/fonts/RasterForge.ttf",
      weight: "700", // font-bold
      style: "normal",
    },
  ],
  variable: "--font-raster-forge-next",
});

const inconsolata = Inconsolata({
  subsets: ["latin", "latin-ext"],
  variable: "--font-mono-next",
});

const vt323 = VT323({
  weight: ["400"],
  variable: "--font-vt323-next",
});

// Giltinė display — RasterForge is loaded via @font-face in
// styles/giltine-tokens.css (src: /giltine/fonts/RasterForge.ttf).
// The display stack falls back to VT323/Roboto Mono until the TTF
// is dropped into public/giltine/fonts/.

export const metadata: Metadata = {
  title: "Giltinė Command Canvas",
  description: "System monitoring for Giltinė apps",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F1" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0B0B" },
  ],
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
        className={`${inconsolata.variable} ${vt323.variable} ${rasterForge.variable} antialiased`}
      >
        <Providers initialToken={token ?? null}>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
