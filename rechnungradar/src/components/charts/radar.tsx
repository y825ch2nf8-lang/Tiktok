"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { HIGH_CONFIDENCE, MEDIUM_CONFIDENCE } from "@/domain/confidence";
import { cn } from "@/lib/cn";
import { formatEuro } from "@/lib/format";
import { layoutRadar, nearestDot, RADAR, radiusFor, type RadarItem } from "./radar-layout";

const { cx, cy, radius } = RADAR;
const arc = (r: number) => `M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}`;
const wedge = (degrees: number) => {
  const angle = (degrees * Math.PI) / 180;
  return `M${cx} ${cy}L${cx - radius} ${cy}A${radius} ${radius} 0 0 0 ${cx - radius * Math.cos(angle)} ${cy + radius * Math.sin(angle)}Z`;
};

function Beam() {
  return (
    <>
      {[34, 22, 11].map((degrees) => (
        <path key={degrees} d={wedge(degrees)} className="fill-teal-500/12" />
      ))}
      <line x1={cx} y1={cy} x2={cx - radius} y2={cy} className="stroke-teal-500" strokeWidth={2} />
    </>
  );
}

function Rings() {
  return (
    <>
      <path d={`${arc(radius)}Z`} className="fill-sunken" />
      <path d={`${arc(radiusFor(HIGH_CONFIDENCE))}Z`} className="fill-teal-50" />
      {[radius, radiusFor(MEDIUM_CONFIDENCE), radiusFor(HIGH_CONFIDENCE)].map((r) => (
        <path key={r} d={arc(r)} fill="none" className="stroke-line-strong" strokeWidth={r === radius ? 1.5 : 1} />
      ))}
      <line x1={cx - radius} x2={cx + radius} y1={cy} y2={cy} className="stroke-line-strong" strokeWidth={1.5} />
    </>
  );
}

const pivot = { transformOrigin: `${cx}px ${cy}px` };

/** Radar während der Prüfung: Der Strahl sucht, bis das Ergebnis da ist. */
export function RadarScan({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${RADAR.width} ${RADAR.height}`} aria-hidden="true" className={cn("block w-full overflow-hidden", className)}>
      <Rings />
      <clipPath id="radar-halbkreis">
        <path d={`${arc(radius)}Z`} />
      </clipPath>
      <g clipPath="url(#radar-halbkreis)">
        <g className="animate-radar-scan" style={pivot}>
          <Beam />
        </g>
      </g>
    </svg>
  );
}

/**
 * Halbkreis-Radar der offenen Hinweise. Nah an der Mitte = sicher, großer Punkt = hoher Betrag.
 * Dieselben Angaben stehen als Text daneben und vollständig in der Hinweisliste.
 * Mit reveal läuft der Strahl einmal durch und lässt die Punkte nacheinander aufleuchten.
 */
export function Radar({ items, activeId, onActivate, reveal = false }: { items: RadarItem[]; activeId: string | null; onActivate: (id: string) => void; reveal?: boolean }) {
  const dots = useMemo(() => layoutRadar(items), [items]);
  const svg = useRef<SVGSVGElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [sweeping] = useState(() => reveal && items.length > 0);

  const locate = (event: PointerEvent, reach: number) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return null;
    const scale = RADAR.width / box.width;
    return nearestDot(dots, (event.clientX - box.left) * scale, (event.clientY - box.top) * scale, reach * scale);
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const target = dots[(index + step + dots.length) % dots.length];
    if (!target) return;
    onActivate(target.item.id);
    svg.current?.querySelector<SVGGElement>(`[data-dot="${CSS.escape(target.item.id)}"]`)?.focus();
  };

  const active = dots.some((dot) => dot.item.id === activeId) ? activeId : (dots[0]?.item.id ?? null);

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${RADAR.width} ${RADAR.height}`}
      role="group"
      aria-label={dots.length > 0 ? "Radar der offenen Hinweise. Mit den Pfeiltasten wechseln." : "Radar ohne offene Hinweise"}
      className={cn("block w-full touch-manipulation select-none", hovered && "cursor-pointer")}
      onClick={(event) => {
        const dot = locate(event as unknown as PointerEvent, 30);
        if (dot) onActivate(dot.item.id);
      }}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") setHovered(locate(event, 12)?.item.id ?? null);
      }}
      onPointerLeave={() => setHovered(null)}
    >
      <Rings />
      {sweeping && (
        <g className="animate-radar-sweep" style={pivot} aria-hidden="true">
          <Beam />
        </g>
      )}

      {dots.map((dot, index) => {
        const { item, x, y, size, sweep } = dot;
        const isActive = item.id === active;
        const highlighted = isActive || item.id === hovered;
        return (
          <g
            key={item.id}
            data-dot={item.id}
            role="button"
            tabIndex={isActive ? 0 : -1}
            aria-pressed={isActive}
            aria-label={`${item.title}, ${item.amount === null ? "ohne Betrag" : formatEuro(item.amount)}, ${Math.round(item.confidence)} Prozent sicher`}
            onFocus={() => onActivate(item.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn("pointer-events-none outline-none", sweeping && "animate-radar-dot")}
            style={sweeping ? { animationDelay: `${Math.round(sweep * 900)}ms` } : undefined}
          >
            {highlighted && <circle cx={x} cy={y} r={size + 4.5} fill="none" className="stroke-ink" strokeWidth={2} />}
            {item.amount === null ? (
              <circle cx={x} cy={y} r={size - 1.25} className="fill-surface stroke-amber-500" strokeWidth={2.5} />
            ) : (
              <circle cx={x} cy={y} r={size} className="fill-amber-500 stroke-surface" strokeWidth={1.5} />
            )}
          </g>
        );
      })}
    </svg>
  );
}
