"use client";

import { useEffect, useState } from "react";

export interface DeviceCapabilities {
  isMobile: boolean;
  prefersReducedMotion: boolean;
  isFinePointer: boolean;
  mounted: boolean;
}

export function useDeviceCapabilities(): DeviceCapabilities {
  const [caps, setCaps] = useState<DeviceCapabilities>({
    isMobile: false,
    prefersReducedMotion: false,
    isFinePointer: false,
    mounted: false,
  });

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 767px)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointerQuery = window.matchMedia("(pointer: fine)");

    const update = () => {
      setCaps({
        isMobile: mobileQuery.matches,
        prefersReducedMotion: motionQuery.matches,
        isFinePointer: pointerQuery.matches,
        mounted: true,
      });
    };

    update();
    mobileQuery.addEventListener("change", update);
    motionQuery.addEventListener("change", update);
    pointerQuery.addEventListener("change", update);

    return () => {
      mobileQuery.removeEventListener("change", update);
      motionQuery.removeEventListener("change", update);
      pointerQuery.removeEventListener("change", update);
    };
  }, []);

  return caps;
}
