import * as THREE from 'three';

export function initThreeHero(canvas) {
  if (!canvas) return { pause() {}, resume() {} };

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);
  camera.position.z = 9;

  const group = new THREE.Group();
  scene.add(group);

  // Wireframe geometric nodes
  const geometries = [
    new THREE.IcosahedronGeometry(1.6, 1),
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.TorusKnotGeometry(0.7, 0.2, 64, 10)
  ];

  const wireMat1 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.25 });
  const wireMat2 = new THREE.MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.22 });

  const meshes = [
    { mesh: new THREE.Mesh(geometries[0], wireMat1), pos: [-3.4, 0.8, -1], speed: [0.002, 0.003] },
    { mesh: new THREE.Mesh(geometries[1], wireMat2), pos: [3.6, -0.7, -0.5], speed: [0.004, 0.002] },
    { mesh: new THREE.Mesh(geometries[2], wireMat1), pos: [0.6, 1.8, -3.5], speed: [0.002, 0.004] }
  ];

  for (const item of meshes) {
    item.mesh.position.set(...item.pos);
    group.add(item.mesh);
  }

  // Ambient star/node field
  const count = 180;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 20;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 10;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pMat = new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.055, transparent: true, opacity: 0.65 });
  const points = new THREE.Points(pGeo, pMat);
  group.add(points);

  let mouseX = 0;
  let mouseY = 0;
  window.addEventListener('pointermove', (e) => {
    mouseX = (e.clientX / window.innerWidth - 0.5) * 0.7;
    mouseY = (e.clientY / window.innerHeight - 0.5) * 0.4;
  }, { passive: true });

  const resize = () => {
    const parent = canvas.parentElement;
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || 420;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  let paused = false;
  let rafId = null;

  const animate = () => {
    if (paused) return;
    rafId = requestAnimationFrame(animate);

    for (const item of meshes) {
      item.mesh.rotation.x += item.speed[0];
      item.mesh.rotation.y += item.speed[1];
    }
    points.rotation.y += 0.0007;

    group.rotation.y += (mouseX - group.rotation.y) * 0.04;
    group.rotation.x += (mouseY - group.rotation.x) * 0.04;

    renderer.render(scene, camera);
  };
  animate();

  return {
    pause() {
      paused = true;
      if (rafId) cancelAnimationFrame(rafId);
    },
    resume() {
      if (!paused) return;
      paused = false;
      animate();
    }
  };
}
