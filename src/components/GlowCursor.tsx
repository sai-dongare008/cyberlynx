"use client";

import { useEffect, useRef, useState } from "react";
import { useDeviceCapabilities } from "@/hooks/useDeviceCapabilities";

export default function GlowCursor() {
  const { mounted, isFinePointer, prefersReducedMotion } =
    useDeviceCapabilities();
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(false);

  const active = mounted && isFinePointer && !prefersReducedMotion;

  useEffect(() => {
    if (!active) {
      document.body.classList.remove("custom-cursor-enabled");
      return;
    }

    document.body.classList.add("custom-cursor-enabled");

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let rafId = 0;

    const handleMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) setVisible(true);

      const target = e.target as HTMLElement | null;
      const interactive = Boolean(
        target?.closest("a, button, input, textarea, select, [role='button']")
      );
      setHovered(interactive);
    };

    const handleLeave = () => setVisible(false);

    const animate = () => {
      currentX += (targetX - currentX) * 0.16;
      currentY += (targetY - currentY) * 0.16;

      if (innerRef.current) {
        innerRef.current.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%)`;
      }
      if (outerRef.current) {
        outerRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%) scale(${hovered ? 1.55 : 1})`;
      }

      rafId = window.requestAnimationFrame(animate);
    };

    window.addEventListener("mousemove", handleMove, { passive: true });
    document.addEventListener("mouseleave", handleLeave);
    rafId = window.requestAnimationFrame(animate);

    return () => {
      document.body.classList.remove("custom-cursor-enabled");
      window.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseleave", handleLeave);
      window.cancelAnimationFrame(rafId);
    };
  }, [active, hovered, visible]);

  if (!active || !visible) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[80]">
      <div
        ref={outerRef}
        className="fixed top-0 left-0 h-10 w-10 rounded-full border border-[#5B6CFF]/70 bg-[radial-gradient(circle,rgba(255,122,69,0.22),rgba(91,108,255,0.14)_60%,transparent_75%)] shadow-[0_0_28px_rgba(91,108,255,0.45)] transition-transform duration-150 ease-out"
      />
      <div
        ref={innerRef}
        className="fixed top-0 left-0 h-2.5 w-2.5 rounded-full bg-[#FF7A45] shadow-[0_0_16px_rgba(255,122,69,0.95)]"
      />
    </div>
  );
}
