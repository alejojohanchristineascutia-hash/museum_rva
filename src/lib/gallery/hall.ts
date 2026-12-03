import {
	BoxGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Fog, Group, HemisphereLight, Mesh,
	MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Shape, SphereGeometry, Vector3,
	type BufferGeometry, type Material, type Object3D, type Scene, type Texture
} from 'three';
import { BAY_CENTERS, EXHIBITS, type Exhibit } from './exhibits';
import { FINISHES, type HallEnd, type RoomId } from './halls';
import { createMagazineDisplay } from './magazine-display';
import type { Magazine } from './magazines';
import {
	featherTexture, labelTexture, oakFloorTexture, placeholderArtwork, plasterTexture,
	roomSignTexture, tableSignTexture, texture, tiledFloorTexture
} from './textures';
import { furnitureFootprint, type WalkableFloor } from './walking';

const HALF_WIDTH = 4.25;
const SPRING = 4.08;
const RISE = 2.2;
const FRONT = 7;
const PILASTERS = [5.1, -0.2, -5.6, -11, -16.4, -18.93];
const SIDES = [-1, 1];

export type HallTarget = { kind: 'exhibit'; item: Exhibit } | { kind: 'magazine'; item: Magazine } | HallEnd;

export function createHall(
	scene: Scene, id: RoomId, destinations: Record<HallEnd, string>, background: string, invalidate: () => void
) {
	const hall = new Group();
	const targets = new Map<Object3D, HallTarget>();
	const interactiveRims = new Map<string, MeshStandardMaterial>();
	let magazineDisplay: ReturnType<typeof createMagazineDisplay> | undefined;
	const textures = new Set<Texture>();
	const pendingImages: HTMLImageElement[] = [];
	const unitBox = new BoxGeometry();
	const unitPlane = new PlaneGeometry();
	const finish = FINISHES[id];
	const BACK = id === 'foyer' ? -5.3 : -19.3;
	const DEPTH = FRONT - BACK;
	const CENTER = (FRONT + BACK) / 2;
	const walkableFloor: WalkableFloor = {
		bounds: { minX: -HALF_WIDTH + 0.72, maxX: HALF_WIDTH - 0.72, minZ: BACK + 0.94, maxZ: FRONT - 0.94 },
		obstacles: []
	};
	const height = { main: 6.24, skylight: 5.12, salon: 4.67, garden: 5.32, foyer: 4.98 }[id];
	const archedDoor = id === 'main' || id === 'garden' || id === 'foyer';
	scene.fog = new Fog(id === 'main' ? '#c2ac90' : background, id === 'main' ? 10 : 15, id === 'main' ? 37 : 44);
	scene.add(hall);

	const plaster = track(plasterTexture(finish.plaster));
	const floorMap = track(id === 'skylight' || id === 'garden' || id === 'foyer' ? tiledFloorTexture(id) : oakFloorTexture());
	const feather = track(featherTexture());
	const wall = new MeshStandardMaterial({ map: plaster, roughness: 0.97, side: DoubleSide });
	const limestone = surface(finish.trim);
	const stoneEdge = surface(finish.edge);
	const insetStone = surface(finish.inset);
	const ceiling = surface(finish.ceiling);
	ceiling.side = DoubleSide;
	const darkOak = surface(finish.framing[0], 0.65);
	const woodEdge = surface(finish.framing[1], 0.47);
	const brass = surface(finish.framing[2], 0.36, 0.53);
	const mat = surface(finish.framing[3]);
	const upholstery = surface(finish.bench, 0.93);
	const floor = new MeshStandardMaterial({ map: floorMap, color: finish.floorTint, roughness: 0.67 });
	const shade = new MeshBasicMaterial({
		map: feather, color: '#130e0a', transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true,
		polygonOffsetFactor: -1
	});
	const glow = new MeshBasicMaterial({
		map: feather, color: finish.light, transparent: true, opacity: id === 'salon' ? 0.15 : 0.21, depthWrite: false, polygonOffset: true,
		polygonOffsetFactor: -1
	});

	function track<T extends Texture>(map: T) {
		textures.add(map);
		return map;
	}

	function box(parent: Group, material: Material, x: number, y: number, z: number, w: number, h: number, d: number) {
		const mesh = new Mesh(unitBox, material);
		mesh.position.set(x, y, z);
		mesh.scale.set(w, h, d);
		parent.add(mesh);
		return mesh;
	}

	function blockFurniture(mesh: Mesh) {
		walkableFloor.obstacles.push(furnitureFootprint(mesh.position.x, mesh.position.z, mesh.scale.x, mesh.scale.z));
	}

	function plane(parent: Group, material: Material, x: number, y: number, z: number, w: number, h: number) {
		const mesh = new Mesh(unitPlane, material);
		mesh.position.set(x, y, z);
		mesh.scale.set(w, h, 1);
		parent.add(mesh);
		return mesh;
	}

	function form(parent: Group, material: Material, shape: Shape, depth: number, z: number) {
		const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 32 });
		const mesh = new Mesh(geometry, material);
		mesh.position.z = z;
		parent.add(mesh);
		return mesh;
	}

	plane(hall, floor, 0, 0, CENTER, HALF_WIDTH * 2, DEPTH).rotation.x = -Math.PI / 2;
	for (const side of SIDES) {
		const sideHeight = id === 'main' ? SPRING : height;
		plane(hall, wall, side * HALF_WIDTH, sideHeight / 2, CENTER, DEPTH, sideHeight).rotation.y = -side * Math.PI / 2;
		plane(hall, shade, side * 4.08, 0.006, CENTER, 1.2, DEPTH * 1.6).rotation.x = -Math.PI / 2;
	}

	const architecture = { main: buildMain, skylight: buildSkylight, salon: buildSalon, garden: buildGarden, foyer: buildFoyer };
	architecture[id]();

	const doors = { entrance: buildDoorway('entrance'), exit: buildDoorway('exit') };
	if (id !== 'foyer') {
		for (const exhibit of EXHIBITS[id]) buildFrame(exhibit);
		buildBench(-1.14, -6.9);
		buildBench(1.14, -12.1);
	}

	hall.add(new HemisphereLight(finish.skyLight, finish.bounceLight, finish.ambient));
	const lightPositions = id === 'foyer' ? [3.6, -0.25, -4.2] : [3.3, ...BAY_CENTERS, -18.2];
	for (const z of lightPositions) {
		const light = new PointLight(finish.light, finish.lamp, 13, 2);
		light.position.set(0, 3.72, z);
		hall.add(light);
	}

	function buildFoyer() {
		const lamp = new MeshBasicMaterial({ color: '#fff1cf', toneMapped: false });
		box(hall, ceiling, 0, 4.86, CENTER, HALF_WIDTH * 2, 0.22, DEPTH);
		box(hall, limestone, 0, 4.72, CENTER, 5.60, 0.11, DEPTH);
		for (const z of [5.45, 2.05, -1.25, -4.55]) {
			box(hall, stoneEdge, 0, 4.59, z, HALF_WIDTH * 2, 0.17, 0.19);
			box(hall, insetStone, 0, 4.49, z, HALF_WIDTH * 2, 0.04, 0.13);
		}

		for (const side of SIDES) {
			box(hall, insetStone, side * 4.16, 0.48, CENTER, 0.18, 0.96, DEPTH);
			box(hall, stoneEdge, side * 4.10, 0.99, CENTER, 0.18, 0.08, DEPTH);
			box(hall, limestone, side * 4.12, 4.52, CENTER, 0.28, 0.25, DEPTH);
			box(hall, stoneEdge, side * 4.05, 4.38, CENTER, 0.31, 0.06, DEPTH);
			box(hall, darkOak, side * 3.83, 0.007, CENTER, 0.09, 0.014, DEPTH);
			for (const z of [5.4, 1.95, -1.5, -4.65]) {
				box(hall, limestone, side * 4.09, 2.22, z, 0.28, 4.43, 0.48);
				box(hall, stoneEdge, side * 3.96, 4.29, z, 0.37, 0.16, 0.60);
				box(hall, stoneEdge, side * 3.96, 0.23, z, 0.37, 0.27, 0.63);
			}
			for (const z of [0.25, -3.05]) {
				const lightPanel = plane(hall, glow, side * 4.236, 2.60, z, 2.8, 3.1);
				lightPanel.rotation.y = -side * Math.PI / 2;
				box(hall, brass, side * 4.16, 2.63, z, 0.16, 0.54, 0.24);
				box(hall, lamp, side * 4.045, 2.68, z, 0.081, 0.39, 0.14);
			}
		}

		for (const z of [3.7, -3.05]) {
			box(hall, brass, 0, 4.43, z, 0.045, 0.48, 0.045);
			box(hall, brass, 0, 4.17, z, 0.92, 0.075, 0.57);
			box(hall, lamp, 0, 4.08, z, 0.77, 0.14, 0.43);
			box(hall, brass, 0, 4.00, z, 0.90, 0.055, 0.55);
		}

		const tableX = -1.50;
		const tableZ = 0.15;
		const tabletop = 0.98;
		plane(hall, shade, tableX, 0.006, tableZ, 3.2, 1.8).rotation.x = -Math.PI / 2;
		blockFurniture(box(hall, darkOak, tableX, tabletop - 0.05, tableZ, 1.78, 0.10, 0.89));
		box(hall, woodEdge, tableX, tabletop - 0.12, tableZ, 1.70, 0.105, 0.80);
		box(hall, darkOak, tableX, 0.16, tableZ, 1.56, 0.06, 0.67);
		for (const dx of [-0.73, 0.73]) {
			for (const dz of [-0.32, 0.32]) {
				box(hall, darkOak, tableX + dx, 0.45, tableZ + dz, 0.095, 0.90, 0.095);
				box(hall, brass, tableX + dx, 0.042, tableZ + dz, 0.102, 0.084, 0.102);
			}
		}
		const tableSign = new MeshBasicMaterial({ map: track(tableSignTexture()), toneMapped: false });
		plane(hall, tableSign, tableX, 0.855, tableZ + 0.404, 0.39, 0.084);

		const rest = surface('#84664b');
		const stack = new Group();
		stack.position.set(tableX, tabletop + 0.254, tableZ - 0.16);
		stack.rotation.x = -0.91;
		hall.add(stack);
		box(hall, rest, tableX, tabletop + 0.042, tableZ - 0.06, 0.91, 0.084, 0.67);
		box(stack, darkOak, 0, 0, -0.052, 0.84, 0.88, 0.075);
		box(stack, brass, 0, -0.414, 0.027, 0.84, 0.040, 0.15);

		magazineDisplay = createMagazineDisplay(hall, stack, (mesh, magazine) => {
			targets.set(mesh, { kind: 'magazine', item: magazine });
		}, track, invalidate);
	}

	function buildMain() {
		for (const side of SIDES) {
			box(hall, limestone, side * 4.19, 0.21, CENTER, 0.12, 0.42, DEPTH);
			box(hall, insetStone, side * 4.1, 0.07, CENTER, 0.19, 0.14, DEPTH);
			box(hall, stoneEdge, side * 4.13, 0.43, CENTER, 0.18, 0.045, DEPTH);
			box(hall, insetStone, side * 4.195, 3.83, CENTER, 0.12, 0.045, DEPTH);
			box(hall, limestone, side * 4.14, 3.94, CENTER, 0.23, 0.16, DEPTH);
			box(hall, stoneEdge, side * 4.09, 4.05, CENTER, 0.34, 0.07, DEPTH);
			box(hall, insetStone, side * 4.11, 4.11, CENTER, 0.23, 0.055, DEPTH);
			box(hall, darkOak, side * 3.86, 0.008, CENTER, 0.13, 0.016, DEPTH);
			box(hall, brass, side * 3.775, 0.009, CENTER, 0.012, 0.018, DEPTH);

			for (const z of PILASTERS) {
				box(hall, limestone, side * 4.07, 2.06, z, 0.35, 3.6, 0.52);
				box(hall, stoneEdge, side * 3.875, 2.11, z, 0.065, 3.25, 0.30);
				box(hall, insetStone, side * 3.954, 0.17, z, 0.60, 0.34, 0.71);
				box(hall, stoneEdge, side * 3.945, 0.36, z, 0.63, 0.10, 0.74);
				box(hall, stoneEdge, side * 3.945, 3.67, z, 0.52, 0.14, 0.65);
				box(hall, limestone, side * 3.915, 3.82, z, 0.59, 0.18, 0.74);
				box(hall, stoneEdge, side * 3.90, 3.95, z, 0.65, 0.09, 0.80);
			}
		}

		form(hall, ceiling, archBand(HALF_WIDTH, RISE, 0.08), DEPTH, BACK);
		for (const z of PILASTERS) {
			form(hall, limestone, archBand(HALF_WIDTH - 0.14, RISE - 0.11, 0.22), 0.43, z - 0.215);
			form(hall, stoneEdge, archBand(HALF_WIDTH - 0.165, RISE - 0.13, 0.075), 0.052, z - 0.242);
			form(hall, stoneEdge, archBand(HALF_WIDTH - 0.165, RISE - 0.13, 0.075), 0.052, z + 0.188);
		}
		for (const angle of [30, 55, 90, 125, 150]) {
			const radians = angle * Math.PI / 180;
			const x = (HALF_WIDTH - 0.04) * Math.cos(radians);
			const y = SPRING + (RISE - 0.042) * Math.sin(radians);
			box(hall, limestone, x, y, CENTER, 0.049, 0.05, DEPTH);
		}

		const litGlass = new MeshBasicMaterial({ color: '#fff2cb' });
		for (const z of BAY_CENTERS) {
			box(hall, brass, 0, 5.6, z, 0.032, 1.16, 0.032);
			box(hall, brass, 0, 5.0, z, 0.45, 0.07, 0.55);
			box(hall, litGlass, 0, 4.87, z, 0.40, 0.22, 0.50);
			box(hall, brass, 0, 4.74, z, 0.46, 0.065, 0.56);
			for (const x of [-0.20, 0.20]) {
				for (const dz of [-0.25, 0.25]) box(hall, brass, x, 4.87, z + dz, 0.033, 0.26, 0.03);
			}
		}
	}

	function buildSkylight() {
		const daylight = new MeshBasicMaterial({ color: '#e0f1fa', toneMapped: false });
		const lightStrip = new MeshBasicMaterial({ color: '#f6f9ed', toneMapped: false });
		box(hall, daylight, 0, 5.07, CENTER, 3.14, 0.04, DEPTH);
		box(hall, insetStone, 0, 5.00, CENTER, 0.048, 0.08, DEPTH);

		for (const side of SIDES) {
			box(hall, ceiling, side * 2.89, 4.87, CENTER, 2.73, 0.14, DEPTH);
			box(hall, stoneEdge, side * 1.52, 4.78, CENTER, 0.12, 0.14, DEPTH);
			box(hall, insetStone, side * 4.205, 0.115, CENTER, 0.10, 0.23, DEPTH);
			box(hall, stoneEdge, side * 4.01, 0.009, CENTER, 0.055, 0.018, DEPTH);
			box(hall, lightStrip, side * 3.27, 4.78, CENTER, 0.035, 0.04, DEPTH);

			for (const z of PILASTERS) {
				box(hall, insetStone, side * 4.238, 2.51, z, 0.028, 4.70, 0.034);
			}
			for (const z of BAY_CENTERS) {
				box(hall, limestone, side * 4.235, 2.46, z, 0.042, 3.54, 4.72);
				box(hall, stoneEdge, side * 4.21, 4.20, z, 0.08, 0.025, 4.72);
			}
		}
		for (let z = FRONT - 1; z > BACK; z -= 2.16) {
			box(hall, insetStone, 0, 4.99, z, 3.05, 0.09, 0.058);
		}
	}

	function buildSalon() {
		const globe = new SphereGeometry(0.5, 18, 12);
		const warmGlass = new MeshBasicMaterial({ color: '#fff1ce', toneMapped: false });
		box(hall, ceiling, 0, 4.57, CENTER, HALF_WIDTH * 2, 0.20, DEPTH);

		for (const side of SIDES) {
			box(hall, darkOak, side * 4.16, 0.49, CENTER, 0.19, 0.98, DEPTH);
			box(hall, woodEdge, side * 4.07, 1.02, CENTER, 0.22, 0.09, DEPTH);
			box(hall, stoneEdge, side * 3.99, 1.075, CENTER, 0.048, 0.024, DEPTH);
			box(hall, woodEdge, side * 4.1, 4.30, CENTER, 0.30, 0.21, DEPTH);
			box(hall, stoneEdge, side * 3.93, 4.21, CENTER, 0.060, 0.034, DEPTH);
			box(hall, darkOak, side * 1.84, 4.40, CENTER, 0.12, 0.17, DEPTH);
			box(hall, brass, side * 1.90, 4.31, CENTER, 0.022, 0.025, DEPTH);
			box(hall, brass, side * 3.61, 0.008, CENTER, 0.034, 0.016, DEPTH);

			for (let z = FRONT - 0.5; z > BACK; z -= 0.78) {
				box(hall, woodEdge, side * 4.05, 0.48, z, 0.045, 0.80, 0.04);
			}
			for (const z of PILASTERS) {
				box(hall, insetStone, side * 4.11, 2.68, z, 0.31, 3.28, 0.56);
				box(hall, stoneEdge, side * 3.95, 2.68, z, 0.025, 3.25, 0.035);
				box(hall, woodEdge, side * 4.02, 4.11, z, 0.10, 0.17, 0.65);
			}
		}
		for (const z of PILASTERS) {
			box(hall, darkOak, 0, 4.41, z, HALF_WIDTH * 2, 0.22, 0.25);
			box(hall, stoneEdge, 0, 4.286, z, HALF_WIDTH * 2, 0.027, 0.15);
		}
		for (const z of BAY_CENTERS) {
			box(hall, brass, 0, 4.13, z, 0.045, 0.7, 0.045);
			box(hall, brass, 0, 3.84, z, 1.38, 0.075, 0.074);
			for (const x of [-0.62, -0.31, 0, 0.31, 0.62]) {
				const light = new Mesh(globe, warmGlass);
				light.position.set(x, 3.72 - (1 - Math.abs(x / 0.62)) * 0.06, z);
				light.scale.set(0.21, 0.27, 0.21);
				hall.add(light);
			}
		}
	}

	function buildGarden() {
		const daylight = new MeshBasicMaterial({ color: '#dcebdd', toneMapped: false });
		const pergola = surface('#907456');
		const washedSage = surface('#a3ad8d');
		box(hall, daylight, 0, 5.26, CENTER, 5.34, 0.04, DEPTH);

		for (const side of SIDES) {
			box(hall, ceiling, side * 3.43, 4.70, CENTER, 1.64, 0.25, DEPTH);
			box(hall, pergola, side * 2.61, 4.76, CENTER, 0.19, 0.18, DEPTH);
			box(hall, insetStone, side * 4.19, 0.18, CENTER, 0.12, 0.36, DEPTH);
			box(hall, stoneEdge, side * 4.13, 4.37, CENTER, 0.28, 0.12, DEPTH);
			box(hall, stoneEdge, side * 3.87, 0.008, CENTER, 0.085, 0.016, DEPTH);

			for (const z of BAY_CENTERS) {
				const alcove = new Group();
				alcove.position.set(side * 4.24, 0, z);
				alcove.rotation.y = -side * Math.PI / 2;
				hall.add(alcove);
				form(alcove, stoneEdge, archedPanel(1.91, 2.96, 0.97), 0.049, 0.005);
				form(alcove, washedSage, archedPanel(1.77, 2.95, 0.84), 0.015, 0.055);
				box(alcove, limestone, 0, 0.14, 0.073, 3.76, 0.20, 0.075);
			}
		}
		for (let z = FRONT - 0.45; z > BACK; z -= 1.43) {
			box(hall, pergola, 0, 4.90, z, 5.49, 0.19, 0.16);
		}

		const potShape = new CylinderGeometry(0.53, 0.41, 1, 15);
		const stemShape = new CylinderGeometry(0.5, 0.5, 1, 8);
		const leafShape = new SphereGeometry(0.5, 12, 8);
		const clay = surface('#a66b50');
		const soil = surface('#4a4331');
		const stem = surface('#67704b');
		const leaves = [surface('#435e42'), surface('#647f50'), surface('#869259')];
		const up = new Vector3(0, 1, 0);
		for (const [x, z] of [[-2.94, -17.85], [2.94, -17.85], [-3.15, 1.1], [3.15, 1.1]]) {
			walkableFloor.obstacles.push(furnitureFootprint(x, z, 1.12, 1.12));
			const planter = new Group();
			planter.position.set(x, 0, z);
			hall.add(planter);
			const pot = new Mesh(potShape, clay);
			pot.position.y = 0.28;
			pot.scale.set(0.88, 0.56, 0.88);
			planter.add(pot);
			const earth = new Mesh(stemShape, soil);
			earth.position.y = 0.55;
			earth.scale.set(0.87, 0.04, 0.87);
			planter.add(earth);
			const root = new Vector3(0, 0.54, 0);
			for (let i = 0; i < 9; i++) {
				const angle = i * 2.4 + x;
				const radius = 0.26 + (i % 3) * 0.12;
				const tip = new Vector3(Math.cos(angle) * radius, 0.93 + (i % 5) * 0.17, Math.sin(angle) * radius);
				const branch = new Mesh(stemShape, stem);
				const direction = tip.clone().sub(root);
				branch.scale.set(0.025, direction.length(), 0.025);
				branch.position.copy(root).lerp(tip, 0.5);
				branch.quaternion.setFromUnitVectors(up, direction.normalize());
				planter.add(branch);
				const leaf = new Mesh(leafShape, leaves[i % leaves.length]);
				leaf.position.copy(tip);
				leaf.rotation.set(0.32, -angle, 0.44 + (i % 3) * 0.16, 'YXZ');
				leaf.scale.set(0.58, 0.24, 0.046);
				planter.add(leaf);
			}
		}
	}

	function buildDoorway(end: HallEnd) {
		const doorway = new Group();
		doorway.position.z = end === 'entrance' ? FRONT : BACK;
		if (end === 'entrance') doorway.rotation.y = Math.PI;
		hall.add(doorway);

		box(doorway, id === 'main' ? limestone : wall, 0, height / 2, -0.01, HALF_WIDTH * 2, height, 0.20);
		box(doorway, stoneEdge, 0, 4.035, 0.13, HALF_WIDTH * 2, 0.105, 0.105);
		box(doorway, insetStone, 0, 0.19, 0.14, HALF_WIDTH * 2, 0.38, 0.11);

		const [panelColor, raisedColor, shadowColor] = finish.door;
		const doorShade = surface(shadowColor);
		const door = surface(panelColor);
		const doorRaised = surface(raisedColor);
		if (archedDoor) {
			form(doorway, insetStone, archedPanel(1.73, 2.42, 1.24), 0.15, 0.12);
			form(doorway, stoneEdge, archedPanel(1.64, 2.41, 1.16), 0.075, 0.24);
			form(doorway, doorShade, archedPanel(1.49, 2.39, 1.045), 0.055, 0.31);
			targets.set(form(doorway, door, archedPanel(1.40, 2.36, 0.975), 0.045, 0.36), end);
			box(doorway, doorShade, 0, 1.18, 0.426, 0.036, 2.36, 0.025);
			box(doorway, darkOak, 0, 2.34, 0.419, 2.8, 0.055, 0.027);
		} else {
			box(doorway, insetStone, 0, 1.76, 0.17, 3.39, 3.52, 0.18);
			box(doorway, stoneEdge, 0, 1.73, 0.27, 3.24, 3.46, 0.12);
			box(doorway, doorShade, 0, 1.65, 0.34, 2.94, 3.30, 0.10);
			targets.set(box(doorway, door, 0, 1.60, 0.391, 2.80, 3.18, 0.03), end);
			box(doorway, doorShade, 0, 1.60, 0.418, 0.037, 3.19, 0.020);
			for (const x of [-0.70, 0.70]) {
				box(doorway, doorRaised, x, 2.77, 0.422, 1.12, 0.57, 0.019);
				box(doorway, id === 'salon' ? brass : darkOak, x, 2.45, 0.440, 1.15, 0.021, 0.014);
			}
		}

		for (const x of [-0.70, 0.70]) {
			for (const [y, h] of [[0.62, 0.83], [1.68, 0.94]]) {
				box(doorway, doorShade, x, y, 0.42, 1.11, h, 0.042);
				box(doorway, doorRaised, x, y, 0.447, 1.01, h - 0.1, 0.042);
				box(doorway, door, x, y, 0.471, 0.88, h - 0.22, 0.022);
			}
		}
		const handle = brass.clone();
		for (const x of [-0.13, 0.13]) {
			box(doorway, handle, x, 1.13, 0.51, 0.043, 0.23, 0.041);
		}
		const indicator = new MeshBasicMaterial({ color: finish.inset });
		box(doorway, brass, 0, 2.30, 0.44, 0.215, 0.067, 0.026);
		box(doorway, indicator, 0, 2.30, 0.459, 0.16, 0.032, 0.012);
		box(doorway, stoneEdge, 0, 0.035, 0.57, 3.00, 0.07, 0.36);

		const heading = end === 'entrance' ? 'P R E V I O U S   R O O M' : 'N E X T   R O O M';
		const sign = track(roomSignTexture(destinations[end], heading, finish.sign));
		const signHeight = id === 'salon' ? 3.79 : 4.24;
		plane(doorway, new MeshBasicMaterial({ map: sign, transparent: true }), 0, signHeight, 0.098, 3.55, 1.02);
		return { handle, indicator };
	}

	function buildFrame(exhibit: Exhibit) {
		const side = exhibit.side === 'left' ? -1 : 1;
		const mount = new Group();
		mount.position.set(side * (id === 'garden' ? 4.16 : 4.20), 2.17, BAY_CENTERS[exhibit.bay]);
		mount.rotation.y = -side * Math.PI / 2;
		hall.add(mount);

		plane(mount, glow, 0, 0.33, -0.017, 4.65, 3.55);
		plane(mount, shade, 0, -0.10, 0.009, 3.14, 2.45);
		const hit = box(mount, darkOak, 0, 0, 0.060, 2.48, 1.84, 0.105);
		targets.set(hit, { kind: 'exhibit', item: exhibit });

		const rim = surface(finish.framing[2], 0.42, 0.49);
		interactiveRims.set(exhibit.id, rim);
		box(mount, rim, 0, 0, 0.127, 2.42, 1.78, 0.055);
		box(mount, woodEdge, 0, 0, 0.159, 2.35, 1.71, 0.036);
		box(mount, rim, 0, 0, 0.183, 2.23, 1.59, 0.027);
		box(mount, mat, 0, 0, 0.198, 2.165, 1.525, 0.025);
		box(mount, darkOak, 0, 0, 0.218, 1.915, 1.325, 0.010);

		const art = placeholderArtwork(exhibit);
		const artMap = track(texture(art));
		plane(mount, new MeshBasicMaterial({ map: artMap, toneMapped: false }), 0, 0, 0.224, 1.90, 1.31);
		if (exhibit.image) {
			const image = new Image();
			pendingImages.push(image);
			image.onload = () => {
				const context = art.getContext('2d');
				if (!context) return;
				const scale = Math.min(art.width / image.width, art.height / image.height);
				const width = image.width * scale;
				const height = image.height * scale;
				context.globalAlpha = 1;
				context.fillStyle = '#ece0c9';
				context.fillRect(0, 0, art.width, art.height);
				context.drawImage(image, (art.width - width) / 2, (art.height - height) / 2, width, height);
				artMap.needsUpdate = true;
				invalidate();
			};
			image.src = exhibit.image;
		}

		box(mount, insetStone, 1.66, -0.26, 0.028, 0.56, 0.257, 0.042);
		plane(mount, new MeshBasicMaterial({ map: track(labelTexture(exhibit)) }), 1.66, -0.26, 0.05, 0.545, 0.248);
		box(mount, brass, 0, 1.09, 0.176, 0.75, 0.044, 0.12);
		box(mount, darkOak, 0, 1.09, 0.067, 0.032, 0.044, 0.21);
	}

	function buildBench(x: number, z: number) {
		plane(hall, shade, x, 0.006, z, 1.6, 3.0).rotation.x = -Math.PI / 2;
		blockFurniture(box(hall, darkOak, x, 0.44, z, 0.70, 0.115, 1.89));
		box(hall, upholstery, x, 0.535, z, 0.66, 0.11, 1.83);
		for (const dx of [-0.265, 0.265]) {
			for (const dz of [-0.79, 0.79]) {
				box(hall, darkOak, x + dx, 0.20, z + dz, 0.080, 0.40, 0.080);
				box(hall, brass, x + dx, 0.027, z + dz, 0.086, 0.055, 0.086);
			}
		}
	}

	hall.updateMatrixWorld(true);

	return {
		walkableFloor,
		magazineDisplay,
		hitTargets: [...targets.keys()],
		targetFor(object: Object3D) {
			return targets.get(object) ?? null;
		},
		setDoorReady(end: HallEnd, ready: boolean) {
			doors[end].indicator.color.set(ready ? '#ffdf9d' : finish.inset);
		},
		highlight(target: HallTarget | null) {
			const rimId = typeof target === 'object' && target?.kind === 'exhibit' ? target.item.id : undefined;
			for (const [id, rim] of interactiveRims) {
				rim.emissive.set(id === rimId ? '#704519' : '#000000');
				rim.emissiveIntensity = 0.7;
			}
			doors.entrance.handle.emissive.set(target === 'entrance' ? '#a66d26' : '#000000');
			doors.exit.handle.emissive.set(target === 'exit' ? '#a66d26' : '#000000');
		},
		dispose() {
			for (const image of pendingImages) image.onload = null;
			const geometries = new Set<BufferGeometry>([unitBox, unitPlane]);
			const materials = new Set<Material>();
			hall.traverse((object) => {
				if (!(object instanceof Mesh)) return;
				geometries.add(object.geometry);
				materials.add(object.material);
			});
			for (const geometry of geometries) geometry.dispose();
			for (const material of materials) material.dispose();
			for (const map of textures) map.dispose();
			hall.removeFromParent();
		}
	};
}

function surface(color: string, roughness = 0.89, metalness = 0) {
	return new MeshStandardMaterial({ color, roughness, metalness });
}

function arcPoint(radius: number, rise: number, angle: number) {
	return new Vector3(radius * Math.cos(angle), SPRING + rise * Math.sin(angle), 0);
}

function archBand(radius: number, rise: number, width: number) {
	const shape = new Shape();
	shape.moveTo(radius, SPRING);
	for (let i = 1; i <= 48; i++) {
		const { x, y } = arcPoint(radius, rise, i * Math.PI / 48);
		shape.lineTo(x, y);
	}
	for (let i = 48; i >= 0; i--) {
		const { x, y } = arcPoint(radius + width, rise + width, i * Math.PI / 48);
		shape.lineTo(x, y);
	}
	shape.closePath();
	return shape;
}

function archedPanel(radius: number, spring: number, rise: number) {
	const shape = new Shape();
	shape.moveTo(-radius, 0.055);
	shape.lineTo(radius, 0.055);
	shape.lineTo(radius, spring);
	for (let i = 1; i <= 40; i++) {
		const angle = i * Math.PI / 40;
		shape.lineTo(radius * Math.cos(angle), spring + rise * Math.sin(angle));
	}
	shape.closePath();
	return shape;
}
