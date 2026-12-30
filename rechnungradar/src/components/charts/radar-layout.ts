export interface RadarItem {
  id: string;
  title: string;
  /** Hinweise eines Projekts liegen nebeneinander. */
  group: string;
  amount: number | null;
  /** 0 bis 100 */
  confidence: number;
}

export interface RadarDot {
  item: RadarItem;
  x: number;
  y: number;
  size: number;
  /** 0 = links, 1 = rechts. Steuert, wann der Suchstrahl den Punkt trifft. */
  sweep: number;
}

export const RADAR = { width: 360, height: 192, cx: 180, cy: 182, radius: 172 } as const;

const MARGIN = 0.16; // Bogenmaß: Abstand zur Grundlinie
/** Mehr Punkte wären auf einem Handy nicht mehr zu treffen. */
export const MAX_DOTS = 36;

/**
 * Je sicherer, desto näher an der Mitte. Die meisten Hinweise liegen über 75 Prozent,
 * deshalb bekommt dieser Bereich mehr Platz als eine gleichmäßige Teilung.
 */
const SCALE: Array<[confidence: number, share: number]> = [[0, 0.97], [30, 0.94], [55, 0.76], [80, 0.54], [100, 0.16]];

export function radiusFor(confidence: number): number {
  const value = Math.min(100, Math.max(0, confidence));
  const index = Math.max(1, SCALE.findIndex(([limit]) => value <= limit));
  const [fromValue, fromShare] = SCALE[index - 1] ?? [0, 1];
  const [toValue, toShare] = SCALE[index] ?? [100, 0];
  return RADAR.radius * (fromShare + ((toShare - fromShare) * (value - fromValue)) / (toValue - fromValue));
}

/** Mischt die Reihenfolge innerhalb eines Projekts, damit die Punkte nicht wie eine Perlenkette aussehen. */
function shuffleKey(id: string): number {
  let hash = 7;
  for (let index = 0; index < id.length; index += 1) hash = Math.imul(hash ^ id.charCodeAt(index), 0x5bd1e995) ^ (hash >>> 13);
  return hash >>> 0;
}

/** Verteilt die Punkte auf dem Halbkreis. Gleiche Eingabe ergibt immer dasselbe Bild. */
export function layoutRadar(items: RadarItem[]): RadarDot[] {
  const shown = [...items]
    .sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0) || b.confidence - a.confidence || a.id.localeCompare(b.id))
    .slice(0, MAX_DOTS)
    .sort((a, b) => a.group.localeCompare(b.group) || shuffleKey(a.id) - shuffleKey(b.id));
  const largest = Math.max(1, ...shown.map((item) => item.amount ?? 0));
  const crowd = shown.length > 20 ? 0.75 : 1;

  const dots = shown.map((item, index) => ({
    item,
    // Fläche proportional zum Betrag, sonst wirken große Beträge übertrieben groß.
    size: (item.amount === null ? 6 : 5.5 + 10.5 * Math.sqrt(item.amount / largest)) * crowd,
    distance: radiusFor(item.confidence),
    angle: MARGIN + ((Math.PI - 2 * MARGIN) * (index + 0.5)) / shown.length,
  }));

  // Überlappungen auflösen: Der Abstand zur Mitte bleibt, weil er etwas aussagt. Nur der Winkel weicht aus.
  for (let round = 0; round < 120; round += 1) {
    let moved = false;
    for (let i = 0; i < dots.length; i += 1) {
      for (let j = i + 1; j < dots.length; j += 1) {
        const a = dots[i];
        const b = dots[j];
        if (!a || !b) continue;
        const gap = Math.hypot(a.distance * Math.cos(a.angle) - b.distance * Math.cos(b.angle), a.distance * Math.sin(a.angle) - b.distance * Math.sin(b.angle));
        const overlap = a.size + b.size + 5 - gap;
        if (overlap <= 0) continue;
        const step = overlap / (2 * Math.max(40, (a.distance + b.distance) / 2));
        const [left, right] = a.angle <= b.angle ? [a, b] : [b, a];
        left.angle = Math.max(MARGIN, left.angle - step);
        right.angle = Math.min(Math.PI - MARGIN, right.angle + step);
        moved = true;
      }
    }
    if (!moved) break;
  }

  return dots.map(({ item, size, distance, angle }) => ({
    item,
    size,
    x: RADAR.cx - distance * Math.cos(angle),
    y: RADAR.cy - distance * Math.sin(angle),
    sweep: angle / Math.PI,
  }));
}

/** Nächster Punkt zu einer Stelle. So trifft man auch kleine Punkte mit dem Finger. */
export function nearestDot(dots: RadarDot[], x: number, y: number, reach: number): RadarDot | null {
  let best: RadarDot | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const dot of dots) {
    const gap = Math.hypot(dot.x - x, dot.y - y) - dot.size;
    if (gap < distance) [best, distance] = [dot, gap];
  }
  return distance <= reach ? best : null;
}
