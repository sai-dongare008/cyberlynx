"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { buildAllShapes } from "@/components/three/shapeGenerators";
import { useTheme } from "@/components/ThemeProvider";

export interface MorphSceneState {
  /** Continuous morph index 0..5 across the 6 shapes */
  morphIndex: number;
  /** Explosion/dispersion factor (0 = tight shape, 1 = wide manifesto field) */
  dispersion: number;
  /** Target world X offset of the main 3D cloud (-2.1 left, 0 center, +2.1 right) */
  offsetX: number;
  /** Target world Y offset */
  offsetY: number;
  /** Scale multiplier per section */
  scale: number;
  /** Extra spin rate */
  spinSpeed: number;
}

const DEFAULT_SCENE_STATE: MorphSceneState = {
  morphIndex: 0,
  dispersion: 0,
  offsetX: 1.95,
  offsetY: 0.05,
  scale: 1.0,
  spinSpeed: 0.18,
};

/**
 * Custom GLSL Vertex + Fragment Shader for glowing hollow & core triangles
 * matching the reference video aesthetic:
 * - Gold (#F2B84B), Violet (#7B5CFA), Teal (#2EE6C5), White core (#FFFFFF)
 * - Mouse repulsion + spotlight brightening around cursor
 * - Smooth per-particle shimmer & subtle drift
 */
const PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMorphBlend;
  uniform float uDispersion;
  uniform float uReducedMotion;
  uniform vec3 uMouse3D;
  uniform float uMouseActive;

  attribute vec3 aTargetPos;
  attribute float aCoreStart;
  attribute float aCoreEnd;
  attribute float aSize;
  attribute float aPhase;
  attribute float aColorSeed;

  varying float vCore;
  varying float vPhase;
  varying float vColorSeed;
  varying float vMouseHeat;
  varying float vDepth;

  void main() {
    vec3 pos = mix(position, aTargetPos, uMorphBlend);
    float core = mix(aCoreStart, aCoreEnd, uMorphBlend);

    // Subtle organic shimmer & drift unless reduced-motion is active
    if (uReducedMotion < 0.5) {
      float drift = sin(uTime * 0.85 + aPhase * 6.2831) * 0.032;
      float drift2 = cos(uTime * 0.65 + aPhase * 4.12) * 0.032;
      pos.x += drift;
      pos.y += drift2;
      pos.z += sin(uTime * 0.72 + aPhase * 5.0) * 0.028;
    }

    // Manifesto scene radial dispersion (like "Existing solutions are cumbersome...")
    if (uDispersion > 0.001) {
      vec3 dir = normalize(pos + vec3(0.001, 0.002, 0.001));
      float spread = 1.0 + uDispersion * (1.85 + aPhase * 2.1);
      pos = pos * spread + dir * uDispersion * 1.15;
      pos.y += sin(aPhase * 12.0 + uTime * 0.3) * uDispersion * 0.8;
    }

    // Mouse cursor repulsion in model space
    vec3 toParticle = pos - uMouse3D;
    float dist = length(toParticle);
    float repulseRadius = 1.25;
    float heat = 0.0;
    if (uMouseActive > 0.5 && dist < repulseRadius && uReducedMotion < 0.5) {
      float force = smoothstep(repulseRadius, 0.0, dist);
      vec3 pushDir = dist > 0.001 ? normalize(toParticle) : vec3(0.0, 1.0, 0.0);
      pos += pushDir * force * 0.62;
      pos.z += force * 0.35;
      heat = force;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float shimmer = uReducedMotion < 0.5
      ? (0.84 + 0.26 * sin(uTime * 2.1 + aPhase * 15.0))
      : 1.0;

    float sizeScale = aSize * shimmer * (1.0 + heat * 0.45) * (1.0 - uDispersion * 0.18);
    gl_PointSize = clamp(sizeScale * uPixelRatio * (18.0 / max(1.5, -mvPosition.z)), 4.0, 42.0);

    vCore = core;
    vPhase = aPhase + uTime * (uReducedMotion < 0.5 ? 0.14 : 0.0);
    vColorSeed = aColorSeed;
    vMouseHeat = heat;
    vDepth = clamp((-mvPosition.z - 2.0) / 8.0, 0.0, 1.0);
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uLightTheme;
  varying float vCore;
  varying float vPhase;
  varying float vColorSeed;
  varying float vMouseHeat;
  varying float vDepth;

  // Signed distance to an equilateral triangle centered at origin
  float sdEquilateralTriangle(in vec2 p, in float r) {
    const float k = sqrt(3.0);
    p.x = abs(p.x) - r;
    p.y = p.y + r / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
    p.x -= clamp(p.x, -2.0 * r, 0.0);
    return -length(p) * sign(p.y);
  }

  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;

    // Per-particle triangle rotation
    float angle = vPhase * 6.28318;
    float c = cos(angle);
    float s = sin(angle);
    vec2 p = mat2(c, -s, s, c) * uv;

    float d = sdEquilateralTriangle(p, 0.66);

    // Crisp outer wireframe stroke + subtle luminous interior fill (exact video triangle look)
    float edge = 1.0 - smoothstep(0.0, 0.09, abs(d));
    float fill = (1.0 - smoothstep(-0.04, 0.03, d)) * (0.28 + vCore * 0.45);
    float halo = exp(-max(d, 0.0) * 5.2) * 0.34;
    float alpha = clamp(edge * 0.95 + fill + halo, 0.0, 1.0);

    if (alpha < 0.02) discard;

    // CyberLynx brand color palette matching reference video:
    // Gold (#F2B84B), Violet (#7B5CFA), Teal (#2EE6C5), White (#FFFFFF)
    vec3 colGold   = vec3(0.949, 0.722, 0.294);
    vec3 colViolet = vec3(0.482, 0.361, 0.980);
    vec3 colTeal   = vec3(0.180, 0.902, 0.773);
    vec3 colWhite  = vec3(1.000, 1.000, 1.000);

    vec3 baseCol;
    if (vColorSeed < 0.36) {
      baseCol = mix(colGold, colViolet, vColorSeed / 0.36);
    } else if (vColorSeed < 0.72) {
      baseCol = mix(colViolet, colTeal, (vColorSeed - 0.36) / 0.36);
    } else {
      baseCol = mix(colTeal, colGold, (vColorSeed - 0.72) / 0.28);
    }

    // Bright white core & cursor spotlight
    float whiteMix = clamp(vCore * 0.72 + vMouseHeat * 0.85, 0.0, 1.0);
    vec3 finalCol = mix(baseCol, colWhite, whiteMix);

    if (uLightTheme > 0.5) {
      vec3 lightGold   = vec3(0.851, 0.467, 0.024);
      vec3 lightViolet = vec3(0.427, 0.290, 1.000);
      vec3 lightTeal   = vec3(0.051, 0.580, 0.533);
      vec3 lightCore   = vec3(0.118, 0.106, 0.294);
      vec3 lBase;
      if (vColorSeed < 0.36) {
        lBase = mix(lightGold, lightViolet, vColorSeed / 0.36);
      } else if (vColorSeed < 0.72) {
        lBase = mix(lightViolet, lightTeal, (vColorSeed - 0.36) / 0.36);
      } else {
        lBase = mix(lightTeal, lightGold, (vColorSeed - 0.72) / 0.28);
      }
      finalCol = mix(lBase, lightCore, clamp(vCore * 0.65 + vMouseHeat * 0.75, 0.0, 1.0));
    }

    // Depth-of-field atmospheric dimming on far particles
    alpha *= mix(0.95, 0.42, vDepth);
    if (uLightTheme > 0.5) {
      alpha *= 0.62;
    }

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

interface FloatingTetraConfig {
  position: [number, number, number];
  scale: number;
  color: string;
  speed: number;
  rotAxis: [number, number, number];
  opacity: number;
  depthFactor: number;
}

const TETRA_COLORS = ["#2EE6C5", "#F2B84B", "#7B5CFA", "#FFFFFF"];

function buildTetraConfigs(count: number): FloatingTetraConfig[] {
  const arr: FloatingTetraConfig[] = [];
  let s = 777;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const z = -6.5 + rnd() * 9.5;
    const isForeground = z > 1.4;
    const isFar = z < -3.2;
    arr.push({
      position: [(rnd() - 0.5) * 14, (rnd() - 0.5) * 9, z],
      scale: isForeground ? 0.28 + rnd() * 0.38 : 0.08 + rnd() * 0.24,
      color: TETRA_COLORS[i % TETRA_COLORS.length],
      speed: 0.25 + rnd() * 0.55,
      rotAxis: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5],
      opacity: isFar ? 0.22 : isForeground ? 0.48 : 0.65,
      depthFactor: (z + 6.5) / 10,
    });
  }
  return arr;
}

function FloatingWireframeTriangles({
  mouseRef,
  scrollRef,
  reducedMotion,
  isMobile,
  lightMode,
}: {
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollRef: React.MutableRefObject<MorphSceneState>;
  reducedMotion: boolean;
  isMobile: boolean;
  lightMode: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const count = isMobile ? 22 : 48;
  const lightColors = ["#0D9488", "#D97706", "#6D4AFF", "#334155"];

  const configs = useMemo<FloatingTetraConfig[]>(
    () => buildTetraConfigs(count),
    [count]
  );

  const edgesGeometry = useMemo(() => {
    const tetra = new THREE.TetrahedronGeometry(1, 0);
    return new THREE.EdgesGeometry(tetra);
  }, []);

  useFrame((state) => {
    const grp = groupRef.current;
    if (!grp) return;
    const t = state.clock.elapsedTime;
    const mx = mouseRef.current.x;
    const my = mouseRef.current.y;
    const scrollShift = scrollRef.current.morphIndex;

    grp.children.forEach((child, idx) => {
      const cfg = configs[idx];
      if (!cfg) return;
      if (!reducedMotion) {
        child.rotation.x += 0.003 * cfg.speed;
        child.rotation.y += 0.004 * cfg.speed;
        child.position.y =
          cfg.position[1] +
          Math.sin(t * 0.5 * cfg.speed + idx) * 0.35 +
          ((scrollShift * 0.7 * cfg.depthFactor) % 4) -
          scrollShift * 0.25 * cfg.depthFactor;
        child.position.x = cfg.position[0] - mx * 0.65 * cfg.depthFactor;
        child.position.y -= my * 0.45 * cfg.depthFactor;
      }
    });
  });

  return (
    <group ref={groupRef}>
      {configs.map((cfg, idx) => (
        <lineSegments
          key={idx}
          geometry={edgesGeometry}
          position={cfg.position}
          scale={cfg.scale}
          rotation={[idx * 0.6, idx * 0.9, 0]}
        >
          <lineBasicMaterial
            color={lightMode ? lightColors[idx % lightColors.length] : cfg.color}
            transparent
            opacity={lightMode ? cfg.opacity * 0.48 : cfg.opacity}
            blending={lightMode ? THREE.NormalBlending : THREE.AdditiveBlending}
            depthWrite={false}
          />
        </lineSegments>
      ))}
    </group>
  );
}

function MorphingParticleCloud({
  mouseRef,
  sceneStateRef,
  reducedMotion,
  isMobile,
  lightMode,
}: {
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
  sceneStateRef: React.MutableRefObject<MorphSceneState>;
  reducedMotion: boolean;
  isMobile: boolean;
  lightMode: boolean;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const { gl, camera } = useThree();
  const particleCount = isMobile ? 3600 : 8200;

  const shapes = useMemo(() => buildAllShapes(particleCount), [particleCount]);

  // Smoothly interpolated current state
  const currentState = useRef({
    morphIndex: 0,
    dispersion: 0,
    offsetX: 1.95,
    offsetY: 0.05,
    scale: 1.0,
    mouse3D: new THREE.Vector3(99, 99, 0),
    activeIdxA: 0,
    activeIdxB: 1,
  });

  const { geometry, uniforms } = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(
      new Float32Array(shapes[0].positions),
      3
    );
    const targetAttr = new THREE.BufferAttribute(
      new Float32Array(shapes[1].positions),
      3
    );
    const coreStartAttr = new THREE.BufferAttribute(
      new Float32Array(shapes[0].coreWeights),
      1
    );
    const coreEndAttr = new THREE.BufferAttribute(
      new Float32Array(shapes[1].coreWeights),
      1
    );

    const sizes = new Float32Array(particleCount);
    const phases = new Float32Array(particleCount);
    const colorSeeds = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      // Deterministic per-particle attributes
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233) * 43758.5453;
      const r2 = s2 - Math.floor(s2);

      sizes[i] = 1.65 + r1 * 2.55;
      phases[i] = r2;
      // Spatial + randomized palette blend matching reference video's gold/violet/teal distribution
      colorSeeds[i] = (r1 * 0.65 + (i / particleCount) * 0.35) % 1.0;
    }

    geom.setAttribute("position", posAttr);
    geom.setAttribute("aTargetPos", targetAttr);
    geom.setAttribute("aCoreStart", coreStartAttr);
    geom.setAttribute("aCoreEnd", coreEndAttr);
    geom.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    geom.setAttribute("aColorSeed", new THREE.BufferAttribute(colorSeeds, 1));

    const unif = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      uMorphBlend: { value: 0 },
      uDispersion: { value: 0 },
      uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
      uMouse3D: { value: new THREE.Vector3(99, 99, 0) },
      uMouseActive: { value: 0 },
      uLightTheme: { value: 1.0 },
    };

    return { geometry: geom, uniforms: unif };
  }, [shapes, particleCount, gl, reducedMotion]);

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  const hitVec = useMemo(() => new THREE.Vector3(), []);
  const mouseNdc = useMemo(() => new THREE.Vector2(), []);

  useFrame((state, delta) => {
    const pts = pointsRef.current;
    const mat = materialRef.current;
    if (!pts || !mat) return;

    const dt = Math.min(delta, 0.05);
    const lerpFactor = reducedMotion ? 1 : 1 - Math.exp(-6.5 * dt);

    const target = sceneStateRef.current;
    const cur = currentState.current;

    cur.morphIndex += (target.morphIndex - cur.morphIndex) * lerpFactor;
    cur.dispersion += (target.dispersion - cur.dispersion) * lerpFactor;
    cur.offsetX += (target.offsetX - cur.offsetX) * lerpFactor;
    cur.offsetY += (target.offsetY - cur.offsetY) * lerpFactor;
    cur.scale += (target.scale - cur.scale) * lerpFactor;

    const clampedMorph = Math.max(0, Math.min(shapes.length - 1.0001, cur.morphIndex));
    const idxA = Math.floor(clampedMorph);
    const idxB = Math.min(shapes.length - 1, idxA + 1);
    const blend = clampedMorph - idxA;

    if (cur.activeIdxA !== idxA || cur.activeIdxB !== idxB) {
      cur.activeIdxA = idxA;
      cur.activeIdxB = idxB;

      const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
      const targetAttr = geometry.getAttribute("aTargetPos") as THREE.BufferAttribute;
      const coreStartAttr = geometry.getAttribute("aCoreStart") as THREE.BufferAttribute;
      const coreEndAttr = geometry.getAttribute("aCoreEnd") as THREE.BufferAttribute;

      (posAttr.array as Float32Array).set(shapes[idxA].positions);
      (targetAttr.array as Float32Array).set(shapes[idxB].positions);
      (coreStartAttr.array as Float32Array).set(shapes[idxA].coreWeights);
      (coreEndAttr.array as Float32Array).set(shapes[idxB].coreWeights);

      posAttr.needsUpdate = true;
      targetAttr.needsUpdate = true;
      coreStartAttr.needsUpdate = true;
      coreEndAttr.needsUpdate = true;
    }

    // Apply position & scale (on mobile keep centered so text stacks cleanly over dimmed scene)
    const effectiveOffsetX = isMobile ? 0 : cur.offsetX;
    pts.position.set(effectiveOffsetX, cur.offsetY, 0);
    const responsiveScale = isMobile ? cur.scale * 0.72 : cur.scale;
    pts.scale.setScalar(responsiveScale);

    // Subtle rotation + mouse parallax
    if (!reducedMotion) {
      pts.rotation.y =
        state.clock.elapsedTime * target.spinSpeed +
        mouseRef.current.x * 0.28 +
        cur.morphIndex * 0.35;
      pts.rotation.x = mouseRef.current.y * 0.14;
    }

    // Project cursor onto the particle cloud's local plane for repulsion
    mouseNdc.set(mouseRef.current.x, mouseRef.current.y);
    raycaster.setFromCamera(mouseNdc, camera);
    plane.setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(effectiveOffsetX, cur.offsetY, 0)
    );
    if (raycaster.ray.intersectPlane(plane, hitVec)) {
      pts.worldToLocal(hitVec);
      cur.mouse3D.lerp(hitVec, 0.25);
      mat.uniforms.uMouseActive.value = 1.0;
    } else {
      mat.uniforms.uMouseActive.value = 0.0;
    }

    mat.uniforms.uTime.value = state.clock.elapsedTime;
    mat.uniforms.uMorphBlend.value = blend;
    mat.uniforms.uDispersion.value = cur.dispersion;
    mat.uniforms.uMouse3D.value.copy(cur.mouse3D);
    mat.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
    mat.uniforms.uLightTheme.value = lightMode ? 1.0 : 0.0;
  });

  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        key={lightMode ? "light-mat" : "dark-mat"}
        ref={materialRef}
        vertexShader={PARTICLE_VERTEX_SHADER}
        fragmentShader={PARTICLE_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={lightMode ? THREE.NormalBlending : THREE.AdditiveBlending}
      />
    </points>
  );
}

export function CyberLynxCanvas({
  sceneStateRef,
  dimmed = false,
}: {
  sceneStateRef?: React.MutableRefObject<MorphSceneState>;
  dimmed?: boolean;
}) {
  const { theme } = useTheme();
  const lightMode = theme === "light";
  const internalStateRef = useRef<MorphSceneState>(DEFAULT_SCENE_STATE);
  const activeStateRef = sceneStateRef ?? internalStateRef;
  const mouseRef = useRef({ x: 0, y: 0 });

  const [webglSupported, setWebglSupported] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkInitial = () => {
      try {
        const testCanvas = document.createElement("canvas");
        const gl =
          testCanvas.getContext("webgl2") ||
          testCanvas.getContext("webgl") ||
          testCanvas.getContext("experimental-webgl");
        if (!gl) setWebglSupported(false);
      } catch {
        setWebglSupported(false);
      }
      setReducedMotion(
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
      setIsMobile(window.innerWidth < 768);
    };

    const initTimer = setTimeout(checkInitial, 0);

    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mqMotion.addEventListener("change", onMotionChange);

    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", checkMobile);

    const onMouseMove = (e: MouseEvent) => {
      mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });

    return () => {
      clearTimeout(initTimer);
      mqMotion.removeEventListener("change", onMotionChange);
      window.removeEventListener("resize", checkMobile);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, []);

  if (!webglSupported) {
    return (
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-0 pointer-events-none ${
          lightMode ? "bg-[#F8FAFC]" : "bg-[#05040A]"
        }`}
        style={{
          backgroundImage: lightMode
            ? "radial-gradient(circle at 72% 45%, rgba(109,74,255,0.12), transparent 45%), radial-gradient(circle at 60% 35%, rgba(217,119,6,0.08), transparent 38%), radial-gradient(circle at 30% 70%, rgba(13,148,136,0.09), transparent 42%)"
            : "radial-gradient(circle at 72% 45%, rgba(123,92,250,0.22), transparent 45%), radial-gradient(circle at 60% 35%, rgba(242,184,75,0.16), transparent 38%), radial-gradient(circle at 30% 70%, rgba(46,230,197,0.14), transparent 42%)",
        }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-0 pointer-events-none transition-opacity duration-500 ${
        dimmed ? (lightMode ? "opacity-30" : "opacity-40") : "opacity-100 md:opacity-100"
      }`}
    >
      <div
        className={`absolute inset-0 z-10 pointer-events-none ${
          lightMode ? "bg-[#F8FAFC]/65 md:bg-[#F8FAFC]/25" : "bg-[#05040A]/55 md:bg-transparent"
        }`}
      />
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0, 5.6], fov: 45, near: 0.1, far: 50 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        style={{ background: lightMode ? "#F8FAFC" : "#05040A" }}
      >
        <MorphingParticleCloud
          mouseRef={mouseRef}
          sceneStateRef={activeStateRef}
          reducedMotion={reducedMotion}
          isMobile={isMobile}
          lightMode={lightMode}
        />
        <FloatingWireframeTriangles
          mouseRef={mouseRef}
          scrollRef={activeStateRef}
          reducedMotion={reducedMotion}
          isMobile={isMobile}
          lightMode={lightMode}
        />
      </Canvas>
    </div>
  );
}
