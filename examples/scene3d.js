import * as THREE from "/kit/vendor/three/three.module.js";
import * as K from "/kit/kit.js";
let r3, scene, cam, mesh, off;
export default {
  width: 1080, height: 1920, fps: 30, frames: 300, background: "#0a0b0c",
  setup(env) {
    off = env.canvas(1080, 1080);
    r3 = new THREE.WebGLRenderer({ canvas: off, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r3.setSize(1080, 1080, false);
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100); cam.position.set(0, 1.5, 6); cam.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x223322, 1.2)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 5, 4); scene.add(d);
    mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), new THREE.MeshStandardMaterial({ color: 0x3dff7a, flatShading: true })); scene.add(mesh);
  },
  draw(ctx, f, env) {
    mesh.rotation.set(f * 0.02, f * 0.03, 0); mesh.scale.setScalar(K.spring(f, env.fps, { damping: 12 }));
    r3.render(scene, cam); ctx.drawImage(off, 0, 420);
    K.text(ctx, "3D via three.js", 540, 1560, K.font("Helvetica Neue", 70, 700), "#fff", { align: "center" });
  },
};
