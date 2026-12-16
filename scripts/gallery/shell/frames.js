// Molded gilt frames and cream mats (SPEC-08c). Geometry comes from core/frame-profiles.js;
// this module only turns it into Three.js objects. One gilt material is shared by every style.

import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
import { scaledProfile, sweepFrame } from "../core/frame-profiles.js";

const GILT_COLOR = 0xc9a24a;
const GILT_METALNESS = 1;
const GILT_ROUGHNESS = 0.35;
const MAT_COLOR = 0xf1ead8;
const MAT_ROUGHNESS = 0.95;
/** Mat plane height out of the wall; the picture sits just in front (see paintings.js). */
export const MAT_Z = 0.006;
/** Picture plane height out of the wall, behind the frame's inner lip. */
export const PICTURE_Z = 0.012;
const MM = 1000;

/** Cache key: equal style and size share one geometry. */
function geometryKey(style, layout, innerHalfWidth, innerHalfHeight) {
  const mm = (value) => Math.round(value * MM);
  return `${style}:${mm(layout.frameScale)}:${mm(innerHalfWidth)}:${mm(innerHalfHeight)}`;
}

/** @returns {BufferGeometry} A geometry for a sweepFrame() result. */
function buildGeometry(sweep) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(sweep.positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(sweep.normals, 3));
  geometry.setIndex(sweep.indices);
  return geometry;
}

/**
 * Factory for frame parts that share one gilt material, one mat material and a geometry cache.
 * @returns {{create:() => {group:Group, frameMesh:Mesh, matMesh:Mesh, key:string|null},
 *   apply:(parts:object, layout:import("../core/frame-profiles.js").PaintingLayout) => void,
 *   release:(parts:object) => void, dispose:() => void}}
 *   `create()` returns empty parts (a group holding the frame and mat meshes, in painting-group coordinates,
 *   centered on the picture); `apply()` sizes them for a layout and reuses a cached geometry when sizes match;
 *   `release()` drops a part's geometry; `dispose()` frees everything.
 */
export function createFrames() {
  const cache = new Map();
  const material = new MeshStandardMaterial({ color: GILT_COLOR, metalness: GILT_METALNESS, roughness: GILT_ROUGHNESS });
  const matMaterial = new MeshStandardMaterial({ color: MAT_COLOR, roughness: MAT_ROUGHNESS, metalness: 0 });
  const matGeometry = new PlaneGeometry(1, 1);

  function acquire(style, layout, innerHalfWidth, innerHalfHeight) {
    const key = geometryKey(style, layout, innerHalfWidth, innerHalfHeight);
    let entry = cache.get(key);
    if (!entry) {
      const profile = scaledProfile(style, layout.frameScale);
      entry = { geometry: buildGeometry(sweepFrame(profile, innerHalfWidth, innerHalfHeight)), users: 0 };
      cache.set(key, entry);
    }
    entry.users += 1;
    return key;
  }

  function release(parts) {
    if (parts.key === null) return;
    const entry = cache.get(parts.key);
    if (entry) {
      entry.users -= 1;
      if (entry.users <= 0) {
        entry.geometry.dispose();
        cache.delete(parts.key);
      }
    }
    parts.frameMesh.geometry = null;
    parts.key = null;
  }

  function create() {
    const group = new Group();
    const frameMesh = new Mesh(undefined, material);
    const matMesh = new Mesh(matGeometry, matMaterial);
    matMesh.position.z = MAT_Z;
    matMesh.visible = false;
    group.add(frameMesh, matMesh);
    return { group, frameMesh, matMesh, key: null };
  }

  function apply(parts, layout) {
    const innerHalfWidth = layout.pictureWidth / 2 + layout.matBorder;
    const innerHalfHeight = layout.pictureHeight / 2 + layout.matBorder;
    const key = acquire(layout.style, layout, innerHalfWidth, innerHalfHeight);
    release(parts);
    parts.key = key;
    parts.frameMesh.geometry = cache.get(key).geometry;
    parts.matMesh.visible = layout.matBorder > 0;
    parts.matMesh.scale.set(2 * innerHalfWidth, 2 * innerHalfHeight, 1);
  }

  function dispose() {
    cache.forEach((entry) => entry.geometry.dispose());
    cache.clear();
    material.dispose();
    matMaterial.dispose();
    matGeometry.dispose();
  }

  return { create, apply, release, dispose };
}
