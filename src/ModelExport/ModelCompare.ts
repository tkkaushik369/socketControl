import * as THREE from "three";
import fs from "node:fs/promises";
import path from "node:path";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

type Vertex = { x: number; y: number; z: number };

// ------------------------------------
// Types
// ------------------------------------

interface ExportConfig {
  output: string;
}

// ------------------------------------
// Node.js FileReader polyfill
// ------------------------------------

class NodeFileReader {
  result: ArrayBuffer | string | null = null;
  onload: ((event: { target: NodeFileReader }) => void) | null = null;
  onerror: ((error: unknown) => void) | null = null;
  onloadend: ((event: { target: NodeFileReader }) => void) | null = null;

  readAsArrayBuffer(blob: Blob): void {
    blob
      .arrayBuffer()
      .then((buffer: ArrayBuffer) => {
        this.result = buffer;

        this.onload?.({
          target: this,
        });

        this.onloadend?.({
          target: this,
        });
      })
      .catch((error: unknown) => {
        this.onerror?.(error);
      });
  }

  readAsDataURL(blob: Blob): void {
    blob
      .arrayBuffer()
      .then((buffer: ArrayBuffer) => {
        const base64 = Buffer.from(buffer).toString("base64");
        const mimeType = blob.type || "application/octet-stream";

        this.result = `data:${mimeType};base64,${base64}`;

        this.onload?.({
          target: this,
        });

        this.onloadend?.({
          target: this,
        });
      })
      .catch((error: unknown) => {
        this.onerror?.(error);
      });
  }
}

globalThis.FileReader = NodeFileReader as unknown as typeof FileReader;

// ------------------------------------
// Read JSON config
// ------------------------------------

async function readJSON(filename: string): Promise<any> {
  const content = await fs.readFile(filename, "utf8");
  return JSON.parse(content);
}

async function isFile(filePath: string): Promise<boolean> {
  try {
    return (await fs.stat(filePath)).isFile();
  } catch {
    return false;
  }
}

function extractGLBVertices(scene: THREE.Object3D): Vertex[] {
  const vertices: Vertex[] = [];

  scene.updateMatrixWorld(true);

  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;

    const position = object.geometry?.getAttribute("position");
    if (!position) return;

    // Convert local-space vertices to world-space coordinates.
    const vertex = new THREE.Vector3();

    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i);
      vertex.applyMatrix4(object.matrixWorld);

      vertices.push({
        x: vertex.x,
        y: vertex.y,
        z: vertex.z,
      });
    }
  });

  return vertices;
}

function extractVertices(root: THREE.Object3D): Vertex[] {
  const vertices: Vertex[] = [];

  root.updateMatrixWorld(true);

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;

    const position = object.geometry.getAttribute("position");
    if (!position) return;

    const vertex = new THREE.Vector3();

    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i);
      vertex.applyMatrix4(object.matrixWorld);

      vertices.push({
        x: vertex.x,
        y: vertex.y,
        z: vertex.z,
      });
    }
  });

  return vertices;
}

function compareVertices(
  glbVertices: Vertex[],
  jsonVertices: Vertex[],
  tolerance = 1e-5,
): void {
  console.log("GLB vertex count:", glbVertices.length);
  console.log("JSON vertex count:", jsonVertices.length);

  let mismatches = 0;
  const count = Math.min(glbVertices.length, jsonVertices.length);

  for (let i = 0; i < count; i++) {
    const a = glbVertices[i];
    const b = jsonVertices[i];

    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;

    if (
      Math.abs(dx) > tolerance ||
      Math.abs(dy) > tolerance ||
      Math.abs(dz) > tolerance
    ) {
      mismatches++;

      console.log(`Mismatch at vertex ${i}:`, {
        glb: a,
        json: b,
        difference: { x: dx, y: dy, z: dz },
      });
    }
  }

  console.log("Matching vertices:", count - mismatches);
  console.log("Mismatched vertices:", mismatches);

  if (glbVertices.length !== jsonVertices.length) {
    console.warn("Vertex counts differ.");
  }
}

async function main(file_path: string): Promise<void> {
  const glbPath = file_path;
  const jsonPath = file_path + ".json";

  const [glbBuffer, jsonText] = await Promise.all([
    fs.readFile(glbPath),
    fs.readFile(jsonPath, "utf8"),
  ]);

  // Load GLB
  const arrayBuffer = glbBuffer.buffer.slice(
    glbBuffer.byteOffset,
    glbBuffer.byteOffset + glbBuffer.byteLength,
  ) as ArrayBuffer;

  const glbScene = await new Promise<THREE.Object3D>((resolve, reject) => {
    const loader = new GLTFLoader();

    loader.parse(
      arrayBuffer,
      "",
      (gltf) => resolve(gltf.scene),
      (error) => reject(error),
    );
  });

  // Load Three.js JSON using ObjectLoader
  const jsonData = JSON.parse(jsonText);
  const loader = new THREE.ObjectLoader();
  const jsonScene = loader.parse(jsonData);

  // Extract and compare world-space vertices
  const glbVertices = extractVertices(glbScene);
  const jsonVertices = extractVertices(jsonScene);

  compareVertices(glbVertices, jsonVertices);
}

/* const file_path = path.join(
  "dist",
  "client",
  "models",
  "generated",
  "test2",
  "test_2.glb",
);
main(file_path).catch(console.error); */

if (process.argv.length == 3) {
    const file_path = process.argv[2]
    console.log(`Comparing File ${file_path}`)
    main(file_path).catch(console.error);
}

