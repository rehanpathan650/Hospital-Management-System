import { headers } from "next/headers";
import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Atkinson_Hyperlegible_Mono, Instrument_Serif } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { MotionProvider } from "@/components/motion";
import "./globals.css";
import { PRODUCT } from "@/lib/hospitals";

// Atkinson Hyperlegible (Braille Institute) is designed to keep letters and figures distinct for low-vision readers.
const atkinson = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-atkinson", display: "swap", adjustFontFallback: false, fallback: ["system-ui", "Segoe UI", "sans-serif"] });
const atkinsonMono = Atkinson_Hyperlegible_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-atkinson-mono", display: "swap", adjustFontFallback: false, fallback: ["ui-monospace", "Consolas", "monospace"] });
const display = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-display-serif", display: "swap" });

export const metadata: Metadata = {
  title: { default: PRODUCT, template: `%s · ${PRODUCT}` },
  description: "OPD, inpatient, lab, pharmacy and billing for community hospitals.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f1c31", interactiveWidget: "resizes-content" };

// Applies the staff "Reduce motion" preference before first paint (OS setting is honoured separately).
const reduceMotionBoot = `try{if(localStorage.getItem("hms-reduce-motion")==="1")document.documentElement.dataset.reduceMotion="true"}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en-IN" className={`${atkinson.variable} ${atkinsonMono.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: reduceMotionBoot }} />
      </head>
      <body className="min-h-dvh">
        <MotionProvider>
          <ToastProvider>{children}</ToastProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
