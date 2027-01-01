import { createContext, useContext, type ReactNode } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

export interface Buehne {
  /** Breite und Höhe des Bilds. */
  b: number;
  h: number;
  /** Hochkant für TikTok, Reels und Shorts. */
  hoch: boolean;
  /** Filmzeit in Sekunden, überall dieselbe Uhr. */
  t: number;
}

const Kontext = createContext<Buehne | null>(null);

export function BuehneRahmen({ children }: { children: ReactNode }) {
  const bild = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  return <Kontext.Provider value={{ b: width, h: height, hoch: height > width, t: bild / fps }}>{children}</Kontext.Provider>;
}

export function useBuehne(): Buehne {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("Nur innerhalb von BuehneRahmen verwenden.");
  return wert;
}
