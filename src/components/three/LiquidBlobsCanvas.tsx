"use client";

import { useRef, useMemo, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, MeshDistortMaterial, Sparkles } from "@react-three/drei";
import * as THREE from "three";

interface LiquidBlobsSceneProps {
  isMobile: boolean;
  prefersReducedMotion: boolean;
}

function IridescentBlobs({
  isMobile,
  prefersReducedMotion,
}: LiquidBlobsSceneProps) {
  const groupRef = useRef<THREE.Group>(null);
  const primaryRef = useRef<THREE.Mesh>(null);
  const secondaryRef = useRef<THREE.Mesh>(null);
  const tertiaryRef = useRef<THREE.Mesh>(null);
  const scrollRatio = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onScroll = () => {
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      scrollRatio.current = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };
    const onPointerMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  const segments = isMobile ? 28 : 64;

  const primaryScale = useMemo(() => (isMobile ? 1.55 : 2.1), [isMobile]);

  useFrame((state, delta) => {
    if (prefersReducedMotion) return;

    const elapsed = state.clock.getElapsedTime();
    const targetRotY =
      pointer.current.x * 0.42 + scrollRatio.current * Math.PI * 1.1;
    const targetRotX = pointer.current.y * 0.25 + scrollRatio.current * 0.45;

    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        targetRotY,
        Math.min(1, delta * 2.5)
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        targetRotX,
        Math.min(1, delta * 2.5)
      );
    }

    if (primaryRef.current) {
      primaryRef.current.rotation.z = elapsed * 0.08;
    }
    if (secondaryRef.current) {
      secondaryRef.current.rotation.y = elapsed * 0.14;
      secondaryRef.current.position.y =
        1.25 + Math.sin(elapsed * 0.65) * 0.22;
    }
    if (tertiaryRef.current) {
      tertiaryRef.current.rotation.x = elapsed * 0.12;
      tertiaryRef.current.position.y =
        -1.35 + Math.cos(elapsed * 0.55) * 0.2;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Main glassy liquid iridescent sphere */}
      <Float
        speed={prefersReducedMotion ? 0 : 1.4}
        rotationIntensity={prefersReducedMotion ? 0 : 0.35}
        floatIntensity={prefersReducedMotion ? 0 : 0.5}
      >
        <mesh ref={primaryRef} scale={primaryScale} position={[0.3, 0, -0.4]}>
          <sphereGeometry args={[1, segments, segments]} />
          <MeshDistortMaterial
            color="#101325"
            emissive="#1a1236"
            emissiveIntensity={0.45}
            roughness={0.08}
            metalness={0.82}
            clearcoat={1}
            clearcoatRoughness={0.06}
            iridescence={1}
            iridescenceIOR={1.55}
            iridescenceThicknessRange={[180, 720]}
            distort={prefersReducedMotion ? 0 : 0.42}
            speed={prefersReducedMotion ? 0 : 1.65}
          />
        </mesh>
      </Float>

      {/* Orange-tinted glowing liquid satellite */}
      <mesh
        ref={secondaryRef}
        position={[isMobile ? -1.1 : -2.3, 1.25, -1.2]}
        scale={isMobile ? 0.72 : 1.05}
      >
        <sphereGeometry args={[1, segments, segments]} />
        <MeshDistortMaterial
          color="#240f0a"
          emissive="#FF7A45"
          emissiveIntensity={0.38}
          roughness={0.12}
          metalness={0.78}
          clearcoat={1}
          iridescence={1}
          iridescenceIOR={1.4}
          distort={prefersReducedMotion ? 0 : 0.48}
          speed={prefersReducedMotion ? 0 : 2.1}
        />
      </mesh>

      {/* Electric blue liquid satellite (hidden on small mobile for light GPU footprint) */}
      {!isMobile && (
        <mesh ref={tertiaryRef} position={[2.6, -1.35, -1.6]} scale={0.95}>
          <sphereGeometry args={[1, segments, segments]} />
          <MeshDistortMaterial
            color="#0b102c"
            emissive="#5B6CFF"
            emissiveIntensity={0.42}
            roughness={0.1}
            metalness={0.85}
            clearcoat={1}
            iridescence={1}
            iridescenceIOR={1.6}
            distort={prefersReducedMotion ? 0 : 0.45}
            speed={prefersReducedMotion ? 0 : 1.8}
          />
        </mesh>
      )}

      {/* Subtle ambient dust */}
      {!prefersReducedMotion && (
        <Sparkles
          count={isMobile ? 22 : 55}
          scale={9}
          size={1.8}
          speed={0.28}
          color="#FFFFFF"
          opacity={0.45}
        />
      )}
    </group>
  );
}

export default function LiquidBlobsCanvas({
  isMobile,
  prefersReducedMotion,
}: LiquidBlobsSceneProps) {
  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute top-1/4 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(91,108,255,0.42),rgba(255,122,69,0.28)_48%,transparent_72%)] blur-3xl" />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <Canvas
        dpr={isMobile ? [1, 1.25] : [1, 1.8]}
        camera={{ position: [0, 0, 6.2], fov: 44 }}
        gl={{
          antialias: !isMobile,
          alpha: true,
          powerPreference: "high-performance",
        }}
      >
        <ambientLight intensity={0.45} />
        <directionalLight position={[5, 5, 5]} intensity={2.1} color="#ffffff" />
        <pointLight
          position={[-4, 2.5, 3]}
          intensity={28}
          distance={14}
          color="#FF7A45"
        />
        <pointLight
          position={[4, -2.5, 3]}
          intensity={32}
          distance={14}
          color="#5B6CFF"
        />
        <pointLight
          position={[0, 4, -2]}
          intensity={14}
          distance={12}
          color="#9B8CFF"
        />
        <IridescentBlobs
          isMobile={isMobile}
          prefersReducedMotion={prefersReducedMotion}
        />
      </Canvas>
    </div>
  );
}
