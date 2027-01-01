"use client";

import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Soft 3D tilt on hover / pointer move.
 * Respects prefers-reduced-motion.
 */
export function TiltCard({
  children,
  className,
  maxTilt = 7,
  perspective = 900,
  scale = 1.02,
  glare = true,
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  perspective?: number;
  scale?: number;
  glare?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({
    transform: "perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)",
  });
  const [glareStyle, setGlareStyle] = useState<CSSProperties>({
    opacity: 0,
    background:
      "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.28), transparent 55%)",
  });
  const reduced = useRef(false);

  const onMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (reduced.current || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      const rotateY = (x - 0.5) * maxTilt * 2;
      const rotateX = (0.5 - y) * maxTilt * 2;

      setStyle({
        transform: `perspective(${perspective}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(${scale}, ${scale}, 1)`,
        transition: "transform 80ms ease-out",
      });

      if (glare) {
        setGlareStyle({
          opacity: 0.55,
          background: `radial-gradient(circle at ${x * 100}% ${y * 100}%, rgba(255,255,255,0.32), transparent 55%)`,
          transition: "opacity 120ms ease-out",
        });
      }
    },
    [maxTilt, perspective, scale, glare]
  );

  const onLeave = useCallback(() => {
    setStyle({
      transform: `perspective(${perspective}px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)`,
      transition: "transform 450ms cubic-bezier(0.22, 1, 0.36, 1)",
    });
    setGlareStyle((prev) => ({
      ...prev,
      opacity: 0,
      transition: "opacity 400ms ease",
    }));
  }, [perspective]);

  // Detect reduced motion once on mount
  useState(() => {
    if (typeof window !== "undefined") {
      reduced.current = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
    }
  });

  return (
    <div
      ref={ref}
      className={cn("relative will-change-transform", className)}
      style={style}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      {children}
      {glare && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-20 mix-blend-overlay"
          style={glareStyle}
        />
      )}
    </div>
  );
}
