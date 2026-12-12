import { Manrope, Cormorant_Garamond } from "next/font/google";
import { brandConfig, brandFontSubsets } from "@/lib/brand/config";

/** UI font — Latin Extended and Cyrillic Extended cover Uzbek and Russian glyphs. */
export const fontSans = Manrope({
  subsets: [...brandFontSubsets],
  variable: "--font-sans",
  display: "swap",
});

/** Display font — same script coverage, with swap to keep text visible during load. */
export const fontDisplay = Cormorant_Garamond({
  subsets: [...brandFontSubsets],
  weight: [...brandConfig.typography.displayWeights],
  style: [...brandConfig.typography.displayStyles],
  variable: "--font-display",
  display: "swap",
});
