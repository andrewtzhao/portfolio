import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Style } from "@/lib/style";

export type Look = Style["modelLook"];
/** The material name of parts that came without a material of their own. */
export const PLAIN = "plain";

const MAX_EDGE_TRIANGLES = 250_000;
const triangles = (g: THREE.BufferGeometry) => (g.index ?? g.attributes.position).count / 3;

/** Draws a .glb on a canvas, like a technical drawing you can turn. */
export async function createScene(canvas: HTMLCanvasElement, data: ArrayBuffer, options: { ink: string; paper: string; look: Look }) {
  const gltf = await new GLTFLoader().parseAsync(data, "");
  gltf.scene.updateMatrixWorld(true);

  // Every mesh becomes one part, in the same coordinates.
  const parts: { mesh: THREE.Mesh; edges: THREE.LineSegments | null; own: THREE.Material | THREE.Material[]; plain: boolean; away: THREE.Vector3 }[] = [];
  const model = new THREE.Group();
  const box = new THREE.Box3();
  gltf.scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !node.geometry.attributes.position) return;
    const plain = !Array.isArray(node.material) && node.material.name === PLAIN;
    let geometry = (node.geometry as THREE.BufferGeometry).clone().applyMatrix4(node.matrixWorld);
    if (plain) geometry = toCreasedNormals(geometry, 0.6);
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
    const mesh = new THREE.Mesh(geometry, node.material);
    model.add(mesh);
    parts.push({ mesh, edges: null, own: node.material, plain, away: new THREE.Vector3() });
  });
  if (!parts.length || box.isEmpty()) throw new Error("There is nothing to show in this file.");

  // Centered, with the longest side 1 long.
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = 1 / Math.max(size.x, size.y, size.z);
  const half = size.clone().multiplyScalar(scale / 2);
  const total = parts.reduce((n, p) => n + triangles(p.mesh.geometry), 0);
  const line = new THREE.LineBasicMaterial({ color: options.ink });
  for (const p of parts) {
    const g = p.mesh.geometry;
    g.translate(-center.x, -center.y, -center.z).scale(scale, scale, scale);
    g.computeBoundingBox();
    g.boundingBox!.getCenter(p.away);
    if (total < MAX_EDGE_TRIANGLES) {
      p.edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), line);
      p.mesh.add(p.edges);
    }
  }

  const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
  const drawing = new THREE.MeshLambertMaterial({ color: options.paper, side: THREE.DoubleSide, ...offset });
  const solid = new THREE.MeshStandardMaterial({ color: "#a9aeb1", metalness: 0.25, roughness: 0.55, side: THREE.DoubleSide, ...offset });
  const xray = new THREE.MeshBasicMaterial({ color: options.ink, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });

  /* Dimension lines, a little way off the model */
  const gap = 0.09;
  const { x, y, z } = half;
  const tick = 0.018;
  const ends: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-x, -y, z + gap), new THREE.Vector3(x, -y, z + gap), new THREE.Vector3(0, 0, 1)],
    [new THREE.Vector3(x + gap, -y, z), new THREE.Vector3(x + gap, -y, -z), new THREE.Vector3(1, 0, 0)],
    [new THREE.Vector3(-x - gap, -y, z), new THREE.Vector3(-x - gap, y, z), new THREE.Vector3(1, 0, 0)],
  ];
  const points = ends.flatMap(([a, b, out]) => {
    const t = out.clone().multiplyScalar(tick);
    return [a, b, a.clone().sub(t), a.clone().add(t), b.clone().sub(t), b.clone().add(t)];
  });
  const sizes = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: options.ink, transparent: true, opacity: 0.55 }),
  );

  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight("#fff", 1.7);
  sun.position.set(2, 4, 3);
  scene.add(model, sizes, new THREE.HemisphereLight("#fff", "#b9bdc0", 2), sun);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 50);
  const radius = half.length() * 0.94 + 0.04;
  const view = new THREE.Vector3(0.75, 0.5, 1.25).normalize();
  let still = true; // until someone turns it, the model is refitted when the size changes

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false; // so the page still scrolls over it
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.autoRotateSpeed = 0.9;
  canvas.style.touchAction = "pan-y";
  controls.addEventListener("start", () => (still = false));

  const fit = () => {
    const up = THREE.MathUtils.degToRad(camera.fov / 2);
    const across = Math.atan(Math.tan(up) * camera.aspect);
    const distance = radius / Math.sin(Math.min(up, across));
    if (still) camera.position.copy(view).multiplyScalar(distance);
    else camera.position.setLength(distance);
    controls.update();
  };

  const api = {
    parts: parts.length,
    controls,
    /** Width, depth and height in the file's own numbers. */
    values: [size.x * 1000, size.z * 1000, size.y * 1000],
    setLook(look: Look) {
      for (const p of parts) {
        p.mesh.material = look === "drawing" ? drawing : look === "xray" ? xray : p.plain ? solid : p.own;
        if (p.edges) p.edges.visible = look !== "solid";
      }
    },
    setSizes(on: boolean) {
      sizes.visible = on;
    },
    /** 0 is together, 1 is fully apart. */
    explode(amount: number) {
      for (const p of parts) p.mesh.position.copy(p.away).multiplyScalar(amount * 1.1);
      model.scale.setScalar(1 / (1 + amount * 0.75));
    },
    turn(angle: number, tilt: number) {
      const s = new THREE.Spherical().setFromVector3(camera.position);
      s.theta += angle;
      s.phi = THREE.MathUtils.clamp(s.phi + tilt, 0.1, Math.PI - 0.1);
      camera.position.setFromSpherical(s);
      still = false;
    },
    resize(width: number, height: number) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      fit();
    },
    render(delta?: number) {
      controls.update(delta);
      renderer.render(scene, camera);
    },
    /** Where the three size labels go, in pixels. */
    labels(width: number, height: number) {
      return ends.map(([a, b, out]) => {
        const p = a.clone().lerp(b, 0.5).addScaledVector(out, out.x && a.y !== b.y ? -0.05 : 0.05).project(camera);
        return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
      });
    },
    dispose() {
      controls.dispose();
      for (const p of parts) {
        p.mesh.geometry.dispose();
        p.edges?.geometry.dispose();
      }
      renderer.dispose();
    },
  };
  api.setLook(options.look);
  return api;
}

export type ModelScene = Awaited<ReturnType<typeof createScene>>;
