import * as THREE from 'three';
import { BASE_ELEV_REF } from '../data/roadProjectData';
import type { LightingCabinetItem, StreetLightItem } from '../data/streetLightsData';

export type LightingSceneMode = 'day' | 'night';

export interface StreetLightsAssets {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  dispose: () => void;
}

/** Procedural diagonal yellow-black CNS-4345 reflective hazard stripe wrap */
function createHazardStripeTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#18181b';
  const stripeW = 32;
  for (let i = -256; i < 512; i += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeW, 0);
    ctx.lineTo(i + stripeW - 256, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

/** Procedural soft radial golden-warm LED ground illumination pool texture (night mode) */
function createLightPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
  grad.addColorStop(0.0, 'rgba(255, 245, 210, 0.92)');
  grad.addColorStop(0.28, 'rgba(254, 232, 168, 0.56)');
  grad.addColorStop(0.6, 'rgba(251, 191, 36, 0.20)');
  grad.addColorStop(1.0, 'rgba(251, 191, 36, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural vertical soft light-beam cone fade texture (night mode) */
function createLightConeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255, 248, 220, 0.72)');
  grad.addColorStop(0.25, 'rgba(254, 235, 180, 0.28)');
  grad.addColorStop(0.75, 'rgba(253, 210, 120, 0.06)');
  grad.addColorStop(1.0, 'rgba(253, 210, 120, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the complete 3D Street Lighting BIM system (62 SF8.0M single-arm poles,
 * 5 SUS304 switchboard cabinets L5~L9, underground PVC E-conduits, and optional
 * dusk/night warm LED illumination pools) using shared geometries & materials.
 */
export function buildStreetLightsScene(
  poles: StreetLightItem[],
  cabinets: LightingCabinetItem[],
  renderer: THREE.WebGLRenderer,
  verticalExaggeration: number,
  lightingMode: LightingSceneMode,
  selectedLightId: string | null
): StreetLightsAssets {
  const root = new THREE.Group();
  root.name = 'StreetLightsSystem_IfcLightFixture';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const clickables: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const isNight = lightingMode === 'night';

  // Textures
  const hazardTex = createHazardStripeTexture(renderer);
  textures.push(hazardTex);

  let poolTex: THREE.CanvasTexture | null = null;
  let coneTex: THREE.CanvasTexture | null = null;
  if (isNight) {
    poolTex = createLightPoolTexture();
    coneTex = createLightConeTexture();
    textures.push(poolTex, coneTex);
  }

  // Shared PBR Materials
  const galvanizedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbcc6d0,
      roughness: 0.34,
      metalness: 0.72,
    })
  );
  const galvanizedSelectedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.28,
      metalness: 0.45,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.35,
    })
  );
  const concreteBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9fa8b3,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const hazardBandMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.42,
      metalness: 0.1,
      emissive: isNight ? 0x422006 : 0x000000,
      emissiveIntensity: isNight ? 0.35 : 0,
    })
  );
  const luminaireHousingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.36,
      metalness: 0.62,
    })
  );
  const ledLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0xfff8dc : 0xe2e8f0,
      emissive: isNight ? 0xfde68a : 0xfef3c7,
      emissiveIntensity: isNight ? 3.8 : 0.15,
      roughness: 0.2,
      metalness: 0.05,
    })
  );
  const cabinetBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd1d8e0,
      roughness: 0.28,
      metalness: 0.65,
    })
  );
  const cabinetExistingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaab4bf,
      roughness: 0.42,
      metalness: 0.52,
    })
  );
  const cabinetAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.3,
    })
  );
  const highlightRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      side: THREE.DoubleSide,
    })
  );
  const hitProxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      visible: false,
    })
  );

  let poolMat: THREE.MeshBasicMaterial | null = null;
  let coneMat: THREE.MeshBasicMaterial | null = null;
  if (isNight && poolTex && coneTex) {
    poolMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: poolTex,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coneMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: coneTex,
        transparent: true,
        opacity: 0.13,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
  }

  // Shared Geometries for SF8.0M Single-Arm Streetlight (Sheet E-2-02)
  // Concrete plinth extends slightly below baseElev to avoid any gap on sloped curbs
  const plinthGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.55, 0.46));
  const basePlateGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.04, 0.34));
  // Tapered vertical shaft: Ø178mm base -> Ø102mm top, H2 = 6.35m
  const shaftGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.09, 6.35, 10));
  // Yellow-black reflective sticker (CNS-4345) at H5 = 1.2m (height 0.80m)
  const hazardGeo = trackGeo(new THREE.CylinderGeometry(0.083, 0.088, 0.8, 12, 1, true));

  // Curved single arm (W1 = 2.0m, H1 = 1.65m, R = 1.0m, Ø68mm) extending along local +X
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 6.28, 0),
    new THREE.Vector3(0.06, 6.95, 0),
    new THREE.Vector3(0.35, 7.52, 0),
    new THREE.Vector3(0.95, 7.88, 0),
    new THREE.Vector3(1.58, 7.99, 0),
    new THREE.Vector3(2.02, 8.0, 0),
  ]);
  const armGeo = trackGeo(new THREE.TubeGeometry(armCurve, 14, 0.036, 8, false));

  // 97W LED Cobra-head luminaire
  const headBodyGeo = trackGeo(new THREE.BoxGeometry(0.64, 0.11, 0.28));
  const headLensGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.2));
  headLensGeo.rotateX(Math.PI / 2);

  // Invisible generous click proxy cylinder for effortless 3D raycast selection
  const poleHitGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 8.4, 8));

  // Highlight ring at base when selected
  const selectRingGeo = trackGeo(new THREE.RingGeometry(0.42, 0.65, 24));
  selectRingGeo.rotateX(-Math.PI / 2);

  // Night illumination geometries
  const poolGeo = isNight ? trackGeo(new THREE.PlaneGeometry(17.5, 15.0)) : null;
  if (poolGeo) poolGeo.rotateX(-Math.PI / 2);
  const coneGeo = isNight
    ? trackGeo(new THREE.CylinderGeometry(0.18, 4.4, 7.85, 12, 1, true))
    : null;

  // Build all 62 SF8.0M Streetlight Poles
  for (const pole of poles) {
    const isSelected = pole.id === selectedLightId;
    const poleGroup = new THREE.Group();
    poleGroup.name = pole.id;

    const baseY = (pole.baseElev - BASE_ELEV_REF) * verticalExaggeration;
    poleGroup.position.set(pole.localX, baseY, pole.localZ);
    // Align local +X arm strictly toward inward road centerline
    poleGroup.rotation.y = Math.atan2(-pole.inwardZ, pole.inwardX);

    const metalMat = isSelected ? galvanizedSelectedMat : galvanizedMat;

    // Concrete foundation pedestal (buried -0.35m into curb/ditch top, +0.20m above)
    const plinth = new THREE.Mesh(plinthGeo, concreteBaseMat);
    plinth.position.y = -0.075;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    poleGroup.add(plinth);

    // Base flange plate
    const plate = new THREE.Mesh(basePlateGeo, metalMat);
    plate.position.y = 0.22;
    poleGroup.add(plate);

    // Tapered shaft
    const shaft = new THREE.Mesh(shaftGeo, metalMat);
    shaft.position.y = 0.22 + 6.35 / 2;
    shaft.castShadow = true;
    poleGroup.add(shaft);

    // CNS-4345 diagonal yellow-black warning band (H5 = 1.2m ~ 2.0m)
    const band = new THREE.Mesh(hazardGeo, hazardBandMat);
    band.position.y = 1.62;
    poleGroup.add(band);

    // Curved single arm (reaching 2.0m over traffic lane)
    const arm = new THREE.Mesh(armGeo, metalMat);
    arm.position.y = 0.22;
    arm.castShadow = true;
    poleGroup.add(arm);

    // 97W LED Luminaire Head
    const head = new THREE.Mesh(headBodyGeo, luminaireHousingMat);
    head.position.set(2.22, 8.23, 0);
    head.castShadow = true;
    poleGroup.add(head);

    const lens = new THREE.Mesh(headLensGeo, ledLensMat);
    lens.position.set(2.24, 8.17, 0);
    poleGroup.add(lens);

    // Night illumination ground light pool & soft volumetric beam cone
    if (isNight && poolGeo && poolMat && coneGeo && coneMat) {
      const pool = new THREE.Mesh(poolGeo, poolMat);
      // Offset onto roadway surface beneath luminaire tip
      pool.position.set(2.4, 0.08, 0);
      poleGroup.add(pool);

      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(2.24, 4.22, 0);
      poleGroup.add(cone);
    }

    // Selection highlight ring
    if (isSelected) {
      const ring = new THREE.Mesh(selectRingGeo, highlightRingMat);
      ring.position.y = 0.26;
      poleGroup.add(ring);
    }

    // Clickable invisible hit volume on layer 1
    const hitMesh = new THREE.Mesh(poleHitGeo, hitProxyMat);
    hitMesh.position.set(0.35, 4.2, 0);
    hitMesh.layers.set(1);
    hitMesh.userData.lightId = pole.id;
    poleGroup.add(hitMesh);
    clickables.push(hitMesh);

    root.add(poleGroup);
  }

  // Shared Geometries for Switchboard Cabinets (Sheet E-2-01)
  const cabPlinthGeo = trackGeo(new THREE.BoxGeometry(0.58, 0.55, 0.42));
  const cabPostGeo = trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 1.5, 10));
  const cabHazardGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.55, 10, 1, true));
  const cabBoxGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.48, 0.42));
  const cabHoodGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.04, 0.46));
  const cabDoorTrimGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.38, 0.34));
  const cabHitGeo = trackGeo(new THREE.BoxGeometry(0.95, 2.3, 0.95));

  // Build 5 Switchboard Cabinets (L5 existing + L6, L7, L8, L9 new)
  for (const cab of cabinets) {
    const isSelected = cab.id === selectedLightId;
    const cabGroup = new THREE.Group();
    cabGroup.name = cab.id;

    const baseY = (cab.baseElev - BASE_ELEV_REF) * verticalExaggeration;
    cabGroup.position.set(cab.localX, baseY, cab.localZ);
    cabGroup.rotation.y = Math.atan2(-cab.inwardZ, cab.inwardX);

    const plinth = new THREE.Mesh(cabPlinthGeo, concreteBaseMat);
    plinth.position.y = -0.05;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    cabGroup.add(plinth);

    const post = new THREE.Mesh(cabPostGeo, isSelected ? galvanizedSelectedMat : galvanizedMat);
    post.position.y = 0.22 + 0.75;
    post.castShadow = true;
    cabGroup.add(post);

    const wrap = new THREE.Mesh(cabHazardGeo, hazardBandMat);
    wrap.position.y = 0.82;
    cabGroup.add(wrap);

    const boxMat = isSelected
      ? galvanizedSelectedMat
      : cab.status === 'existing'
        ? cabinetExistingMat
        : cabinetBodyMat;
    const box = new THREE.Mesh(cabBoxGeo, boxMat);
    box.position.y = 1.66;
    box.castShadow = true;
    cabGroup.add(box);

    const hood = new THREE.Mesh(cabHoodGeo, boxMat);
    hood.position.y = 1.91;
    cabGroup.add(hood);

    const doorTrim = new THREE.Mesh(cabDoorTrimGeo, cabinetAccentMat);
    doorTrim.position.set(0.145, 1.66, 0);
    cabGroup.add(doorTrim);

    if (isSelected) {
      const ring = new THREE.Mesh(selectRingGeo, highlightRingMat);
      ring.position.y = 0.25;
      cabGroup.add(ring);
    }

    const hitMesh = new THREE.Mesh(cabHitGeo, hitProxyMat);
    hitMesh.position.y = 1.15;
    hitMesh.layers.set(1);
    hitMesh.userData.lightId = cab.id;
    cabGroup.add(hitMesh);
    clickables.push(hitMesh);

    root.add(cabGroup);
  }

  // Underground Lighting Conduits (Ø41mm PVC E管) along both sidewalks (visible in subsurface X-ray mode)
  const conduitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.15,
      emissive: isNight ? 0xb45309 : 0x000000,
      emissiveIntensity: isNight ? 0.35 : 0,
    })
  );

  for (const side of ['left', 'right'] as const) {
    const sidePoles = poles.filter((p) => p.side === side).sort((a, b) => a.chainage - b.chainage);
    if (sidePoles.length < 2) continue;
    const pts = sidePoles.map(
      (p) =>
        new THREE.Vector3(
          p.localX,
          (p.baseElev - BASE_ELEV_REF) * verticalExaggeration - 0.38,
          p.localZ
        )
    );
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.15);
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, Math.max(48, sidePoles.length * 4), 0.055, 6, false));
    const tubeMesh = new THREE.Mesh(tubeGeo, conduitMat);
    tubeMesh.name = `LightingConduit_${side}`;
    root.add(tubeMesh);
  }

  return {
    root,
    clickables,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
