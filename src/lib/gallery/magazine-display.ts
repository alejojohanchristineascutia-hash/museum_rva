import {
	BoxGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
	Quaternion, Vector3, type CanvasTexture, type Material, type PerspectiveCamera
} from 'three';
import { MAGAZINES, type Magazine } from './magazines';
import { magazineCoverTexture } from './textures';

export type MagazineMotion = 'lifting' | 'ready' | 'returning';
export type MagazineInspection = { magazine: Magazine; phase: MagazineMotion };

export function createMagazineDisplay(
	room: Group,
	stack: Group,
	registerIssue: (mesh: Mesh, magazine: Magazine) => void,
	trackTexture: (map: CanvasTexture) => CanvasTexture,
	invalidate: () => void
) {
	const boxGeometry = new BoxGeometry();
	const planeGeometry = new PlaneGeometry();
	const paper = new MeshStandardMaterial({ color: '#ded1b4', roughness: 0.9 });
	const prints = new Map<string, CanvasTexture>();
	const layers = MAGAZINES.slice().reverse().map((magazine, index) => {
		const mount = new Group();
		const slot = new Vector3(Math.sin(index * 2.18) * 0.025, Math.cos(index * 1.59) * 0.009, index * 0.013);
		const width = 0.68 + 0.014 * (index % 4);
		const height = 0.79 + 0.011 * (index % 3);
		mount.position.copy(slot);
		stack.add(mount);

		const cover = new MeshStandardMaterial({ color: magazine.cover, roughness: 0.75 });
		registerIssue(box(mount, paper, 0.004, width - 0.015, height - 0.012, 0.009), magazine);
		registerIssue(box(mount, cover, 0.010, width, height, 0.003), magazine);
		if (magazine.issue === 1) {
			plane(mount, new MeshBasicMaterial({ map: coverMap(magazine), toneMapped: false }),
				0.0122, width - 0.012, height - 0.012);
		}

		return { magazine, mount, slot, width, height, peek: 0, fan: index / (MAGAZINES.length - 1) };
	});

	const backdropMaterial = new MeshBasicMaterial({
		color: '#201810', transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false
	});
	const backdrop = plane(room, backdropMaterial, 0, 1, 1);
	backdrop.renderOrder = 20;
	backdrop.visible = false;
	backdrop.frustumCulled = false;

	const flight = new Group();
	flight.renderOrder = 22;
	flight.visible = false;
	room.add(flight);
	const flightCover = new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
	const flightPaper = new MeshBasicMaterial({ color: '#d9ccb0', transparent: true, depthWrite: false, toneMapped: false });
	const flightPrint = new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
	const back = box(flight, flightCover, -0.011, 1, 1, 0.004);
	const leaves = box(flight, flightPaper, 0, 1, 1, 0.018);
	const front = box(flight, flightCover, 0.011, 1, 1, 0.004);
	const print = plane(flight, flightPrint, 0.0132, 1, 1);
	for (const [index, mesh] of [back, leaves, front, print].entries()) mesh.renderOrder = index;

	const fromPosition = new Vector3();
	const fromRotation = new Quaternion();
	const targetPosition = new Vector3();
	const targetRotation = new Quaternion();
	const cameraRotation = new Quaternion();
	let selected: (typeof layers)[number] | undefined;
	let phase: MagazineMotion | undefined;
	let elapsed = 0;
	let spread = 0;
	let previewFov = 0;
	let previewAspect = 0;

	function box(parent: Group, material: Material, z: number, width: number, height: number, depth: number) {
		const mesh = new Mesh(boxGeometry, material);
		mesh.position.z = z;
		mesh.scale.set(width, height, depth);
		parent.add(mesh);
		return mesh;
	}

	function plane(parent: Group, material: Material, z: number, width: number, height: number) {
		const mesh = new Mesh(planeGeometry, material);
		mesh.position.z = z;
		mesh.scale.set(width, height, 1);
		parent.add(mesh);
		return mesh;
	}

	function coverMap(magazine: Magazine) {
		const saved = prints.get(magazine.id);
		if (saved) return saved;
		const map = trackTexture(magazineCoverTexture(magazine));
		prints.set(magazine.id, map);
		return map;
	}

	function approach(current: number, target: number, dt: number, instant: boolean) {
		return instant || Math.abs(current - target) < 0.002 ? target : MathUtils.damp(current, target, 15, dt);
	}

	function animateStack(hovered: Magazine | null, dt: number, instant: boolean) {
		const nextSpread = approach(spread, hovered ? 1 : 0, dt, instant);
		const spreadChanged = spread !== nextSpread;
		let moved = spreadChanged;
		spread = nextSpread;
		for (const layer of layers) {
			const peek = approach(layer.peek, hovered?.id === layer.magazine.id ? 1 : 0, dt, instant);
			if (!spreadChanged && peek === layer.peek) continue;
			moved = true;
			layer.peek = peek;
			layer.mount.position.set(
				layer.slot.x + spread * (layer.fan - 0.5) * 0.21 + peek * 0.06,
				layer.slot.y + spread * layer.fan * 0.07 + peek * 0.105,
				layer.slot.z + spread * layer.fan * 0.065 + peek * 0.071
			);
			layer.mount.rotation.z = spread * (layer.fan - 0.5) * 0.11 + peek * 0.065;
		}
		if (moved) {
			stack.updateMatrixWorld(true);
			invalidate();
		}
	}

	function beginInspection(layer: (typeof layers)[number]) {
		if (selected) selected.mount.visible = true;
		selected = layer;
		layer.mount.getWorldPosition(fromPosition);
		layer.mount.getWorldQuaternion(fromRotation);
		layer.mount.visible = false;
		flight.position.copy(fromPosition);
		flight.quaternion.copy(fromRotation);
		flightCover.color.set(layer.magazine.cover);
		flightPrint.map = coverMap(layer.magazine);
		flightPrint.needsUpdate = true;
		back.scale.set(layer.width, layer.height, 0.004);
		front.scale.copy(back.scale);
		leaves.scale.set(layer.width - 0.018, layer.height - 0.014, 0.018);
		print.scale.set(layer.width - 0.012, layer.height - 0.012, 1);
		flight.visible = true;
	}

	function animateInspection(camera: PerspectiveCamera, inspection: MagazineInspection | null, dt: number, instant: boolean) {
		if (!inspection) {
			if (selected) {
				selected.mount.visible = true;
				selected = undefined;
				phase = undefined;
				flight.visible = false;
				backdrop.visible = false;
				invalidate();
			}
			return;
		}

		if (selected?.magazine.id !== inspection.magazine.id) {
			const issue = layers.find(({ magazine }) => magazine.id === inspection.magazine.id);
			if (!issue) return;
			beginInspection(issue);
			phase = undefined;
		}
		if (!selected) return;

		if (phase === 'ready' && inspection.phase === 'ready' && previewFov === camera.fov && previewAspect === camera.aspect) {
			return;
		}
		if (phase !== inspection.phase) {
			phase = inspection.phase;
			elapsed = 0;
			if (phase === 'returning') {
				fromPosition.copy(flight.position);
				fromRotation.copy(flight.quaternion);
			}
		}

		const duration = phase === 'returning' ? 0.57 : 0.72;
		previewFov = camera.fov;
		previewAspect = camera.aspect;
		elapsed += dt;
		const t = instant || phase === 'ready' ? 1 : Math.min(elapsed / duration, 1);
		const eased = MathUtils.smootherstep(t, 0, 1);
		const halfHeight = Math.tan(MathUtils.degToRad(camera.fov) / 2);
		const cameraDistance = Math.max(
			selected.height / (1.18 * halfHeight),
			selected.width / (1.49 * halfHeight * camera.aspect)
		);
		camera.getWorldQuaternion(cameraRotation);

		if (phase === 'returning') {
			targetPosition.copy(selected.slot);
			stack.localToWorld(targetPosition);
			stack.getWorldQuaternion(targetRotation);
		} else {
			targetPosition.set(0, cameraDistance * halfHeight * 0.14, -cameraDistance);
			camera.localToWorld(targetPosition);
			targetRotation.copy(cameraRotation);
		}

		flight.position.lerpVectors(fromPosition, targetPosition, eased);
		flight.position.y += Math.sin(eased * Math.PI) * 0.26;
		flight.quaternion.slerpQuaternions(fromRotation, targetRotation, eased);
		const visibility = phase === 'returning' ? 1 - eased : eased;
		for (const material of [flightCover, flightPrint, flightPaper]) material.depthTest = visibility < 0.25;

		const backdropDistance = cameraDistance + 0.65;
		backdrop.position.set(0, 0, -backdropDistance);
		camera.localToWorld(backdrop.position);
		backdrop.quaternion.copy(cameraRotation);
		backdrop.scale.set(2.04 * backdropDistance * halfHeight * camera.aspect, 2.04 * backdropDistance * halfHeight, 1);
		backdropMaterial.opacity = 0.62 * visibility;
		backdrop.visible = visibility > 0;
		invalidate();

		if (t === 1 && phase !== 'ready') return phase;
	}

	return {
		step(camera: PerspectiveCamera, inspection: MagazineInspection | null, hovered: Magazine | null, dt: number, instant: boolean) {
			const complete = animateInspection(camera, inspection, dt, instant);
			animateStack(hovered, dt, instant);
			return complete;
		}
	};
}
