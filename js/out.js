import * as THREE from "three";
import { GLTFLoader } from "./GLTFLoader.js";

/* CAMERA SCENE*/
const cnv = document.querySelector("#app");
const renderer = new THREE.WebGLRenderer({ canvas: cnv, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070a);
scene.fog = new THREE.Fog(0x05070a, 8, 80);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
camera.position.set(0, 3.2, 8);
camera.lookAt(0, 2, -10);

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
dispatchEvent(new Event("resize"));

// SON AMBIANCE GENERAL
const ambient = new Audio("./assets/sounds/ambient.mp3");
ambient.loop = true;
ambient.volume = 0.25; 
//SON DU SANG
const bloodSound = new Audio("./assets/sounds/blood.mp3");
bloodSound.volume = 0.8;
// SON DES PAS DU ZOMBIE
const zombieSteps = new Audio("./assets/sounds/steps.mp3");
zombieSteps.volume = 0.5;

let ambientStarted = false;
let zombieStepTimer = 0;

async function startAmbient() {
  const hud = document.getElementById("hud");
  if (hud) hud.remove();

  if (ambientStarted) return;
  ambientStarted = true;
  try {
    await ambient.play();
    console.log("Ambient sound started");
  } catch (e) {
    console.log("Audio blocked", e);
    ambientStarted = false;
  }
}

//interaction utilisateur
window.addEventListener("pointerdown", startAmbient, { once: true });
window.addEventListener("keydown", startAmbient, { once: true });

/* LUMIERE */
scene.add(new THREE.HemisphereLight(0xaad4ff, 0x0a1118, 0.25));

const moon = new THREE.DirectionalLight(0xcfe6ff, 0.65);
moon.position.set(-8, 12, 4);
scene.add(moon);

const mkMist = (x, z) => {
  const s = new THREE.SpotLight(0x7aa5ff, 0.15, 30, Math.PI / 6, 0.6, 1.8);
  s.position.set(x, 1.6, z);
  s.target.position.set(x, 0, z - 10);
  scene.add(s, s.target);
};
mkMist(-3.2, 4);
mkMist(3.2, 2);

/*  World + Helpers */
const world = new THREE.Group();
scene.add(world);

const SPEED = 4.2;
const ROAD_W = 6;
const ROAD_L = 18;
const NSEG = 3;

const rotX = (o) => ((o.rotation.x = -Math.PI / 2), o);
const lerp = (a, b, t) => a + (b - a) * t;

//pseudo-rand 
const rnd = (seed) => {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
};

// collision sphère-sphère
const hitSphere = (p1, r1, p2, r2) => {
  const dx = p2.x - p1.x, dy = p2.y - p1.y, dz = p2.z - p1.z;
  return dx * dx + dy * dy + dz * dz <= (r1 + r2) * (r1 + r2);
};

/*ROAD */
const roadG = new THREE.PlaneGeometry(ROAD_W, ROAD_L);
const dashG = new THREE.PlaneGeometry(0.18, 1.2);
const curbG = new THREE.BoxGeometry(0.5, 0.2, ROAD_L);

const roadM = new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.95 });
const laneM = new THREE.MeshStandardMaterial({
  color: 0xd8cf9e,
  roughness: 0.9,
  emissive: 0x222211,
  emissiveIntensity: 0.04
});
const curbM = new THREE.MeshStandardMaterial({ color: 0x242d38, roughness: 0.98 });

const segs = [];
function makeRoadSeg(z) {
  const g = new THREE.Group();

  g.add(rotX(new THREE.Mesh(roadG, roadM)));

  for (let i = 0; i < 9; i++) {
    const d = rotX(new THREE.Mesh(dashG, laneM));
    d.position.set(0, 0.001, -ROAD_L / 2 + (i + 0.5) * (ROAD_L / 9));
    g.add(d);
  }

  const curb = new THREE.Mesh(curbG, curbM);
  curb.position.set(-ROAD_W / 2 - 0.25, 0.1, 0);
  g.add(curb);

  const curb2 = curb.clone();
  curb2.position.x *= -1;
  g.add(curb2);

  g.position.z = z;
  world.add(g);
  segs.push(g);
  return g;
}

for (let i = 0; i < NSEG; i++) makeRoadSeg(-i * ROAD_L);

/* GLTF Load */
const loader = new GLTFLoader();

/* ARBRES */
const TREE_URL = "./assets/models/tree.glb"; // adapte
let treeProto = null;

function plantTreesOn(seg, segId) {
  if (!treeProto) return;

  const sides = [-1, +1];
  const count = 6;

  for (const side of sides) {
    for (let i = 0; i < count; i++) {
      const t = treeProto.clone(true);

      const u = (i + 0.5) / count;
      const z = -ROAD_L / 2 + u * ROAD_L;
      const j = (rnd(segId * 97 + i * 13 + (side > 0 ? 1 : 2)) - 0.5) * 0.7;

      t.position.set(
        side * (ROAD_W / 2 + 1.6 + rnd(segId * 11 + i) * 1.2),
        0,
        z + j
      );
      t.rotation.y = rnd(segId * 33 + i * 7) * Math.PI * 2;

      const s = 0.7 + rnd(segId * 19 + i * 5) * 0.5;
      t.scale.setScalar(s);

      seg.add(t);
    }
  }
}

loader.loadAsync(TREE_URL).then((gltf) => {
  treeProto = gltf.scene;
  treeProto.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  segs.forEach((s, k) => plantTreesOn(s, k));
});

/* LONSTRE */
const MONSTER_URL = "./assets/models/monster.glb"; // adapte
let monster = null, mixer = null;

let creep = { state: "wait", timer: 7 + Math.random() * 6, x: 0, z: -10, dir: 1, pause: false };

loader.loadAsync(MONSTER_URL).then((gltf) => {
  monster = gltf.scene;
  monster.position.set(0, 0, -10);
  scene.add(monster);

  if (gltf.animations?.length) {
    mixer = new THREE.AnimationMixer(monster);
    mixer.clipAction(gltf.animations[0]).play();
  }
  monster.visible = false;
});

/* SANG */
const BLOOD_URL = "./assets/models/blood.glb"; // adapte
let bloodProto = null;
let demoOver = false;

loader.loadAsync(BLOOD_URL).then((gltf) => {
  bloodProto = gltf.scene;
});

function spawnBloodAt(x, z) {
  if (!bloodProto) return;
  const b = bloodProto.clone(true);
  b.position.set(x, 0.01, z);
  b.rotation.y = Math.random() * Math.PI * 2;
  b.scale.setScalar(1.0);
  scene.add(b);
}

/* VOITURE*/
const CAR_URL = "./assets/models/car.glb"; // adapte
let carProto = null;

const cars = [];
const MAX_CARS = 2;

const CAR_SPEED = SPEED * 1.8;
const carLaneX = [-ROAD_W * 0.22, ROAD_W * 0.22];

const bnd = { zombieR: 1.1, carR: 1.2 };

// anti cars collées 
const CAR_SAFE_Z = 30;
const canSpawnCarAt = (z, lane) =>
  cars.every(c => !c.obj || c.lane !== lane || Math.abs(c.obj.position.z - z) > CAR_SAFE_Z);

// 1ère voiture après qlq secondes, et rythme moyen
let carSpawnTimer = 5.0;

loader.loadAsync(CAR_URL).then((gltf) => {
  carProto = gltf.scene;
});

// conteneur + correction modèle 
function makeCar() {
  const root = new THREE.Group();
  const model = carProto.clone(true);
  root.add(model);
  return root;
}

/* boucle principale*/
let last = 0;

renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, (t - last) / 1000 || 0);
  last = t;

  if (demoOver) {
    renderer.render(scene, camera);
    return;
  }

  // route scroll + recycle
  for (const s of segs) {
    s.position.z += SPEED * dt;
    if (s.position.z > ROAD_L) s.position.z -= NSEG * ROAD_L;
  }

  // moderation de gauche et droite du monstre
  if (monster) {
    creep.timer -= dt;

    const xL = -(ROAD_W * 0.65);
    const xR = +(ROAD_W * 0.65);

    if (creep.state === "wait") {
      monster.visible = false;

      if (creep.timer <= 0) {
        creep.dir *= -1;
        creep.pause = false;

        const startX = creep.dir === 1 ? xL : xR;
        creep.x = startX;
        creep.z = -10 + (Math.random() - 0.5) * 0.8;

        monster.position.set(creep.x, 0, creep.z);
        monster.rotation.y = creep.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        monster.visible = true;

        creep.state = "cross";
        creep.timer = 4.0 + Math.random() * 1.5;
      }
    }
    else if (creep.state === "cross") {
      zombieStepTimer += dt;
      if (zombieStepTimer > 0.6) { // le rythme des pas
        zombieStepTimer = 0;
        try {
          zombieSteps.currentTime = 0;
          zombieSteps.play();
        } catch (e) {}
      }

      const duration = 4.0;
      const prog = 1 - Math.max(0, creep.timer) / duration;

      // petit arrêt au milieu 
      if (!creep.pause && prog > 0.48 && prog < 0.52) {
        creep.pause = true;
        creep.timer += 1.2;
      }

      const startX = creep.dir === 1 ? xL : xR;
      const endX = creep.dir === 1 ? xR : xL;

      const targetX = lerp(startX, endX, Math.min(1, Math.max(0, prog)));
      creep.x += (targetX - creep.x) * 0.04;
      monster.position.x = creep.x;

      const time = t * 0.001;
      monster.position.y = 0.02 + Math.sin(time * 2.2) * 0.02;
      monster.position.z = creep.z + Math.sin(time * 0.6) * 0.12;

      if (creep.timer <= 0) {
        creep.state = "exit";
        creep.timer = 0.8;
      }
    }
    else if (creep.state === "exit") {
      const endX = creep.dir === 1 ? xR : xL;
      creep.x += (endX + creep.dir * 1.5 - creep.x) * 0.06;
      monster.position.x = creep.x;

      if (creep.timer <= 0) {
        monster.visible = false;
        creep.state = "wait";
        creep.timer = 7 + Math.random() * 6; // zombie moins present
      }
    }
  }
  if (creep.state !== "cross") zombieStepTimer = 0;


  // cars spawn 
  if (carProto && cars.length < MAX_CARS) {
    carSpawnTimer -= dt;

    if (carSpawnTimer <= 0) {
      const lane = Math.random() < 0.5 ? 0 : 1;
      const spawnZ = -90 - Math.random() * 70;

      if (canSpawnCarAt(spawnZ, lane)) {
        const obj = makeCar();
        obj.position.set(carLaneX[lane], 0, spawnZ);


        obj.lookAt(obj.position.x, obj.position.y, obj.position.z + 1);

        scene.add(obj);

        cars.push({ obj, lane, speed: CAR_SPEED, stopped: false, cooldown: 0.0 });

        carSpawnTimer = 9 + Math.random() * 6;
      } else {
        carSpawnTimer = 1.0 + Math.random() * 1.0;
      }
    }
  }

  //VOITURE UPDATE + respawn + collision zombie
  for (const c of cars) {
    if (!c.obj) continue;

    //passe devant la caméra -> disparaît, revient plus tard
    if (c.obj.position.z > 12) {
      c.obj.visible = false;
      c.cooldown = 6 + Math.random() * 6;

      c.obj.position.z = -220 - Math.random() * 120;
      c.obj.position.x = carLaneX[c.lane];
      c.obj.lookAt(c.obj.position.x, c.obj.position.y, c.obj.position.z + 1);

      c.stopped = false;
    }

    // attente avant réapparition
    if (c.cooldown > 0) {
      c.cooldown -= dt;
      if (c.cooldown <= 0) c.obj.visible = true;
      continue;
    }

    // déplacement vers nous
    if (!c.stopped) c.obj.position.z += c.speed * dt;

    // collision voiture + zombie => flaque + fin démo
    if (monster && monster.visible) {
      if (hitSphere(c.obj.position, bnd.carR, monster.position, bnd.zombieR)) {
        zombieSteps.pause();
        zombieSteps.currentTime = 0;

        try {
          bloodSound.currentTime = 0;
          bloodSound.play();
        } catch (e) {}

        spawnBloodAt(monster.position.x, monster.position.z);
        monster.visible = false;
        demoOver = true;
      }
    }
  }

  if (mixer) mixer.update(dt);

  renderer.render(scene, camera);
});