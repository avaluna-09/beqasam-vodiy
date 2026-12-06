import { Manrope, Cormorant_Garamond } from "next/font/google";

/** UI font — full Cyrillic + Latin support */
export const fontSans = Manrope({
  subsets: ["latin", "cyrillic"],
  variable: "--font-sans",
  display: "swap",
});

/** Editorial display font — full Cyrillic + Latin support */
export const fontDisplay = Cormorant_Garamond({
  subsets: ["latin", "cyrillic"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});