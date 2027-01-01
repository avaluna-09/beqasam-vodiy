"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Decorative floating 3D geometric accents for the Hero.
 * Pure CSS + light parallax on mouse. Disabled under reduced-motion.
 */
export function Hero3DAccents({
  className,
}: {
  className?: string;
}) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    setEnabled(true);

    const onMove = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth - 0.5) * 2;
      const y = (e.clientY / window.innerHeight - 0.5) * 2;
      setOffset({ x, y });
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  if (!enabled) return null;

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-[1] overflow-hidden",
        className
      )}
      aria-hidden
    >
      {/* Large soft plane */}
      <div
        className="absolute -right-[8%] top-[18%] hidden h-[340px] w-[340px] border border-bronze/25 bg-cream/20 backdrop-blur-[1px] lg:block"
        style={{
          transform: `perspective(1200px) rotateX(${12 + offset.y * 4}deg) rotateY(${-18 + offset.x * 6}deg) translate3d(${offset.x * 12}px, ${offset.y * 8}px, 0)`,
          transition: "transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />

      {/* Thin floating frame */}
      <div
        className="absolute left-[6%] top-[28%] hidden h-40 w-40 border border-champagne/50 lg:block"
        style={{
          transform: `perspective(1000px) rotateX(${-8 + offset.y * 5}deg) rotateY(${14 + offset.x * 7}deg) translate3d(${offset.x * -10}px, ${offset.y * 6}px, 40px)`,
          transition: "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />

      {/* Small bronze square */}
      <div
        className="absolute bottom-[22%] right-[18%] hidden h-16 w-16 border border-bronze/40 bg-bronze/10 lg:block"
        style={{
          transform: `perspective(900px) rotateX(${6 + offset.y * 8}deg) rotateY(${-10 + offset.x * 9}deg) translate3d(${offset.x * 14}px, ${offset.y * -10}px, 20px)`,
          transition: "transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />

      {/* Vertical hairline that slightly tilts */}
      <div
        className="absolute left-[42%] top-[12%] hidden h-[55%] w-px origin-top bg-bronze/20 lg:block"
        style={{
          transform: `rotate(${offset.x * 3}deg) translateX(${offset.x * 6}px)`,
          transition: "transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
    </div>
  );
}
