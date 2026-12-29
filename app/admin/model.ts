import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createScene, PLAIN } from "@/app/model-scene";

const MAX_BYTES = 3.9 * 1024 * 1024; // the server takes 4 MB in all
const MAX_PARTS = 80;

/** Splits a mesh into the bodies that do not touch, biggest first. */
function split(geometry: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const index = geometry.index!.array;
  const position = geometry.attributes.position;
  const parent = new Uint32Array(position.count).map((_, i) => i);
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    parent[root(index[i + 1])] = root(index[i]);
    parent[root(index[i + 2])] = root(index[i]);
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const r = root(index[i]);
    const group = groups.get(r) ?? groups.set(r, []).get(r)!;
    group.push(index[i], index[i + 1], index[i + 2]);
  }
  const sorted = [...groups.values()].sort((a, b) => b.length - a.length);
  // Many tiny bodies, such as raised letters, stay together as one part.
  const kept = sorted.length > MAX_PARTS ? [...sorted.slice(0, MAX_PARTS - 1), sorted.slice(MAX_PARTS - 1).flat()] : sorted;

  return kept.map((corners) => {
    const names = new Map<number, number>();
    const points: number[] = [];
    const next = corners.map((v) => {
      let n = names.get(v);
      if (n === undefined) {
        names.set(v, (n = names.size));
        points.push(position.getX(v), position.getY(v), position.getZ(v));
      }
      return n;
    });
    const part = new THREE.BufferGeometry();
    part.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    part.setIndex(names.size < 65536 ? new THREE.Uint16BufferAttribute(next, 1) : new THREE.Uint32BufferAttribute(next, 1));
    return part;
  });
}

/** Turns an .stl or .glb into a .glb that is ready to upload. Throws a message for the user. */
export async function readModel(file: File): Promise<Blob> {
  const data = await file.arrayBuffer();
  const start = new TextDecoder("latin1").decode(data.slice(0, 4));
  let blob: Blob;
  if (start === "glTF") blob = new Blob([data], { type: "model/gltf-binary" });
  else if (/\.stl$/i.test(file.name)) {
    let geometry: THREE.BufferGeometry;
    try {
      geometry = new STLLoader().parse(data);
    } catch {
      throw new Error("This STL could not be read. Try exporting it again.");
    }
    for (const name of Object.keys(geometry.attributes)) if (name !== "position") geometry.deleteAttribute(name);
    if (!geometry.attributes.position?.count) throw new Error("This STL is empty.");
    geometry.rotateX(-Math.PI / 2); // CAD points Z up, the web points Y up
    geometry.scale(0.001, 0.001, 0.001);
    geometry.computeBoundingSphere();
    const merged = mergeVertices(geometry, Math.max(geometry.boundingSphere!.radius * 1e-5, 1e-9));
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ name: PLAIN, color: "#a9aeb1" });
    for (const part of split(merged)) group.add(new THREE.Mesh(part, material));
    const glb = (await new GLTFExporter().parseAsync(group, { binary: true })) as ArrayBuffer;
    blob = new Blob([glb], { type: "model/gltf-binary" });
  } else throw new Error("Use an STL or GLB file.");

  if (blob.size > MAX_BYTES)
    throw new Error(`Too detailed (${(blob.size / 1024 / 1024).toFixed(1)} MB, the limit is 3.9). Export it at a lower resolution.`);
  return blob;
}

/** A picture of the model, for projects that have no photo yet. Also proves the file can be shown. */
export async function snapshot(model: Blob): Promise<File> {
  const canvas = document.createElement("canvas");
  const scene = await createScene(canvas, await model.arrayBuffer(), { ink: "#17191a", paper: "#ffffff", look: "drawing" });
  try {
    scene.setSizes(false);
    scene.resize(1500 / Math.min(devicePixelRatio, 2), 1000 / Math.min(devicePixelRatio, 2));
    scene.render(0);
    const flat = document.createElement("canvas");
    flat.width = 1500;
    flat.height = 1000;
    const ctx = flat.getContext("2d")!;
    ctx.fillStyle = "#f2f2f0";
    ctx.fillRect(0, 0, 1500, 1000);
    ctx.drawImage(canvas, 0, 0, 1500, 1000);
    const blob = await new Promise<Blob | null>((done) => flat.toBlob(done, "image/png"));
    return new File([blob!], "model.png", { type: "image/png" });
  } finally {
    scene.dispose();
  }
}
