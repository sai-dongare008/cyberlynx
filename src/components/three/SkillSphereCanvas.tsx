"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { SKILLS_DATA, type SkillNode } from "@/data/portfolio";

interface SkillSphereCanvasProps {
  selectedId: string;
  onSelect: (skill: SkillNode) => void;
  isMobile: boolean;
  prefersReducedMotion: boolean;
}

const NODE_POSITIONS: [number, number, number][] = [
  [0, 1.55, 0.55],
  [1.52, 0.52, 0.65],
  [1.15, -1.15, 0.72],
  [-1.18, -1.08, 0.78],
  [-1.55, 0.45, 0.58],
  [0.12, 0.12, -1.65],
];

function SkillSphereGroup({
  selectedId,
  onSelect,
  isMobile,
  prefersReducedMotion,
}: SkillSphereCanvasProps) {
  const groupRef = useRef<THREE.Group>(null);

  const radius = isMobile ? 1.45 : 1.72;

  const nodes = useMemo(
    () =>
      SKILLS_DATA.map((skill, idx) => {
        const raw = NODE_POSITIONS[idx % NODE_POSITIONS.length];
        const vec = new THREE.Vector3(raw[0], raw[1], raw[2])
          .normalize()
          .multiplyScalar(radius);
        return { skill, position: [vec.x, vec.y, vec.z] as [number, number, number] };
      }),
    [radius]
  );

  useFrame((_, delta) => {
    if (prefersReducedMotion || !groupRef.current) return;
    groupRef.current.rotation.y += delta * 0.16;
  });

  return (
    <group ref={groupRef}>
      {/* Outer wireframe geodesic sphere */}
      <mesh>
        <icosahedronGeometry args={[radius * 0.92, 1]} />
        <meshBasicMaterial
          color="#5B6CFF"
          wireframe
          transparent
          opacity={0.28}
        />
      </mesh>

      {/* Inner glowing core */}
      <mesh>
        <sphereGeometry args={[radius * 0.48, isMobile ? 18 : 32, isMobile ? 18 : 32]} />
        <meshStandardMaterial
          color="#101325"
          emissive="#FF7A45"
          emissiveIntensity={0.35}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Skill nodes */}
      {nodes.map(({ skill, position }) => {
        const isSelected = skill.id === selectedId;
        const hex = skill.accent === "orange" ? "#FF7A45" : "#5B6CFF";

        return (
          <group key={skill.id} position={position}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelect(skill);
              }}
            >
              <sphereGeometry args={[isSelected ? 0.16 : 0.11, 16, 16]} />
              <meshStandardMaterial
                color={hex}
                emissive={hex}
                emissiveIntensity={isSelected ? 1.4 : 0.65}
              />
            </mesh>

            <Html center distanceFactor={6.5}>
              <button
                type="button"
                onClick={() => onSelect(skill)}
                className={`whitespace-nowrap rounded-full border px-3 py-1 font-heading text-xs font-semibold transition ${
                  isSelected
                    ? "border-white bg-black/90 text-white shadow-[0_0_20px_rgba(255,122,69,0.7)]"
                    : "border-white/20 bg-black/75 text-zinc-200 hover:border-white/50 hover:text-white"
                }`}
              >
                {skill.name}
              </button>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

export default function SkillSphereCanvas(props: SkillSphereCanvasProps) {
  return (
    <div className="h-[360px] w-full sm:h-[440px]">
      <Canvas
        dpr={props.isMobile ? [1, 1.25] : [1, 1.75]}
        camera={{ position: [0, 0, 5.2], fov: 44 }}
        gl={{ antialias: !props.isMobile, alpha: true }}
      >
        <ambientLight intensity={0.6} />
        <pointLight position={[4, 4, 4]} intensity={25} color="#FF7A45" />
        <pointLight position={[-4, -4, 4]} intensity={25} color="#5B6CFF" />
        <SkillSphereGroup {...props} />
        <OrbitControls
          enableZoom={false}
          enablePan={false}
          rotateSpeed={0.65}
        />
      </Canvas>
    </div>
  );
}
