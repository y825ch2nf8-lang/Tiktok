import { describe, expect, it } from "vitest";
import { layoutRadar, MAX_DOTS, nearestDot, RADAR, radiusFor, type RadarItem } from "@/components/charts/radar-layout";

const items = (amount: number): RadarItem[] =>
  Array.from({ length: amount }, (_, index) => ({
    id: `hinweis-${index}`, title: `Hinweis ${index}`, group: `projekt-${index % 5}`, amount: index % 7 === 0 ? null : 90 + index * 137, confidence: 35 + ((index * 17) % 65),
  }));

const distance = (x: number, y: number) => Math.hypot(x - RADAR.cx, y - RADAR.cy);

describe("Radar", () => {
  it("setzt sichere Hinweise näher an die Mitte", () => {
    const radii = [0, 20, 40, 55, 70, 80, 95, 100].map(radiusFor);
    expect([...radii].sort((a, b) => b - a)).toEqual(radii);
    expect(radiusFor(-5)).toBe(radiusFor(0));
    expect(radiusFor(140)).toBe(radiusFor(100));
  });

  it.each([1, 5, 11, 20, 60])("zeigt %i Hinweise vollständig im Bild und ohne Überlappung", (amount) => {
    const dots = layoutRadar(items(amount));
    expect(dots).toHaveLength(Math.min(amount, MAX_DOTS));
    dots.forEach((dot, index) => {
      expect(dot.x - dot.size).toBeGreaterThanOrEqual(0);
      expect(dot.x + dot.size).toBeLessThanOrEqual(RADAR.width);
      expect(dot.y - dot.size).toBeGreaterThanOrEqual(0);
      expect(dot.y + dot.size).toBeLessThanOrEqual(RADAR.height);
      expect(distance(dot.x, dot.y)).toBeCloseTo(radiusFor(dot.item.confidence), 0);
      for (const other of dots.slice(index + 1)) expect(Math.hypot(dot.x - other.x, dot.y - other.y)).toBeGreaterThan((dot.size + other.size) * 0.75);
    });
  });

  it("lässt bei zu vielen Hinweisen die kleinsten weg und bleibt immer gleich", () => {
    const many = items(60);
    const shown = layoutRadar(many).map((dot) => dot.item.id);
    expect(shown).toContain("hinweis-59");
    expect(shown).not.toContain("hinweis-1");
    expect(layoutRadar([...many].reverse())).toEqual(layoutRadar(many));
  });

  it("findet den Punkt unter dem Finger", () => {
    const dots = layoutRadar(items(8));
    const [first] = dots;
    if (!first) throw new Error("Punkt fehlt");
    expect(nearestDot(dots, first.x + 1, first.y - 1, 12)?.item.id).toBe(first.item.id);
    expect(nearestDot(dots, -200, -200, 12)).toBeNull();
    expect(layoutRadar([])).toEqual([]);
  });
});
