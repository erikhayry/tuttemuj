import * as THREE from "three";
import type { Grid } from "../grid.ts";
import { heightScale, metresPerStorey } from "../palette.ts";
import { type TileName, tileIndex } from "./atlas.ts";
import { styleFor } from "./building-style.ts";
import { tileLookup } from "./texture.ts";
import { wingBoxes } from "./wings.ts";

/**
 * Gives the building InstancedMesh pixel roofs and walls. Each instance gets its roof
 * (summer and winter), wall tile and its wing's box as per-instance attributes (like a
 * prop per instance), read back from the instance's position so it works for any
 * order or subset of cells. Each wing of an L or T gets its own ridge direction.
 */
export const tileBuildings = (mesh: THREE.InstancedMesh, grid: Grid, atlas: THREE.Texture) => {
  const { width, cellSize, buildingCells, storeyCells } = grid;
  const boxes = wingBoxes(grid);
  const roof = new Float32Array(mesh.count);
  const snowRoof = new Float32Array(mesh.count);
  const wall = new Float32Array(mesh.count);
  const gable = new Float32Array(mesh.count);
  const box = new Float32Array(mesh.count * 4);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  for (let n = 0; n < mesh.count; n++) {
    mesh.getMatrixAt(n, m);
    p.setFromMatrixPosition(m);
    const i = Math.floor(-p.z / cellSize) * width + Math.floor(p.x / cellSize);
    const b = buildingCells[i] ?? 0;
    const bb = boxes.get(i) ?? [0, 0, 1, 1];
    const s = styleFor(b, storeyCells[i] ?? 1, bb[2] - bb[0] >= bb[3] - bb[1]);
    roof[n] = tileIndex(s.roof);
    snowRoof[n] = tileIndex(winterRoof(s.roof));
    wall[n] = tileIndex(s.wall);
    gable[n] = gableKind(s.roof);
    box.set(bb, n * 4);
  }
  const g = mesh.geometry;
  g.setAttribute("aRoof", new THREE.InstancedBufferAttribute(roof, 1));
  g.setAttribute("aSnowRoof", new THREE.InstancedBufferAttribute(snowRoof, 1));
  g.setAttribute("aWall", new THREE.InstancedBufferAttribute(wall, 1));
  g.setAttribute("aGable", new THREE.InstancedBufferAttribute(gable, 1));
  g.setAttribute("aBox", new THREE.InstancedBufferAttribute(box, 4));
  mesh.material = material(atlas);
  return mesh;
};

/** The same roof under snow; the ridge keeps its direction. */
const winterRoof = (roof: TileName): TileName =>
  roof.includes("GableNs")
    ? "roofSnowGableNs"
    : roof.includes("GableEw")
      ? "roofSnowGableEw"
      : "roofSnowFlat";

const gableKind = (roof: TileName) =>
  roof.includes("GableNs") ? 1 : roof.includes("GableEw") ? 2 : 0;

const material = (atlas: THREE.Texture) =>
  new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: atlas }, uWinter: { value: 0 } },
    // USE_INSTANCING makes three declare `instanceMatrix` for us in a ShaderMaterial.
    vertexShader: /* glsl */ `
      attribute float aRoof;
      attribute float aSnowRoof;
      uniform float uWinter;
      attribute float aWall;
      attribute float aGable;
      attribute vec4 aBox;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vRoof, vWall, vGable;
      varying vec4 vBox;
      void main() {
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormal = normalize(mat3(instanceMatrix) * normal);
        vRoof = uWinter > 0.5 ? aSnowRoof : aRoof; vWall = aWall; vGable = aGable; vBox = aBox;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      ${tileLookup}
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vRoof, vWall, vGable;
      varying vec4 vBox;
      void main() {
        // World x is east, -z is north (the grid's y).
        vec2 en = vec2(vWorld.x, -vWorld.z);
        vec4 c;
        float light;
        if (vNormal.y > 0.5) {
          // Roof: flat roofs tile every 16 m; gables stretch across the building so the
          // ridge sits in its middle, and tile along the ridge.
          vec2 local = fract(en / 16.0);
          if (vGable > 0.5 && vGable < 1.5) local.x = (en.x - vBox.x) / (vBox.z - vBox.x);
          if (vGable > 1.5) local.y = (en.y - vBox.y) / (vBox.w - vBox.y);
          c = tileTexel(vRoof, local);
          light = 1.0;
        } else {
          // Wall: one tile is 8 m wide and one storey high.
          float along = abs(vNormal.x) > 0.5 ? en.y : en.x;
          vec2 local = fract(vec2(along / 8.0, vWorld.y / ${(metresPerStorey * heightScale).toFixed(2)}));
          c = tileTexel(vWall, local);
          // Flat shading by side; the sun is in the north-west.
          light = vNormal.z > 0.5 ? 0.72 : vNormal.x > 0.5 ? 0.6 : 0.85;
        }
        gl_FragColor = vec4(c.rgb * light, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
