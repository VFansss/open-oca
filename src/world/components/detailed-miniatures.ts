import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PAWN_NAMES } from './figures';
import { buildFigure, maskTexture } from './pack-figures';
import type { DecorKind } from './decor';

const MINIATURE_URLS = import.meta.glob('../../../assets/openoca/miniatures/*.{glb,png}', {
  query: '?url', import: 'default', eager: true,
}) as Record<string, string>;
const urlByFile = new Map(Object.entries(MINIATURE_URLS).map(([p, url]) => [p.slice(p.lastIndexOf('/') + 1), url]));
const available = new Set([...urlByFile.keys()].map(name => name.replace(/\.(glb|png)$/, '')));
export const hasLocalMiniatures = available.size > 0;
export const MARKER_SIZES = {
  goose: [0.52, 0.63, 0.72],
  inn: [0.66, 0.63, 0.66],
  bridge: [0.67, 0.40, 0.68],
  maze: [0.67, 0.24, 0.66],
  skull: [0.47, 0.51, 0.46],
  prison: [0.61, 0.62, 0.43],
  well: [0.64, 0.73, 0.64],
  arrow: [0.54, 0.16, 0.66],
  lucky_die: [0.38, 0.39, 0.38],
  coins: [0.49, 0.36, 0.46],
  cards: [0.61, 0.54, 0.52],
  brambles: [0.70, 0.38, 0.70],
  chance: [0.51, 0.49, 0.39],
  finish: [0.68, 1.24, 0.68],
} as const;
export type MarkerKind = keyof typeof MARKER_SIZES;
type MiniatureKind = MarkerKind | 'fox';
export type Miniature = THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;

function assetName(kind: string, themeId?: string): string {
  const themed = themeId ? `${kind}-${themeId}` : '';
  return themed && available.has(themed) ? themed : kind;
}

export function hasMiniature(kind: string | undefined, themeId?: string): kind is MarkerKind {
  return kind !== undefined && Object.hasOwn(MARKER_SIZES, kind) && available.has(assetName(kind, themeId));
}

export const hasDetailedFox = available.has('fox');
export const hasSceneryMiniature = (kind: DecorKind): boolean => available.has(`decor-${kind}`);

export const pawnArchetype = (index: number): number => index % PAWN_NAMES.length;
const pawns = new Map<number, Promise<THREE.Group | null>>();

/** Reuse the pack tint shader and shared figure resources across seats, previews and boards. */
export function detailedPawn(index: number): Promise<THREE.Group | null> {
  const style = pawnArchetype(index);
  const existing = pawns.get(style);
  if (existing) return existing;
  const name = `pawn-${style}`;
  if (!available.has(name) || !available.has(`${name}-mask`)) return Promise.resolve(null);
  const read = async (path: string): Promise<Uint8Array> => {
    const url = urlByFile.get(path);
    if (!url) throw new Error(`Missing miniature ${path}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load ${path}`);
    return new Uint8Array(await response.arrayBuffer());
  };
  const model = Promise.all([read(`${name}.glb`), read(`${name}-mask.png`)])
    .then(async ([bytes, png]) => {
      const mask = await maskTexture(png);
      try {
        const figure = await buildFigure(bytes, { color: '#315fbd', mask });
        centerOnFeet(figure);
        return figure;
      } catch (err) { mask.dispose(); throw err; }
    }).catch(err => { console.warn(`Keeping the classic pawn ${style}`, err); return null; });
  pawns.set(style, model);
  return model;
}

/** Fits a local GLB to the procedural figure's footprint and puts its origin at the base. */
export async function loadMiniature(kind: MiniatureKind, size: THREE.Vector3, themeId?: string): Promise<Miniature> {
  const asset = assetName(kind, themeId);
  const url = urlByFile.get(`${asset}.glb`);
  if (!url) throw new Error(`Missing miniature ${asset}.glb`);
  const { scene } = await new GLTFLoader().loadAsync(url);
  // Match the board's +Z arrow convention and lay the generated hedge on the tile.
  if (kind === 'arrow') scene.rotation.y = Math.PI;
  if (kind === 'brambles') scene.rotation.x = -Math.PI / 2;
  return fitMiniature(scene, size);
}

export async function loadSceneryMiniature(kind: DecorKind, size: THREE.Vector3, yaw: number): Promise<Miniature> {
  const url = urlByFile.get(`decor-${kind}.glb`);
  if (!url) throw new Error(`Missing miniature decor-${kind}.glb`);
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.rotation.y = yaw;
  return fitMiniature(scene, size, kind === 'marina');
}

export async function buildPackMiniature(bytes: Uint8Array, size: THREE.Vector3): Promise<Miniature> {
  const { scene } = await new GLTFLoader().parseAsync(bytes.slice().buffer, '');
  return fitMiniature(scene, size);
}

function fitMiniature(scene: THREE.Group, size: THREE.Vector3, matchHeight = false): Miniature {
  const meshes: THREE.Mesh[] = [];
  scene.traverse(object => { if (object instanceof THREE.Mesh) meshes.push(object); });
  const [mesh] = meshes;
  const material = mesh?.material;
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const dimensions = box.getSize(new THREE.Vector3());
  if (meshes.length !== 1 || !(material instanceof THREE.MeshStandardMaterial) || !material.map
    || ![dimensions.x, dimensions.y, dimensions.z].every(n => Number.isFinite(n) && n > 0)) {
    meshes.forEach(freeMiniature);
    throw new Error('Expected one textured mesh with nonzero dimensions');
  }
  const geometry = mesh.geometry;
  const center = box.getCenter(new THREE.Vector3());
  // Match height when possible and keep the figure inside the space assigned to it.
  const scale = Math.min(size.x / dimensions.x, size.y / dimensions.y, size.z / dimensions.z);
  geometry.applyMatrix4(mesh.matrixWorld).translate(-center.x, -box.min.y, -center.z)
    .scale(scale, matchHeight ? size.y / dimensions.y : scale, scale);
  const surface = new THREE.MeshLambertMaterial({ map: material.map, color: material.color, vertexColors: geometry.hasAttribute('color') });
  material.map = null;
  disposeMaterials(material);
  return new THREE.Mesh(geometry, surface);
}

function disposeMaterials(materials: THREE.Material | THREE.Material[]): void {
  for (const material of [materials].flat()) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
    material.dispose();
  }
}

/** Shifts a pawn's model horizontally so the midpoint of its feet sits over (0, 0) on the base. */
function centerOnFeet(holder: THREE.Group): void {
  const model = holder.children[0];
  if (!model) return;
  holder.updateMatrixWorld(true);
  const full = new THREE.Box3().setFromObject(model);
  if (full.isEmpty()) return;
  const footTop = full.min.y + (full.max.y - full.min.y) * 0.15;
  const v = new THREE.Vector3();
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  model.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    const pos = obj.geometry.getAttribute('position');
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      if (v.y <= footTop) {
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.z < minZ) minZ = v.z;
        if (v.z > maxZ) maxZ = v.z;
      }
    }
  });
  if (Number.isFinite(minX)) {
    model.position.x -= (minX + maxX) / 2;
    model.position.z -= (minZ + maxZ) / 2;
  }
}

export function freeMiniature(mesh: THREE.Mesh): void {
  mesh.geometry.dispose();
  disposeMaterials(mesh.material);
}
