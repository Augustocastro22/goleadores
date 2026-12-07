import { Anton, Instrument_Serif } from "next/font/google";

/** Números y títulos gigantes del resumen de temporada. */
export const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-anton" });

/** Las frases en itálica ("este fue tu año"). */
export const serif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-serif-resumen",
});
