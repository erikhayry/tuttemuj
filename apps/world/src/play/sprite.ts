import * as THREE from "three";

/**
 * Our own walker sprite (original pixel art, not from any game): 12×16 pixels per frame,
 * drawn from the string maps below into one canvas sheet. Rows of the sheet are the
 * directions, columns the two walk frames. Left is the right-facing frame mirrored.
 */
const W = 12;
const H = 16;
const ink: Record<string, string> = {
  k: "#1b1b22", // outline
  y: "#ffd45a", // cap
  h: "#5a3a24", // hair
  s: "#f0c39a", // skin
  c: "#2f8f86", // coat
  p: "#3a3f5c", // trousers
  b: "#6b3d22", // boots
};

const cap = ["....kkkk....", "...kyyyyk...", "..kyyyyyyk..", "..kkkkkkkk.."];
const face = {
  down: ["..khsssshk..", "..kskssksk..", "..kssssssk..", "...kssssk..."],
  up: ["..khhhhhhk..", "..khhhhhhk..", "..khhhhhhk..", "...khhhhk..."],
  side: ["..khhssssk..", "..khhssksk..", "..khhsssssk.", "...khssssk.."],
};
const body = {
  front: ["..kcccccck..", ".kcccccccck.", ".ksccccccsk.", ".kkcccccckk."],
  side: ["...kcccck...", "...kcccck...", "...kccsck...", "...kcccck..."],
};
const legs = {
  front: [
    ["..kppppppk..", "..kppkkppk..", "..kbbkkbbk..", "..kkk..kkk.."],
    ["..kppppppk..", "..kppk.kpk..", "..kbbk.kbk..", "..kkk..kk..."],
  ],
  side: [
    ["...kppppk...", "...kpkkpk...", "..kbbk.kbk..", "..kkk..kk..."],
    ["...kppppk...", "....kppk....", "....kbbk....", "....kkkk...."],
  ],
};

export const Directions = ["down", "up", "right", "left"] as const;
export type Direction = (typeof Directions)[number];

const frame = (dir: Direction, step: 0 | 1) => {
  const side = dir === "left" || dir === "right";
  return [
    ...cap,
    ...(side ? face.side : dir === "up" ? face.up : face.down),
    ...(side ? body.side : body.front),
    ...((side ? legs.side : legs.front)[step] ?? []),
  ];
};

const drawSheet = () => {
  const canvas = document.createElement("canvas");
  canvas.width = W * 2;
  canvas.height = H * Directions.length;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("2d canvas missing");
  Directions.forEach((dir, row) => {
    for (const step of [0, 1] as const)
      frame(dir, step).forEach((line, y) => {
        for (let x = 0; x < W; x++) {
          const colour = ink[line[x] ?? "."];
          if (!colour) continue;
          g.fillStyle = colour;
          const px = dir === "left" ? W - 1 - x : x; // mirror the right-facing frame
          g.fillRect(step * W + px, row * H + y, 1, 1);
        }
      });
  });
  return canvas;
};

/** Metres per sprite pixel: the walker is drawn a bit bigger than life so it reads from above. */
const SCALE = 0.5;

/**
 * A THREE.Sprite always faces the camera, so the walker stays upright at any tilt.
 * `set` picks the frame by moving the texture window over the sheet (no new texture per frame).
 */
export const walkerSprite = () => {
  const texture = new THREE.CanvasTexture(drawSheet());
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(1 / 2, 1 / Directions.length);
  // No depth test: the walker stays visible when a tall building stands between it and the camera.
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.renderOrder = 2;
  sprite.scale.set(W * SCALE, H * SCALE, 1);
  sprite.center.set(0.5, 0); // anchor at the feet
  const set = (dir: Direction, step: 0 | 1) => {
    const row = Directions.indexOf(dir);
    // Texture v runs bottom-up, the sheet's rows top-down.
    texture.offset.set(step / 2, 1 - (row + 1) / Directions.length);
  };
  set("down", 0);
  return { sprite, set };
};
