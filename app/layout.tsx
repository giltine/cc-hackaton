import type { Metadata, Viewport } from "next";
import { Roboto_Mono, VT323 } from "next/font/google";
import { Providers } from "@/lib/components";
import { Toaster } from "@/lib/components/shadcn/sonner";
import { getToken } from "@/lib/auth-server";
import "./globals.css";

// Giltinė mono — carries latin-ext for Lithuanian diacritics (ė, ą, š, č).
const robotoMono = Roboto_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono-next",
  display: "swap",
});

const vt323 = VT323({
  weight: ["400"],
  variable: "--font-vt323-next",
  display: "swap",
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
      <body className={`${robotoMono.variable} ${vt323.variable} antialiased`}>
        <Providers initialToken={token ?? null}>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
