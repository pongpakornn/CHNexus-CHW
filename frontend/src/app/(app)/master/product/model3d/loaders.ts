import * as THREE from "three";

// 🧊 3D part file -> three.js Object3D. 8 formats three.js opens natively (นนท์ 2026-11-30 "รองรับหลายสกุล"):
//   .glb .gltf (best: colours + textures in one file) · .stl .ply (shape only, grey metal) · .obj .fbx .3mf .dae
//   CAD files (STEP / IGES / SLDPRT) must be exported to one of these first.
//   Loaders are imported on demand (only the one the file needs). Any extra URL a file points at (textures, .mtl, .bin)
//   is blocked: the model is one file, nothing else is fetched from the user's browser (security review 2026-11-30).
export const MODEL_EXTS = [".glb", ".gltf", ".stl", ".obj", ".fbx", ".ply", ".3mf", ".dae"] as const;
export const MODEL_ACCEPT = MODEL_EXTS.join(",");
export const MODEL_LABEL = MODEL_EXTS.map((e) => e.slice(1).toUpperCase()).join(" / ");
export const extOf = (name: string | null | undefined) => {
  const m = /\.[a-z0-9]+$/i.exec(name ?? "");
  return m ? m[0].toLowerCase() : "";
};

const grey = () => new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.55, roughness: 0.38 });

export async function loadModel(url: string, ext: string): Promise<THREE.Object3D> {
  const manager = new THREE.LoadingManager();
  // only the model itself (and data: / blob: parts embedded in it) may load
  manager.setURLModifier((u) => (u === url || u.startsWith("data:") || u.startsWith("blob:") ? u : "data:,"));
  switch (ext) {
    case ".stl": {
      const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
      const g = await new STLLoader(manager).loadAsync(url);
      g.computeVertexNormals();
      return new THREE.Mesh(g, grey());
    }
    case ".ply": {
      const { PLYLoader } = await import("three/examples/jsm/loaders/PLYLoader.js");
      const g = await new PLYLoader(manager).loadAsync(url);
      g.computeVertexNormals();
      return new THREE.Mesh(g, g.hasAttribute("color") ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.5 }) : grey());
    }
    case ".obj": {
      const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
      const o = await new OBJLoader(manager).loadAsync(url);
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh && (!m.material || (m.material as THREE.Material).type === "MeshPhongMaterial")) m.material = grey(); // no .mtl -> house grey
      });
      return o;
    }
    case ".fbx": {
      const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
      return new FBXLoader(manager).loadAsync(url);
    }
    case ".3mf": {
      const { ThreeMFLoader } = await import("three/examples/jsm/loaders/3MFLoader.js");
      return new ThreeMFLoader(manager).loadAsync(url);
    }
    case ".dae": {
      const { ColladaLoader } = await import("three/examples/jsm/loaders/ColladaLoader.js");
      const c = await new ColladaLoader(manager).loadAsync(url);
      if (!c) throw new Error("ไฟล์ .DAE ไม่ถูกต้อง");
      return c.scene;
    }
    default: {
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      // Draco-compressed GLBs (built-in machine models); the decoder has its own loader, so the URL blocker above is untouched
      const { DRACOLoader } = await import("three/examples/jsm/loaders/DRACOLoader.js");
      const draco = new DRACOLoader().setDecoderPath("/draco/");
      const loader = new GLTFLoader(manager).setDRACOLoader(draco);
      try {
        return (await loader.loadAsync(url)).scene;
      } finally {
        draco.dispose();
      }
    }
  }
}
