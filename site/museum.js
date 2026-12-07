import { title, dialogueLines } from "./museum-config.js";
import { rooms } from "./rooms/index.js";
import { drawMuseumMap } from "./museum-map.js";
import { createWeatherRadar } from "./weather-radar.js";
import { createNewsletterReader } from "./newsletter-reader.js";
import { bindMovementPad, findWalkingRoute } from "./museum-navigation.js";

const byId = (id) => document.getElementById(id);
const view = byId("view");
const welcome = byId("welcome");
const directory = byId("directory");
const artwork = byId("artwork");
const showNewsletter = createNewsletterReader(byId("newsletter-reader"), () => engine?.isSoundEnabled());
const roomSelect = byId("rooms");
const artImage = byId("art-image");
const prompt = byId("prompt");
const touch = matchMedia("(pointer: coarse)").matches;
const viewed = new Set();
const keys = new Set();
let currentRoom = -1;
let currentLocation = "Front Plaza";

let engine;
let returnToDirectory = false;

byId("title").textContent = title;
welcome.addEventListener("cancel", (event) => event.preventDefault());
const mapRooms = [];
for (const floor of [0, 1]) {
  const section = document.createElement("optgroup");
  section.label = floor ? "Second Floor" : "Ground floor · Grand Lobby";
  const plan = document.createElement("section");
  plan.className = "floor-plan";
  const heading = document.createElement("h3");
  heading.textContent = section.label;
  const grid = document.createElement("div");
  grid.className = "floor-grid";
  const stairs = document.createElement("span");
  stairs.className = "floor-stairs";
  stairs.textContent = floor ? "Grand Staircase ↓" : "Grand Staircase ↑";
  grid.append(stairs);
  for (const [index, room] of rooms.entries()) {
    if (room.placement.floor !== floor) continue;
    section.append(new Option(room.name, index));
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = room.name;
    button.style.gridColumn = room.placement.side < 0 ? "1" : "3";
    button.style.gridRow = room.placement.z < 0 ? "1" : "2";
    button.addEventListener("click", () => {
      roomSelect.value = index;
      renderDirectory();
    });
    mapRooms[index] = button;
    grid.append(button);
  }
  plan.append(heading);
  if (!floor) {
    const garden = document.createElement("p");
    garden.textContent = "Rear Garden";
    plan.append(garden);
  }
  plan.append(grid);
  if (!floor) {
    const entrance = document.createElement("p");
    entrance.textContent = "Front Plaza · Entrance";
    plan.append(entrance);
  }
  byId("floor-plans").append(plan);
  roomSelect.append(section);
}
roomSelect.addEventListener("change", renderDirectory);

function updateProgress() {
  byId("progress").textContent = currentLocation + " · " + viewed.size + " / " +
    rooms.reduce((sum, room) => sum + room.items.length, 0) + " viewed";
  byId("walk-location").textContent = currentLocation;
}

function renderDirectory() {
  byId("directory-location").textContent = "You are here · " + currentLocation;
  for (const [index, button] of mapRooms.entries()) {
    button.setAttribute("aria-pressed", String(index === Number(roomSelect.value)));
    if (index === currentRoom) button.setAttribute("aria-current", "location");
    else button.removeAttribute("aria-current");
  }
  const list = byId("exhibits");
  list.replaceChildren();
  const { id, items } = rooms[Number(roomSelect.value)];
  if (id === "newsletter") {
    const library = document.createElement("button");
    library.className = "newsletter-library-link";
    library.textContent = "Choose a newsletter book";
    library.addEventListener("click", () => openNewsletter());
    list.append(library);
  }
  if (!items.length) {
    const status = document.createElement("p");
    status.textContent = "This gallery has no exhibits yet.";
    list.append(status);
  }
  for (const item of items) {
    const button = document.createElement("button");
    button.textContent = (viewed.has(item.url) ? "✓  " : "") + item.title;
    button.addEventListener("click", () => openArtwork(item));
    list.append(button);
  }
}

function releaseMovement() {
  keys.clear();
  engine?.stopControls();
  if (document.pointerLockElement) document.exitPointerLock();
}

function openDirectory() {
  releaseMovement();
  if (currentRoom >= 0) roomSelect.value = currentRoom;
  renderDirectory();
  if (welcome.open) welcome.close();
  directory.showModal();
}

function openNewsletter(issueId) {
  releaseMovement();
  const fromDirectory = directory.open;
  if (fromDirectory) directory.close();
  showNewsletter(issueId, () => {
    if (fromDirectory) {
      renderDirectory();
      directory.showModal();
    }
  });
}

function openArtwork(item) {
  if (item.newsletterId) {
    viewed.add(item.url);
    updateProgress();
    openNewsletter(item.newsletterId);
    return;
  }
  releaseMovement();
  viewed.add(item.url);
  updateProgress();
  returnToDirectory = directory.open;
  if (returnToDirectory) directory.close();
  byId("art-title").textContent = item.title;
  byId("art-origin").textContent = item.folder;
  byId("art-error").textContent = "";
  artImage.alt = item.title;
  artImage.hidden = false;
  artImage.src = item.url;
  byId("original").href = item.pdfUrl ?? item.url;
  byId("original").textContent = item.pdfUrl ? "Open original PDF ↗" : "Open full-resolution PNG ↗";
  artwork.showModal();
}

artImage.addEventListener("error", () => {
  if (!artwork.open) return;
  artImage.hidden = true;
  byId("art-error").textContent = "This PNG could not be loaded.";
});
artwork.addEventListener("close", () => {
  if (returnToDirectory) {
    renderDirectory();
    directory.showModal();
  }
});
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}
const museumMap = byId("museum-map");
const mapFloorButtons = museumMap.querySelectorAll("[data-map-floor]");
let mapFloor = 0;

function showMapFloor(floor) {
  mapFloor = floor;
  const visitor = engine.position();
  for (const button of mapFloorButtons) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.mapFloor) === floor));
  }
  const galleries = rooms.filter(room => room.placement.floor === floor).map(room => room.name);
  const landmarks = floor ? "Second Floor, grand staircase, and garden stairs." :
    "Front Plaza, Grand Lobby, grand staircase, reflecting pool, and the Weather Station.";
  byId("map-galleries").textContent = `${galleries.join(", ")}. ${landmarks}`;
  byId("map-location").textContent = `You are here: ${currentLocation} · ${visitor.floor ? "Second floor" : "Ground floor"}`;
  const buttons = engine.drawMap(byId("map-canvas"), floor, visitor).map(destination => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-destination";
    button.setAttribute("aria-label", `Teleport to ${destination.name}`);
    button.title = destination.name;
    for (const property of ["left", "top", "width", "height"]) {
      button.style[property] = `${destination[property]}px`;
    }
    button.addEventListener("click", () => {
      releaseMovement();
      engine.teleport(destination.id);
      museumMap.close();
    });
    return button;
  });
  byId("map-destinations").replaceChildren(...buttons);
}

byId("map-button").addEventListener("click", () => {
  if (!engine) return;
  releaseMovement();
  museumMap.showModal();
  showMapFloor(engine.position().floor);
});
for (const button of mapFloorButtons) {
  button.addEventListener("click", () => showMapFloor(Number(button.dataset.mapFloor)));
}
window.addEventListener("resize", () => {
  if (museumMap.open) showMapFloor(mapFloor);
});

byId("directory-button").addEventListener("click", openDirectory);
byId("lobby-button").addEventListener("click", () => {
  releaseMovement();
  engine?.loadRoom(-1);
});
byId("browse").addEventListener("click", openDirectory);
byId("enter").addEventListener("click", () => {
  welcome.close();
  engine?.startSound();
});
byId("visit").addEventListener("click", () => {
  if (!engine) return;
  engine.guideTo(Number(roomSelect.value));
  directory.close();
});
updateProgress();
byId("enter").disabled = true;
byId("visit").disabled = true;
byId("welcome-help").textContent = "Preparing the exhibition…";
if (welcome.open) welcome.close();
welcome.showModal();
byId("startup").hidden = true;
byId("directory-button").disabled = false;

try {
  const THREE = await import("./vendor/three.module.min.js");
  engine = createGallery(THREE);
  byId("lobby-button").hidden = false;
  byId("map-button").hidden = false;
  byId("sound-toggle").hidden = false;
  const timeSelect = byId("time-of-day");
  timeSelect.value = "night";
  timeSelect.hidden = false;
  timeSelect.addEventListener("change", () => {
    releaseMovement();
    engine.setTimeOfDay(timeSelect.value);
  });
  byId("sound-toggle").addEventListener("click", () => engine.toggleSound());
  byId("enter").disabled = false;
  byId("visit").disabled = false;
  byId("visitor-controls").hidden = false;
  byId("touch-actions").hidden = !touch;
  byId("guide").textContent = touch
    ? "Drag to look · Hold Sprint while moving · Tap a sign or exhibit"
    : "WASD to walk · Shift to sprint · E to interact · Esc to release mouse";
  byId("welcome-help").hidden = true;
} catch (error) {
  console.error(error);
  byId("welcome-help").textContent =
    "The 3D view could not start. Check that your browser supports WebGL and has graphics acceleration enabled. You can still browse every exhibit.";
  byId("browse").hidden = false;
  byId("enter").hidden = true;
  byId("guide").textContent = "Use Exhibits to browse the collection.";
}

function createGallery(THREE) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.2 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = !touch;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  view.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd0be9d);
  scene.fog = new THREE.FogExp2(0xd8c9af, 0.0085);
  const ambient = new THREE.HemisphereLight(0xffefce, 0xa49780, 1.69);
  scene.add(ambient);
  const fill = new THREE.DirectionalLight(0xffe6c5, 1.15);
  fill.position.set(-34, 35, 19);
  fill.castShadow = !touch;
  fill.shadow.mapSize.set(1024, 1024);
  Object.assign(fill.shadow.camera, { left: -51, right: 51, top: 44, bottom: -44, near: 1, far: 114 });
  fill.shadow.normalBias = .046;
  fill.shadow.bias = -.00016;
  scene.add(fill);
  const camera = new THREE.PerspectiveCamera(68, 1, 0.08, 205);
  camera.rotation.order = "YXZ";
  const ray = new THREE.Raycaster();
  ray.far = 7;
  const center = new THREE.Vector2();
  const pointer = new THREE.Vector2();
  const textures = new THREE.TextureLoader();
  const exhibitTextures = new Map();
  const clock = new THREE.Clock();
  const width = 12.25;
  const height = 5.35;
  const cream = 0xf2e8d5, brass = 0xb89856, walnut = 0x44372c;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const hallX = 17, hallZ = 15, upperY = 6.24, atriumX = 10.24, atriumSouth = 8.30;
  const stairHalf = 2.90, stairBottom = 3.18, stairTop = -10.15;
  const columnRows = [-12.30, -.25, 12.3];
  const lobbyVisitors = [];
  const wings = rooms.map((room, index) => ({
    ...room.placement, index, fixtures: [], targets: [], visitors: [], textureQueue: [],
    depth: Math.max(11.8, 5.9 + Math.ceil(Math.max(0, room.items.length - 1) / 2) * 3.12),
  }));
  let surface = "plaza";
  let standFromBench;
  let depth, roomGroup, targets, aimed, visitors, accent, textureQueue;
  let litWing;
  let pitch = 0, yaw = 0;

  function resize() {
    const { innerWidth, innerHeight } = window;
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  function addMesh(geometry, color, parent = roomGroup, lit = false) {
    const material = lit
      ? new THREE.MeshStandardMaterial({ color, roughness: .72 })
      : new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  }

  function box(w, h, d, x, y, z, color, parent, lit = true) {
    const mesh = addMesh(new THREE.BoxGeometry(w, h, d), color, parent, lit);
    mesh.position.set(x, y, z);
    return mesh;
  }

  function label(text, w, h, parent, size = 32) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = Math.max(64, Math.round(768 * h / w));
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#212722";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.strokeStyle = "#b89856";
    pen.lineWidth = 2;
    pen.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    pen.fillStyle = "#f5e7c8";
    pen.font = size + "px Georgia";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 42);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sign = addMesh(new THREE.PlaneGeometry(w, h), 0xffffff, parent);
    sign.material.map = texture;
    return sign;
  }

  function newsletterPlaque(item, mount, width, top) {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 340;
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#272923";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.strokeStyle = "#bd9c60";
    pen.lineWidth = 5;
    pen.strokeRect(10, 10, 1060, 320);
    pen.textBaseline = "top";

    function paragraph(text, top, font, color, lineHeight) {
      pen.font = font;
      pen.fillStyle = color;
      let line = "";
      for (const word of text.split(/\s+/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (line && pen.measureText(candidate).width > 1000) {
          pen.fillText(line, 39, top);
          top += lineHeight;
          line = word;
        } else {
          line = candidate;
        }
      }
      pen.fillText(line, 39, top, 1000);
      return top + lineHeight;
    }

    const titleEnd = paragraph(item.title, 27, "bold 43px Georgia", "#f7e7c8", 47);
    const creditEnd = paragraph(`Created by ${item.author}`, titleEnd + 8,
      "bold 32px system-ui", "#efcd91", 40);
    paragraph(item.caption, creditEnd + 13, "32px system-ui", "#f1ece1", 42);

    const card = addMesh(new THREE.PlaneGeometry(width, width * 340 / 1080), 0xffffff, mount);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    card.material.map = texture;
    card.material.toneMapped = false;
    card.position.set(0, top - width * 340 / 2160, .11);
    card.userData.interaction = { title: `Read ${item.title}`, activate: () => openArtwork(item) };
    targets.push(card);
  }

  function frameExhibit(item, mount, maxW, maxH, trim, plaqueOffset = .23, detail) {
    const w = detail?.w ?? Math.min(maxW, maxH * item.aspect);
    const h = detail?.h ?? Math.min(maxH, maxW / item.aspect);
    const frame = box(w + .18, h + .18, .10, 0, 0, 0, trim, mount);
    frame.userData.interaction = { title: item.title, activate: () => openArtwork(item) };
    targets.push(frame);
    box(w + .085, h + .085, .017, 0, 0, .053, 0xe1d4b7, mount);
    const sheet = addMesh(new THREE.PlaneGeometry(w, h), 0xc7bba6, mount);
    sheet.position.z = .065;
    if (detail?.crop) {
      const [u,v,spanU,spanV] = detail.crop;
      const uv = sheet.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,u+uv.getX(i)*spanU,v+uv.getY(i)*spanV);
    }
    if (item.newsletterId && plaqueOffset > 0) {
      newsletterPlaque(item, mount, Math.min(maxW + .15, 3.40), -h / 2 - .14);
    } else if (plaqueOffset > 0) {
      const plaque = label(item.title.slice(0,75),Math.min(2.45,maxW),.235,mount,43);
      plaque.position.set(0,-h/2-plaqueOffset,.10);
    }
    queueExhibitTexture(sheet,item.url);
  }

  function queueExhibitTexture(mesh, url) {
    mesh.material.toneMapped = false;
    textureQueue.push(() => getExhibitTexture(url).then(texture => {
      mesh.material.map = texture;
      mesh.material.color.set(0xffffff);
      mesh.material.needsUpdate = true;
    }).catch(() => {
      mesh.material.color.set(0x897562);
    }));
  }

  function getExhibitTexture(url) {
    if (exhibitTextures.has(url)) return exhibitTextures.get(url);
    const pending = textures.loadAsync(url).then(texture => {
      const image = texture.image;
      const maxSize = Math.min(1024, renderer.capabilities.maxTextureSize);
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
      if (scale < 1) {
        const thumbnail = document.createElement("canvas");
        thumbnail.width = Math.max(1, Math.round(image.width * scale));
        thumbnail.height = Math.max(1, Math.round(image.height * scale));
        thumbnail.getContext("2d").drawImage(image, 0, 0, thumbnail.width, thumbnail.height);
        texture.image = thumbnail;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
      return texture;
    });
    exhibitTextures.set(url,pending);
    return pending;
  }

  function cylinder(top, base, h, color, parent) {
    return addMesh(new THREE.CylinderGeometry(top, base, h, 12), color, parent, true);
  }

  function planter(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    roomGroup.add(group);
    cylinder(.31, .22, .51, walnut, group).position.y = .255;
    cylinder(.32, .32, .037, brass, group).position.y = .51;
    cylinder(.028, .044, .76, 0x55412d, group).position.y = .86;
    for (let i = 0; i < 8; i++) {
      const angle = i * 2.4;
      const leaf = addMesh(new THREE.SphereGeometry(1, 7, 5), i % 2 ? 0x48603d : 0x344e34, group, true);
      leaf.position.set(Math.sin(angle) * (.18 + .04 * (i % 3)), .86 + i * .075, Math.cos(angle) * .22);
      leaf.scale.set(.12, .3, .075);
      leaf.rotation.set(.5, angle, .65);
    }
  }

  function addVisitor(index, customRoute, paletteIndex) {
    const group = new THREE.Group();
    roomGroup.add(group);
    const coats = [0x31435a, 0x895546, 0x57533b, 0x755871];
    const skin = [0xb57c5c, 0x895b41, 0xcc9878, 0x69432e][index];
    const coat = coats[(index + paletteIndex) % coats.length];
    const pants = index % 2 ? 0x292f39 : 0x473c32;
    const scale = [1, .94, 1.03, .9][index];
    group.scale.setScalar(scale);
    const body = cylinder(.203, .154, .42, coat, group);
    body.position.y = 1.13;
    body.scale.z = .69;
    cylinder(.055, .064, .13, skin, group).position.y = 1.385;
    const head = addMesh(new THREE.SphereGeometry(.121, 12, 9), skin, group, true);
    head.position.y = 1.51;
    head.scale.set(.88, 1.18, .94);
    const hair = addMesh(new THREE.SphereGeometry(.123, 12, 8, 0, Math.PI * 2, 0, Math.PI * .51), 0x282222, group, true);
    hair.position.y = 1.556;
    hair.scale.set(.94, .83, 1);
    const hips = cylinder(.145, .143, .13, pants, group);
    hips.position.y = .885;
    hips.scale.z = .68;
    const legs = [], arms = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(.088 * side, .87, 0);
      group.add(leg);
      cylinder(.062, .041, .72, pants, leg).position.y = -.37;
      box(.103, .081, .194, 0, -.795, .045, 0x211d1c, leg);
      legs.push(leg);

      const arm = new THREE.Group();
      arm.position.set(.195 * side, 1.296, 0);
      arm.rotation.z = side * .14;
      group.add(arm);
      cylinder(.051, .034, .37, coat, arm).position.y = -.175;
      const hand = addMesh(new THREE.SphereGeometry(.039, 8, 6), skin, arm, true);
      hand.position.y = -.379;
      arms.push(arm);
    }

    // Each visitor follows a loop in their own lane, with stops facing the exhibits.
    const side = index % 2 ? 1 : -1;
    const lane = side * (index < 2 ? 1.64 : 2.52);
    const alcove = side * (index < 2 ? 2.06 : 3.26);
    const far = -depth + 2.25;
    const route = customRoute ?? [
      { x: lane, z: -1.8, pause: .5 },
      { x: lane, z: far, pause: .4 },
      { x: alcove, z: far + 1.2, pause: 2.8, face: side * Math.PI / 2 },
      { x: alcove, z: -3.75, pause: 3.3, face: side * Math.PI / 2 },
    ];
    const from = index;
    const next = (from + 1) % route.length;
    const initialProgress = index === 0 ? .37 : 0;
    group.position.set(
      THREE.MathUtils.lerp(route[from].x, route[next].x, initialProgress), -.033,
      THREE.MathUtils.lerp(route[from].z, route[next].z, initialProgress)
    );
    group.rotation.y = Math.atan2(route[next].x - route[from].x, route[next].z - route[from].z);
    const visitor = { group, legs, arms, route, next, pause: index * .65, phase: index, speed: .85 + .08 * index };
    visitors.push(visitor);
    return visitor;
  }

  function animateVisitors(dt, crowd, wander = false) {
    for (const visitor of crowd) {
      const { group, legs, arms, route, speed } = visitor;
      const point = route[visitor.next];
      const dx = point.x - group.position.x, dz = point.z - group.position.z;
      const walking = visitor.pause <= 0;
      const angle = walking ? Math.atan2(dx, dz) : visitor.face ?? group.rotation.y;
      const turn = angle - group.rotation.y;
      group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
      if (walking) {
        const distance = Math.hypot(dx, dz);
        const step = speed * (visitor.pace ?? 1) * dt;
        if (distance <= step) {
          group.position.x = point.x;
          group.position.z = point.z;
          visitor.pause = point.pause ?? 0;
          visitor.face = point.face;
          const reached = visitor.next;
          if (wander) {
            // Reverse along an existing segment so a new direction stays within the route.
            const direction = visitor.direction ?? 1;
            visitor.direction = Math.random() < .25 ? -direction : direction;
            visitor.pause *= .40 + Math.random() * .75;
            visitor.pace = .85 + Math.random() * .35;
            visitor.next = (reached + visitor.direction + route.length) % route.length;
          } else {
            visitor.next = (reached + 1) % route.length;
          }
          visitor.onWaypoint?.(reached);
        } else {
          group.position.x += dx * step / distance;
          group.position.z += dz * step / distance;
        }
        visitor.phase += step * 10;
      } else {
        visitor.pause -= dt;
      }
      const swing = walking ? Math.sin(visitor.phase) * .30 * (visitor.gait ?? 1) : 0;
      group.position.y = (visitor.elevation?.(group.position.x, group.position.z) ?? 0)
        -.03 + (walking && !reduceMotion.matches ? Math.abs(Math.sin(visitor.phase)) * .021 : 0);
      for (let i = 0; i < 2; i++) {
        legs[i].rotation.x = THREE.MathUtils.lerp(legs[i].rotation.x, i ? swing : -swing, dt * 15);
        arms[i].rotation.x = -legs[i].rotation.x * .63;
      }
    }
  }

  function furnishRoom(room, look) {
    box(width + .25, .16, depth + .35, 0, -.09, -depth / 2, 0xada18f);
    box(width + .25, .16, depth + .35, 0, height + .04, -depth / 2, 0xe7d9c0);
    for (const side of [-1, 1]) {
      box(.22, height, depth, side * width / 2, height/2, -depth / 2, look.wall);
      box(.115, .91, depth, side * (width / 2 - .105), .455, -depth / 2, accent);
      box(.12, .045, depth, side * (width / 2 - .11), .93, -depth / 2, brass);
      box(.16, .13, depth, side * (width / 2 - .12), .065, -depth / 2, walnut);
      box(.26, .24, depth, side * (width / 2 - .15), height - .13, -depth / 2, walnut);
      box(.065, .038, depth, side * (width / 2 - .31), height - .245, -depth / 2, brass);
      box(.065, .007, depth - .48, side * 4.33, -.005, -depth / 2, 0x6e5740);
      planter(side * (width / 2 - 1.1), -1.17);
      planter(side * (width / 2 - 1.1), -depth + 1.02);
    }
    paving(roomGroup, "marble", width - .45, depth - .12, 0, -.002, -depth / 2, 2.18);
    for (const side of [-1, 1]) {
      const wallBase = box(.014, .33, depth - 1.18, side * (width / 2 - .17), .72, -depth / 2, shell);
      dress(wallBase, "weave", 1, Math.max(2, Math.round(depth / 3)));
    }
    for (let z = -2.5; z > -depth + .8; z -= 4.15) {
      box(6.7, .17, 2.05, 0, height - .08, z, walnut);
      box(6.55, .185, 1.89, 0, height - .08, z, brass);
      box(6.38, .18, 1.72, 0, height - .096, z, look.beam, roomGroup, false);
      for (const side of [-1, 1]) {
        box(.12, height - .31, .20, side * (width / 2 - .13), (height - .31) / 2, z + 1.15, cream);
        box(.17, .08, .24, side * (width / 2 - .15), 3.99, z + 1.15, brass);
      }
    }
    if (!room.items.length) {
      const sign = label("Exhibition in preparation", 3.0, .42, roomGroup, 43);
      sign.position.set(-width / 2 + .135, 2.08, -depth / 2);
      sign.rotation.y = Math.PI / 2;
    }
  }

  function wingPoint(wing, x, y, z) {
    return new THREE.Vector3(wing.side * (hallX - z), wing.floor * upperY + y, wing.z + wing.side * x);
  }

  function wingAt(floor, x, z) {
    return wings.find((wing) => wing.floor === floor && x * wing.side > hallX - .35 &&
      Math.abs(z - wing.z) <= (x * wing.side < hallX + .34 ? 1.34 : width / 2 - .34) &&
      x * wing.side < hallX + wing.depth - .32);
  }

  const lobbyFixtures = [];
  let galleryFixtures;
  let galleryLighting;

  function markFixture(list, x, z, w, d) {
    list.push({ x, z, halfW: w / 2 + .23, halfD: d / 2 + .23 });
  }

  function touchesFixture(list, x, z) {
    return list.some(f => Math.abs(x - f.x) < f.halfW && Math.abs(z - f.z) < f.halfD);
  }

  function floorMat(w, d, x, z, color) {
    const rug = addMesh(new THREE.PlaneGeometry(w, d), color, roomGroup, true);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(x, .012, z);
    dress(rug, "weave", Math.round(w), Math.round(d));
    for (const side of [-1, 1]) {
      box(.045, .008, d, x + side * (w / 2 - .09), .018, z, color);
    }
  }

  function galleryBench(x, z, span, rotation = 0) {
    const seat = new THREE.Group();
    seat.position.set(x, .014, z);
    seat.rotation.y = rotation;
    roomGroup.add(seat);
    dress(box(span, .105, .68, 0, .49, 0, carvedWood, seat), "timber", 3, 1);
    dress(box(span - .15, .048, .52, 0, .557, 0, shell, seat), "weave", 3, 1);
    for (const side of [-1, 1]) {
      box(.15, .46, .56, side * (span / 2 - .15), .24, 0, walnut, seat);
    }
    const along = Math.abs(rotation) > .5;
    markFixture(galleryFixtures, x, z, along ? .68 : span, along ? span : .68);
  }

  function pictureWash(mount, w, h, color) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const pen = c.getContext("2d");
    const paint = pen.createRadialGradient(64, 39, 2, 64, 55, 65);
    paint.addColorStop(0, "#fff9");
    paint.addColorStop(.48, "#fff5");
    paint.addColorStop(1, "#fff0");
    pen.fillStyle = paint;
    pen.fillRect(0, 0, 128, 128);
    const panel = addMesh(new THREE.PlaneGeometry(w, h), color, mount);
    panel.material.map = new THREE.CanvasTexture(c);
    panel.material.transparent = true;
    panel.material.depthWrite = false;
    panel.material.opacity = .48;
    panel.position.set(0, .14, -.105);
  }

  function displayTable(x, z, w, d, tableTop, style) {
    const table = new THREE.Group();
    table.position.set(x, 0, z);
    roomGroup.add(table);
    dress(box(w, .106, d, 0, tableTop - .053, 0, carvedWood, table), "timber", Math.round(w), 1);
    const slab = style === "cabinet";
    if (slab) {
      dress(box(w - .20, tableTop - .19, d - .14, 0, (tableTop - .055) / 2, 0, carvedWood, table), "timber", Math.round(w), 1);
      for (const y of [.26, .47, .68]) {
        const faces = box(w - .27, .155, .065, 0, y, d / 2 - .048, carvedWood, table);
        dress(faces, "timber", Math.round(w), 1);
        for (const side of [-1, 1]) box(.15, .038, .066, side * w * .23, y, d / 2, brass, table);
      }
    } else {
      for (const side of [-1, 1]) {
        box(.135, tableTop - .1, d - .20, side * (w / 2 - .18), (tableTop - .1) / 2, 0, walnut, table);
      }
      box(w - .36, .064, d - .23, 0, .24, 0, walnut, table);
    }
    markFixture(galleryFixtures, x, z, w, d);
    return table;
  }

  function horizontalExhibit(item, x, z, y, w, d, angle, url = item.url) {
    const stand = new THREE.Group();
    stand.position.set(x, y, z);
    stand.rotation.x = angle;
    roomGroup.add(stand);
    const aspect = url === item.spreadUrl ? 1380 / 900 : item.aspect;
    const imageW = Math.min(w, d * aspect);
    const imageD = Math.min(d, w / aspect);
    const panel = box(imageW + .16, .076, imageD + .13, 0, -.035, 0, walnut, stand);
    panel.userData.interaction = {title:item.title, activate:() => openArtwork(item)};
    targets.push(panel);
    const art = addMesh(new THREE.PlaneGeometry(imageW, imageD), 0xf1e5cf, stand);
    art.rotation.x = -Math.PI / 2;
    art.position.y = .008;
    queueExhibitTexture(art, url);
  }

  function brassReadingLamp(x, z, y) {
    cylinder(.145, .168, .04, brass).position.set(x, y + .022, z);
    cylinder(.018, .023, .39, brass).position.set(x, y + .21, z);
    const shade = cylinder(.11, .232, .186, 0xa88245);
    shade.position.set(x, y + .438, z);
    cylinder(.179, .174, .021, 0xffe2a2, roomGroup).position.set(x, y + .352, z);
    glow(roomGroup, 0xffd375, x, y + .340, z, .65, .26);
  }

  function woodBookshelf(x, z) {
    const shelf = new THREE.Group();
    shelf.position.set(x, 0, z);
    shelf.rotation.y = -Math.PI / 2;
    roomGroup.add(shelf);
    dress(box(2.78, .06, .62, 0, 1.08, 0, carvedWood, shelf), "timber", 3, 1);
    dress(box(2.74, .88, .065, 0, .56, -.275, carvedWood, shelf), "timber", 3, 1);
    for (const y of [.13, .55]) box(2.73,.056,.56,0,y,0,carvedWood,shelf);
    for (const x of [-1.34, 1.34]) box(.086,1.03,.59,x,.56,0,walnut,shelf);
    for (let i=0;i<12;i++) {
      const h=.22+(i%4)*.025;
      const book=box(.068+(i%3)*.014,h,.29,-1.17+i*.15,.16+h/2,.11,
        [0x86564d,0x7a8061,0x55475e,0xb1906d,0xbca381][i%5],shelf);
      book.rotation.z=i%4===0 ? -.065 : 0;
    }
    markFixture(galleryFixtures, x, z, .65, 2.78);
  }

  function posterBoard(item, x, z) {
    const easel = new THREE.Group();
    easel.position.set(x, 0, z);
    easel.rotation.y = x > 0 ? -.23 : .23;
    roomGroup.add(easel);
    box(1.78,.087,.91,0,.055,.10,walnut,easel);
    const mount = new THREE.Group();
    mount.position.set(0,1.59,-.06);
    mount.rotation.x = -.15;
    easel.add(mount);
    dress(box(1.72,2.04,.082,0,-.02,-.115,carvedWood,mount),"timber",2,2);
    frameExhibit(item,mount,1.50,1.59,0xc39b71,.21);
    for(const side of [-1,1]) box(.09,1.82,.13,side*.71,.94,-.19,walnut,easel).rotation.x=.12;
    markFixture(galleryFixtures,x,z,1.99,1.14);
  }

  function placeReadingBooks(issues, centerX, centerZ, y) {
    const bookWidth = .45, bookDepth = .63;
    for (const [index, issue] of issues.entries()) {
      const column = index % 6;
      const row = Math.floor(index / 6);
      const x = centerX + (column - 2.5) * .52;
      const z = centerZ + (row - .5) * .70;
      const bind = 0x2b4035;
      box(bookWidth + .03, .028, bookDepth + .035, x, y + .016, z, bind);
      box(bookWidth - .012, .081, bookDepth - .018, x, y + .067, z, 0xe0ccaa);
      box(bookWidth + .03, .024, bookDepth + .035, x, y + .12, z, bind);
      box(.025, .115, bookDepth + .025, x - bookWidth / 2, y + .065, z, bind);
      const cover = addMesh(new THREE.PlaneGeometry(bookWidth, bookDepth), 0xe0ccaa);
      cover.position.set(x, y + .134, z);
      cover.rotation.x = -Math.PI / 2;
      if (issue.aspect > 1) {
        const uv = cover.geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, .5 + uv.getX(i) / 2);
      }
      queueExhibitTexture(cover, new URL(`./artworks/03%20Newsletter/issues/${issue.id}/01.webp`, import.meta.url).href);
      cover.userData.interaction = { title: `Pick up ${issue.title}`, activate: () => openNewsletter(issue.id) };
      targets.push(cover);
    }
  }

  function makeGalleryFurniture(wing, room, look) {
    // Helpers keep fixtures, interactions, and texture loading in the shared engine.
    room.furnish({
      room, look, hero: room.items[0], depth, width, walnut,
      floorMat, galleryBench, displayTable, box, woodBookshelf,
      brassReadingLamp, horizontalExhibit, placeReadingBooks,
      markFixture: (...args) => markFixture(galleryFixtures, ...args),
    });
  }

  function displayMount(x, y, z, rotation) {
    const mount = new THREE.Group();
    mount.position.set(x, y, z);
    mount.rotation.y = rotation;
    roomGroup.add(mount);
    return mount;
  }

  function wallExhibit(item, side, z, layout, index, look) {
    const photo = layout === "photo";
    const salon = layout === "salon";
    const plots = layout === "plots";
    const w = photo ? 2.84 : salon ? [2.65, 2.02, 2.41][index % 3] : plots ? 2.62 : 2.55;
    const h = photo ? 2.11 : salon ? [1.96, 1.61, 2.12][index % 3] : plots ? 1.90 : 1.86;
    const y = salon ? [2.20, 2.10, 2.28][index % 3] : 2.18;
    const mount = displayMount(side * (width / 2 - (photo ? .43 : .30)), y, z, -side * Math.PI / 2);
    const bayW = photo ? 3.20 : plots ? 2.88 : 2.95;
    const bayH = photo ? 2.92 : 2.82;
    box(bayW, bayH, .073, 0, .083, -.171, look.panel, mount);
    if (photo) {
      for (const edge of [-1, 1]) {
        box(.11, bayH, .31, edge * (bayW / 2 - .055), .083, -.030, 0x415c70, mount);
      }
      box(bayW, .13, .34, 0, bayH / 2 + .06, -.025, 0x415c70, mount);
      box(.064, .061, .42, 0, bayH / 2, .10, look.trim, mount);
      const spot = cylinder(.062, .089, .18, 0xe1ecf6, mount);
      spot.position.set(0, bayH / 2 - .035, .286);
      spot.rotation.x = -.53;
      const lens = addMesh(new THREE.CircleGeometry(.075, 12), 0xf6faff, mount);
      lens.rotation.x = Math.PI / 2 - .53;
      lens.position.set(0, bayH / 2 - .118, .326);
      pictureWash(mount, bayW - .09, bayH - .15, look.beam);
    } else {
      box(plots ? .78 : .47, .055, .13, 0, 1.28, .018, look.beam, mount, false);
      if (!plots) pictureWash(mount, bayW - .13, bayH - .16, look.beam);
    }
    frameExhibit(item, mount, w, h, look.trim);
  }

  function editorialDetails(hero, z, look) {
    const group = displayMount(0, 1.29, z + .305, 0);
    const names = ["Upper detail", "Center detail", "Lower detail"];
    for (let i = 0; i < names.length; i++) {
      const detail = new THREE.Group();
      detail.position.x = (i - 1) * 1.47;
      group.add(detail);
      frameExhibit(hero, detail, 1.26, .49, look.trim, .0, {
        w: 1.26, h: .49, label: names[i], crop: [.09, .16 + (2-i) * .25, .82, .166],
      });
    }
  }

  function displayGallery(wing, room, look) {
    const items = room.items;
    const hero = items[0];
    const z = -depth;
    const back = displayMount(0, 2.44, z + .28, 0);
    box(width, height, .22, 0, height / 2, z, look.wall);
    box(6.96, 4.31, .08, 0, 2.24, z + .16, look.panel);
    for (const side of [-1, 1]) {
      box(.084, 4.18, .057, side * 3.41, 2.24, z + .212, look.trim);
      box(.72, 3.70, .055, side * 4.17, 2.10, z + .152, look.panel);
    }
    const name = label(room.name, 4.54, .402, roomGroup, 54);
    name.position.set(0, 4.42, z + .25);
    makeGalleryFurniture(wing, room, look);
    if (!hero) return;

    const poster = wing.layout === "poster";
    if (wing.layout === "spotlight") back.position.y = 2.82;
    frameExhibit(hero, back, poster ? 6.20 : 5.56, poster ? 2.89 : 2.50, look.trim);
    box(poster ? 2.60 : 1.77, .055, .13, 0, 1.56, .012, look.beam, back, false);
    pictureWash(back, 6.2, 3.86, look.beam);
    if (wing.layout === "spotlight") editorialDetails(hero, z, look);

    const boardCount = wing.layout === "poster" ? Math.min(3, items.length - 1) : 0;
    for (let i = 0; i < boardCount; i++) {
      posterBoard(items[i+1], i % 2 ? -2.10 : 2.10, -5.65 - 3.62 * i);
    }
    const sideItems = items.slice(1 + boardCount);
    const groupedPlots = wing.layout === "plots";
    const pairSpan = Math.ceil(sideItems.length / 2);
    sideItems.forEach((item, i) => {
      const lane = groupedPlots ? i % pairSpan : Math.floor(i / 2);
      const side = (groupedPlots ? i >= pairSpan : i % 2) ? 1 : -1;
      wallExhibit(item, side, -3.78 - lane * look.spacing, wing.layout, i, look);
    });
  }

  function buildWing(wing) {
    const { index, floor, side, z, layout } = wing;
    const room = rooms[index];
    const look = room.look;
    roomGroup = new THREE.Group();
    roomGroup.name = room.name;
    roomGroup.position.set(side * hallX, floor * upperY, z);
    roomGroup.rotation.y = -side * Math.PI / 2;
    scene.add(roomGroup);
    wing.group = roomGroup;
    depth = wing.depth;
    accent = look.panel;
    galleryFixtures = wing.fixtures;
    visitors = wing.visitors;
    targets = wing.targets;
    textureQueue = wing.textureQueue;
    furnishRoom(room, look);
    const returnSign = label(floor ? "Second Floor" : "Grand Lobby", 2.61, .33, roomGroup, 43);
    returnSign.position.set(0, 3.78, -.23);
    returnSign.rotation.y = Math.PI;
    displayGallery(wing, room, look);
    const lane = layout === "poster" ? 3.7 : 2.75;
    for (let i=0; i<(room.items.length>7 ? 3 : 2); i++) {
      const side = i%2 ? 1 : -1;
      const outer = lane + .34 + (i>1 ? .27 : 0);
      addVisitor(i, [
        { x: side*lane, z:-2.3, pause:.5 },
        { x: side*lane, z:-depth+2.55, pause:.5 },
        { x: side*outer, z:-depth+3.45, pause:2.1, face:side*Math.PI/2 },
        { x: side*outer, z:-4.75, pause:3.4, face:side*Math.PI/2 },
      ],index);
    }
  }

  function syncGalleryLighting(wing) {
    if (litWing === wing) return;
    litWing = wing;
    if (!galleryLighting) {
      galleryLighting = [new THREE.PointLight(0xffffff,0,12,2),new THREE.PointLight(0xffffff,0,12,2)];
      scene.add(...galleryLighting);
    }
    const balanced = wing && (wing.layout === "plots" || wing.layout === "maps");
    galleryLighting.forEach((light,i) => {
      light.intensity = wing ? (balanced ? 24 : 16) : 0;
      if (wing) {
        light.color.set(rooms[wing.index].look.beam);
        light.position.copy(wingPoint(wing,0,4.13,-wing.depth * (.34+i*.38)));
      }
    });
  }

  function activateWing(wing) {
    if (!wing) return;
    while (wing.textureQueue.length) wing.textureQueue.shift()();
  }

  function randomStream(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  const materialThemes = {
    limestone: { base: "#d0c4ad", light: "#efe1c7", dark: "#8a7963", type: "block" },
    plaza: { base: "#a3957f", light: "#dfc9a4", dark: "#625849", type: "block" },
    marble: { base: "#cfbca2", light: "#f0dec2", dark: "#8c796d", type: "marble" },
    timber: { base: "#785138", light: "#ad8256", dark: "#372319", type: "grain" },
    roof: { base: "#7e4434", light: "#b78058", dark: "#49291f", type: "roof" },
    weave: { base: "#b68d5b", light: "#e4c696", dark: "#7e5632", type: "weave" },
    grass: { base: "#51664a", light: "#819466", dark: "#304b3a", type: "grass" },
  };
  const surfaces = new Map();
  const surfaceVariants = new Map();

  function texturePair(name) {
    if (surfaces.has(name)) return surfaces.get(name);
    const { base, light, dark, type } = materialThemes[name];
    const pixels = 256;
    function draw(relief) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = pixels;
      const pen = canvas.getContext("2d");
      const rng = randomStream(8241);
      const mid = relief ? "#777" : base;
      const high = relief ? "#aaa" : light;
      const low = relief ? "#444" : dark;
      pen.fillStyle = mid;
      pen.fillRect(0, 0, pixels, pixels);
      if (type === "block" || type === "roof") {
        const row = type === "roof" ? 32 : 64;
        for (let y = 0; y < pixels; y += row) {
          const offset = y % (row * 2) ? 64 : 0;
          for (let x = -offset; x < pixels; x += 128) {
            const gradient = pen.createLinearGradient(x, y, x + 28, y + row);
            gradient.addColorStop(0, high);
            gradient.addColorStop(.23, mid);
            gradient.addColorStop(.67, mid);
            gradient.addColorStop(1, low);
            pen.fillStyle = gradient;
            pen.globalAlpha = .35 + rng() * .27;
            pen.fillRect(x + 1, y + 1, 126, row - 2);
            pen.globalAlpha = .56;
            pen.strokeStyle = low;
            pen.strokeRect(x + .5, y + .5, 127, row - 1);
          }
        }
      }
      if (type === "marble" || type === "grain") {
        for (let i = 0; i < 49; i++) {
          const y = rng() * 335 - 70;
          pen.globalAlpha = .04 + rng() * .36;
          pen.strokeStyle = i % 3 ? low : high;
          pen.lineWidth = i % 11 === 0 ? 2.2 : .5 + rng() * .8;
          pen.beginPath();
          pen.moveTo(-6, y);
          pen.bezierCurveTo(66, y - 32, 121, y + 62, 177, y + 5);
          pen.quadraticCurveTo(218, y - 24, 263, y + 9);
          pen.stroke();
        }
        if (type === "marble") {
          pen.globalAlpha = .35;
          pen.strokeStyle = low;
          pen.strokeRect(.5, .5, 255, 255);
        }
      }
      if (type === "weave") {
        for (let y = -16; y < pixels + 16; y += 9) {
          for (let x = -16; x < pixels + 16; x += 18) {
            const stagger = Math.floor(y / 9) % 2 ? 9 : 0;
            pen.globalAlpha = .67;
            pen.strokeStyle = low;
            pen.lineWidth = 3.4;
            pen.strokeRect(x + stagger, y, 17, 8);
            pen.globalAlpha = .56;
            pen.strokeStyle = high;
            pen.lineWidth = 1;
            pen.strokeRect(x + stagger + 1.5, y + 1.5, 14, 5);
          }
        }
      }
      pen.lineWidth = 1;
      for (let i = 0; i < 2900; i++) {
        pen.fillStyle = rng() > .46 ? low : high;
        pen.globalAlpha = .02 + rng() * (type === "grass" ? .38 : .16);
        pen.fillRect(rng() * pixels, rng() * pixels, .7 + rng() * 2.9, .6 + rng() * 1.9);
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      if (!relief) texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    }
    const pair = [draw(false), draw(true)];
    surfaces.set(name, pair);
    return pair;
  }

  function dress(mesh, name, rx, ry) {
    const key = [name, rx, ry].join("/");
    if (!surfaceVariants.has(key)) {
      const [color, bump] = texturePair(name).map((image) => image.clone());
      for (const image of [color, bump]) {
        image.repeat.set(rx, ry);
        image.needsUpdate = true;
      }
      surfaceVariants.set(key, new THREE.MeshStandardMaterial({
        map: color, bumpMap: bump, bumpScale: name === "grass" ? .09 : .065,
        roughness: name === "marble" ? .49 : .83, userData: { finish: name },
      }));
    }
    mesh.material = surfaceVariants.get(key);
    return mesh;
  }

  function paving(parent, name, w, d, x, y, z, tile) {
    const mesh = addMesh(new THREE.PlaneGeometry(w, d), 0xffffff, parent, true);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.userData.terrainPaving = true;
    return dress(mesh, name, Math.max(1, Math.round(w / tile)), Math.max(1, Math.round(d / tile)));
  }

  function haloTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const pen = canvas.getContext("2d");
    const gradient = pen.createRadialGradient(32, 32, 1, 32, 32, 31);
    gradient.addColorStop(0, "#fff");
    gradient.addColorStop(.27, "#ffffff95");
    gradient.addColorStop(1, "#ffffff00");
    pen.fillStyle = gradient;
    pen.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }

  const glowTexture = haloTexture();

  function glow(parent, color, x, y, z, size, opacity) {
    const material = new THREE.SpriteMaterial({
      map: glowTexture, color, opacity, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.set(size, size, 1);
    parent.add(sprite);
    return sprite;
  }

  function createSky() {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(155, 36, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, transparent: true,
        uniforms: { nightOpacity: { value: 1 } },
        vertexShader: `
          varying vec3 direction;
          void main() {
            direction = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
          }`,
        fragmentShader: `
          varying vec3 direction;
          uniform float nightOpacity;
          void main() {
            float h = pow(max(0., direction.y), .64);
            vec3 nightSky = mix(vec3(.15,.20,.29),vec3(.015,.036,.084),h);
            gl_FragColor = vec4(nightSky,nightOpacity);
          }`,
      })
    );
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    return sky;
  }

  function createStars(parent) {
    const rng = randomStream(9513);
    const positions = [];
    for (let i = 0; i < 165; i++) {
      const angle = rng() * 2 * Math.PI, y = .15 + rng() * .83;
      const horizontal = Math.sqrt(1 - y * y);
      positions.push(140 * horizontal * Math.cos(angle), 140 * y, 140 * horizontal * Math.sin(angle));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const stars = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: 0xfff2d8, size: 1.55, sizeAttenuation: false, transparent: true, opacity: .75, fog: false,
    }));
    parent.add(stars);
  }

  const siteObjects = [];
  const gardenVisitors = [];
  const parkBlocks = [];
  const roamingAnimals = [];
  const warmObjects = new THREE.Group();
  const skyNight = new THREE.Group();
  const lanterns = [];
  const lamps = [];
  const siteLights = [];
  const poolRings = [];
  let water, fountainOn = true, worldTime = 0, parolTime = 0;
  const outdoorStone = 0xcdc0a8, carvedWood = 0x67462e, shell = 0xe5ccb0;

  function takePlace(name, text, action, actionLabel) {
    releaseMovement();
    byId("place-title").textContent = name;
    byId("place-body").textContent = text;
    const button = byId("place-action");
    button.hidden = !action;
    button.onclick = action ? () => action(button) : null;
    if (action) button.textContent = actionLabel ?? (fountainOn ? "Pause fountain" : "Start fountain");
    byId("place-card").showModal();
  }

  function marker(parent, x, z, angle, name, text, action, actionLabel) {
    const stand = new THREE.Group();
    stand.position.set(x, 0, z);
    stand.rotation.y = angle;
    parent.add(stand);
    box(.62, .10, .54, 0, .04, 0, darkStone, stand);
    box(.12, 1.13, .12, 0, .58, 0, brass, stand);
    box(1.13, .56, .10, 0, 1.24, 0, carvedWood, stand);
    const sign = label(name, 1.08, .48, stand, 48);
    sign.position.set(0, 1.24, .056);
    const target = new THREE.Mesh(new THREE.BoxGeometry(1.22, .96, .24), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 1.35;
    target.userData.interaction = { title: name, activate: () => takePlace(name, text, action, actionLabel), landmark: true };
    stand.add(target);
    siteObjects.push(target);
  }

  const darkStone = 0x45534b;
  function lightMarker(parent, x, y, z, radius, intensity, color = 0xffc886) {
    const light = new THREE.PointLight(color, 0, radius, 2);
    light.position.set(x, y, z);
    parent.add(light);
    siteLights.push({ light, intensity });
  }

  function placeBollard(parent, x, z) {
    cylinder(.12, .16, .82, darkStone, parent).position.set(x, .41, z);
    cylinder(.155, .155, .13, darkStone, parent).position.set(x, .85, z);
    const glowBody = cylinder(.104, .104, .22, 0xffdc9b, parent);
    glowBody.position.set(x, .70, z);
    glowBody.material.emissive.set(0xffa74e);
    glowBody.material.emissiveIntensity = 0;
    const halo = glow(warmObjects, 0xffb34d, x, .74, z, 1.4, .28);
    const pool = addMesh(new THREE.PlaneGeometry(3.9, 3.9), 0xffffff, warmObjects);
    pool.material = new THREE.MeshBasicMaterial({
      map: glowTexture, color: 0xffaf5d, transparent: true, opacity: .15, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
    });
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, .033, z);
    lamps.push({ glowBody, halo });
  }

  function placeLamppost(parent, x, z, lightsPaving = false) {
    const post = new THREE.Group();
    post.name = "Outdoor lamppost";
    post.position.set(x, 0, z);
    parent.add(post);
    const iron = 0x26342e, trim = 0x9c784b;
    cylinder(.23, .31, .20, darkStone, post).position.y = .105;
    cylinder(.14, .19, .33, iron, post).position.y = .326;
    cylinder(.073, .10, 2.38, iron, post).position.y = 1.63;
    cylinder(.116, .12, .05, trim, post).position.y = .55;
    cylinder(.13, .13, .055, trim, post).position.y = 2.81;
    cylinder(.19, .13, .16, iron, post).position.y = 2.907;
    cylinder(.222, .175, .070, iron, post).position.y = 3.012;

    const glass = addMesh(new THREE.CylinderGeometry(.214, .163, .364, 6), 0xffd49a, post, true);
    glass.position.y = 3.225;
    glass.material.emissive.set(0xffae59);
    lamps.push({ glowBody: glass });
    for (let edge = 0; edge < 6; edge++) {
      const angle = edge * Math.PI / 3;
      const start = new THREE.Vector3(.164 * Math.sin(angle), 3.038, .164 * Math.cos(angle));
      const end = new THREE.Vector3(.218 * Math.sin(angle), 3.407, .218 * Math.cos(angle));
      const bar = cylinder(.017, .017, start.distanceTo(end), iron, post);
      bar.position.copy(start).lerp(end, .5);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
    }
    cylinder(.239, .246, .072, iron, post).position.y = 3.417;
    cylinder(.103, .255, .177, iron, post).position.y = 3.526;
    addMesh(new THREE.SphereGeometry(.071, 9, 6), trim, post, true).position.y = 3.65;
    glow(post, 0xffb764, 0, 3.26, 0, 2.20, .31);

    const pool = addMesh(new THREE.PlaneGeometry(6.1, 6.1), 0xffffff, parent);
    pool.material = new THREE.MeshBasicMaterial({
      map: glowTexture, color: 0xffad64, transparent: true, opacity: .23, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
    });
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, .044, z);
    pool.userData.terrainPaving = true;
    if (lightsPaving) lightMarker(post, 0, 3.24, 0, 9.8, 21, 0xffc68b);
    parkBlocks.push({ x, z, rx: .35, rz: .35 });
  }

  function shadeScreen(parent, x, y, z, w, h, face, shutter = false) {
    const map = document.createElement("canvas");
    map.width = 256;
    map.height = 192;
    const pen = map.getContext("2d");
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 6; col++) {
        const shade = (row * 13 + col * 7) % 16;
        const gradient = pen.createLinearGradient(col * 42.67, row * 48, col * 42.67 + 28, row * 48 + 32);
        gradient.addColorStop(0, `rgb(${247 - shade}, ${235 - shade}, ${203 - shade})`);
        gradient.addColorStop(.63, "#d9bfa2");
        gradient.addColorStop(1, "#ad8d6f");
        pen.fillStyle = gradient;
        pen.fillRect(col * 42.67, row * 48, 42.67, 48);
      }
    }
    pen.lineWidth = 4.5;
    pen.strokeStyle = "#5e422f";
    for (let col = 0; col <= 6; col++) {
      pen.beginPath(); pen.moveTo(col * 42.67, 0); pen.lineTo(col * 42.67, 192); pen.stroke();
    }
    for (let row = 0; row <= 4; row++) {
      pen.beginPath(); pen.moveTo(0, row * 48); pen.lineTo(256, row * 48); pen.stroke();
    }
    const texture = new THREE.CanvasTexture(map);
    texture.colorSpace = THREE.SRGBColorSpace;
    const frame = box(w + .19, h + .19, .13, x, y, z, carvedWood, parent);
    const panel = addMesh(new THREE.PlaneGeometry(w, h), 0xffffff, parent, true);
    panel.position.set(x, y, z + face * .072);
    panel.rotation.y = face < 0 ? Math.PI : 0;
    panel.material.map = texture;
    panel.material.emissive.set(0xffbc76);
    panel.material.emissiveMap = texture;
    panel.material.emissiveIntensity = 0;
    lamps.push({ glowBody: panel });
    if (shutter) {
      const vent = box(w + .08, .42, .12, x, y - h * .5 - .29, z, carvedWood, parent);
      dress(vent, "weave", 2, 1);
      box(w + .25, .08, .23, x, y - h * .5 - .52, z, outdoorStone, parent);
    }
    return frame;
  }

  function arch(parent, x, z, half, spring, face) {
    const depth = .43;
    const pieces = 13;
    for (const s of [-1, 1]) {
      const pier = box(.55, spring, depth, x + s * (half + .25), spring / 2, z, outdoorStone, parent);
      dress(pier, "limestone", 1, 2);
      box(.84, .24, .64, pier.position.x, .13, z, outdoorStone, parent);
      box(.76, .22, .55, pier.position.x, spring - .06, z, outdoorStone, parent);
    }
    for (let i = 0; i < pieces; i++) {
      const angle = Math.PI * (i + .5) / pieces;
      const radius = half + .23;
      const segment = box(radius * Math.PI / pieces + .022, .50, depth,
        x + radius * Math.cos(angle), spring + radius * Math.sin(angle), z, outdoorStone, parent);
      segment.rotation.z = angle - Math.PI / 2;
      dress(segment, "limestone", 1, 1);
    }
    const key = box(.44, .59, .18, x, spring + half + .26, z + face * .29, 0xae9270, parent);
    key.rotation.z = .02;
  }

  function endElevation(parent, face, top) {
    const z = face * hallZ;
    const entryCenters = face > 0 ? [0] : [-5.7, 5.7];
    const half = face > 0 ? 3.4 : 1.8;
    const spring = face > 0 ? 2.81 : 2.28;
    const cap = face > 0 ? 6.54 : 4.64;
    let edge = -hallX;
    for (const x of entryCenters) {
      const wall = box(x - half - edge, cap, .36, (edge + x - half) / 2, cap / 2, z, outdoorStone, parent);
      dress(wall, "limestone", Math.max(1, Math.round((x - half - edge) / 4)), 2);
      arch(parent, x, z + face * .19, half, spring, face);
      const fillHeight = cap - spring - half;
      if (fillHeight > .05) {
        const header = box(2 * half, fillHeight, .35, x, cap - fillHeight / 2, z, outdoorStone, parent);
        dress(header, "limestone", 2, 1);
      }
      edge = x + half;
    }
    const wall = box(hallX - edge, cap, .36, (edge + hallX) / 2, cap / 2, z, outdoorStone, parent);
    dress(wall, "limestone", 3, 2);
    if (face > 0) {
      box(2 * hallX, top - cap + .18, .34, 0, (top+cap)/2, z, 0xd5c2a7, parent).receiveShadow = true;
    } else {
      const left = 11.05, right = 14.05, lintel = upperY + 3.0;
      box(left+hallX,top-cap+.18,.34,(left-hallX)/2,(top+cap)/2,z,0xd5c2a7,parent).receiveShadow = true;
      box(hallX-right,top-cap+.18,.34,(hallX+right)/2,(top+cap)/2,z,0xd5c2a7,parent).receiveShadow = true;
      box(3.0,upperY-cap,.34,12.55,(upperY+cap)/2,z,0xd5c2a7,parent);
      box(3.0,top-lintel,.34,12.55,(top+lintel)/2,z,0xd5c2a7,parent);
      box(3.18,.22,.48,12.55,lintel,z,brass,parent);
    }
    for (const x of [-14.7, -10.1, -5.6, 5.6, 10.1, 14.7]) {
      if (face > 0 || x < 9.5) shadeScreen(parent, x, 8.43, z + face * .24, 3.45, 2.14, face, true);
      if (Math.abs(x) > 7) shadeScreen(parent, x, 3.33, z + face * .22, 2.38, 1.77, face);
    }
    for (const y of [6.88, 10.53, top + .04]) {
      if(face < 0 && y === 6.88) {
        box(28.27,.24,.63,-2.865,y,z,outdoorStone,parent);
        box(3.03,.24,.63,15.57,y,z,outdoorStone,parent);
      } else {
        const depth = face > 0 ? .32 : .63;
        const trimZ = face > 0 ? z + .155 : z;
        box(2 * hallX + .38, .24, depth, 0, y, trimZ, y === 10.53 ? carvedWood : outdoorStone, parent);
      }
    }
    const exteriorSign = label(face > 0 ? title : "Hardin ng Museo", face > 0 ? 8.75 : 5.35, .75, parent, 55);
    exteriorSign.position.set(0, face > 0 ? 10.28 : 5.58, z + face * .245);
    exteriorSign.rotation.y = face < 0 ? Math.PI : 0;
    if (face < 0) return;

    const walkway = paving(parent, "marble", 14.4, 5.7, 0, .011, hallZ + 2.8, 2.2);
    walkway.receiveShadow = true;
    for (const x of [-6.25, -3.94, 3.94, 6.25]) {
      const footing = box(1.18, .25, 1.18, x, .125, hallZ + 4.25, darkStone, parent);
      footing.castShadow = true;
      box(1.02, .35, .98, x, .42, hallZ + 4.25, outdoorStone, parent);
      cylinder(.34, .43, 5.44, 0xe2d4ba, parent).position.set(x, 3.29, hallZ + 4.25);
      box(1.02, .28, .96, x, 6.03, hallZ + 4.25, outdoorStone, parent);
      parkBlocks.push({ x, z: hallZ + 4.25, rx: .78, rz: .78 });
    }
    // All porch roof pieces terminate inside the exterior wall.
    const portico = box(14.2, .41, 5.05, 0, 6.33, hallZ + 2.525, outdoorStone, parent);
    portico.castShadow = true;
    box(14.6, .16, 5.23, 0, 6.59, hallZ + 2.615, carvedWood, parent);
    const pediment = new THREE.Shape();
    pediment.moveTo(-7.46, 0); pediment.lineTo(7.46, 0); pediment.lineTo(0, 2.55); pediment.closePath();
    const gable = addMesh(new THREE.ExtrudeGeometry(pediment, { depth: .32, bevelEnabled: false }),
      0xd7c6a8, parent, true);
    gable.position.set(0, 6.59, hallZ + 4.75);
    const roofSpan = Math.hypot(7.52, 2.6);
    for (const side of [-1, 1]) {
      const roof = dress(box(roofSpan, .24, 5.325, side * 3.75, 7.96, hallZ + 2.6625, 0x7c5046, parent), "roof", 3, 2);
      roof.rotation.z = -side * Math.atan2(2.6, 7.52);
    }
    const rosette = addMesh(new THREE.TorusGeometry(.55, .059, 9, 24), brass, parent, true);
    rosette.position.set(0, 8.28, hallZ + 5.09);
    const badge = addMesh(new THREE.CircleGeometry(.43, 24), 0x526151, parent, true);
    badge.position.set(0, 8.28, hallZ + 5.08);
    const porticoSign = label(title, 7.18, .68, parent, 65);
    porticoSign.position.set(0, 7.16, hallZ + 5.10);
  }

  function buildRoofline(parent, top) {
    for (const side of [-1, 1]) {
      const roof = dress(box(hallX - atriumX + 1.05, .36, hallZ * 2 + .85,
        side * (hallX + atriumX) / 2, top + .17, 0, 0x805041, parent), "roof", 2, 9);
      roof.rotation.z = -side * .16;
      for (const face of [-1, 1]) {
        const band = box(hallX - atriumX + .76, .28, .43, side * (hallX + atriumX) / 2,
          top + .03, face * (hallZ + .38), carvedWood, parent);
        dress(band, "timber", 3, 1);
      }
    }
  }

  function parolShape(points) {
    const shape = new THREE.Shape();
    for (let i = 0; i < points * 2; i++) {
      const a = Math.PI / 2 + i * Math.PI / points, r = i % 2 ? .44 : 1;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
    }
    shape.closePath();
    return shape;
  }

  function makeParol(parent, x, y, z, size, color, points = 5) {
    const shape = parolShape(points);
    const star = new THREE.Group();
    star.position.set(x, y, z);
    star.scale.setScalar(size);
    parent.add(star);
    const rim = addMesh(new THREE.ExtrudeGeometry(shape, { depth: .08, bevelEnabled: false }), color, star, true);
    rim.material.emissive.set(color);
    rim.material.emissiveIntensity = .75;
    const face = addMesh(new THREE.ShapeGeometry(shape), 0xffe5ad, star);
    face.scale.setScalar(.78);
    face.position.z = .087;
    face.material.side = THREE.DoubleSide;
    const back = addMesh(new THREE.ShapeGeometry(shape), 0xffe5ad, star);
    back.scale.setScalar(.78);
    back.position.z = -.006;
    back.material.side = THREE.DoubleSide;
    const frame = addMesh(new THREE.TorusGeometry(1.02, .033, 5, 28), 0xbd6d40, star, true);
    frame.position.z = .036;
    for (const side of [-1, 1]) {
      box(.07, .63, .05, side * .28, -.96, .04, color, star);
    }
    glow(star, color, 0, .15, .0, 4.6, .44);
    return star;
  }

  function gardenTree(parent, x, z, scale, palm = false) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.scale.setScalar(scale);
    parent.add(group);
    const rng = randomStream(Math.round(900 + x * 47 + z * 23));
    const trunk = cylinder(.13, .29, palm ? 5.1 : 3.6, 0x695942, group);
    trunk.position.y = palm ? 2.54 : 1.8;
    trunk.castShadow = true;
    if (palm) {
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const form = new THREE.Shape();
        form.moveTo(0, 0); form.quadraticCurveTo(1.15, 1.15, 2.55, -.35);
        form.quadraticCurveTo(1.30, .60, 0, 0);
        const frond = addMesh(new THREE.ShapeGeometry(form, 9), i % 2 ? 0x506c48 : 0x334e36, group, true);
        frond.material.side = THREE.DoubleSide;
        frond.position.y = 5.02;
        frond.rotation.set(-.14, a, -.12 - rng() * .13);
        frond.castShadow = i % 2 === 0;
      }
    } else {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = i < 2 ? .32 : 1.45 + .62 * rng();
        const crown = addMesh(new THREE.IcosahedronGeometry(1, 2), [0x425f44, 0x57744d, 0x667c51][i % 3], group, true);
        crown.position.set(Math.cos(a) * r, 3.4 + rng() * 1.9, Math.sin(a) * r);
        crown.scale.set(1.51 + .41 * rng(), 1.09 + .49 * rng(), 1.43 + .45 * rng());
        crown.rotation.set(rng(), rng() * 4, rng());
        crown.castShadow = i % 3 === 0;
      }
    }
    parkBlocks.push({ x, z, rx: .50 * scale, rz: .50 * scale });
  }

  function gardenBed(parent, x, z, long) {
    const rng = randomStream(Math.round(349 + x * 17 + z * 7));
    box(3.18, .13, long, x, .058, z, outdoorStone, parent);
    box(2.91, .14, long - .29, x, .082, z, 0x4c4436, parent);
    parkBlocks.push({ x, z, rx: 1.77, rz: long / 2 + .18 });
    for (let i = 0; i < Math.round(long * 2.4); i++) {
      const plant = addMesh(new THREE.IcosahedronGeometry(1, 1),
        i % 2 ? 0x566943 : 0x435e41, parent, true);
      const px = x + (rng() - .5) * 2.38, pz = z + (rng() - .5) * (long - .55);
      plant.position.set(px, .25, pz);
      plant.scale.set(.38 + .18 * rng(), .36 + .13 * rng(), .48);
      if (i % 2) {
        const flower = addMesh(new THREE.IcosahedronGeometry(.11, 1), i % 5 ? 0xf3e8c7 : 0xe89a86, parent, true);
        flower.position.set(px, .59, pz);
      }
    }
  }

  function gardenBench(parent, x, z, angle, interact = false) {
    const seat = new THREE.Group();
    seat.position.set(x, 0, z);
    seat.rotation.y = angle;
    parent.add(seat);
    dress(box(2.34, .11, .60, 0, .46, 0, carvedWood, seat), "timber", 2, 1);
    dress(box(2.28, .49, .09, 0, .76, -.26, shell, seat), "weave", 2, 1);
    for (const side of [-1, 1]) {
      box(.12, .50, .51, side * .95, .24, 0, darkStone, seat);
      box(.14, .61, .09, side * .96, .73, -.27, darkStone, seat);
    }
    const parallel = Math.abs(Math.cos(angle)) > .5;
    parkBlocks.push({ x, z, rx: parallel ? 1.37 : .56, rz: parallel ? .56 : 1.37 });
    if (interact) {
      const target = new THREE.Mesh(new THREE.BoxGeometry(2.28, .85, .71), new THREE.MeshBasicMaterial({ visible: false }));
      target.position.y = .52;
      target.userData.interaction = { title: "Rest on bench", landmark: true, activate: () => {
        const sitY = groundLevel(x,z);
        const sx = x + Math.sin(angle) * .88, sz = z + Math.cos(angle) * .88;
        camera.position.set(x + Math.sin(angle) * .11, sitY + 1.12, z + Math.cos(angle) * .11);
        standFromBench = new THREE.Vector3(sx, groundLevel(sx,sz) + 1.67, sz);
        yaw = angle + Math.PI;
        pitch = .02;
      } };
      seat.add(target);
      siteObjects.push(target);
    }
  }

  function createPool(parent, x, z) {
    paving(parent, "marble", 13.5, 9.4, x, .017, z, 1.9);
    box(12.6, .20, 8.45, x, .11, z, 0x526456, parent);
    for (const sign of [-1, 1]) {
      dress(box(12.9, .41, .44, x, .20, z + sign * 4.19, outdoorStone, parent), "limestone", 4, 1);
      dress(box(.45, .41, 8.4, x + sign * 6.25, .20, z, outdoorStone, parent), "limestone", 3, 1);
    }
    parkBlocks.push({ x, z, rx: 6.70, rz: 4.60 });
    const material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: `
        varying vec2 pos;
        void main() { pos = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        varying vec2 pos;
        uniform float time;
        void main() {
          vec2 p = pos - .5;
          float r = length(p * vec2(1.5, 1.));
          float wave = sin(42.*r-2.6*time) * .45 + sin(28.*p.x+16.*p.y+1.8*time)*.35;
          float shine = pow(max(0., .53 + .46*sin(43.*p.x + 1.2*time + 2.1*wave)), 11.);
          float edge = smoothstep(.23,.63,r);
          vec3 dark = mix(vec3(.17,.24,.25),vec3(.055,.14,.15),edge);
          gl_FragColor = vec4(dark + shine * vec3(.18,.145,.085) + wave * .035,1.);
        }`,
    });
    water = new THREE.Mesh(new THREE.PlaneGeometry(12.13, 7.99), material);
    water.rotation.x = -Math.PI / 2;
    water.position.set(x, .245, z);
    parent.add(water);

    cylinder(.43, .60, .55, outdoorStone, parent).position.set(x, .48, z);
    cylinder(.59, .37, .16, brass, parent).position.set(x, .80, z);
    const jetGeometry = new THREE.BufferGeometry();
    const rng = randomStream(731);
    const drops = [];
    for (let i = 0; i < 54; i++) {
      drops.push({ angle: rng() * 6.283, radius: .53 + rng() * .77, phase: rng() });
    }
    jetGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(drops.length * 3), 3));
    const jet = new THREE.Points(jetGeometry, new THREE.PointsMaterial({
      color: 0xc8e7dc, size: .083, map: glowTexture, alphaTest: .10, transparent: true, opacity: .79, depthWrite: false,
    }));
    jet.frustumCulled = false;
    jet.position.y = groundLevel(x,z);
    jet.userData.keepElevation = true;
    parent.add(jet);
    poolRings.push({ x, z, jet, drops });
    lightMarker(parent, x + 1.8, .54, z + 2.2, 14, 34, 0xffa958);
  }

  function buildPavilion(parent, x, z) {
    paving(parent, "marble", 7.3, 6.8, x, .018, z, 1.9);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = x + sx * 2.76, pz = z + sz * 2.54;
        box(.55, .35, .55, px, .18, pz, outdoorStone, parent);
        dress(box(.25, 3.95, .25, px, 2.15, pz, carvedWood, parent), "timber", 1, 2);
        parkBlocks.push({ x: px, z: pz, rx: .42, rz: .42 });
      }
      dress(box(.13, 1.02, 5.14, x + sx * 2.78, .89, z, shell, parent), "weave", 2, 3);
      parkBlocks.push({ x: x + sx * 2.78, z, rx: .41, rz: 2.73 });
    }
    const roof = addMesh(new THREE.ConeGeometry(5.4, 2.25, 4), 0xa36b46, parent, true);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x, 4.85, z);
    dress(roof, "roof", 4, 3);
    roof.castShadow = true;
    box(.035, .45, .035, x, 3.9, z, carvedWood, parent);
    const pendant = makeParol(warmObjects, x, 3.05, z, .74, 0xffaa56);
    pendant.rotation.y = .33;
    lightMarker(parent, x, 3.3, z, 16, 45);
  }

  function plazaInlay(parent) {
    const inlay = new THREE.Group();
    inlay.position.set(0, .018, 30.1);
    inlay.rotation.x = -Math.PI / 2;
    parent.add(inlay);
    const stone = addMesh(new THREE.CircleGeometry(3.05, 10), 0xb6a184, inlay, true);
    stone.receiveShadow = true;
    const border = addMesh(new THREE.RingGeometry(2.78, 2.87, 10), 0x63493c, inlay, true);
    border.position.z = .004;
    const star = addMesh(new THREE.ShapeGeometry(parolShape(5)), 0x965a48, inlay, true);
    star.scale.setScalar(2.5);
    star.position.z = .006;
    const center = addMesh(new THREE.ShapeGeometry(parolShape(5)), 0xe2c995, inlay, true);
    center.scale.setScalar(2.15);
    center.position.z = .008;
    const elevation = groundLevel(inlay.position.x, inlay.position.z);
    for (const mesh of inlay.children) {
      const vertices = mesh.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const x = inlay.position.x + vertices.getX(i) * mesh.scale.x;
        const z = inlay.position.z - vertices.getY(i) * mesh.scale.y;
        vertices.setZ(i, (groundLevel(x, z) - elevation) / mesh.scale.z);
      }
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
    }
  }

  function addRoamingAnimal(parent, cat, route) {
    const animal = new THREE.Group();
    const color = cat ? 0xb87c49 : 0x936247;
    const dark = cat ? 0x74482e : 0x583928;
    const body = addMesh(new THREE.SphereGeometry(1, 10, 8), color, animal, true);
    body.position.y = .45;
    body.scale.set(.20, .21, .43);
    const head = addMesh(new THREE.SphereGeometry(.19, 10, 8), color, animal, true);
    head.position.set(0, .61, .38);
    const nose = addMesh(new THREE.SphereGeometry(.06, 8, 6), dark, animal, true);
    nose.position.set(0, .56, .55);
    const tail = new THREE.Group();
    tail.position.set(0, .51, -.35);
    animal.add(tail);
    const tailTip = cylinder(.022, .04, .34, dark, tail);
    tailTip.position.set(0, .075, -.14);
    tailTip.rotation.x = -Math.PI * .34;
    const legs = [];
    for (const side of [-1, 1]) {
      const ear = addMesh(new THREE.ConeGeometry(.088, cat ? .21 : .14, 4), dark, animal, true);
      ear.position.set(side * .122, .75, .38);
      ear.rotation.z = -side * (cat ? .16 : .83);
      for (const end of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(side * .14, .37, end * .25);
        cylinder(.042, .047, .34, dark, leg).position.y = -.17;
        animal.add(leg);
        legs.push({ leg, diagonal: side * end });
      }
    }
    animal.scale.setScalar(cat ? .65 : 1);
    const [x, z] = route[0];
    animal.position.set(x, groundLevel(x, z), z);
    parent.add(animal);
    const sound = new Audio(cat ? "./audio/cat-meow.wav" : "./audio/dog-bark.wav");
    sound.preload = "none";
    roamingAnimals.push({ animal, route, legs, tail, sound, next: 1, direction: 1,
      pause: cat ? .55 : .25, speed: cat ? .9 : 1.2, stride: 0, soundDelay: 3 + Math.random() * 5 });
  }

  function animateAnimals(dt) {
    for (const pet of roamingAnimals) {
      const { animal, route, legs, tail } = pet;
      const [x, z] = route[pet.next];
      const dx = x - animal.position.x, dz = z - animal.position.z;
      const distance = Math.hypot(dx, dz);
      const step = pet.speed * dt;
      const moving = pet.pause <= 0 && distance > step;
      if (pet.pause > 0) {
        pet.pause -= dt;
      } else if (!moving) {
        animal.position.set(x, groundLevel(x, z), z);
        pet.pause = .4 + Math.random() * 2;
        if (Math.random() < .25) pet.direction *= -1;
        pet.next = (pet.next + pet.direction + route.length) % route.length;
      } else {
        animal.position.x += dx * step / distance;
        animal.position.z += dz * step / distance;
        animal.position.y = groundLevel(animal.position.x, animal.position.z);
        const turn = Math.atan2(dx, dz) - animal.rotation.y;
        animal.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
        pet.stride += step * 13;
      }
      for (const { leg, diagonal } of legs) {
        leg.rotation.x = moving ? Math.sin(pet.stride) * diagonal * .46 : 0;
      }
      tail.rotation.y = reduceMotion.matches ? 0 : Math.sin(worldTime * 4 + pet.speed) * .25;
      if (!soundEnabled || modalOpen() || (surface !== "plaza" && surface !== "garden")) continue;
      const proximity = Math.max(0, 1 - camera.position.distanceTo(animal.position) / 12);
      if (!proximity) continue;
      pet.soundDelay -= dt;
      if (pet.soundDelay <= 0 && performance.now() >= captionUntil) {
        pet.soundDelay = 10 + Math.random() * 12;
        pet.sound.volume = .36 * proximity;
        pet.sound.play().catch(() => {});
      }
    }
  }

  function buildPark() {
    const garden = new THREE.Group();
    scene.add(garden);
    const glowStart = warmObjects.children.length;
    paving(garden, "grass", 132, 122, 0, -.082, 0, 6);
    paving(garden, "plaza", 31.1, 27.4, 0, -.027, 30.68, 4.7);
    paving(garden, "marble", 7.2, 29.0, 0, -.013, 31.8, 2.3);
    paving(garden, "plaza", 8.4, 32, 0, -.018, -31.0, 3.7);
    paving(garden, "plaza", 34, 6.15, 0, -.023, -23.1, 3.25);
    paving(garden, "plaza", 35, 6.6, 0, -.023, -41.1, 3.25);
    for (const side of [-1, 1]) {
      paving(garden, "plaza", 4.0, 22.4, side * 12, -.022, -32.2, 3.4);
      paving(garden, "marble", 3.8, 10.9, side * 5.7, -.009, -19.9, 2.1);
      gardenBed(garden, side * 10.7, 29.2, 9.1);
      gardenBed(garden, side * 21.0, -34.2, 11.5);
      gardenBed(garden, side * 19.4, 34.8, 7.8);
      gardenBench(garden, side * 7.72, 26.0, -side * Math.PI / 2, true);
      gardenBench(garden, side * 12.24, -34.4, -side * Math.PI / 2, true);
      gardenBench(garden, side * 15.4, -22.5, Math.PI, true);
      for (const [x, z, size, palm] of [
        [9.8, 20.9, .90, true], [17.3, 24.3, 1.14, false], [19.8, 41.5, 1.1, true],
        [11.8, 44.6, .93, false], [23.2, 28.8, 1.23, false], [23.2, 17.9, 1.04, true],
        [16.8, -19.8, 1.02, false], [23.2, -27.7, 1.28, false], [20.9, -44.1, 1.16, true],
        [13.8, -46.0, 1.09, false], [23.6, -48.7, 1.37, false],
      ]) {
        gardenTree(garden, side * x, z, size, palm);
      }
      for (const z of [23.4, 30.4, 37.6, 44.8]) placeBollard(garden, side * 4.65, z);
      for (const z of [-19.6, -25.2, -36.5, -43.6]) placeBollard(garden, side * 8.3, z);
      for (const z of [23.9, 33.2, 43.45]) placeLamppost(garden, side * 6.08, z, z === 33.2);
      for (const z of [-24.4, -41.6]) placeLamppost(garden, side * 9.28, z);
    }

    plazaInlay(garden);
    for (const side of [-1, 1]) {
      gardenBed(garden, side * 13.85, 36.75, 2.55);
      gardenBench(garden, side * 8.85, 38.75, -side * Math.PI / 2, true);
    }

    paving(garden, "plaza", 10.0, 5.8, 12.7, -.004, 40.2, 2.05);
    for (const z of [37.65, 42.7]) placeBollard(garden, 8.35, z);
    lightMarker(garden, 12.3, 1.55, 40.15, 9, 25);

    // Recess the shaded seats to the west, leaving the pavilion side open.
    for (const z of [-29.8, -37.8]) {
      paving(garden, "plaza", 3.4, 3.5, -14.25, -.017, z, 2);
      gardenBench(garden, -14.75, z, Math.PI / 2, true);
      gardenTree(garden, -17.2, z - .8, .87);
      placeBollard(garden, -13.6, z - 1.35);
    }

    createPool(garden, 0, -32.1);
    buildPavilion(garden, 16.5, -36.8);
    lightMarker(garden, 0, 3.8, hallZ + 4.9, 21, 58);
    lightMarker(garden, -7.4, 3.6, -23.2, 19, 37);

    marker(garden, -2.75, 31.7, 0, "Museum Grounds",
      "Follow the front promenade into the Grand Lobby. The rear garden is reached through either arch beyond the staircase. Hold Shift while moving to sprint.");
    marker(garden, 5.42, 22.45, 0, "Capiz and Stone",
      "The entrance pairs a civic museum portico with capiz-style window panels, woven ventanillas and the deep eaves of bahay na bato architecture.");
    marker(garden, -9.10, -23.65, Math.PI, "Hardin ng Museo",
      "Follow the garden path around the reflecting pool to the Weather Station.");
    marker(garden, 1.45, -26.75, 0, "Reflecting Pool",
      "The fountain sends ripples across the central pool. You can pause and restart the fountain from this panel.", (button) => {
        fountainOn = !fountainOn;
        button.textContent = fountainOn ? "Pause fountain" : "Start fountain";
      });
    marker(garden, 15.4, -32.18, 0, "Parol Pavilion",
      "Star-shaped parol light the woven pavilion and drift over the grounds. The Weather Station is just outside the pavilion.");
    marker(garden, -9.1, 37.85, .3, "Garden Plantings",
      "The beds are inspired by sampaguita and gumamela plantings. Palms and broad tropical tree canopies frame the promenade.");

    visitors = gardenVisitors;
    roomGroup = garden;
    addVisitor(0, [
      { x: -4, z: 37, pause: .7 }, { x: -4, z: 22.4, pause: 2.4 },
      { x: -2.2, z: 21.0, pause: 2.5 }, { x: -2.7, z: 38.4, pause: 1.2 },
    ], 2);
    addVisitor(1, [
      { x: 3.6, z: 35.0, pause: .8 }, { x: 3.6, z: 25, pause: .9 },
      { x: 6.09, z: 23.7, pause: 2.7 }, { x: 6.7, z: 35.2, pause: 1.1 },
    ], 1);
    addVisitor(2, [
      { x: -8.0, z: -24.4, pause: 2.2 }, { x: -8, z: -39.5, pause: 1.4 },
      { x: -3.3, z: -40.0, pause: 2.3 }, { x: -10.0, z: -24.5, pause: 1.1 },
    ], 3);

    terraceCampus(garden);
    buildGardenStair(garden);
    buildFestival(garden);
    settleGarden(garden,glowStart);
    addRoamingAnimal(garden, false, [[-2.2, 40], [-2.2, 35], [-.6, 32], [-.7, 39]]);
    addRoamingAnimal(garden, true, [[-9.6, -29.2], [-9.5, -34], [-10.2, -38], [-10.7, -33]]);
    campusVisitors(garden);
    festivalWalkers(garden);
    buildWeatherStation(garden);

    addFloatingParols();
  }

  function parkPlace(x, z) {
    const outlook = z > -57 && z < -54 && x > -19.5 && x < -10.1;
    const entry = Math.abs(x) < 3.62 && z > 54.35 && z < 56.7;
    const worldEdge = Math.abs(x) < 48 && Math.abs(z) < 54.15 || outlook || entry;
    const friendly = z > 0 ? Math.abs(x) < 3.12 : Math.abs(Math.abs(x) - 5.7) < 1.55;
    const sideWalk = Math.abs(x) > 39.55;
    const outside = sideWalk || Math.abs(z) > hallZ + .45 || (friendly && Math.abs(z) >= hallZ - .31);
    if (!worldEdge || !outside) return;
    const bridge = Math.abs(x) < 1.12 && z > -36.4 && z < -27;
    if (!bridge && parkBlocks.some((b) => Math.abs(x-b.x)<b.rx && Math.abs(z-b.z)<b.rz)) return;
    if (Math.abs(x-gardenStair.x)<gardenStair.half+.23 && z>gardenStair.bottom+.15 && z<gardenStair.top) return;
    const path = sideWalk && Math.abs(z)<23 ? "covered-walk" : z>0 ? "plaza" : "garden";
    return { surface: path, y: groundLevel(x,z) + (bridge ? .39 : 0) };
  }

  const lighting = {
    day: {
      sky: 0xb6d5ed, fog: 0xc8dce9, density: .0055,
      ambient: 0xe3edff, ground: 0xb9a38b, ambientIntensity: 1.55,
      sun: 0xffd5a0, sunIntensity: 1.7, position: [-34, 25, 19],
    },
    noon: {
      sky: 0x8fc9ec, fog: 0xc2dceb, density: .0035,
      ambient: 0xe9f6ff, ground: 0xc3b5a1, ambientIntensity: 1.8,
      sun: 0xfff3dc, sunIntensity: 2.15, position: [-8, 57, 10],
    },
    night: {
      sky: 0x253449, fog: 0x253449, density: .0097,
      ambient: 0x96afd5, ground: 0x8f6951, ambientIntensity: 1.13,
      sun: 0x9cb5e5, sunIntensity: 1.30, position: [18, 29, -20],
    },
  };

  let nightStrength = 1;
  let lightingTransition;
  let lightingInitialized = false;

  function setTimeOfDay(time) {
    const preset = lighting[time];
    const colors = [
      [scene.background, preset.sky], [scene.fog.color, preset.fog],
      [ambient.color, preset.ambient], [ambient.groundColor, preset.ground],
      [fill.color, preset.sun],
    ].map(([color, target]) => ({ color, from: color.clone(), to: new THREE.Color(target) }));
    const fromPosition = fill.position.clone();
    const toPosition = new THREE.Vector3(...preset.position);
    const lerp = THREE.MathUtils.lerp;
    const from = {
      density: scene.fog.density, ambient: ambient.intensity,
      sun: fill.intensity, night: nightStrength,
    };
    const toNight = time === "night" ? 1 : 0;
    const apply = (amount) => {
      for (const { color, from, to } of colors) color.lerpColors(from, to, amount);
      scene.fog.density = lerp(from.density, preset.density, amount);
      ambient.intensity = lerp(from.ambient, preset.ambientIntensity, amount);
      fill.intensity = lerp(from.sun, preset.sunIntensity, amount);
      fill.position.lerpVectors(fromPosition, toPosition, amount);
      nightStrength = lerp(from.night, toNight, amount);
      skyNight.visible = nightStrength > 0;
      for (const { material, userData } of skyNight.children) {
        if (material.uniforms) material.uniforms.nightOpacity.value = nightStrength;
        else material.opacity = userData.nightOpacity * nightStrength;
      }
      for (const { glowBody } of lamps) glowBody.material.emissiveIntensity = lerp(.25, 1.65, nightStrength);
      for (const { light, intensity } of siteLights) light.intensity = intensity * lerp(.2, 1, nightStrength);
      renderer.shadowMap.needsUpdate = true;
    };
    lightingTransition = undefined;
    if (lightingInitialized && !reduceMotion.matches) {
      lightingTransition = { start: performance.now(), apply };
    } else {
      apply(1);
    }
    lightingInitialized = true;
  }

  function animateLighting() {
    if (!lightingTransition) return;
    const { start, apply } = lightingTransition;
    const elapsed = performance.now() - start;
    const amount = reduceMotion.matches ? 1 : THREE.MathUtils.smoothstep(elapsed, 0, 1400);
    apply(amount);
    if (amount === 1) lightingTransition = undefined;
  }

  function animatePark(dt) {
    if (!reduceMotion.matches) worldTime += dt;
    animateAnimals(dt);
    parolTime += dt;
    for (const { group, baseX, baseY, baseZ, phase, rate, heading, reach } of lanterns) {
      const drift = parolTime * rate + phase;
      const along = Math.sin(drift) * reach;
      const across = Math.sin(drift * .67 + heading) * reach * .25;
      group.position.set(
        baseX + along * Math.cos(heading) - across * Math.sin(heading),
        baseY + Math.sin(drift * .75 + phase) * .85,
        baseZ + along * Math.sin(heading) + across * Math.cos(heading)
      );
      if (!reduceMotion.matches) {
        group.rotation.set(.035 * Math.cos(drift), .22 * Math.sin(drift * .8 + heading),
          .045 * Math.sin(drift));
      } else {
        group.rotation.set(0, 0, 0);
      }
    }
    if (water) water.material.uniforms.time.value = worldTime;
    for (const { x, z, jet, drops } of poolRings) {
      jet.visible = fountainOn;
      if (!fountainOn) continue;
      const positions = jet.geometry.attributes.position;
      drops.forEach(({ angle, phase, radius }, i) => {
        const t = (worldTime * .72 + phase) % 1;
        positions.setXYZ(i, x + Math.cos(angle) * t * radius, .82 + 4.5 * t * (1 - t) - .60 * t,
          z + Math.sin(angle) * t * radius);
      });
      positions.needsUpdate = true;
    }
  }

  function buildEnvironment() {
    skyNight.add(createSky());
    createStars(skyNight);
    const moon = addMesh(new THREE.SphereGeometry(3.6, 21, 16), 0xffecd0, skyNight);
    moon.position.set(53, 48, -93);
    moon.material.toneMapped = false;
    glow(skyNight, 0x95b3eb, 53, 48, -93, 28, .5);
    for (const child of skyNight.children) {
      child.userData.nightOpacity = child.material.opacity;
      child.material.transparent = true;
      child.material.depthWrite = false;
    }
    scene.add(skyNight, warmObjects);
    buildPark();
  }

  let atriumRoot;
  const gardenStair = { x: 12.55, half: 1.42, bottom: -30.25, top: -18.36 };

  function groundLevel(x, z) {
    const front = THREE.MathUtils.clamp((z - 20.5) / 23.2, 0, 1);
    if (front > 0) {
      const step = front * 5;
      const terraces = (Math.floor(step) + THREE.MathUtils.smoothstep(step % 1, .57, .86)) / 5;
      const pathBlend = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 3.2, 4.65);
      return -2.25 * THREE.MathUtils.lerp(front, terraces, pathBlend);
    }
    if (z < -16) return -1.72 * THREE.MathUtils.smoothstep(-z, 17, 26);
    return 0;
  }

  function gradePaving(mesh) {
    const { width, height } = mesh.geometry.parameters;
    const positions = mesh.position;
    const old = mesh.geometry;
    mesh.geometry = new THREE.PlaneGeometry(width, height,
      Math.min(150, Math.ceil(width * (height > 11 ? 2.35 : 1.15))),
      Math.min(150, Math.ceil(height * (height > 11 ? 2.35 : 1.15))));
    const vertices = mesh.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      vertices.setZ(i, groundLevel(positions.x + vertices.getX(i), positions.z - vertices.getY(i)));
    }
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    old.dispose();
  }

  function settleGarden(root, glowStart) {
    for (const object of root.children) {
      if (object.userData.terrainPaving) gradePaving(object);
      else if (!object.userData.keepElevation) object.position.y += groundLevel(object.position.x, object.position.z);
    }
    for (const object of warmObjects.children.slice(glowStart)) {
      object.position.y += groundLevel(object.position.x, object.position.z);
    }
  }

  function walkwayStructure(parent, x, centerZ, length, angle = 0) {
    const arcade = new THREE.Group();
    arcade.position.set(x, 0, centerZ);
    arcade.rotation.y = angle;
    parent.add(arcade);
    dress(box(5.0, .26, length, 0, 3.39, 0, carvedWood, arcade), "roof", 3, 7);
    for (const side of [-1, 1]) {
      box(.12, .24, length, side * 2.48, 3.25, 0, brass, arcade);
      for (let z = -length / 2 + .55; z < length / 2; z += 3.65) {
        const support = box(.18, 3.23, .20, side * 2.22, 1.62, z, carvedWood, arcade);
        dress(support, "timber", 1, 2);
        const worldZ = centerZ + Math.cos(angle) * z - Math.sin(angle) * side * 2.22;
        const worldX = x + Math.cos(angle) * side * 2.22 + Math.sin(angle) * z;
        parkBlocks.push({ x: worldX, z: worldZ, rx: .31, rz: .31 });
      }
    }
  }

  function bastionWalls(parent) {
    const group = new THREE.Group();
    group.userData.keepElevation = true;
    parent.add(group);
    const stone = 0xa29176;
    function wall(w, d, x, z) {
      const face = dress(box(w, 5.15, d, x, .84, z, stone, group), "limestone",
        Math.max(1, Math.round(Math.max(w, d) / 3.4)), 2);
      face.castShadow = true;
      face.receiveShadow = true;
      box(w + .24, .33, d + .24, x, 3.43, z, 0x8b795f, group);
      box(w + .35, .40, d + .35, x, -1.09, z, 0xb3a184, group);
    }
    function garita(x, z) {
      cylinder(.54, .62, 1.65, stone, group).position.set(x, 3.88, z);
      cylinder(.69, .61, .17, 0x988365, group).position.set(x, 4.69, z);
      const cap = addMesh(new THREE.ConeGeometry(.69, .89, 12), 0x896347, group, true);
      cap.position.set(x, 5.18, z);
      box(.21, .38, .075, x, 4.03, z + .56, 0x40382d, group);
    }
    const battlements = [];
    for (const side of [-1, 1]) {
      wall(1.58, 108, side * 49.1, 0);
      for (let z = -54; z < 55; z += 2.15) battlements.push([side * 49.1, z]);
      for (const end of [-1, 1]) {
        const bastion = cylinder(3.47, 4.13, 5.2, stone, group);
        bastion.position.set(side * 48.2, .62, end * 54.8);
        dress(bastion, "limestone", 4, 2);
        cylinder(3.62, 3.55, .29, 0xa08765, group).position.set(side * 48.2, 3.38, end * 54.8);
        garita(side * 47.0, end * 53.0);
      }
    }
    wall(45.9, 1.65, -26.92, 55.42);
    wall(45.9, 1.65, 26.92, 55.42);
    wall(27, 1.72, -35.5, -55.1);
    wall(57.2, 1.72, 20.25, -55.1);
    for (let x = -47; x <= 47; x += 2.15) {
      if (Math.abs(x) > 4.1) battlements.push([x, 55.42]);
      if (x < -22.4 || x > -7.9) battlements.push([x, -55.1]);
    }
    const capGeometry = new THREE.BoxGeometry(1.0, .53, 1.20);
    const caps = new THREE.InstancedMesh(capGeometry, new THREE.MeshStandardMaterial({ color: 0xa29882, roughness: .86 }), battlements.length);
    battlements.forEach(([x,z], index) => caps.setMatrixAt(index, new THREE.Matrix4().makeTranslation(x, 3.84, z)));
    group.add(caps);
    const gate = new THREE.Group();
    gate.position.y = -1.18;
    group.add(gate);
    arch(gate, 0, 55.49, 3.94, 1.78, -1);
    arch(gate, -14.8, -55.08, 5.75, 1.45, 1);
    const sign = label("Puerta del Museo", 4.3, .56, gate, 55);
    sign.position.set(0, 2.95, 55.12); sign.rotation.y = Math.PI;
    for (let i = 0; i < 10; i++) {
      const hill = addMesh(new THREE.IcosahedronGeometry(1, 2), i % 2 ? 0x687e69 : 0x597566, group, true);
      hill.scale.set(19 + i % 3 * 7, 5.1 + i % 3 * 2.7, 11.5);
      hill.position.set(-63 + i * 14, -2, -68 - (i % 2) * 9);
    }
    marker(parent, -18.3, -49.0, 0, "Baluarte Overlook",
      "The campus ramparts are inspired by the walls, bastions and garitas of Intramuros. The opening frames a view of the hills beyond the garden.");
  }

  function terraceCampus(parent) {
    paving(parent, "plaza", 4.8, 22, -8.1, -.006, 32.4, 2.8);
    paving(parent, "marble", 14, 6.4, 0, -.005, 47.0, 2.7);
    for (const side of [-1, 1]) {
      const sx = side * 42.25;
      paving(parent, "plaza", 5.65, 65, sx, -.019, 0, 3.5);
      paving(parent, "plaza", 29.2, 5.6, side * 35.25, -.013, 25.1, 3.5);
      paving(parent, "plaza", 33.8, 5.35, side * 35.1, -.013, -24.6, 3.5);
      walkwayStructure(parent, sx, -.2, 24.8);
      for (const z of [-41, -30, 30, 41]) {
        gardenTree(parent, side * 33.5, z, 1.06 + (z < 0 ? .11 : 0), z > 0);
        gardenTree(parent, side * 46.2, z + 4.7, 1.30, false);
      }
      for (const z of [-32,-19, 1, 18, 31]) placeBollard(parent, side * 44.8, z);
      for (const z of [25.5, 29.8, 34.15, 38.45, 42.9]) {
        box(2.45, .26, .28, side * 5.2, .10, z, outdoorStone, parent);
      }
    }
    gardenTree(parent, -6.1, 50.0, 1.67, false);
    gardenTree(parent, 6.8, 50.1, 1.58, false);
    paving(parent, "marble", 13, 11, -34, .006, 28.5, 2.2);
    gardenBench(parent, -29.8, 32.2, .2, true);
    gardenBench(parent, -38.3, 32.2, -.2, true);
    const sculpture = new THREE.Group();
    sculpture.position.set(-34, 0, 28.2);
    parent.add(sculpture);
    box(2.4, .28, 2.4, 0, .14, 0, outdoorStone, sculpture);
    cylinder(.64, .85, .78, carvedWood, sculpture).position.y = .65;
    const figure = addMesh(new THREE.TorusKnotGeometry(.91, .19, 76, 11, 2, 3), 0xb58a54, sculpture, true);
    figure.position.y = 2.00;
    figure.rotation.x = -.56;
    parkBlocks.push({ x: -34, z: 28.2, rx: 1.43, rz: 1.43 });
    marker(parent, -32.3, 31.48, 0, "Sculpture Court",
      "The bronze form traces three paths around an open center. Follow the covered walk to reach the rear garden.");
    paving(parent, "plaza", 4.0, 10.2, -14.8, .012, -49.0, 1.7);
    walkwayStructure(parent, -22.3, -37.9, 9.8);
    for (let i = 0; i < 3; i++) {
      const z = -27.1 + i * .56;
      box(4.0, .10, .42, 0, -.036, z, outdoorStone, parent);
    }
    const bridge = new THREE.Group();
    bridge.position.set(0, 0, -31.7);
    parent.add(bridge);
    box(2.75, .16, 9.05, 0, .32, 0, carvedWood, bridge);
    for (const side of [-1, 1]) {
      for (let z = -3.92; z <= 4.05; z += 1.30) box(.09, 1.0, .09, side * 1.31, .79, z, carvedWood, bridge);
      box(.11, .12, 8.68, side * 1.31, 1.22, 0, brass, bridge);
    }
    bastionWalls(parent);
  }

  function buildGardenStair(parent) {
    const { x, half, top, bottom } = gardenStair;
    const stair = new THREE.Group();
    stair.userData.keepElevation = true;
    parent.add(stair);
    const low = groundLevel(x, bottom);
    const count = 35, run = (top - bottom) / count;
    for (let i = 0; i < count; i++) {
      const y = low + (upperY - low) * (i + 1) / count;
      box(half * 2, .235, run + .012, x, y - .119, bottom + (i + .5) * run, outdoorStone, stair);
      box(half * 2 - .11, .023, .038, x, y + .006, bottom + i * run + .025, brass, stair);
      if (i % 4 === 0) {
        for (const side of [-1, 1]) box(.10, .98, .10, x + side * (half - .05), y + .36,
          bottom + (i + .5) * run, carvedWood, stair);
      }
    }
    for (const side of [-1, 1]) {
      const bar = box(.095, .10, Math.hypot(top - bottom, upperY - low), x + side * (half - .05),
        (upperY + low) / 2 + .87, (top + bottom) / 2, brass, stair);
      bar.rotation.x = -Math.atan2(upperY - low, top - bottom);
    }
    box(10.4, .31, 3.91, 11.1, upperY - .156, -16.48, outdoorStone, stair);
    paving(stair, "marble", 10.1, 3.73, 11.1, upperY, -16.48, 2.0);
    dress(box(10.56, .28, 4.1, 11.1, upperY + 3.12, -16.74, carvedWood, stair), "roof", 3, 2);
    for (const x of [6.05, 9.25, 14.7, 16.2]) {
      box(.19, 3.15, .19, x, upperY + 1.54, -18.16, carvedWood, stair);
    }
    for (const [center,w] of [[8.53,5.24],[15.0,2.63]]) {
      dress(box(w, .69, .13, center, upperY + .47, -18.34, 0xb69966, stair), "weave", 3, 1);
      box(w, .11, .19, center, upperY + .87, -18.34, brass, stair);
    }
  }

  function sideStairPlace(x, z, from, surface) {
    const { x: cx, half, bottom, top } = gardenStair;
    const lane = Math.abs(x - cx) <= half - .21;
    const inside = x > 6.0 && x < 16.0 && z >= top && z <= -hallZ + .31;
    const door = Math.abs(x - cx) < 1.25;
    if (surface === "balcony") {
      if (inside && z < -hallZ + .295) return { surface: "balcony", y: upperY };
      if (z >= -hallZ + .295 && door && z < -hallZ + .67) return { surface: "upper", y: upperY };
      if (!(lane && z < top && from >= top)) return null;
    } else if (surface === "upper") {
      if (door && z < -hallZ + .30 && z >= -hallZ - .48) return { surface: "balcony", y: upperY };
      return;
    } else if (surface === "garden-stairs") {
      if (!lane) return null;
      if (z < bottom) return parkPlace(x, z) || null;
    } else if (surface === "garden" && lane && from <= bottom && z > bottom) {
      // The garden approach joins the bottom tread.
    } else {
      return;
    }
    if (z >= top) return inside ? { surface: "balcony", y: upperY } : null;
    const low = groundLevel(cx, bottom);
    return { surface: "garden-stairs", y: THREE.MathUtils.lerp(low, upperY,
      THREE.MathUtils.clamp((z - bottom) / (top - bottom), 0, 1)) };
  }

  const tourLandmarks = [
    { x: -3.1, z: 10.4, pause: 4, floor: 0 },
    { x: 3.1, z: 8.6, pause: .2 },
    { x: 8.05, z: 5.65, pause: .2 },
    { x: 10.30, z: 3.25, pause: .3, floor: 0 },
    { x: 7.37, z: 4.9, pause: .1 },
    { x: 1.12, z: 4.8, pause: .1 },
    { x: 1.12, z: -11.65, pause: .3 },
    { x: 13.35, z: -11.65, pause: .1, floor: 1 },
    { x: 14.80, z: -7.25, pause: 2, floor: 1 },
    { x: 19.5, z: -7.25, pause: 9, floor: 1 },
    { x: 23.45, z: -5.42, pause: .25, floor: 1 },
    { x: 30.3, z: -5.42, pause: 8, floor: 1 },
  ];
  const docentCrowd = [];
  let docent, docentActive = false;
  const weatherWinds = {
    amihan: { name: "northeast", x: -.7, z: .7, speed: 4, temperature: 26, humidity: 72 },
    habagat: { name: "southwest", x: .7, z: -.7, speed: 6, temperature: 28, humidity: 87 },
    easterly: { name: "east", x: -1, z: 0, speed: 5, temperature: 29, humidity: 76 }
  };
  const weatherLaunch = { x: 16.5, z: -34.15 };
  let weatherBalloon, weatherWind, weatherLaunchTime, windCups;
  let radarConsole;

  function interactiveObject(parent, mesh, title, activate, landmark = true) {
    mesh.userData.interaction = { title, activate, landmark };
    if (mesh.parent !== parent) parent.add(mesh);
    siteObjects.push(mesh);
  }

  function tourHeight(x,z) {
    if (x < stairHalf && z <= stairBottom && z >= stairTop) {
      return upperY * (stairBottom-z)/(stairBottom-stairTop);
    }
    return z < stairTop || x > 12.6 && z < -5 ? upperY : 0;
  }

  function startDocent(checkpoint) {
    docentActive = true;
    const stop = tourLandmarks[checkpoint];
    docent.group.position.set(stop.x, tourHeight(stop.x,stop.z), stop.z);
    docent.next = (checkpoint + 1) % tourLandmarks.length;
    docent.pause = 4;
    byId("tour-status").hidden = false;
    byId("tour-status").textContent = "Tour · Follow the guide upstairs to RS Maps.";
    playLine("docent","Museum guide",true);
    if (byId("place-card").open) byId("place-card").close();
  }

  function buildDocent(parent) {
    roomGroup = parent;
    visitors = docentCrowd;
    docent = addVisitor(0,tourLandmarks,3);
    docent.group.position.set(tourLandmarks[0].x,0,tourLandmarks[0].z);
    docent.elevation = tourHeight;
    docent.onWaypoint = (index) => {
      if (index === 9) {
        const mapWing = wings.find(wing => rooms[wing.index].name === "RS Maps");
        activateWing(mapWing);
        byId("tour-status").textContent = "Tour · Explore the exhibits in RS Maps.";
      }
      if (index === 11) {
        docentActive = false;
        byId("tour-status").textContent = "Tour complete · Use Exhibits to continue exploring.";
      }
    };
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(.85,1.84,.7), new THREE.MeshBasicMaterial({visible:false}));
    trigger.position.y = .92;
    interactiveObject(docent.group, trigger, "Talk to the museum guide", () => startDocent(
      docent.group.position.y > 3 ? 9 : 0
    ));
  }

  function campusVisitors(parent) {
    roomGroup = parent;
    visitors = gardenVisitors;
    for (const route of [
      [{x:-32,z:36,pause:2},{x:-36.3,z:29.2,pause:5},{x:-42.4,z:25.7,pause:.2},{x:-42.4,z:7.5,pause:3}],
      [{x:27.2,z:-24.9,pause:.3},{x:39,z:-24.9,pause:2},{x:42.25,z:-17.0,pause:.4},{x:42.25,z:5.6,pause:2}],
      [{x:1.8,z:53.7,pause:1},{x:1.8,z:39.3,pause:.4},{x:2.0,z:19.25,pause:7},{x:2.9,z:34.6,pause:.4}],
      [{x:12.2,z:-40.6,pause:1},{x:16.8,z:-40.5,pause:1},{x:16.58,z:-37.7,pause:9},{x:16.42,z:-34.1,pause:5}],
    ]) addVisitor(gardenVisitors.length % 4, route, 1);
    gardenVisitors.forEach((visitor) => {
      visitor.elevation = groundLevel;
      visitor.group.position.y = groundLevel(visitor.group.position.x,visitor.group.position.z) - .025;
      visitor.regularRoute = visitor.route;
    });
  }

  function buildWeatherStation(parent) {
    const { x, z } = weatherLaunch;
    const base = groundLevel(x, z);
    const instruments = new THREE.Group();
    instruments.position.set(x + 1.6, base, z);
    parent.add(instruments);

    // Cup anemometer, rain gauge, and a louvered temperature and humidity shelter.
    cylinder(.25, .33, .16, darkStone, instruments).position.y = .08;
    cylinder(.045, .073, 2.35, 0xb6c6c5, instruments).position.y = 1.26;
    windCups = new THREE.Group();
    windCups.position.y = 2.48;
    instruments.add(windCups);
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group();
      arm.rotation.y = i * 2 * Math.PI / 3;
      windCups.add(arm);
      box(.32, .025, .025, .16, 0, 0, 0xb6c6c5, arm);
      const cup = addMesh(new THREE.SphereGeometry(.095, 12, 8, 0, Math.PI), 0x6daeaf, arm, true);
      cup.position.x = .32;
    }
    cylinder(.14, .17, .45, 0xa5c7cd, instruments).position.set(.64, .40, .46);
    cylinder(.115, .115, .027, darkStone, instruments).position.set(.64, .63, .46);
    for (const side of [-1, 1]) {
      box(.07, .94, .07, side * .29 + .24, .49, -.66, 0xd8e5df, instruments);
    }
    const shelter = box(.78, .55, .52, .24, 1.20, -.66, 0xdae8e1, instruments);
    for (let i = 0; i < 4; i++) {
      box(.72, .029, .025, .24, 1.02 + i * .093, -.39, darkStone, instruments);
    }
    box(.88, .07, .63, .24, 1.50, -.66, 0xb5ceca, instruments);
    shelter.castShadow = true;
    parkBlocks.push({ x: x + 1.8, z, rx: .70, rz: .99 });

    weatherBalloon = new THREE.Group();
    parent.add(weatherBalloon);
    weatherBalloon.visible = false;
    const envelope = addMesh(new THREE.SphereGeometry(.63, 18, 14), 0xf0e7d4, weatherBalloon, true);
    envelope.scale.y = 1.26;
    cylinder(.058, .037, .78, 0xc7a478, weatherBalloon).position.y = -1.14;
    box(.31, .25, .23, 0, -1.62, 0, 0xde824c, weatherBalloon);
    box(.32, .038, .24, 0, -1.62, .005, 0xf4d3a2, weatherBalloon);

    radarConsole = buildRadarConsole(parent);

    marker(parent, 16.2, -33.6, 0, "Weather Station",
      "Launch a weather balloon, or view the radar monitors at the back of the pavilion.",
      () => {
        byId("place-card").close();
        byId("weather-station").showModal();
      }, "Open Weather Station");
    parent.children.at(-1).position.y += groundLevel(16.2, -33.6);
  }

  function openRadar() {
    releaseMovement();
    byId("weather-station").close();
    byId("weather-radar").showModal();
  }

  function buildRadarConsole(parent) {
    const group = new THREE.Group();
    const x = 16.5, z = -38.15;
    group.position.set(x, groundLevel(x, z), z);
    parent.add(group);
    box(2.85, .13, .78, 0, 1.02, 0, carvedWood, group);
    for (const side of [-1, 1]) {
      box(.095, .98, .55, side * 1.15, .49, 0, darkStone, group);
    }
    parkBlocks.push({ x, z, rx: 1.48, rz: .45 });

    const plan = byId("radar-plan"), section = byId("radar-section");
    const update = createWeatherRadar(plan, section);
    const textures = [plan, section].map((canvas, i) => {
      const center = i === 0 ? -.70 : .70;
      box(1.31, .89, .13, center, 1.66, -.13, 0x283734, group);
      box(.065, .18, .067, center, 1.15, -.11, darkStone, group);
      const screen = addMesh(new THREE.PlaneGeometry(1.23, .81), 0xffffff, group);
      screen.position.set(center, 1.67, -.061);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      screen.material.map = texture;
      screen.material.toneMapped = false;
      return texture;
    });
    const sign = label("WEATHER RADAR", 1.45, .20, group, 48);
    sign.position.set(0, .91, .398);
    const target = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.28, .41),
      new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0, 1.52, .02);
    interactiveObject(group, target, "View radar monitors", openRadar);
    return { update, texture: textures[0], position: group.position };
  }

  function launchWeatherBalloon() {
    weatherWind = weatherWinds[byId("weather-wind").value];
    weatherLaunchTime = worldTime + .45;
    weatherBalloon.visible = true;
    animateWeatherBalloon(reduceMotion.matches ? 7 : 0);
    byId("weather-report").textContent =
      `Last launch (simulated). Surface temperature ${weatherWind.temperature} °C, relative humidity ${weatherWind.humidity}%, wind from the ${weatherWind.name} at ${weatherWind.speed} m/s.`;
    byId("weather-station").close();
  }

  function animateWeatherBalloon(seconds) {
    const ascent = Math.min(seconds, 10);
    const { x, z } = weatherLaunch;
    // Keep the demonstration within sight of the launch point.
    const drift = ascent * weatherWind.speed * .09;
    weatherBalloon.position.set(x + weatherWind.x * drift, groundLevel(x, z) + 2.2 + ascent * .72,
      z + weatherWind.z * drift);
    weatherBalloon.rotation.z = Math.sin(ascent * 1.9) * .075;
  }

  function seatedPair(parent) {
    const alcove = new THREE.Group();
    alcove.position.set(-13.65,0,-12.17);
    parent.add(alcove);
    const screen = dress(box(4.35,2.40,.13,0,1.21,-.54,0xb68e63,alcove),"weave",3,2);
    screen.receiveShadow = true;
    box(4.5,.07,.19,0,2.42,-.55,walnut,alcove);
    const seat = dress(box(2.74,.13,.65,0,.57,0,carvedWood,alcove),"timber",3,1);
    seat.receiveShadow = true;
    dress(box(2.73,.61,.095,0,.86,-.30,shell,alcove),"weave",3,1);
    for (const x of [-1.12,1.12]) {
      box(.13,.56,.58,x,.27,0,walnut,alcove);
      box(.14,.34,.13,x,.74,.19,walnut,alcove);
      box(.13,.11,.66,x,.91,.02,walnut,alcove);
    }
    const skin = [0xb97151,0xa66950];
    for (const [index,x] of [[0,-.55],[1,.56]]) {
      const person = new THREE.Group();
      person.position.x = x;
      alcove.add(person);
      const female = index === 0;
      const outfit = female ? 0xa8263a : 0x69263b;
      const sleeves = female ? 0x242327 : 0x69263b;
      const legShade = female ? skin[index] : 0xf1ede2;
      cylinder(.193,.179,.41,outfit,person).position.set(0,.90,-.025);
      cylinder(.049,.062,.093,skin[index],person).position.set(0,1.15,-.025);
      const head = addMesh(new THREE.SphereGeometry(.132,16,12),skin[index],person,true);
      head.position.set(0,1.29,.012);
      head.scale.set(.91,1.1,.9);
      const hair = addMesh(new THREE.SphereGeometry(.134,14,10,0,Math.PI*2,0,Math.PI*.60),0x19171b,person,true);
      hair.position.set(0,1.34,-.01);
      hair.scale.set(.98,.88,1.04);
      if (female) {
        const black = 0x1b191e;
        const longHair = addMesh(new THREE.SphereGeometry(.131,14,10),black,person,true);
        longHair.position.set(0,1.125,-.108); longHair.scale.set(.95,1.88,.55);
        for (const side of [-1,1]) {
          const tress = addMesh(new THREE.SphereGeometry(.075,12,8),black,person,true);
          tress.position.set(side*.105,1.14,-.056); tress.scale.set(.54,2.34,.67);
          const lens = addMesh(new THREE.TorusGeometry(.053,.008,6,18),0x27232a,person,true);
          lens.position.set(side*.063,1.298,.123);
          box(.092,.012,.012,side*.144,1.301,.095,black,person);
          box(.071,.369,.095,side*.135,.885,.112,sleeves,person);
        }
        box(.036,.010,.013,0,1.30,.127,black,person);
        const dress = cylinder(.17,.26,.21,outfit,person);
        dress.position.set(0,.684,.16);
        dress.scale.z=1.46;
      } else {
        box(.139,.054,.057,0,1.086,.132,0x7e364d,person);
        box(.028,.126,.012,0,1.023,.163,0x512031,person);
      }
      for (const side of [-1,1]) {
        const topLeg = box(.132,.14,.38,side*.09,.635,.237,female ? outfit : legShade,person);
        topLeg.rotation.x = -.08;
        const shin = box(.105,.45,.108,side*.091,.337,.391,legShade,person);
        shin.rotation.x = -.09;
        box(.114,.082,.196,side*.093,.083,.449,female ? 0x28232b : 0x352c27,person);
        const sleeve = box(.123,.25,.129,side*.215,.964,.021,sleeves,person);
        sleeve.rotation.z=side*.18;
        const forearm = box(.086,.098,.26,side*.173,.776,.197,female ? sleeves : skin[index],person);
        forearm.rotation.y = -side*.24;
        const hand = addMesh(new THREE.SphereGeometry(.050,9,7),skin[index],person,true);
        hand.position.set(side*.138,.768,.328);
      }
    }
  }

  function animateCampus(dt) {
    const { update, texture, position } = radarConsole;
    const nearby = camera.position.distanceToSquared(position) < 18 ** 2;
    if ((nearby || byId("weather-radar").open) && update(worldTime, reduceMotion.matches)) {
      texture.needsUpdate = true;
    }
    if (weatherWind && !reduceMotion.matches) {
      windCups.rotation.y += dt * weatherWind.speed;
      animateWeatherBalloon(Math.max(0, worldTime - weatherLaunchTime));
    }
    if (docentActive) animateVisitors(dt, docentCrowd);
  }

  const festivalCrowd = [];
  const plazaActors = [];
  const buskers = [];
  let buskerSite;
  let lastFestivalBeat = 0;

  function pastryTray(parent, x, y, z, color, shape = "round") {
    box(.85,.065,.53,x,y,z,0x453931,parent);
    for (let row=0; row<2; row++) {
      for (let col=0; col<4; col++) {
        const fx=x-.3+col*.20, fz=z-.13+row*.24;
        if (shape === "tube") {
          const delicacy=cylinder(.035,.035,.27,color,parent);
          delicacy.rotation.z=Math.PI/2;
          delicacy.position.set(fx,y+.058,fz);
        } else if (shape === "slice") {
          const slice=box(.14,.085,.15,fx,y+.064,fz,color,parent);
          box(.137,.024,.143,fx,y+.108,fz,0xf5d3a5,parent);
          box(.125,.022,.133,fx,y+.13,fz,0x826f9e,parent);
          slice.rotation.y=(col%2)*.1;
        } else {
          cylinder(.056,.066,.052,color,parent).position.set(fx,y+.059,fz);
        }
      }
    }
  }

  function attachVoice(group, name, key, w=.92, h=1.79) {
    const target = new THREE.Mesh(new THREE.BoxGeometry(w,h,1.02),
      new THREE.MeshBasicMaterial({visible:false}));
    target.position.y=h/2;
    interactiveObject(group,target,`Talk to ${name}`,() => playLine(key,name,true));
    plazaActors.push({ target:group, key, name });
  }

  function karinderya(parent, x, z, style, key, name, rotation=0) {
    const stall = new THREE.Group();
    stall.position.set(x,0,z);
    stall.rotation.y=rotation;
    parent.add(stall);
    dress(box(3.65,.16,2.30,0,.076,0,carvedWood,stall),"timber",3,2);
    box(3.66,.79,.18,0,.79,1.07,0x613b2e,stall);
    dress(box(3.72,.57,.09,0,.80,1.171,0xc0a875,stall),"weave",4,1);
    dress(box(3.80,.14,.64,0,1.24,.98,carvedWood,stall),"timber",2,1);
    for (const side of [-1,1]) {
      for (const back of [-1,1]) {
        box(.14,2.83,.15,side*1.73,1.46,back*1.04,carvedWood,stall);
      }
      dress(box(.10,.62,2.05,side*1.73,.83,0,0xa98d68,stall),"weave",2,2);
    }
    const palette=style === "red" ? [0x803b3d,0xe5cca0] : [0x416756,0xdfc698];
    for(let i=0;i<10;i++) {
      const panel=box(.397,.084,2.65,-1.79+i*.397,2.93,-.025,palette[i%2],stall);
      panel.rotation.x=.071;
      box(.40,.17,.067,panel.position.x,2.84,1.31,palette[i%2],stall);
    }
    const sign=label(name,3.32,.45,stall,54);
    sign.position.set(0,2.65,1.34);
    for(const side of [-1,1]) {
      cylinder(.082,.082,.22,brass,stall).position.set(side*1.48,2.39,1.29);
      glow(stall,0xffb76e,side*1.48,2.31,1.34,1.41,.38);
      addMesh(new THREE.SphereGeometry(.095,10,7),0xffd38a,stall).position.set(side*1.48,2.30,1.34);
    }

    if(key === "bumbong") {
      pastryTray(stall,-.94,1.325,1.02,0x623692,"tube");
      pastryTray(stall,-.04,1.325,1.02,0x7f42a2,"tube");
      const pot=cylinder(.26,.21,.25,0x5e5b56,stall);
      pot.position.set(.94,1.44,.90);
      cylinder(.28,.28,.05,0x8f857a,stall).position.set(.94,1.56,.90);
      for(const dx of [-.126,0,.126]) {
        const tube=cylinder(.047,.045,.30,0xa88d53,stall);
        tube.position.set(.94+dx,1.71,.89);
        tube.rotation.z=dx*.48;
      }
    } else if(key === "bibingka") {
      pastryTray(stall,-.92,1.325,1.02,0xc58a45);
      pastryTray(stall,.06,1.325,1.02,0xe2a35e);
      const clay=cylinder(.22,.16,.23,0x974b36,stall);
      clay.position.set(.99,1.435,.89);
      cylinder(.23,.23,.066,0x3c3430,stall).position.set(.99,1.574,.89);
    } else {
      pastryTray(stall,-.96,1.325,1.02,0xbb7850);
      pastryTray(stall,.01,1.325,1.02,0xc16b7d,"slice");
      pastryTray(stall,1.00,1.325,1.02,0x8a513e);
    }
    const previousGroup=roomGroup, previousVisitors=visitors;
    roomGroup=stall; visitors=festivalCrowd;
    const seller=addVisitor(key === "bumbong" ? 1 : key === "bibingka" ? 0 : 3,
      [{x:0,z:.12,pause:1},{x:0,z:.12,pause:1},{x:0,z:.12,pause:1},{x:0,z:.12,pause:1}],2);
    festivalCrowd.pop();
    box(1.07,.32,.82,0,.23,-.03,carvedWood,stall);
    seller.group.position.set(0,.39,-.03);
    seller.group.rotation.y=0;
    const counter=new THREE.Mesh(new THREE.BoxGeometry(3.3,1.64,.55),
       new THREE.MeshBasicMaterial({visible:false}));
    counter.position.set(0,1.25,1.18);
    interactiveObject(stall,counter,`Visit ${name}`,() => playLine(key,name,true));
    plazaActors.push({target:stall,key,name});
    roomGroup=previousGroup; visitors=previousVisitors;
    const lateral=rotation === 0;
    parkBlocks.push({x,z,rx:lateral ? 1.98 : 1.47,rz:lateral ? 1.47 : 1.98});
  }

  function balloon(parent, color, x, y, z) {
    const tether=new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(.12,.78,.24),
      new THREE.Vector3(x-.06,y-.57,z),
      new THREE.Vector3(x,y-.37,z)
    ]);
    const string=new THREE.Line(tether,new THREE.LineBasicMaterial({color:0xf1dac1,transparent:true,opacity:.77}));
    parent.add(string);
    const body=addMesh(new THREE.SphereGeometry(.30,13,10),color,parent,true);
    body.position.set(x,y,z);
    body.scale.set(.87,1.21,.88);
    body.material.roughness=.32;
    body.material.emissive.set(color);
    body.material.emissiveIntensity=.17;
    return body;
  }

  function runningChild(parent,index,color,route) {
    roomGroup=parent; visitors=festivalCrowd;
    const child=addVisitor(index,route,2);
    child.group.scale.setScalar(index === 0 ? .64 : .58);
    child.speed=index === 0 ? 2.54 : 2.27;
    child.gait=1.43;
    child.elevation=groundLevel;
    child.group.position.y=groundLevel(child.group.position.x,child.group.position.z)-.02;
    child.balloon=balloon(child.group,color,.30,2.58,-.41);
    if(index===0) attachVoice(child.group,"batang may lobo","kid",.82,1.44);
  }

  function sorbetero(parent) {
    roomGroup=parent; visitors=festivalCrowd;
    const stand = { x:8.42, z:37.1 };
    const vendor = addVisitor(1, [stand, stand], 3);
    festivalCrowd.pop();
    vendor.group.position.y = groundLevel(stand.x, stand.z) - .025;
    for (const arm of vendor.arms) arm.rotation.x = -.61;
    const cap=cylinder(.184,.184,.044,0xe3cda0,vendor.group);
    cap.position.set(0,1.635,0);
    cylinder(.092,.124,.13,0xdfc291,vendor.group).position.set(0,1.686,0);
    const cart=new THREE.Group();
    cart.position.set(0,0,.93);
    vendor.group.add(cart);
    box(1.25,.60,.75,0,.55,0,0x3f7569,cart);
    box(1.28,.08,.79,0,.86,0,0xc8a06d,cart);
    box(1.10,.32,.045,0,.57,.393,0x9d473c,cart);
    const sign=label("SORBETES",.98,.25,cart,68);
    sign.position.set(0,.56,.42);
    const back=label("SORBETES",.98,.25,cart,68);
    back.position.set(0,.56,-.412); back.rotation.y=Math.PI;
    for(const x of [-.35,0,.35]) cylinder(.137,.152,.1,0xc8ac74,cart).position.set(x,.94,.061);
    box(.95,.052,.058,0,.90,-.58,carvedWood,cart);
    cylinder(.022,.022,1.38,carvedWood,cart).position.set(.46,1.46,-.15);
    const canopy=addMesh(new THREE.ConeGeometry(.80,.30,10),0xb3484e,cart,true);
    canopy.position.set(.46,2.11,-.15);
    for(const side of [-1,1]) {
      const wheel=new THREE.Group();
      wheel.position.set(side*.672,.265,.02);
      wheel.rotation.y=Math.PI/2;
      cart.add(wheel);
      const rim=addMesh(new THREE.TorusGeometry(.253,.035,6,18),0x493a30,wheel,true);
      box(.042,.46,.038,0,0,0,0xc9aa69,wheel);
      box(.46,.040,.038,0,0,0,0xc9aa69,wheel);
      rim.rotation.z=side*.11;
    }
    attachVoice(vendor.group,"sorbetero","sorbetero",1.48,1.8);
  }

  function haranaCorner(parent) {
    const stage=new THREE.Group();
    stage.position.set(-31.7,0,25.36);
    parent.add(stage);
    buskerSite=stage;
    dress(box(5.6,.20,2.86,0,.10,0,carvedWood,stage),"timber",4,2);
    const labelSign=label("Harana sa Plaza",2.90,.41,stage,58);
    labelSign.position.set(0,2.29,-1.19);
    box(.12,2.28,.14,-1.5,1.13,-1.24,carvedWood,stage);
    box(.12,2.28,.14,1.5,1.13,-1.24,carvedWood,stage);
    roomGroup=stage; visitors=festivalCrowd;
    for(const [index,x] of [[2,-.76],[3,.75]]) {
      const artist=addVisitor(index,Array.from({length:4},()=>({x,z:0,pause:1})),3);
      festivalCrowd.pop();
      artist.group.position.set(x,.21,.13);
      artist.group.rotation.y=index===2 ? -.18 : .12;
      const gitara=new THREE.Group();
      gitara.position.set(-.045,.93,.285);
      gitara.rotation.z=index===2 ? -.56 : -.86;
      artist.group.add(gitara);
      for (const [py,sy,sx] of [[-.12,.23,.175],[.071,.166,.127]]) {
        const body=addMesh(new THREE.SphereGeometry(1,14,9),0xa26035,gitara,true);
        body.scale.set(sx,sy,.072); body.position.y=py;
      }
      const soundHole=addMesh(new THREE.CircleGeometry(.044,12),0x302219,gitara,true);
      soundHole.position.set(0,.018,.075);
      box(.058,.38,.034,0,.30,.021,carvedWood,gitara);
      box(.077,.115,.044,0,.503,.020,0x9d7148,gitara);
      for(const x of [-.012,0,.012])box(.0035,.612,.005,x,.197,.079,0xe0c79c,gitara);
      artist.arms[0].rotation.x=-.72;
      artist.arms[1].rotation.x=-.93;
      buskers.push(artist);
    }
    attachVoice(buskerSite,"mga naghaharana","harana",3.22,2.03);
    for(const x of [-1.91,1.91]) {
      const star=makeParol(stage,x,1.96,-.90,.40,0xffb85d);
      star.rotation.y=x*.085;
    }
    parkBlocks.push({x:-31.7,z:25.36,rx:2.97,rz:1.64});
  }

  function buildFestival(parent) {
    karinderya(parent,-16.5,32.9,"red","bumbong","Puto Bumbong");
    karinderya(parent,16.35,29.0,"green","kakanin","Mga Kakanin");
    karinderya(parent,16.65,40.45,"red","bibingka","Bibingka sa Uling",-Math.PI / 2);
    haranaCorner(parent);
    for(const side of [-1,1]) {
      const z=25.05;
      for(const x of [13.25,20.27,27.27]) {
        const pole=new THREE.Group();
        pole.position.set(side*x,0,z);
        parent.add(pole);
        box(.092,3.53,.093,0,1.765,0,carvedWood,pole);
      }
      for(let i=0;i<21;i++) {
        const t=i/20;
        const x=side*(13.25+t*14.02);
        const y=3.49-.42*Math.sin(2*Math.PI*t)**2;
        const tint=[0xec7756,0x9fdbac,0xffd89a][i%3];
        const bulb=addMesh(new THREE.SphereGeometry(.067,8,6),tint,parent);
        bulb.position.set(x,y,z);
        glow(warmObjects,tint,x,y,z,.43,.23);
      }
    }
    lightMarker(parent, -15.3,3.21,33.85,13,45);
    lightMarker(parent, 16.5,3.25,30.2,13,42);
    lightMarker(parent, -32.6,2.88,27.29,13,42);
    // Characters are terrain-following and are added after the fixed stalls are graded.
  }

  function festivalWalkers(parent) {
    runningChild(parent,0,0xc64b44,[
      {x:-2.65,z:28.7,pause:.34},{x:2.58,z:27.65,pause:.05},
      {x:2.74,z:35.8,pause:.39},{x:-2.94,z:35.3,pause:.10}]);
    runningChild(parent,1,0x61b57a,[
      {x:2.80,z:36.12,pause:.19},{x:-2.25,z:36.35,pause:.23},
      {x:-3.12,z:27.47,pause:.13},{x:2.62,z:27.95,pause:.21}]);
    sorbetero(parent);
  }

  function animateFestival(dt) {
    animateVisitors(dt, festivalCrowd, true);
    if (!reduceMotion.matches) {
      for(const actor of festivalCrowd) {
        if(actor.balloon) {
          actor.balloon.rotation.z=.10*Math.sin(worldTime*4+actor.phase);
          actor.balloon.scale.y=1.20+.035*Math.sin(worldTime*3+actor.phase);
        }
      }
      for(const [i,artist] of buskers.entries()) {
        artist.group.rotation.z=.025*Math.sin(worldTime*2.9+i*.43);
        artist.arms[1].rotation.x=-.96+.10*Math.sin(worldTime*8.7+i*.49);
        artist.arms[0].rotation.x=-.77+.051*Math.sin(worldTime*3.1+i*.55);
      }
    }
    lastFestivalBeat+=dt;
    if(lastFestivalBeat>=.31) {
      lastFestivalBeat=0;
      updateSoundscape();
    }
  }

  const music = new Audio("./audio/ang-pasko-ay-sumapit.mp3");
  music.loop=true;
  music.preload="none";
  const musicVolume=.10;
  music.volume=musicVolume;
  let soundEnabled=false, entered=false, activeVoice, captionUntil=0, lastAmbient=0;
  let captionRevision=0;
  const captionBox=byId("voice-caption");
  const actorPoint=new THREE.Vector3();
  const listened=new Map();

  function setSound(enabled) {
    soundEnabled=enabled;
    const button=byId("sound-toggle");
    button.setAttribute("aria-pressed",String(enabled));
    button.title = enabled ? "Mute audio" : "Enable audio";
    if(enabled) {
      music.play().catch(() => {});
    } else {
      music.pause();
      for (const { sound } of roamingAnimals) {
        sound.pause();
        sound.currentTime = 0;
      }
      activeVoice?.pause();
      activeVoice=undefined;
    }
  }

  function startSound() {
    entered=true;
    lastAmbient=performance.now()+2500;
    setSound(true);
  }

  function playLine(key,name,explicit=false) {
    if(!entered || !dialogueLines[key]) return;
    const now=performance.now();
    if(!explicit && now<captionUntil) return;
    if(activeVoice) activeVoice.pause();
    activeVoice=undefined;
    const revision=++captionRevision;
    const voiceName=byId("voice-name"); 
    voiceName.textContent=name;
    byId("voice-text").textContent=dialogueLines[key];
    captionBox.hidden=false;
    captionUntil=now+5200;
    listened.set(key,now);
    lastAmbient=now;
    if(soundEnabled) {
      const voice=new Audio(`./audio/${key}.mp3`);
      voice.volume=explicit ? .73 : .54;
      activeVoice=voice;
      voice.addEventListener("ended",() => {
        if(revision !== captionRevision) return;
        activeVoice=undefined;
        captionUntil=Math.min(captionUntil,performance.now()+820);
      },{once:true});
      voice.play().catch(() => {
        if(activeVoice === voice) activeVoice=undefined;
      });
    }
  }

  function updateSoundscape() {
    if(!entered) return;
    const now=performance.now();
    if(now>captionUntil && !captionBox.hidden) captionBox.hidden=true;
    if(!soundEnabled) return;
    let nearBusker=0;
    if(buskerSite) {
      buskerSite.getWorldPosition(actorPoint);
      nearBusker=Math.max(0,1-camera.position.distanceTo(actorPoint)/14);
    }
    const level=activeVoice ? musicVolume*.5 : musicVolume + nearBusker*.02;
    music.volume+=.20*(level-music.volume);
    if(now-lastAmbient<14500 || modalOpen() || ["upper","balcony","stairs"].includes(surface)) return;
    let nearest, distance=6.2;
    for(const actor of plazaActors) {
      if(now-(listened.get(actor.key) ?? -150000)<52000) continue;
      actor.target.getWorldPosition(actorPoint);
      const candidate=camera.position.distanceTo(actorPoint);
      if(candidate<distance) { nearest=actor; distance=candidate; }
    }
    if(nearest) playLine(nearest.key,nearest.name);
  }

  function addFloatingParols() {
    const groups=["red","green","warm"];
    const palette={
      red:[0xe65453,0xff655e],
      green:[0x55d184,0x8be79a],
      warm:[0xffaf4e,0xffca71,0xff8368,0xf1bd82,0xffcf9b],
    };
    const rng=randomStream(1985);
    const starShape=new THREE.Shape();
    for(let i=0;i<10;i++) {
      const a=Math.PI/2+i*Math.PI/5, r=i%2 ? .48 : 1;
      const x=Math.cos(a)*r, y=Math.sin(a)*r;
      if(i)starShape.lineTo(x,y);else starShape.moveTo(x,y);
    }
    starShape.closePath();
    const starGeometry=new THREE.ShapeGeometry(starShape);
    const ringGeometry=new THREE.TorusGeometry(1.024,.031,5,21);
    const materials=new Map();

    function addLantern(color,index,category) {
      const front=index%2===0;
      let baseX=(rng()-.5)*41.0, baseZ=(front?1:-1)*(19.6+22.8*rng());
      if(index>=36) {
        baseX=(index%2 ? -1 : 1)*(39.6+3.1*rng());
        baseZ=-30.5+53.1*rng();
      } else if(index<14) {
        baseX=(rng()-.5)*23.7;
        baseZ=24.2+22.3*rng();
      }
      const baseY=4.15+8.2*rng()+groundLevel(baseX,baseZ);
      const group=new THREE.Group();
      group.position.set(baseX,baseY,baseZ);
      group.scale.setScalar(.40+.25*rng());
      warmObjects.add(group);
      if(!materials.has(color)) {
        materials.set(color,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,fog:false,toneMapped:false}));
      }
      const star=new THREE.Mesh(starGeometry,materials.get(color));
      const rim=new THREE.Mesh(ringGeometry,materials.get(color));
      const center=new THREE.Mesh(starGeometry,new THREE.MeshBasicMaterial({color:0xffedbe,side:THREE.DoubleSide,fog:false}));
      center.scale.setScalar(.57);
      center.position.z=.025;
      group.add(star,rim,center);
      glow(group,color,0,.09,0,3.8,.35);
      lanterns.push({
        group, baseX, baseY, baseZ,
        phase: rng() * Math.PI * 2,
        rate: .045 + rng() * .035,
        heading: Math.random() * Math.PI * 2,
        reach: 2 + rng() * 1.5,
      });
    }

    for(let index=0;index<48;index++) {
      const category=groups[index%4 < 2 ? index%4 : 2];
      const colors=palette[category];
      addLantern(colors[Math.floor(rng()*colors.length)],index,category);
    }
  }

  const lobbyFurniture = { x: 12.65, z: 4.55, halfWidth: 1.94, halfDepth: 1.22 };

  function stoneTriangle(parent, points, color) {
    const shape = new THREE.Shape();
    points.forEach(([x,z], index) => index ? shape.lineTo(x,-z) : shape.moveTo(x,-z));
    shape.closePath();
    const tile = addMesh(new THREE.ShapeGeometry(shape), color, parent, true);
    tile.rotation.x = -Math.PI / 2;
    tile.position.y = .019;
  }

  function lobbyInlay(parent) {
    const centerZ = 10.72;
    for (let i=0; i<8; i++) {
      const a=i*Math.PI/4;
      const p = (r,b) => [Math.cos(b)*r,centerZ+Math.sin(b)*r];
      const middle = a+Math.PI/8;
      const end = a+Math.PI/4;
      stoneTriangle(parent,[p(.94,a),p(.94,end),p(2.34,middle)],i%2 ? 0xa39270 : 0x64726a);
      stoneTriangle(parent,[p(2.34,middle),p(2.83,a),p(2.83,end)],i%2 ? 0x6f7865 : 0xb49770);
      stoneTriangle(parent,[p(0,0),p(.92,a),p(.92,end)],i%2 ? 0xc1a57f : 0xbfc1a4);
    }
    for(const side of [-1,1]) {
      for(let z=4.14;z<=7.95;z+=.73) {
        stoneTriangle(parent,[[side*.44,z],[0,z-.50],[0,z+.11]],side<0 ? 0x66746c : 0xa8906a);
      }
    }
  }

  function lobbyConsole(parent, x, z) {
    const console = new THREE.Group();
    console.position.set(x, 0, z);
    parent.add(console);
    dress(box(2.58,.115,.77,0,.84,0,carvedWood,console),"timber",3,1);
    dress(box(2.39,.46,.67,0,.56,0,carvedWood,console),"timber",3,1);
    for(const side of [-1,1]) {
      dress(box(1.03,.354,.03,side*.585,.56,.355,shell,console),"weave",2,1);
      box(.081,.030,.041,side*.24,.59,.379,brass,console);
      for(const face of [-1,1])box(.103,.36,.109,side*1.11,.18,face*.27,walnut,console);
    }
    const vessel=cylinder(.13,.205,.223,0x95664b,console);
    vessel.position.set(x>0 ? .72 : -.72,.997,0);
    cylinder(.104,.106,.030,0x4d3b35,console).position.set(vessel.position.x,1.115,0);
    markFixture(lobbyFixtures,x,z,2.58,.81);
  }

  function lobbyColumnWash(parent) {
    const c=document.createElement("canvas");
    c.width=64; c.height=128;
    const pen=c.getContext("2d");
    const gradient=pen.createRadialGradient(32,91,3,32,68,62);
    gradient.addColorStop(0,"#ffe3ab8b");
    gradient.addColorStop(.50,"#ffd39140");
    gradient.addColorStop(1,"#ffd39100");
    pen.fillStyle=gradient; pen.fillRect(0,0,64,128);
    const texture=new THREE.CanvasTexture(c);
    for(const x of [-1,1]) {
      for(const z of [-12.30,12.30]) {
        const px=x*(atriumX+.17);
        const wash=addMesh(new THREE.CylinderGeometry(.425,.467,2.61,14,1,true),0xffffff,parent);
        wash.position.set(px,1.71,z);
        wash.material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,
          color:0xffd38f,opacity:.53,blending:THREE.AdditiveBlending});
        const lamp=box(.23,.105,.31,px-x*.43,.095,z+.34,0x795e43,parent);
        lamp.rotation.z=x*.14;
        box(.146,.014,.21,px-x*.43,.153,z+.34,0xffd89d,parent,false);
      }
    }
  }

  function lobbyMaterialsDisplay(parent) {
    const x = 13.15, z = 8.65;
    const display = new THREE.Group();
    display.position.set(x, 0, z);
    parent.add(display);

    dress(box(1.55, .87, .77, 0, .435, 0, carvedWood, display), "timber", 2, 1);
    dress(box(1.24, .52, .035, 0, .49, .396, shell, display), "weave", 2, 1);
    box(1.66, .10, .86, 0, .89, 0, walnut, display);
    box(.055, .59, .07, -.73, 1.19, -.29, walnut, display);
    box(.055, .59, .07, .73, 1.19, -.29, walnut, display);
    box(1.51, .06, .07, 0, 1.49, -.29, brass, display);

    shadeScreen(display, -.36, 1.16, -.08, .58, .39, 1, true);
    const pattern = makeParol(display, .36, 1.19, -.05, .22, 0xd69c58);
    pattern.rotation.y = -.08;

    const plaque = label("Capiz & Parol", 1.22, .23, display, 39);
    plaque.position.set(0, .78, .438);
    const target = new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.52, .90),
      new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = .76;
    interactiveObject(display, target, "Explore Capiz & Parol", () => takePlace(
      "Capiz & Parol",
      "Look at the window sample beside the lantern. Thin panes of capiz shell soften the light in traditional windows. A parol uses a frame and a translucent covering to give light a recognizable star shape. Look for the same glow in the lobby screen and the lanterns above the staircase."
    ));
    markFixture(lobbyFixtures, x, z, 1.66, .86);
  }

  function detailLobby(parent) {
    lobbyInlay(parent);
    lobbyConsole(parent,-6.26,4.73);
    lobbyConsole(parent,6.26,4.73);
    lobbyMaterialsDisplay(parent);
    lobbyColumnWash(parent);
  }

  function furnishLobby(parent) {
    const nook = new THREE.Group();
    nook.position.set(lobbyFurniture.x, 0, lobbyFurniture.z);
    parent.add(nook);
    const wood = 0x75482d, cane = 0xc6a076;
    const mat = addMesh(new THREE.PlaneGeometry(4.04, 2.82), 0xe1c196, nook, true);
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, .018, .26);
    dress(mat, "weave", 4, 4);
    for (const side of [-1, 1]) {
      box(.06, .012, 2.82, side * 1.94, .020, .26, 0x734e39, nook);
      box(4.04, .012, .06, 0, .020, .26 + side * 1.34, 0x734e39, nook);

      const chair = new THREE.Group();
      chair.position.set(side * 1.08, 0, -.10);
      chair.rotation.y = -side * .36;
      nook.add(chair);
      box(.95, .119, .89, 0, .481, 0, wood, chair);
      dress(box(.78, .045, .72, 0, .548, .015, cane, chair), "weave", 1, 1);
      dress(box(.74, .57, .065, 0, .94, -.395, cane, chair), "weave", 1, 1);
      box(.92, .090, .10, 0, 1.265, -.395, wood, chair);
      for (const post of [-1, 1]) {
        box(.073, 1.25, .075, post * .422, .642, -.389, wood, chair);
        box(.077, .71, .080, post * .415, .36, .372, wood, chair);
        box(.122, .07, .84, post * .455, .727, -.014, wood, chair);
      }
    }
    const top = cylinder(.369, .369, .106, wood, nook);
    top.position.set(0, .61, .31);
    cylinder(.057, .102, .53, wood, nook).position.set(0, .31, .31);
    cylinder(.22, .258, .065, wood, nook).position.set(0, .047, .31);
    const vase = addMesh(new THREE.LatheGeometry([
      new THREE.Vector2(.065, .00), new THREE.Vector2(.114, .03), new THREE.Vector2(.144, .109),
      new THREE.Vector2(.111, .206), new THREE.Vector2(.063, .275), new THREE.Vector2(.075, .303),
    ], 16), 0x996347, nook, true);
    vase.position.set(0, .665, .31);
    cylinder(.069, .069, .012, 0x4a3327, nook).position.set(0, .965, .31);
    const catalogue = box(.22, .023, .29, -.16, .676, .46, 0x6c392f, nook);
    catalogue.rotation.y = -.24;
    lightMarker(parent, lobbyFurniture.x, 2.55, lobbyFurniture.z + .6, 6, 12);
    shadeScreen(nook, 0, 2.20, -.90, 2.90, .94, 1, true);
    for (const side of [-1, 1]) {
      box(.105, 2.75, .112, side * 1.57, 1.41, -.96, wood, nook);
      box(.276, .095, .481, side * 1.57, .057, -.94, wood, nook);
    }
  }

  function buildAtrium() {
    roomGroup = new THREE.Group();
    scene.add(roomGroup);
    const lobby = roomGroup;
    atriumRoot = lobby;
    const stone = 0xd3c2a5, ivory = 0xf4e5cc, dark = 0x404b44, green = 0x33463d;
    const top = upperY + height + 1.45;

    box(2 * hallX, .17, 2 * hallZ, 0, -.095, 0, stone);
    paving(lobby, "marble", 2 * hallX - 1.6, 2 * hallZ - 1.6, 0, .002, 0, 2.24);
    for (const x of [-15.6, 15.6, -3.65, 3.65]) {
      box(.105, .010, hallZ * 2 - 2.2, x, .008, 0, 0x8c7151);
    }
    for (const z of [-13.92, 13.92, 3.62, 10.75]) {
      box(31.25, .010, .095, 0, .008, z, 0x8c7151);
    }
    for (const x of [-10.6, -6.75, -5.1, 5.1, 6.75, 10.6]) {
      box(.027, .007, 21.9, x, .001, 0, 0xb3a181);
    }

    for (const floor of [0, 1]) {
      const base = floor * upperY;
      const span = floor ? top - base : upperY;
      for (const side of [-1, 1]) {
        const x = side * hallX;
        const ports = wings.filter((wing) => wing.floor === floor && wing.side === side);
        let edge = -hallZ;
        for (const { z, index } of ports) {
          const left = z - 1.65, right = z + 1.65;
          box(.30, span, left - edge, x, base + span / 2, (edge + left) / 2, ivory);
          box(.30, span - 3.43, 3.3, x, base + (span + 3.43) / 2, z, ivory);
          for (const jamb of [-1, 1]) {
            box(.55, 3.45, .23, x - side * .14, base + 1.725, z + jamb * 1.7, stone);
            box(.56, 3.3, .04, x - side * .19, base + 1.65, z + jamb * 1.58, brass);
          }
          box(.55, .22, 3.7, x - side * .14, base + 3.47, z, stone);
          const sign = label(rooms[index].name, 3.15, .41, lobby, 55);
          sign.position.set(x - side * .44, base + 3.83, z);
          sign.rotation.y = -side * Math.PI / 2;
          edge = right;
        }
        box(.30, span, hallZ - edge, x, base + span / 2, (edge + hallZ) / 2, ivory);
      }
    }

    for (const face of [-1, 1]) endElevation(lobby, face, top);
    buildRoofline(lobby, top);

    function balcony(w, d, x, z) {
      box(w, .29, d, x, upperY - .15, z, stone);
      paving(lobby, "marble", w - .12, d - .12, x, upperY - .002, z, 2.13);
    }
    const sideWidth = hallX - atriumX;
    for (const side of [-1, 1]) {
      balcony(sideWidth, hallZ * 2, side * (atriumX + sideWidth / 2), 0);
    }
    balcony(atriumX * 2, hallZ + stairTop, 0, (stairTop - hallZ) / 2);
    balcony(atriumX * 2, hallZ - atriumSouth, 0, (atriumSouth + hallZ) / 2);

    function rail(x1, z1, y1, x2, z2, y2, height = .95) {
      const length = Math.hypot(x2 - x1, z2 - z1);
      const count = Math.max(1, Math.round(length / .54));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        box(.052, height, .052, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + height / 2,
          z1 + (z2 - z1) * t, dark);
      }
      const start = new THREE.Vector3(x1, y1 + height, z1);
      const end = new THREE.Vector3(x2, y2 + height, z2);
      const axis = end.clone().sub(start);
      const handrail = box(.105, axis.length(), .105, 0, 0, 0, brass);
      handrail.position.copy(start).lerp(end, .5);
      handrail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
    }
    for (const side of [-1, 1]) {
      rail(side * atriumX, stairTop, upperY, side * atriumX, atriumSouth, upperY);
      rail(side * stairHalf, stairTop, upperY, side * atriumX, stairTop, upperY);
      rail(side * stairHalf, stairBottom, 0, side * stairHalf, stairTop, upperY);
    }
    rail(-atriumX, atriumSouth, upperY, atriumX, atriumSouth, upperY);

    const treads = 32;
    const run = (stairBottom - stairTop) / treads;
    for (let i = 0; i < treads; i++) {
      const rise = upperY * (i + 1) / treads;
      const z = stairBottom - (i + .5) * run;
      box(stairHalf * 2, rise, run + .005, 0, rise / 2 - .01, z, i % 2 ? stone : ivory);
      box(stairHalf * 2, .021, .043, 0, rise + .003, z + run / 2 - .021, 0x92794f);
      box(1.85, .014, run - .045, 0, rise + .008, z - .014, 0x69504c);
    }

    for (const side of [-1, 1]) {
      for (const z of columnRows) {
        if (side > 0 && z === -.25) continue;
        const x = side * (atriumX + .17);
        box(1.08, .18, 1.08, x, .09, z, green);
        box(.94, .27, .94, x, .315, z, stone);
        cylinder(.30, .39, upperY - .87, ivory).position.set(x, (upperY - .87) / 2 + .43, z);
        box(.90, .20, .90, x, upperY - .31, z, stone);
        box(1.03, .11, 1.03, x, upperY - .18, z, brass);
        box(.91, .16, .91, x, upperY + .08, z, stone);
        cylinder(.24, .31, 3.61, ivory).position.set(x, upperY + 1.98, z);
        box(.88, .18, .88, x, upperY + 3.9, z, stone);
      }
      box(hallX - atriumX, .25, hallZ * 2, side * (hallX + atriumX) / 2, top - .07, 0, ivory);
      box(.22, .40, hallZ * 2, side * atriumX, top - .20, 0, walnut);
      planter(side * 13.45, 12.5);
      planter(side * 13.45, side < 0 ? -9.16 : -12.5);
      for (const z of [-6.4, -.6, 5.25]) {
        dress(box(.12, .58, 3.7, side * (atriumX + .024), upperY + .44, z, shell, lobby), "weave", 1, 3);
      }
    }

    const glass = addMesh(new THREE.PlaneGeometry(atriumX * 2, hallZ * 2), 0xd0f3ef, lobby);
    glass.rotation.x = Math.PI / 2;
    glass.position.y = top + .08;
    glass.material.side = THREE.DoubleSide;
    glass.material.transparent = true;
    glass.material.opacity = .11;
    glass.material.depthWrite = false;
    for (let z = -hallZ + .18; z <= hallZ; z += 3) {
      box(atriumX * 2, .24, .13, 0, top - .05, z, 0x585c50, lobby);
    }
    for (let x = -atriumX + .15; x <= atriumX; x += 2.91) {
      box(.10, .22, hallZ * 2, x, top, 0, 0x585c50, lobby);
    }

    const chandelierY = 9.58, chandelierZ = 5.75;
    cylinder(.038, .038, top - chandelierY, brass, lobby).position.set(0, (top + chandelierY) / 2, chandelierZ);
    for (const [radius, y] of [[2.14, chandelierY], [1.49, chandelierY - .43]]) {
      const ring = addMesh(new THREE.TorusGeometry(radius, .057, 8, 36), brass, lobby, true);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, y, chandelierZ);
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6, x = radius * Math.cos(angle), z = chandelierZ + radius * Math.sin(angle);
        addMesh(new THREE.SphereGeometry(.101, 8, 5), 0xffe1a0, lobby).position.set(x, y + .095, z);
        glow(warmObjects, 0xffac4f, x, y + .095, z, 1.66, .33);
      }
    }
    lightMarker(lobby, 0, 8.8, chandelierZ, 23, 79);

    for (const [x, y, z, size, color] of [
      [-1.55, 9.15, .55, .48, 0xe9a758],
      [0, 8.38, 1.15, .71, 0xffbb60],
      [1.48, 8.86, .34, .50, 0xd97f4e],
    ]) {
      const cordStart = y + size;
      cylinder(.012, .012, top - cordStart, walnut, lobby)
        .position.set(x, (top + cordStart) / 2, z);
      const lantern = makeParol(lobby, x, y, z, size, color);
      lantern.rotation.y = x * .18;
    }

    // Pick out a standing area behind the south rail without obstructing the balcony.
    const overlook = addMesh(new THREE.PlaneGeometry(3.6, 1.30), 0xbfa37e, lobby, true);
    overlook.rotation.x = -Math.PI / 2;
    overlook.position.set(0, upperY + .018, 9.42);
    dress(overlook, "weave", 3, 1);
    lightMarker(lobby, 0, 8.8, -5.6, 24, 69);

    box(9.6, 2.5, .12, 0, 8.42, -hallZ + .25, green);
    const titleSign = label(title, 8.85, .92, lobby, 63);
    titleSign.position.set(0, 8.59, -hallZ + .327);
    const secondFloorSign = label("Second Floor", 3.9, .48, lobby, 49);
    secondFloorSign.position.set(0, 7.62, -hallZ + .33);
    const lobbySign = label("Grand Lobby", 5.3, .63, lobby, 57);
    lobbySign.position.set(-6.65, 4.75, hallZ - .244);
    lobbySign.rotation.y = Math.PI;

    furnishLobby(lobby);
    detailLobby(lobby);

    marker(lobby, -7.6, -13.05, 0, "Rear Garden",
      "The open arches behind the staircase lead to the reflecting pool, planted paths, and Parol Pavilion.");
    visitors = lobbyVisitors;
    for (let i = 0; i < 3; i++) {
      const sign = i % 2 ? 1 : -1;
      addVisitor(i, [
        { x: sign * 4.1, z: 7.8, pause: .4 },
        { x: sign * 6.8, z: .6, pause: 1.8, face: sign * Math.PI / 2 },
        { x: sign * 11.6, z: 2.4, pause: 2 },
        { x: sign * 11, z: 8.8, pause: 1 },
      ], i);
    }
    roomGroup = new THREE.Group();
    roomGroup.position.y = upperY;
    lobby.add(roomGroup);
    for (const side of [-1, 1]) {
      addVisitor(side === -1 ? 0 : 1, [
        { x: side * 12.2, z: 7.1, pause: 1.9 },
        { x: side * 12.2, z: -8.4, pause: 2.2, face: -side * Math.PI / 2 },
        { x: side * 15.1, z: -7.3, pause: .7 },
        { x: side * 15.1, z: 7.1, pause: 1.5 },
      ], 1);
    }
  }

  function safePlace(x, z, surface = playerSurface(), from = camera.position.z) {
    const inStair = Math.abs(x) <= stairHalf - .24;
    const sideStair = sideStairPlace(x, z, from, surface);
    if (sideStair !== undefined) return sideStair || undefined;
    let next = ["plaza","garden","covered-walk"].includes(surface) ? "ground" : surface;
    if (surface === "stairs") {
      if (!inStair) return;
      if (z >= stairBottom) next = "ground";
      else if (z <= stairTop) next = "upper";
    } else if (surface === "ground") {
      if (inStair && from >= stairBottom && z < stairBottom) next = "stairs";
      else if (Math.abs(x) < stairHalf + .27 && z > stairTop - .26 && z < stairBottom) return;
    } else if (surface === "upper" && inStair && from <= stairTop && z > stairTop) {
      next = "stairs";
    }

    if (next === "stairs") {
      return { surface: next, y: upperY * THREE.MathUtils.clamp((stairBottom - z) / (stairBottom - stairTop), 0, 1) };
    }
    const floor = next === "upper" ? 1 : 0;
    const wing = wingAt(floor, x, z);
    const inHall = Math.abs(x) <= hallX - .30 && Math.abs(z) <= hallZ - .30;
    if (!wing && !inHall) return floor ? undefined : parkPlace(x, z);
    if (!wing && columnRows.some((columnZ) =>
        !(x > 0 && columnZ === -.25) && Math.abs(Math.abs(x) - (atriumX + .17)) < .75 && Math.abs(z - columnZ) < .75)) return;
    if (wing) {
      const localX = (z - wing.z) * wing.side;
      const localZ = hallX - x * wing.side;
      if (touchesFixture(wing.fixtures,localX,localZ)) return;
    } else if (floor) {
      if (Math.abs(x) < atriumX + .26 && z > stairTop - .24 && z < atriumSouth + .26 &&
          !(inStair && z <= stairTop)) return;
    } else {
      if (Math.abs(x - lobbyFurniture.x) < lobbyFurniture.halfWidth &&
          Math.abs(z - lobbyFurniture.z) < lobbyFurniture.halfDepth) return;
      if (touchesFixture(lobbyFixtures,x,z) || (Math.abs(x+13.65)<1.67 && Math.abs(z+12.17)<.84)) return;
    }
    return { surface: next, y: floor * upperY, wing: x * (wing?.side ?? 0) > hallX ? wing : undefined };
  }

  function playerSurface() {
    return surface;
  }

  function updatePlace(place) {
    surface = place.surface;
    const room = place.wing?.index ?? -1;
    const places = {
      plaza: "Front Plaza", garden: "Rear Garden", upper: "Second Floor", stairs: "Grand Staircase",
      balcony: "Garden Balcony", "garden-stairs": "Garden Staircase", "covered-walk": "Covered Walk",
    };
    const location = rooms[room]?.name ?? places[surface] ?? "Grand Lobby";
    if (room !== currentRoom || location !== currentLocation) {
      currentRoom = room;
      currentLocation = location;
      updateProgress();
    }
    syncGalleryLighting(place.wing);
    activateWing(place.wing);
  }

  function loadRoom(index) {
    const wing = wings[index];
    const spawn = wing ? wingPoint(wing, 0, 1.67, -1.8) : new THREE.Vector3(0, 1.67, 9.85);
    camera.position.copy(spawn);
    standFromBench = undefined;
    yaw = wing ? -wing.side * Math.PI / 2 : 0;
    pitch = 0;
    updatePlace({ surface: wing?.floor ? "upper" : "ground", wing });
    if (route) rebuildRoute();
  }

  function teleport(destination) {
    stopControls();
    cancelRoute();
    if (typeof destination === "number" || destination === "lobby") {
      loadRoom(destination === "lobby" ? -1 : destination);
      return;
    }

    const spawns = {
      "front-plaza": { x: 0, z: 44, surface: "plaza" },
      "rear-garden": { x: 0, z: -22.6, surface: "garden" },
      pool: { x: 0, z: -26.4, surface: "garden" },
      pavilion: { x: 16.5, z: -32.4, surface: "garden" },
      "second-floor": { x: 0, z: 11.2, surface: "upper" },
      "lower-landing": { x: 0, z: stairBottom + .85, surface: "ground" },
      "upper-landing": { x: 0, z: stairTop - .85, surface: "upper", yaw: Math.PI },
      "garden-stairs": { x: gardenStair.x, z: gardenStair.top + .8, surface: "balcony" },
    };
    const spawn = spawns[destination];
    const elevation = spawn.surface === "upper" || spawn.surface === "balcony"
      ? upperY : groundLevel(spawn.x, spawn.z);
    standFromBench = undefined;
    camera.position.set(spawn.x, elevation + 1.67, spawn.z);
    yaw = spawn.yaw ?? 0;
    pitch = 0;
    updatePlace({ surface: spawn.surface });
  }

  const routeMarkers = Array.from({ length: 6 }, () => {
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(.11, .25, 6),
      new THREE.MeshBasicMaterial({ color: 0x82f6de, side: THREE.DoubleSide }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.visible = false;
    scene.add(marker);
    return marker;
  });
  let route;
  let joystick = { right: 0, forward: 0 };
  let buttonWalk = 0;
  let walkTime = 0;

  function position() {
    const { x, y, z } = camera.position;
    const elevation = y - 1.67;
    const floor = Number(surface === "upper" || surface === "balcony" ||
      (surface.endsWith("stairs") && elevation > upperY / 2));
    return { x, y: elevation, z, surface, floor, yaw };
  }

  function showRouteInstruction(message) {
    const instruction = byId("route-instruction");
    if (instruction.textContent !== message) instruction.textContent = message;
  }

  function finishRoute() {
    const name = rooms[route.index].name;
    route = undefined;
    routeMarkers.forEach(marker => { marker.visible = false; });
    byId("route-arrow").style.rotate = "";
    byId("route-arrow").textContent = "✓";
    showRouteInstruction(`You’ve arrived at ${name}.`);
  }

  function rebuildRoute() {
    const start = position();
    const wing = wings[route.index];
    route.points = findWalkingRoute(start,
      { x: wing.side * (hallX + .7), z: wing.z, index: wing.index }, safePlace);
    route.step = 1;
    route.checkedAt = performance.now();
    route.start = start;
  }

  function guideTo(index) {
    route = { index };
    byId("route-guide").hidden = false;
    byId("route-destination").textContent = rooms[index].name;
    byId("route-arrow").textContent = "↑";
    if (currentRoom === index) {
      finishRoute();
      return;
    }
    rebuildRoute();
    updateRoute();
  }

  function updateRoute() {
    if (!route) return;
    if (currentRoom === route.index) {
      finishRoute();
      return;
    }
    const player = position();
    const distance = point => Math.hypot(point.x - player.x, point.y - player.y, point.z - player.z);
    const nearby = route.points.slice(Math.max(0, route.step - 1), route.step + 6);
    const offRoute = nearby.length ? nearby.every(point => distance(point) > 1.8) : distance(route.start) > 1.5;
    if (offRoute && performance.now() - route.checkedAt > 650) rebuildRoute();
    const farthestReached = route.points.slice(route.step, route.step + 5)
      .findLastIndex(point => distance(point) < .56);
    if (farthestReached >= 0) route.step += farthestReached + 1;
    const next = route.points[Math.min(route.step, route.points.length - 1)];
    routeMarkers.forEach((marker, index) => {
      const point = route.points[route.step + index * 2];
      marker.visible = Boolean(point);
      if (point) marker.position.set(point.x, point.y + .11, point.z);
    });
    if (!next) {
      showRouteInstruction("No clear walking route here. Move toward an open path to recalculate.");
      return;
    }
    const desired = Math.atan2(player.x - next.x, player.z - next.z);
    const difference = Math.atan2(Math.sin(yaw - desired), Math.cos(yaw - desired));
    byId("route-arrow").style.rotate = `${difference}rad`;
    const direction = Math.abs(difference) < .40 ? "Walk forward" :
      Math.abs(difference) > 2.45 ? "Turn around" : difference > 0 ? "Turn right" : "Turn left";
    showRouteInstruction(`${direction} · Follow the mint markers`);
  }

  function walk(dt) {
    walkTime = Math.max(0, walkTime - dt);
    const forward = Number(keys.has("KeyW")) - Number(keys.has("KeyS")) +
      joystick.forward + (walkTime ? buttonWalk : 0);
    const strafe = Number(keys.has("KeyD")) - Number(keys.has("KeyA")) + joystick.right;
    if (!forward && !strafe) return;
    const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const speed = (sprint ? 8.1 : 4.75) * dt / Math.max(1, Math.hypot(forward, strafe));
    if (standFromBench) {
      camera.position.copy(standFromBench);
      standFromBench = undefined;
    }
    const { position } = camera;
    const x = position.x + (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * speed;
    const z = position.z + (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * speed;
    let place = safePlace(x, position.z);
    if (place) position.x = x;
    const alongZ = safePlace(position.x, z);
    if (alongZ) {
      position.z = z;
      place = alongZ;
    }
    if (place) {
      position.y = place.y + 1.67;
      updatePlace(place);
    }
  }

  const modalOpen = () => Boolean(document.querySelector("dialog[open]"));
  const resetPad = bindMovementPad(byId("movement-pad"), (right, forward) => { joystick = { right, forward }; });
  function stopControls() {
    resetPad();
    walkTime = 0;
  }
  byId("walk-forward").addEventListener("click", () => { buttonWalk = 1; walkTime = .36; });
  byId("walk-back").addEventListener("click", () => { buttonWalk = -1; walkTime = .36; });
  byId("turn-around").addEventListener("click", () => { yaw += Math.PI; pitch = 0; });
  function cancelRoute() {
    route = undefined;
    routeMarkers.forEach(marker => { marker.visible = false; });
    byId("route-guide").hidden = true;
  }
  byId("route-cancel").addEventListener("click", cancelRoute);
  const canvas = renderer.domElement;
  let ignoreMouseUntil = 0;
  const lock = () => {
    if (touch || !canvas.requestPointerLock || modalOpen()) return;
    try {
      ignoreMouseUntil = performance.now() + 160;
      canvas.requestPointerLock()?.catch(() => {});
    } catch {
      // Drag and arrow-key look remain available.
    }
  };

  let drag;
  canvas.addEventListener("pointerdown", (event) => {
    if (document.pointerLockElement === canvas) {
      if (event.button === 0 && aimed) aimed.activate();
      return;
    }
    if (event.button !== 0 || drag || modalOpen()) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.distance += Math.abs(dx) + Math.abs(dy);
    drag.x = event.clientX;
    drag.y = event.clientY;
    look(dx, dy);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (drag?.id !== event.pointerId) return;
    if (drag.distance < 6) {
      const bounds = canvas.getBoundingClientRect();
      pointer.set(
        (event.clientX - bounds.left) * 2 / bounds.width - 1,
        1 - (event.clientY - bounds.top) * 2 / bounds.height
      );
      const selected = hitInteraction(pointer);
      if (selected) selected.activate();
      else lock();
    }
    drag = undefined;
  });
  canvas.addEventListener("lostpointercapture", () => { drag = undefined; });
  document.addEventListener("mousemove", (event) => {
    if (document.pointerLockElement === canvas && performance.now() >= ignoreMouseUntil) {
      look(event.movementX, event.movementY);
    }
  });

  function look(dx, dy) {
    yaw -= dx * .0026;
    pitch = THREE.MathUtils.clamp(pitch - dy * .0026, -1.33, 1.33);
  }

  const movementKeys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "ShiftLeft", "ShiftRight"]);
  window.addEventListener("keydown", (event) => {
    if (modalOpen()) return;
    if (movementKeys.has(event.code) && !event.target.matches?.("select, input, textarea")) {
      event.preventDefault();
      keys.add(event.code);
    }
    if (event.code === "KeyM" && entered && !event.repeat) setSound(!soundEnabled);
    if (event.code === "KeyE" && aimed && !event.repeat) aimed.activate();
  });
  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", () => { keys.clear(); stopControls(); });
  for (const button of document.querySelectorAll("[data-move]")) {
    button.addEventListener("pointerdown", (event) => {
      button.setPointerCapture(event.pointerId);
      keys.add(button.dataset.move);
    });
    for (const type of ["pointerup", "lostpointercapture", "pointercancel"]) {
      button.addEventListener(type, () => keys.delete(button.dataset.move));
    }
  }
  byId("touch-open").addEventListener("click", () => aimed?.activate());

  function hitInteraction(position) {
    ray.setFromCamera(position, camera);
    const wing = wings[currentRoom];
    const targetsHere = wing ? [...wing.targets, ...siteObjects] : siteObjects;
    const hit = ray.intersectObjects(targetsHere, false).find(({ object, distance }) =>
      object.userData.interaction && (!object.userData.interaction.landmark || distance <= 4.6)
    );
    return hit?.object.userData.interaction;
  }

  buildEnvironment();
  buildAtrium();
  seatedPair(atriumRoot);
  buildDocent(atriumRoot);
  plazaActors.push({target:docent.group,key:"docent",name:"Museum guide"});
  plazaActors.push({target:gardenVisitors[0].group,key:"guest",name:"Bisita"});
  for (const wing of wings) buildWing(wing);
  byId("launch-weather-balloon").addEventListener("click", launchWeatherBalloon);
  byId("open-weather-radar").addEventListener("click", openRadar);
  camera.position.set(0, groundLevel(0,47.25) + 1.67, 47.25);
  pitch = .065;
  setTimeOfDay("night");
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), .04);
    if (!modalOpen()) {
      const turn = Number(keys.has("ArrowLeft")) - Number(keys.has("ArrowRight"));
      const tilt = Number(keys.has("ArrowUp")) - Number(keys.has("ArrowDown"));
      look(-turn * dt * 650, -tilt * dt * 550);
      walk(dt);
      updateRoute();
      animateVisitors(dt, lobbyVisitors, true);
      animateVisitors(dt, gardenVisitors, true);
      for (const wing of wings) {
        if (wing.index === currentRoom || Math.hypot(camera.position.x - wing.side * hallX,
            camera.position.z - wing.z) < 12.4) animateVisitors(dt, wing.visitors, true);
      }
    }
    animateLighting();
    animatePark(dt);
    animateCampus(dt);
    animateFestival(dt);
    camera.rotation.set(pitch, yaw, 0);
    camera.updateMatrixWorld();
    const next = hitInteraction(center);
    if (next !== aimed || (aimed && !prompt.textContent) || (!aimed && prompt.textContent)) {
      aimed = next;
      prompt.textContent = aimed ? (touch ? "" : "E · ") + aimed.title : "";
    }
    renderer.render(scene, camera);
  });
  const mapLayout = {
    hallX, hallZ, atriumX, atriumSouth, stairHalf, stairTop, stairBottom, gardenStair, width, columnRows,
    wings: wings.map(wing => ({ ...wing, name: rooms[wing.index].name, panel: rooms[wing.index].look.panel })),
  };
  const drawMap = (canvas, floor, visitor) => drawMuseumMap(canvas, mapLayout, floor, visitor);
  return {
    loadRoom, position, guideTo, stopControls, startSound, drawMap, teleport, setTimeOfDay,
    isSoundEnabled: () => soundEnabled, toggleSound: () => setSound(!soundEnabled),
  };
}
