/**
 * Procedural 3D Particle Shape Generators for CyberLynx
 * Generates `count` deterministic 3D coordinates + color-region weights
 * for smooth GPU/CPU morphing across the 6 cybersecurity shapes:
 *   0: Shield (Hero)
 *   1: Padlock (Live Attacks / Why CyberLynx)
 *   2: Network Globe (Courses)
 *   3: Cryptographic Key (Train Anytime / Live Classes)
 *   4: Cyber Skull / Hacker Head (Instructors)
 *   5: Swirling Nebula (Final CTA)
 */

export const SHAPE_COUNT = 6;

export interface GeneratedShape {
  positions: Float32Array; // length = count * 3
  coreWeights: Float32Array; // length = count (0 = rim/outer, 1 = bright white core)
}

// Deterministic pseudo-random generator (Mulberry32) so shapes never jitter across renders
function createRng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 0. SHIELD — Convex heater shield with glowing outer rim, inner crest & core
 */
function generateShield(count: number): GeneratedShape {
  const positions = new Float32Array(count * 3);
  const coreWeights = new Float32Array(count);
  const rand = createRng(101);

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const mode = rand();

    let x = 0;
    let y = 0;
    let z = 0;
    let core = 0.25;

    if (mode < 0.28) {
      // Dense bright outer bevel rim of the shield
      const t = rand();
      if (t < 0.28) {
        // Top arched crest
        const u = (rand() - 0.5) * 2; // -1..1
        x = u * 1.48;
        y = 1.45 + Math.cos(u * Math.PI * 0.5) * 0.25;
      } else {
        // Left or right curved taper down to tip
        const side = rand() < 0.5 ? -1 : 1;
        const v = rand(); // 0 = top, 1 = bottom tip
        const widthAtV = 1.48 * Math.pow(1 - v, 0.72);
        x = side * widthAtV;
        y = 1.45 - v * 3.1;
      }
      z = (1 - (x * x) / 3.2) * 0.36 + (rand() - 0.5) * 0.14;
      core = 0.45;
    } else if (mode < 0.44) {
      // Inner glowing emblem / cyber-core chevron & vertical rib
      const v = rand();
      const innerScale = 0.58;
      const u = (rand() - 0.5) * 2;
      const halfW = 1.48 * innerScale * Math.pow(1 - v, 0.72);
      x = u * halfW;
      y = (1.45 - v * 3.1) * innerScale + 0.1;
      z = 0.44 - Math.abs(x) * 0.14 + (rand() - 0.5) * 0.08;
      core = 0.92;
    } else {
      // Filled curved shield face
      const v = Math.pow(rand(), 0.85);
      const halfW = 1.44 * Math.pow(1 - v, 0.72);
      const u = (rand() - 0.5) * 2;
      x = u * halfW;
      y = 1.45 - v * 3.08;
      // Convex spherical curvature on Z + subtle back thickness
      const frontBack = rand() < 0.72 ? 1 : -0.45;
      z =
        frontBack *
          (0.38 * Math.max(0, 1 - (x * x) / 2.8 - ((y - 0.1) * (y - 0.1)) / 4.2)) +
        (rand() - 0.5) * 0.16;
      const distCenter = Math.hypot(x * 0.8, y * 0.7);
      core = Math.max(0.05, 1.0 - distCenter * 0.65);
    }

    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;
    coreWeights[i] = core;
  }

  return { positions, coreWeights };
}

/**
 * 1. PADLOCK — Rounded lock body with recessed keyhole + thick curved U-shackle
 */
function generatePadlock(count: number): GeneratedShape {
  const positions = new Float32Array(count * 3);
  const coreWeights = new Float32Array(count);
  const rand = createRng(202);

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const part = rand();
    let x = 0;
    let y = 0;
    let z = 0;
    let core = 0.25;

    if (part < 0.34) {
      // Curved U-shackle on top
      const shackleRadius = 0.74;
      const tubeRadius = 0.17;
      const seg = rand();
      const phi = rand() * Math.PI * 2;

      if (seg < 0.65) {
        // Semi-circle arch
        const theta = rand() * Math.PI;
        const r = shackleRadius + Math.cos(phi) * tubeRadius;
        x = Math.cos(theta) * r;
        y = 0.62 + Math.sin(theta) * r;
        z = Math.sin(phi) * tubeRadius;
      } else {
        // Two vertical shackle legs entering body
        const side = rand() < 0.5 ? -1 : 1;
        const legY = rand() * 0.52;
        x = side * shackleRadius + Math.cos(phi) * tubeRadius;
        y = 0.12 + legY;
        z = Math.sin(phi) * tubeRadius;
      }
      core = 0.65;
    } else {
      // Lock body (beveled box [-1.18..1.18] x [-1.42..0.28] x [-0.46..0.46])
      let tries = 0;
      while (tries < 6) {
        tries++;
        const onSurface = rand() < 0.65;
        if (onSurface) {
          const face = Math.floor(rand() * 6);
          const u = (rand() - 0.5) * 2;
          const v = (rand() - 0.5) * 2;
          if (face === 0 || face === 1) {
            x = u * 1.15;
            y = -0.57 + v * 0.84;
            z = (face === 0 ? 1 : -1) * 0.44;
          } else if (face === 2 || face === 3) {
            x = (face === 2 ? 1 : -1) * 1.15;
            y = -0.57 + v * 0.84;
            z = u * 0.44;
          } else {
            x = u * 1.15;
            y = -0.57 + (face === 4 ? 1 : -1) * 0.84;
            z = v * 0.44;
          }
        } else {
          x = (rand() - 0.5) * 2.26;
          y = -0.57 + (rand() - 0.5) * 1.64;
          z = (rand() - 0.5) * 0.86;
        }

        // Carve keyhole silhouette in center-front of body
        const inKeyCircle = Math.hypot(x, y + 0.38) < 0.22;
        const inKeySlot = Math.abs(x) < 0.11 && y < -0.4 && y > -0.95;
        if (!(inKeyCircle || inKeySlot)) {
          break;
        }
      }
      const distToKey = Math.hypot(x, y + 0.55);
      core = distToKey < 0.45 ? 0.95 : Math.max(0.1, 0.55 - distToKey * 0.25);
    }

    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;
    coreWeights[i] = core;
  }

  return { positions, coreWeights };
}

/**
 * 2. NETWORK GLOBE — Sphere of connected cyber nodes, latitude/longitude grids & hubs
 */
function generateGlobe(count: number): GeneratedShape {
  const positions = new Float32Array(count * 3);
  const coreWeights = new Float32Array(count);
  const rand = createRng(303);

  const radius = 1.62;
  // 16 major cyber network hubs around the sphere
  const hubs: Array<[number, number, number]> = [];
  const hubRand = createRng(999);
  for (let h = 0; h < 18; h++) {
    const u = hubRand() * 2 - 1;
    const phi = hubRand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    hubs.push([s * Math.cos(phi) * radius, u * radius, s * Math.sin(phi) * radius]);
  }

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const mode = rand();
    let x = 0;
    let y = 0;
    let z = 0;
    let core = 0.2;

    if (mode < 0.24) {
      // Bright hub clusters (city/node clusters)
      const hub = hubs[Math.floor(rand() * hubs.length)];
      const spread = 0.14;
      x = hub[0] + (rand() - 0.5) * spread;
      y = hub[1] + (rand() - 0.5) * spread;
      z = hub[2] + (rand() - 0.5) * spread;
      const len = Math.hypot(x, y, z) || 1;
      const r = radius + (rand() - 0.5) * 0.08;
      x = (x / len) * r;
      y = (y / len) * r;
      z = (z / len) * r;
      core = 0.96;
    } else if (mode < 0.52) {
      // Geodesic arcs connecting pairs of network hubs
      const a = hubs[Math.floor(rand() * hubs.length)];
      const b = hubs[Math.floor(rand() * hubs.length)];
      const t = rand();
      const mx = a[0] * (1 - t) + b[0] * t;
      const my = a[1] * (1 - t) + b[1] * t;
      const mz = a[2] * (1 - t) + b[2] * t;
      const len = Math.hypot(mx, my, mz) || 1;
      const arcLift = radius + Math.sin(t * Math.PI) * 0.24;
      x = (mx / len) * arcLift;
      y = (my / len) * arcLift;
      z = (mz / len) * arcLift;
      core = 0.65;
    } else if (mode < 0.72) {
      // Crisp latitude & longitude grid rings
      if (rand() < 0.5) {
        const lat = (Math.floor(rand() * 7) - 3) * 0.36;
        const lon = rand() * Math.PI * 2;
        x = Math.cos(lat) * Math.cos(lon) * radius;
        y = Math.sin(lat) * radius;
        z = Math.cos(lat) * Math.sin(lon) * radius;
      } else {
        const lon = (Math.floor(rand() * 12) / 12) * Math.PI * 2;
        const lat = (rand() - 0.5) * Math.PI;
        x = Math.cos(lat) * Math.cos(lon) * radius;
        y = Math.sin(lat) * radius;
        z = Math.cos(lat) * Math.sin(lon) * radius;
      }
      core = 0.42;
    } else {
      // Uniform Fibonacci-perturbed sphere surface
      const u = rand() * 2 - 1;
      const phi = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const r = radius + (rand() - 0.5) * 0.08;
      x = s * Math.cos(phi) * r;
      y = u * r;
      z = s * Math.sin(phi) * r;
      core = 0.22;
    }

    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;
    coreWeights[i] = core;
  }

  return { positions, coreWeights };
}

/**
 * 3. CRYPTOGRAPHIC KEY — Tilted 3D key with ring bow, shaft, collar & teeth
 */
function generateKey(count: number): GeneratedShape {
  const positions = new Float32Array(count * 3);
  const coreWeights = new Float32Array(count);
  const rand = createRng(404);

  // Diagonal 30-degree tilt for dynamic silhouette
  const angle = Math.PI / 6;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const part = rand();
    let lx = 0;
    let ly = 0;
    let lz = 0;
    let core = 0.3;

    if (part < 0.42) {
      // Ornate circular bow (torus at left end)
      const majorR = 0.64;
      const minorR = 0.18;
      const u = rand() * Math.PI * 2;
      const v = rand() * Math.PI * 2;
      const cx = -1.08 + (majorR + minorR * Math.cos(v)) * Math.cos(u);
      const cy = (majorR + minorR * Math.cos(v)) * Math.sin(u);
      const cz = minorR * Math.sin(v);
      lx = cx;
      ly = cy;
      lz = cz;
      core = 0.72;
    } else if (part < 0.76) {
      // Main cylindrical shaft + collar
      const t = rand();
      const shaftX = -0.34 + t * 2.18;
      const isCollar = Math.abs(shaftX + 0.15) < 0.12;
      const r = (isCollar ? 0.23 : 0.13) * (0.7 + rand() * 0.35);
      const theta = rand() * Math.PI * 2;
      lx = shaftX;
      ly = Math.cos(theta) * r;
      lz = Math.sin(theta) * r;
      core = isCollar ? 0.95 : 0.55;
    } else {
      // Distinct bitting teeth at the right tip
      const tooth = Math.floor(rand() * 3);
      const toothOffsets = [0.98, 1.32, 1.62];
      const toothHeights = [0.56, 0.38, 0.62];
      lx = toothOffsets[tooth] + (rand() - 0.5) * 0.18;
      ly = -0.12 - rand() * toothHeights[tooth];
      lz = (rand() - 0.5) * 0.18;
      core = 0.88;
    }

    // Rotate around Z and slight Y tilt
    const rx = lx * cosA - ly * sinA;
    const ry = lx * sinA + ly * cosA;
    positions[idx] = rx;
    positions[idx + 1] = ry;
    positions[idx + 2] = lz + rx * 0.15;
    coreWeights[i] = core;
  }

  return { positions, coreWeights };
}

/**
 * 4. CYBER SKULL / HACKER HEAD — Sculpted cranium, dark eye sockets & jaw
 */
function generateCyberHead(count: number): GeneratedShape {
  const positions = new Float32Array(count * 3);
  const coreWeights = new Float32Array(count);
  const rand = createRng(505);

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    let x = 0;
    let y = 0;
    let z = 0;
    let core = 0.3;

    const part = rand();
    if (part < 0.68) {
      // Cranium + cheekbones (reject points inside eye sockets & nasal cavity)
      for (let attempt = 0; attempt < 8; attempt++) {
        const u = rand() * 2 - 1;
        const phi = rand() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        const r = 1.24 + (rand() - 0.5) * 0.12;
        x = s * Math.cos(phi) * r * 0.92;
        y = u * r * 1.06 + 0.25;
        z = s * Math.sin(phi) * r * 0.98;

        // Taper lower cheeks
        if (y < 0.0) {
          x *= 0.84;
        }

        // Carve front eye sockets & nose bridge
        const inLeftEye = z > 0.35 && Math.hypot(x + 0.42, y - 0.15) < 0.32;
        const inRightEye = z > 0.35 && Math.hypot(x - 0.42, y - 0.15) < 0.32;
        const inNose = z > 0.45 && Math.abs(x) < 0.14 && y < -0.05 && y > -0.45;
        if (!inLeftEye && !inRightEye && !inNose) break;
      }

      // Highlight eye rims & cyber-visor band
      const nearEyeRim =
        z > 0.3 &&
        (Math.abs(Math.hypot(x + 0.42, y - 0.15) - 0.34) < 0.09 ||
          Math.abs(Math.hypot(x - 0.42, y - 0.15) - 0.34) < 0.09);
      core = nearEyeRim ? 0.98 : z > 0.2 ? 0.52 : 0.18;
    } else if (part < 0.88) {
      // Jaw / Mandible + cyber-teeth grill
      const u = (rand() - 0.5) * 2;
      const v = rand();
      x = u * (0.68 - v * 0.12);
      y = -0.52 - v * 0.72;
      z = Math.sqrt(Math.max(0.02, 1 - u * u)) * 0.78 - 0.06 + (rand() - 0.5) * 0.08;
      const isTeeth = Math.abs(y + 0.78) < 0.14 && z > 0.4;
      core = isTeeth ? 0.9 : 0.35;
    } else {
      // Cybernetic crown circuit halo / neural nodes above temples
      const side = rand() < 0.5 ? -1 : 1;
      const t = rand() * Math.PI * 0.75;
      x = side * (1.06 + Math.sin(t) * 0.18);
      y = 0.15 + Math.cos(t) * 0.95;
      z = (rand() - 0.5) * 0.65;
      core = 0.85;
    }

    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;
    coreWeights[i] = core;
  }

  return { positions, coreWeights };
}

/**
 * 5. SWIRLING NEBULA — Explosive multi-arm vortex across the viewport for Final CTA
 */
function generateNebula(count: number): GeneratedShape {
  const positions = new Float32Array(count * 3);
  const coreWeights = new Float32Array(count);
  const rand = createRng(606);

  const arms = 4;
  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const arm = i % arms;
    const radius = Math.pow(rand(), 0.75) * 4.4;
    const spin = radius * 1.15 + (arm * Math.PI * 2) / arms;
    const scatter = (rand() - 0.5) * (0.45 + radius * 0.25);

    const x = Math.cos(spin) * radius + scatter;
    const y = Math.sin(spin) * radius * 0.72 + (rand() - 0.5) * (0.45 + radius * 0.2);
    const z = (rand() - 0.5) * (1.8 - radius * 0.15);

    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;
    coreWeights[i] = Math.max(0.08, 1.0 - radius / 3.4);
  }

  return { positions, coreWeights };
}

export function buildAllShapes(count: number): GeneratedShape[] {
  return [
    generateShield(count),
    generatePadlock(count),
    generateKey(count),
    generateGlobe(count),
    generateCyberHead(count),
    generateNebula(count),
  ];
}
