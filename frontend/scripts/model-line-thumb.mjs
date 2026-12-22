// Pictures of the toolbox list (MASTER DATA > MODEL LINE > LAYOUT): one small transparent webp per GLB, three-quarter view from the front (+Z).
//   node scripts/model-line-thumb.mjs [name part]   after model-line-equip.mjs / model-line-catalog.mjs   (no argument = all, old pictures are replaced)
//   public/model-line/<name>.glb -> public/model-line/thumb/<name>.webp   (headless Chrome + three.js from node_modules; other browser: CHROME=<path>)
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [W, H, QUALITY] = [160, 120, 0.62];
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public", "model-line");
const out = path.join(dir, "thumb");
const only = process.argv[2] ?? "";
const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".glb") && f.includes(only));
fs.mkdirSync(out, { recursive: true });

const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/nm/three/build/three.module.js"}}</script><script type="module">
import * as T from "three";
import { GLTFLoader } from "/nm/three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "/nm/three/examples/jsm/loaders/DRACOLoader.js";
const load = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath("/nm/three/examples/jsm/libs/draco/gltf/"));
const S = 3; // drawn bigger, then scaled down: smooth edges
const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(${W} * S, ${H} * S, false);
r.setClearColor(0, 0);
const small = Object.assign(document.createElement("canvas"), { width: ${W}, height: ${H} });
const g2 = small.getContext("2d");
g2.imageSmoothingQuality = "high";
const sun = new T.DirectionalLight(0xffffff, 2.2);
sun.position.set(3, 6, 5);
const cam = new T.PerspectiveCamera(24, ${W / H}, 0.01, 500);
const dir = new T.Vector3(0.62, 0.48, 1).normalize(), v = new T.Vector3();
for (const f of await (await fetch("/list")).json()) {
  try {
    const { scene } = await load.loadAsync("/glb/" + encodeURIComponent(f));
    scene.traverse((m) => m.isMesh && [m.material].flat().forEach((x) => { x.side = T.DoubleSide; x.metalness = Math.min(x.metalness ?? 0, 0.2); }));
    const box = new T.Box3().setFromObject(scene), mid = box.getCenter(new T.Vector3());
    const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new T.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
    // as near as it fits: look at the middle of what is drawn, twice
    let d = box.getSize(v).length() * 3;
    const aim = mid.clone();
    for (let k = 0; k < 6; k++) {
      cam.position.copy(aim).addScaledVector(dir, d);
      cam.lookAt(aim);
      cam.updateMatrixWorld();
      const p = corner.map((c) => c.clone().project(cam));
      const [x0, x1, y0, y1] = [Math.min(...p.map((q) => q.x)), Math.max(...p.map((q) => q.x)), Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.y))];
      const h = Math.tan((12 * Math.PI) / 180) * d;
      aim.add(v.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(((x0 + x1) / 2) * h * cam.aspect)).add(v.setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(((y0 + y1) / 2) * h));
      d *= Math.max(x1 - x0, y1 - y0) / 2 / 0.94;
    }
    cam.position.copy(aim).addScaledVector(dir, d);
    cam.lookAt(aim);
    const s = new T.Scene().add(new T.HemisphereLight(0xffffff, 0x8a8f98, 2.4), sun, scene);
    r.render(s, cam);
    g2.clearRect(0, 0, ${W}, ${H});
    g2.drawImage(r.domElement, 0, 0, ${W}, ${H});
    const b = await new Promise((ok) => small.toBlob(ok, "image/webp", ${QUALITY}));
    await fetch("/put/" + encodeURIComponent(f), { method: "POST", body: b });
    scene.traverse((m) => m.isMesh && (m.geometry.dispose(), [m.material].flat().forEach((x) => x.dispose())));
  } catch (e) {
    await fetch("/fail/" + encodeURIComponent(f), { method: "POST", body: String(e) });
  }
}
fetch("/done");
</script>`;

const TYPE = { ".js": "text/javascript", ".wasm": "application/wasm", ".glb": "model/gltf-binary" };
const fails = [];
let done = () => {};
const finished = new Promise((ok) => (done = ok));
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, "http://x").pathname);
  const name = path.basename(p);
  if (q.method === "POST") {
    const c = [];
    q.on("data", (d) => c.push(d)).on("end", () => {
      if (p.startsWith("/put/") && files.includes(name)) fs.writeFileSync(path.join(out, name.replace(/\.glb$/i, ".webp")), Buffer.concat(c));
      else fails.push(`${name}: ${Buffer.concat(c)}`);
      r.end();
    });
    return;
  }
  if (p === "/") return r.writeHead(200, { "content-type": "text/html" }).end(PAGE);
  if (p === "/list") return r.end(JSON.stringify(files));
  if (p === "/done") return r.end(), done();
  const f = p.startsWith("/nm/") ? path.join(root, "node_modules", p.slice(4)) : p.startsWith("/glb/") ? path.join(dir, name) : "";
  if (!f || p.includes("..") || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": TYPE[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "model-line-thumb-"));
const chrome = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-first-run", `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
const limit = setTimeout(() => (fails.push("stopped after 10 minutes"), done()), 600_000);
chrome.on("error", (e) => (fails.push(String(e)), done()));
await finished;
clearTimeout(limit);
const closed = new Promise((ok) => chrome.on("exit", ok));
if (chrome.kill()) await closed;
server.close();
server.closeAllConnections();
try {
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
} catch {
  console.log(`temporary Chrome folder left: ${profile}`);
}
const made = files.filter((f) => fs.existsSync(path.join(out, f.replace(/\.glb$/i, ".webp"))));
console.log(`${made.length}/${files.length} pictures, ${(made.reduce((s, f) => s + fs.statSync(path.join(out, f.replace(/\.glb$/i, ".webp"))).size, 0) / 1024).toFixed(0)} KB`);
if (fails.length) console.log("FAILED:\n " + fails.join("\n "));
if (fails.length || made.length < files.length) process.exitCode = 1;
