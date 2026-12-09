import * as THREE from 'three';
import { ROAD_ORIGIN_TWD97, BASE_ELEV_REF } from '../data/roadProjectData';

export interface FbxExportOptions {
  fileName: string;
  upAxis: 'Y' | 'Z'; // 'Y' = Maya/Blender/Unity/Unreal, 'Z' = Civil 3D/InfraWorks/Navisworks/3ds Max
  includeCorridor: boolean;
  includeBuildings: boolean;
  includeStreetLights: boolean;
  includeMarkings: boolean;
  includePhasing: boolean;
  undoVerticalExaggeration: boolean;
}

export interface FbxExportGroupInput {
  key: string;
  label: string;
  root: THREE.Object3D | null;
}

export interface FbxExportResult {
  blob: Blob;
  filename: string;
  modelCount: number;
  materialCount: number;
  vertexCount: number;
  triangleCount: number;
  byteSize: number;
}

interface MaterialSpec {
  id: number;
  name: string;
  r: number;
  g: number;
  b: number;
  er: number;
  eg: number;
  eb: number;
  opacity: number;
  shininess: number;
}

interface BucketAccumulator {
  name: string;
  materialKey: string;
  material: MaterialSpec;
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[]; // flat triplets (a, b, c)
}

function sanitizeFbxName(raw: string): string {
  return (raw || 'BIM_Object')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'BIM_Object';
}

function roundNum(v: number): string {
  if (!Number.isFinite(v) || Math.abs(v) < 1e-6) return '0';
  return Number(v.toFixed(4)).toString();
}

function extractMaterialSignature(
  mat: THREE.Material | undefined,
  tintColor?: THREE.Color | null
): {
  key: string;
  r: number;
  g: number;
  b: number;
  er: number;
  eg: number;
  eb: number;
  opacity: number;
  shininess: number;
  label: string;
} {
  const baseColor = new THREE.Color(0xb8c0cc);
  const emissive = new THREE.Color(0x000000);
  let opacity = 1.0;
  let shininess = 20;
  let label = 'Default';

  if (mat) {
    if (mat.name) label = sanitizeFbxName(mat.name);
    const anyMat = mat as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
    if (anyMat.color && anyMat.color instanceof THREE.Color) {
      baseColor.copy(anyMat.color);
    }
    if (tintColor) {
      baseColor.multiply(tintColor);
    }
    if (anyMat.emissive && anyMat.emissive instanceof THREE.Color) {
      const intensity = typeof anyMat.emissiveIntensity === 'number' ? anyMat.emissiveIntensity : 1;
      emissive.copy(anyMat.emissive).multiplyScalar(Math.min(1, intensity));
    }
    if (anyMat.transparent && typeof anyMat.opacity === 'number') {
      opacity = THREE.MathUtils.clamp(anyMat.opacity, 0.05, 1.0);
    }
    if (typeof anyMat.roughness === 'number') {
      shininess = Math.round((1 - THREE.MathUtils.clamp(anyMat.roughness, 0, 1)) * 64 + 4);
    }
  }

  const r = Math.round(baseColor.r * 255);
  const g = Math.round(baseColor.g * 255);
  const b = Math.round(baseColor.b * 255);
  const op = Math.round(opacity * 100);
  const key = `${r}_${g}_${b}_${op}_${shininess}`;

  return {
    key,
    r: baseColor.r,
    g: baseColor.g,
    b: baseColor.b,
    er: emissive.r,
    eg: emissive.g,
    eb: emissive.b,
    opacity,
    shininess,
    label: label !== 'Default' ? label : `Mat_${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`,
  };
}

/**
 * Formats a flat numeric array into compact FBX ASCII multi-line chunks so huge meshes
 * remain readable and fast to parse by Autodesk FBX SDK & Blender.
 */
function formatFbxNumberArray(arr: number[], ints = false): string {
  const parts: string[] = [];
  const lineLimit = 24;
  let buf: string[] = [];
  for (let i = 0; i < arr.length; i++) {
    buf.push(ints ? String(arr[i]) : roundNum(arr[i]));
    if (buf.length >= lineLimit) {
      parts.push(buf.join(','));
      buf = [];
    }
  }
  if (buf.length > 0) {
    parts.push(buf.join(','));
  }
  return parts.join(',\n\t\t\t\t');
}

function isObjectEffectivelyVisible(obj: THREE.Object3D, stopRoot: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    if (cur.name && cur.name.startsWith('GoogleOrthoTerrain')) return false;
    if (cur === stopRoot) break;
    cur = cur.parent;
  }
  return true;
}

/**
 * Exports active GeoBIM Three.js corridor layers into a standards-compliant
 * Autodesk FBX 7.4 ASCII (.fbx) file (Meter scale, grouped by BIM layer & material).
 *
 * Explicitly excludes Google Maps orthophoto tiles, helper grids, and billboard sprites
 * for strict ToS compliance and clean CAD/BIM import in Navisworks, InfraWorks, Revit,
 * Civil 3D, 3ds Max, Blender, Twinmotion, and Unreal/Unity.
 */
export function exportThreeSceneToFbx(
  groups: FbxExportGroupInput[],
  options: FbxExportOptions,
  currentVerticalExaggeration: number
): FbxExportResult {
  const yScaleFactor =
    options.undoVerticalExaggeration && currentVerticalExaggeration > 0.01
      ? 1 / currentVerticalExaggeration
      : 1;

  const isZUp = options.upAxis === 'Z';

  let nextId = 100000;
  const allocId = () => ++nextId;

  const materialMap = new Map<string, MaterialSpec>();
  const buckets = new Map<string, BucketAccumulator>();

  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const tmpInstanceMat = new THREE.Matrix4();
  const tmpWorldMat = new THREE.Matrix4();
  const tmpNormalMat = new THREE.Matrix3();
  const tmpInstanceColor = new THREE.Color();

  const getOrCreateBucket = (
    groupKey: string,
    mat: THREE.Material | undefined,
    tintColor?: THREE.Color | null
  ): BucketAccumulator => {
    const sig = extractMaterialSignature(mat, tintColor);
    let matSpec = materialMap.get(sig.key);
    if (!matSpec) {
      matSpec = {
        id: allocId(),
        name: sanitizeFbxName(`${groupKey}_${sig.label}`),
        r: sig.r,
        g: sig.g,
        b: sig.b,
        er: sig.er,
        eg: sig.eg,
        eb: sig.eb,
        opacity: sig.opacity,
        shininess: sig.shininess,
      };
      materialMap.set(sig.key, matSpec);
    }

    const bucketKey = `${groupKey}__${sig.key}`;
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        name: sanitizeFbxName(`BIM_${groupKey}_${sig.label}`),
        materialKey: sig.key,
        material: matSpec,
        positions: [],
        normals: [],
        uvs: [],
        indices: [],
      };
      buckets.set(bucketKey, bucket);
    }
    return bucket;
  };

  const appendGeometryRange = (
    bucket: BucketAccumulator,
    geometry: THREE.BufferGeometry,
    worldMatrix: THREE.Matrix4,
    startIndex: number,
    count: number
  ) => {
    const posAttr = geometry.getAttribute('position');
    if (!posAttr || posAttr.count === 0) return;

    const normAttr = geometry.getAttribute('normal');
    const uvAttr = geometry.getAttribute('uv');
    const indexAttr = geometry.getIndex();

    const det = worldMatrix.determinant();
    const flipWinding = det < 0;
    tmpNormalMat.getNormalMatrix(worldMatrix);

    // Map source vertex index -> bucket vertex index for this sub-range
    const localToBucket = new Map<number, number>();
    const addVertex = (srcIdx: number): number => {
      const existing = localToBucket.get(srcIdx);
      if (existing !== undefined) return existing;

      tmpPos.fromBufferAttribute(posAttr, srcIdx).applyMatrix4(worldMatrix);
      const wx = tmpPos.x;
      const wy = tmpPos.y * yScaleFactor;
      const wz = tmpPos.z;

      // Convert Three.js Y-up (X=East, Y=Elev, Z=South) to FBX target Up-Axis
      if (isZUp) {
        // Civil 3D / InfraWorks / 3ds Max / Navisworks Z-Up: X=East, Y=North(-Z), Z=Elev(Y)
        bucket.positions.push(wx, -wz, wy);
      } else {
        // Standard FBX Y-Up (Blender / Maya / Unity): X, Y, Z
        bucket.positions.push(wx, wy, wz);
      }

      if (normAttr) {
        tmpNorm.fromBufferAttribute(normAttr, srcIdx).applyMatrix3(tmpNormalMat);
        if (yScaleFactor !== 1) tmpNorm.y /= yScaleFactor;
        tmpNorm.normalize();
      } else {
        tmpNorm.set(0, 1, 0);
      }

      if (isZUp) {
        bucket.normals.push(tmpNorm.x, -tmpNorm.z, tmpNorm.y);
      } else {
        bucket.normals.push(tmpNorm.x, tmpNorm.y, tmpNorm.z);
      }

      if (uvAttr) {
        bucket.uvs.push(uvAttr.getX(srcIdx), uvAttr.getY(srcIdx));
      } else {
        bucket.uvs.push(0, 0);
      }

      const newIdx = bucket.positions.length / 3 - 1;
      localToBucket.set(srcIdx, newIdx);
      return newIdx;
    };

    const totalLen = indexAttr ? indexAttr.count : posAttr.count;
    const end = Math.min(totalLen, startIndex + count);

    for (let i = startIndex; i + 2 < end; i += 3) {
      const ia = indexAttr ? indexAttr.getX(i) : i;
      const ib = indexAttr ? indexAttr.getX(i + 1) : i + 1;
      const ic = indexAttr ? indexAttr.getX(i + 2) : i + 2;

      const a = addVertex(ia);
      const b = addVertex(ib);
      const c = addVertex(ic);

      if (a === b || b === c || c === a) continue;
      if (flipWinding) {
        bucket.indices.push(a, c, b);
      } else {
        bucket.indices.push(a, b, c);
      }
    }
  };

  for (const grp of groups) {
    if (!grp.root || !grp.root.visible) continue;
    grp.root.updateMatrixWorld(true);

    grp.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!isObjectEffectivelyVisible(obj, grp.root!)) return;

      const geo = obj.geometry;
      if (!geo || !geo.getAttribute('position')) return;

      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      const geoGroups =
        geo.groups && geo.groups.length > 0
          ? geo.groups
          : [
              {
                start: 0,
                count: geo.getIndex() ? geo.getIndex()!.count : geo.getAttribute('position').count,
                materialIndex: 0,
              },
            ];

      if (obj instanceof THREE.InstancedMesh) {
        const count = obj.count;
        for (let instIdx = 0; instIdx < count; instIdx++) {
          obj.getMatrixAt(instIdx, tmpInstanceMat);
          tmpWorldMat.multiplyMatrices(obj.matrixWorld, tmpInstanceMat);
          let tint: THREE.Color | null = null;
          if (obj.instanceColor) {
            obj.getColorAt(instIdx, tmpInstanceColor);
            tint = tmpInstanceColor;
          }
          for (const g of geoGroups) {
            const mat = materials[g.materialIndex ?? 0] ?? materials[0];
            const bucket = getOrCreateBucket(grp.key, mat, tint);
            appendGeometryRange(bucket, geo, tmpWorldMat, g.start, g.count);
          }
        }
      } else {
        for (const g of geoGroups) {
          const mat = materials[g.materialIndex ?? 0] ?? materials[0];
          const bucket = getOrCreateBucket(grp.key, mat, null);
          appendGeometryRange(bucket, geo, obj.matrixWorld, g.start, g.count);
        }
      }
    });
  }

  // Filter out any empty buckets
  const activeBuckets = Array.from(buckets.values()).filter(
    (b) => b.positions.length > 0 && b.indices.length > 0
  );

  // Deduplicate model names cleanly
  const usedNames = new Map<string, number>();
  const modelEntries = activeBuckets.map((bucket) => {
    const count = (usedNames.get(bucket.name) ?? 0) + 1;
    usedNames.set(bucket.name, count);
    const uniqueName = count > 1 ? `${bucket.name}_${count}` : bucket.name;
    return {
      modelId: allocId(),
      geomId: allocId(),
      uniqueName,
      bucket,
    };
  });

  // Only emit materials actually referenced by exported models
  const usedMaterials = new Map<number, MaterialSpec>();
  for (const entry of modelEntries) {
    usedMaterials.set(entry.bucket.material.id, entry.bucket.material);
  }
  const materialsList = Array.from(usedMaterials.values());

  const now = new Date();
  const ts = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}:000`;

  const lines: string[] = [];
  lines.push('; FBX 7.4.0 project file');
  lines.push('; Generated by GeoBIM Studio - Taoyuan Xinwu Roadway Corridor BIM');
  lines.push(
    `; Origin TWD97 TM2: E=${ROAD_ORIGIN_TWD97.e.toFixed(3)}, N=${ROAD_ORIGIN_TWD97.n.toFixed(3)}, BaseElev=${BASE_ELEV_REF.toFixed(2)}m`
  );
  lines.push('; ----------------------------------------------------');
  lines.push('');

  // FBXHeaderExtension
  lines.push('FBXHeaderExtension:  {');
  lines.push('\tFBXHeaderVersion: 1003');
  lines.push('\tFBXVersion: 7400');
  lines.push('\tCreationTimeStamp:  {');
  lines.push('\t\tVersion: 1000');
  lines.push(`\t\tYear: ${now.getFullYear()}`);
  lines.push(`\t\tMonth: ${now.getMonth() + 1}`);
  lines.push(`\t\tDay: ${now.getDate()}`);
  lines.push(`\t\tHour: ${now.getHours()}`);
  lines.push(`\t\tMinute: ${now.getMinutes()}`);
  lines.push(`\t\tSecond: ${now.getSeconds()}`);
  lines.push('\t\tMillisecond: 0');
  lines.push('\t}');
  lines.push('\tCreator: "GeoBIM Studio FBX 7.4 Exporter"');
  lines.push('\tSceneInfo: "SceneInfo::GlobalInfo", "UserData" {');
  lines.push('\t\tType: "UserData"');
  lines.push('\t\tVersion: 100');
  lines.push('\t\tMetaData:  {');
  lines.push('\t\t\tVersion: 100');
  lines.push('\t\t\tTitle: "Roadway Corridor 3D BIM"');
  lines.push('\t\t\tSubject: "Taoyuan Xinwu Zhonghua S. Rd Sec.2 to Yangxin Rd Sec.4"');
  lines.push('\t\t\tAuthor: "GeoBIM Studio"');
  lines.push('\t\t\tKeywords: "BIM,Civil,Roadway,TWD97"');
  lines.push('\t\t\tRevision: "1.0"');
  lines.push(
    `\t\t\tComment: "Origin TWD97 E=${ROAD_ORIGIN_TWD97.e.toFixed(2)} N=${ROAD_ORIGIN_TWD97.n.toFixed(2)} BaseElev=${BASE_ELEV_REF.toFixed(2)}m | Units=Meters"`
  );
  lines.push('\t\t}');
  lines.push('\t}');
  lines.push('}');
  lines.push('');

  // GlobalSettings (UnitScaleFactor 100.0 => 1 scene unit = 100 cm = 1.0 meter!)
  const upAxisIdx = isZUp ? 2 : 1;
  const frontAxisIdx = isZUp ? 1 : 2;
  const frontAxisSign = isZUp ? -1 : 1;

  lines.push('GlobalSettings:  {');
  lines.push('\tVersion: 1000');
  lines.push('\tProperties70:  {');
  lines.push(`\t\tP: "UpAxis", "int", "Integer", "",${upAxisIdx}`);
  lines.push('\t\tP: "UpAxisSign", "int", "Integer", "",1');
  lines.push(`\t\tP: "FrontAxis", "int", "Integer", "",${frontAxisIdx}`);
  lines.push(`\t\tP: "FrontAxisSign", "int", "Integer", "",${frontAxisSign}`);
  lines.push('\t\tP: "CoordAxis", "int", "Integer", "",0');
  lines.push('\t\tP: "CoordAxisSign", "int", "Integer", "",1');
  lines.push(`\t\tP: "OriginalUpAxis", "int", "Integer", "",${upAxisIdx}`);
  lines.push('\t\tP: "OriginalUpAxisSign", "int", "Integer", "",1');
  lines.push('\t\tP: "UnitScaleFactor", "double", "Number", "",100');
  lines.push('\t\tP: "OriginalUnitScaleFactor", "double", "Number", "",100');
  lines.push('\t\tP: "AmbientColor", "ColorRGB", "Color", "",0.15,0.15,0.15');
  lines.push('\t\tP: "TimeMode", "enum", "", "",6');
  lines.push('\t}');
  lines.push('}');
  lines.push('');

  // Documents
  lines.push('Documents:  {');
  lines.push('\tCount: 1');
  lines.push('\tDocument: 1000, "", "Scene" {');
  lines.push('\t\tProperties70:  {');
  lines.push('\t\t\tP: "SourceObject", "object", "", ""');
  lines.push('\t\t\tP: "ActiveAnimStackName", "KString", "", "", ""');
  lines.push('\t\t}');
  lines.push('\t\tRootNode: 0');
  lines.push('\t}');
  lines.push('}');
  lines.push('');

  lines.push('References:  {');
  lines.push('}');
  lines.push('');

  // Definitions
  const totalObjCount = 1 + modelEntries.length * 2 + materialsList.length;
  lines.push('Definitions:  {');
  lines.push('\tVersion: 100');
  lines.push(`\tCount: ${totalObjCount}`);
  lines.push('\tObjectType: "GlobalSettings" {');
  lines.push('\t\tCount: 1');
  lines.push('\t}');
  lines.push('\tObjectType: "Geometry" {');
  lines.push(`\t\tCount: ${modelEntries.length}`);
  lines.push('\t\tPropertyTemplate: "FbxMesh" {');
  lines.push('\t\t\tProperties70:  {');
  lines.push('\t\t\t\tP: "Color", "ColorRGB", "Color", "",0.8,0.8,0.8');
  lines.push('\t\t\t\tP: "BBoxMin", "Vector3D", "Vector", "",0,0,0');
  lines.push('\t\t\t\tP: "BBoxMax", "Vector3D", "Vector", "",0,0,0');
  lines.push('\t\t\t\tP: "Primary Visibility", "bool", "", "",1');
  lines.push('\t\t\t\tP: "Casts Shadows", "bool", "", "",1');
  lines.push('\t\t\t\tP: "Receive Shadows", "bool", "", "",1');
  lines.push('\t\t\t}');
  lines.push('\t\t}');
  lines.push('\t}');
  lines.push('\tObjectType: "Model" {');
  lines.push(`\t\tCount: ${modelEntries.length}`);
  lines.push('\t\tPropertyTemplate: "FbxNode" {');
  lines.push('\t\t\tProperties70:  {');
  lines.push('\t\t\t\tP: "Lcl Translation", "Lcl Translation", "", "A",0,0,0');
  lines.push('\t\t\t\tP: "Lcl Rotation", "Lcl Rotation", "", "A",0,0,0');
  lines.push('\t\t\t\tP: "Lcl Scaling", "Lcl Scaling", "", "A",1,1,1');
  lines.push('\t\t\t\tP: "Visibility", "Visibility", "", "A",1');
  lines.push('\t\t\t}');
  lines.push('\t\t}');
  lines.push('\t}');
  lines.push('\tObjectType: "Material" {');
  lines.push(`\t\tCount: ${materialsList.length}`);
  lines.push('\t\tPropertyTemplate: "FbxSurfacePhong" {');
  lines.push('\t\t\tProperties70:  {');
  lines.push('\t\t\t\tP: "ShadingModel", "KString", "", "", "Phong"');
  lines.push('\t\t\t\tP: "DiffuseColor", "Color", "", "A",0.8,0.8,0.8');
  lines.push('\t\t\t\tP: "SpecularColor", "Color", "", "A",0.2,0.2,0.2');
  lines.push('\t\t\t\tP: "ShininessExponent", "Number", "", "A",20');
  lines.push('\t\t\t\tP: "Opacity", "Number", "", "A",1');
  lines.push('\t\t\t}');
  lines.push('\t\t}');
  lines.push('\t}');
  lines.push('}');
  lines.push('');

  // Objects section
  lines.push('Objects:  {');

  let totalVertices = 0;
  let totalTriangles = 0;

  for (const entry of modelEntries) {
    const { geomId, uniqueName, bucket } = entry;
    const vertCount = bucket.positions.length / 3;
    const triCount = bucket.indices.length / 3;
    totalVertices += vertCount;
    totalTriangles += triCount;

    // Encode FBX PolygonVertexIndex: last vertex of each triangle is bitwise negated (~c === -(c + 1))
    const fbxPolyIndices = new Array<number>(bucket.indices.length);
    for (let i = 0; i < bucket.indices.length; i += 3) {
      fbxPolyIndices[i] = bucket.indices[i];
      fbxPolyIndices[i + 1] = bucket.indices[i + 1];
      fbxPolyIndices[i + 2] = ~bucket.indices[i + 2];
    }

    lines.push(`\tGeometry: ${geomId}, "Geometry::${uniqueName}_Mesh", "Mesh" {`);
    lines.push(`\t\tVertices: *${bucket.positions.length} {`);
    lines.push(`\t\t\ta: ${formatFbxNumberArray(bucket.positions, false)}`);
    lines.push('\t\t}');
    lines.push(`\t\tPolygonVertexIndex: *${fbxPolyIndices.length} {`);
    lines.push(`\t\t\ta: ${formatFbxNumberArray(fbxPolyIndices, true)}`);
    lines.push('\t\t}');
    lines.push('\t\tGeometryVersion: 124');
    lines.push('\t\tLayerElementNormal: 0 {');
    lines.push('\t\t\tVersion: 101');
    lines.push('\t\t\tName: ""');
    lines.push('\t\t\tMappingInformationType: "ByVertice"');
    lines.push('\t\t\tReferenceInformationType: "Direct"');
    lines.push(`\t\t\tNormals: *${bucket.normals.length} {`);
    lines.push(`\t\t\t\ta: ${formatFbxNumberArray(bucket.normals, false)}`);
    lines.push('\t\t\t}');
    lines.push('\t\t}');
    lines.push('\t\tLayerElementUV: 0 {');
    lines.push('\t\t\tVersion: 101');
    lines.push('\t\t\tName: "UVMap"');
    lines.push('\t\t\tMappingInformationType: "ByVertice"');
    lines.push('\t\t\tReferenceInformationType: "Direct"');
    lines.push(`\t\t\tUV: *${bucket.uvs.length} {`);
    lines.push(`\t\t\t\ta: ${formatFbxNumberArray(bucket.uvs, false)}`);
    lines.push('\t\t\t}');
    lines.push('\t\t}');
    lines.push('\t\tLayerElementMaterial: 0 {');
    lines.push('\t\t\tVersion: 101');
    lines.push('\t\t\tName: ""');
    lines.push('\t\t\tMappingInformationType: "AllSame"');
    lines.push('\t\t\tReferenceInformationType: "IndexToDirect"');
    lines.push('\t\t\tMaterials: *1 {');
    lines.push('\t\t\t\ta: 0');
    lines.push('\t\t\t}');
    lines.push('\t\t}');
    lines.push('\t\tLayer: 0 {');
    lines.push('\t\t\tVersion: 100');
    lines.push('\t\t\tLayerElement:  {');
    lines.push('\t\t\t\tType: "LayerElementNormal"');
    lines.push('\t\t\t\tTypedIndex: 0');
    lines.push('\t\t\t}');
    lines.push('\t\t\tLayerElement:  {');
    lines.push('\t\t\t\tType: "LayerElementUV"');
    lines.push('\t\t\t\tTypedIndex: 0');
    lines.push('\t\t\t}');
    lines.push('\t\t\tLayerElement:  {');
    lines.push('\t\t\t\tType: "LayerElementMaterial"');
    lines.push('\t\t\t\tTypedIndex: 0');
    lines.push('\t\t\t}');
    lines.push('\t\t}');
    lines.push('\t}');
  }

  for (const entry of modelEntries) {
    lines.push(`\tModel: ${entry.modelId}, "Model::${entry.uniqueName}", "Mesh" {`);
    lines.push('\t\tVersion: 232');
    lines.push('\t\tProperties70:  {');
    lines.push('\t\t\tP: "Lcl Translation", "Lcl Translation", "", "A",0,0,0');
    lines.push('\t\t\tP: "Lcl Rotation", "Lcl Rotation", "", "A",0,0,0');
    lines.push('\t\t\tP: "Lcl Scaling", "Lcl Scaling", "", "A",1,1,1');
    lines.push('\t\t\tP: "DefaultAttributeIndex", "int", "Integer", "",0');
    lines.push('\t\t}');
    lines.push('\t\tShading: T');
    lines.push('\t\tCulling: "CullingOff"');
    lines.push('\t}');
  }

  for (const mat of materialsList) {
    const transFactor = 1 - mat.opacity;
    lines.push(`\tMaterial: ${mat.id}, "Material::${mat.name}", "" {`);
    lines.push('\t\tVersion: 102');
    lines.push('\t\tShadingModel: "phong"');
    lines.push('\t\tMultiLayer: 0');
    lines.push('\t\tProperties70:  {');
    lines.push('\t\t\tP: "ShadingModel", "KString", "", "", "Phong"');
    lines.push(
      `\t\t\tP: "DiffuseColor", "Color", "", "A",${roundNum(mat.r)},${roundNum(mat.g)},${roundNum(mat.b)}`
    );
    lines.push('\t\t\tP: "DiffuseFactor", "Number", "", "A",0.85');
    lines.push(
      `\t\t\tP: "EmissiveColor", "Color", "", "A",${roundNum(mat.er)},${roundNum(mat.eg)},${roundNum(mat.eb)}`
    );
    lines.push('\t\t\tP: "SpecularColor", "Color", "", "A",0.22,0.22,0.22');
    lines.push(`\t\t\tP: "ShininessExponent", "Number", "", "A",${mat.shininess}`);
    lines.push(`\t\t\tP: "TransparencyFactor", "Number", "", "A",${roundNum(transFactor)}`);
    lines.push(`\t\t\tP: "Opacity", "Number", "", "A",${roundNum(mat.opacity)}`);
    lines.push('\t\t}');
    lines.push('\t}');
  }

  lines.push('}');
  lines.push('');

  // Connections
  lines.push('Connections:  {');
  for (const entry of modelEntries) {
    lines.push(`\t;Model::${entry.uniqueName} -> Model::RootNode`);
    lines.push(`\tC: "OO",${entry.modelId},0`);
    lines.push(`\t;Geometry::${entry.uniqueName}_Mesh -> Model::${entry.uniqueName}`);
    lines.push(`\tC: "OO",${entry.geomId},${entry.modelId}`);
    lines.push(`\t;Material::${entry.bucket.material.name} -> Model::${entry.uniqueName}`);
    lines.push(`\tC: "OO",${entry.bucket.material.id},${entry.modelId}`);
  }
  lines.push('}');
  lines.push('');

  // Takes (empty default take for maximum compatibility)
  lines.push('Takes:  {');
  lines.push('\tCurrent: ""');
  lines.push(`\t;Exported: ${ts}`);
  lines.push('}');

  const content = lines.join('\n');
  const blob = new Blob([content], { type: 'application/octet-stream' });

  const cleanFile = (options.fileName || 'RoadBIM_Model')
    .trim()
    .replace(/[^a-zA-Z0-9_\u4e00-\u9fff-]+/g, '_');
  const filename = `${cleanFile || 'RoadBIM_Model'}.fbx`;

  return {
    blob,
    filename,
    modelCount: modelEntries.length,
    materialCount: materialsList.length,
    vertexCount: totalVertices,
    triangleCount: totalTriangles,
    byteSize: blob.size,
  };
}

export function downloadBinaryBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
