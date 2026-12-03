<script lang="ts">
	import { T, useTask, useThrelte } from '@threlte/core';
	import { onMount, untrack } from 'svelte';
	import { Color, MathUtils, PerspectiveCamera, Raycaster, Vector2 } from 'three';
	import type { Exhibit } from './exhibits';
	import { createHall, type HallTarget } from './hall';
	import { stopsFor, type GalleryCommand, type GalleryView, type HallEnd, type Room } from './halls';
	import type { MagazineInspection, MagazineMotion } from './magazine-display';
	import type { Magazine } from './magazines';
	import { aisleRoute, stepOnFloor, type FloorPoint, type MoveInput } from './walking';

	type Props = {
		viewport: HTMLDivElement;
		room: Room;
		destinations: Record<HallEnd, string>;
		arrival: HallEnd;
		command: GalleryCommand | null;
		moveInput: MoveInput;
		inspection: MagazineInspection | null;
		paused: boolean;
		onOpen: (exhibit: Exhibit) => void;
		onInspectMagazine: (magazine: Magazine) => void;
		onHoverMagazine: (magazine: Magazine | null) => void;
		onMagazineSettled: (phase: Exclude<MagazineMotion, 'ready'>) => void;
		onDoor: (end: HallEnd) => void;
		onViewChange: (view: GalleryView) => void;
		onStopChange: (index: number) => void;
	};

	let {
		viewport, room, destinations, arrival, command, moveInput, inspection, paused,
		onOpen, onInspectMagazine, onHoverMagazine, onMagazineSettled, onDoor, onViewChange, onStopChange
	}: Props = $props();

	const { scene, size, invalidate } = useThrelte();
	const raycaster = new Raycaster();
	const pointer = new Vector2();
	const keys = new Set<string>();
	const movementKeys = new Map([
		['w', 'forward'], ['arrowup', 'forward'],
		['s', 'back'], ['arrowdown', 'back'],
		['a', 'left'], ['d', 'right'],
		['arrowleft', 'turn-left'], ['arrowright', 'turn-right']
	]);
	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
	const stops = untrack(() => stopsFor(room.id));
	const lastStop = stops.length - 1;
	const startZ = stops[0].z;
	const endZ = stops[lastStop].z;
	const doorReach = 0.65;
	const doorApproachWidth = 1.7;
	const fullTurn = 2 * Math.PI;
	const eyeHeight = 1.67;
	const walkSpeed = 3.4;
	const guidedSpeed = 5.4;
	const initialFacingExit = untrack(() => arrival === 'entrance');
	const initialStop = initialFacingExit ? 0 : lastStop;

	let view = $state.raw<PerspectiveCamera>();
	let hall: ReturnType<typeof createHall> | undefined;
	const position: FloorPoint = { x: 0, z: stops[initialStop].z };
	let destination: number | null = null;
	let route: FloorPoint[] = [];
	let yaw = initialFacingExit ? 0 : Math.PI;
	let targetYaw = yaw;
	let pitch = 0.018;
	let targetPitch = pitch;
	let reportedStop = initialStop;
	let hover: HallTarget | null = null;
	let nearDoor: HallEnd | null = null;
	let reportedView: GalleryView = { facingExit: initialFacingExit, nearDoor: null };
	let gesture: { id: number; originX: number; originY: number; x: number; y: number; dragged: boolean } | null = null;

	$effect.pre(() => {
		if (!view) return;
		const { width, height } = size.current;
		if (!width || !height) return;
		view.aspect = width / height;
		view.fov = MathUtils.clamp(52 + (1.32 - view.aspect) * 34, 48, 83);
		view.updateProjectionMatrix();
		updateView();
	});

	$effect(() => {
		if (!command) return;
		targetPitch = 0.018;
		if (command.type === 'turn') {
			turnBy(Math.PI);
			return;
		}
		destination = command.z;
		const straightAhead = lookingTowardExit() ? 0 : Math.PI;
		targetYaw = yaw + MathUtils.euclideanModulo(straightAhead - yaw + Math.PI, fullTurn) - Math.PI;
	});

	$effect(() => {
		if (!paused) return;
		keys.clear();
		cancelRoute();
		setHover(null);
	});

	useTask((delta) => {
		const time = Math.min(delta, 0.1);
		if (view && hall?.magazineDisplay) {
			const hovered = typeof hover === 'object' && hover?.kind === 'magazine' ? hover.item : null;
			const completed = hall.magazineDisplay.step(view, inspection, hovered, time, reducedMotion.matches);
			if (completed) onMagazineSettled(completed);
		}
		if (paused || !hall) return;
		if (destination !== null) {
			route = aisleRoute(hall.walkableFloor, position, destination);
			destination = null;
		}
		const forward = Number(down('w', 'arrowup')) - Number(down('s', 'arrowdown')) + moveInput.forward;
		const right = Number(keys.has('d')) - Number(keys.has('a')) + moveInput.right;
		const turn = Number(keys.has('arrowleft')) - Number(keys.has('arrowright'));
		if (forward || right) moveFromView(right, forward, time * walkSpeed);
		else advanceRoute(time);
		if (turn) turnBy(turn * time * 1.7);

		if (yaw !== targetYaw || pitch !== targetPitch) {
			yaw = ease(yaw, targetYaw, 13, time);
			pitch = ease(pitch, targetPitch, 13, time);
			updateView();
		}
		updateDoor();
		if (route.length === 0) {
			let stop = 0;
			for (let index = 1; index < stops.length; index++) {
				if (Math.abs(position.z - stops[index].z) < Math.abs(position.z - stops[stop].z)) stop = index;
			}
			if (stop !== reportedStop) {
				reportedStop = stop;
				onStopChange(stop);
			}
		}
	}, { autoInvalidate: false });

	function down(key: string, arrow: string) {
		return keys.has(key) || keys.has(arrow);
	}

	function ease(current: number, target: number, speed: number, dt: number) {
		return reducedMotion.matches || Math.abs(current - target) < 0.0005
			? target
			: MathUtils.damp(current, target, speed, dt);
	}

	function lookingTowardExit() {
		return Math.cos(yaw) >= 0;
	}

	function cancelRoute() {
		if (destination !== null || route.length) reportedStop = -1;
		destination = null;
		route = [];
	}

	function advanceRoute(time: number) {
		const goal = route[0];
		if (!goal || !hall) return;
		const dx = goal.x - position.x;
		const dz = goal.z - position.z;
		const remaining = Math.hypot(dx, dz);
		if (remaining < 0.002) {
			route.shift();
			return;
		}

		const fraction = reducedMotion.matches ? 1 : Math.min(1, time * guidedSpeed / remaining);
		if (stepOnFloor(hall.walkableFloor, position, dx * fraction, dz * fraction)) {
			setHover(null);
			updateView();
		} else {
			cancelRoute();
		}
	}

	function moveFromView(right: number, forward: number, distance: number) {
		if (!hall) return;
		cancelRoute();
		const scale = distance / Math.max(1, Math.hypot(right, forward));
		const sin = Math.sin(yaw);
		const cos = Math.cos(yaw);
		const dx = (right * cos - forward * sin) * scale;
		const dz = (-right * sin - forward * cos) * scale;
		if (stepOnFloor(hall.walkableFloor, position, dx, dz)) {
			setHover(null);
			updateView();
		}
	}

	function turnBy(radians: number) {
		targetYaw += radians;
		const revolutions = Math.trunc(targetYaw / fullTurn) * fullTurn;
		yaw -= revolutions;
		targetYaw -= revolutions;
		setHover(null);
	}

	function updateDoor() {
		const { x, z } = position;
		const atDoorCenter = Math.abs(x) <= doorApproachWidth;
		const adjacent = atDoorCenter && z <= endZ + doorReach
			? 'exit'
			: atDoorCenter && z >= startZ - doorReach ? 'entrance' : null;
		if (adjacent !== nearDoor && hall) {
			if (nearDoor) hall.setDoorReady(nearDoor, false);
			if (adjacent) hall.setDoorReady(adjacent, true);
			nearDoor = adjacent;
			invalidate();
		}

		const facingExit = lookingTowardExit();
		if (reportedView.facingExit !== facingExit || reportedView.nearDoor !== nearDoor) {
			reportedView = { facingExit, nearDoor };
			onViewChange(reportedView);
		}
	}

	function updateView() {
		if (!view) return;
		view.position.set(position.x, eyeHeight, position.z);
		view.rotation.set(pitch, yaw, 0, 'YXZ');
		view.updateMatrixWorld();
		invalidate();
	}

	function hitAt(x: number, y: number) {
		if (!view || !hall) return null;
		const rect = viewport.getBoundingClientRect();
		if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
		pointer.set((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1);
		raycaster.setFromCamera(pointer, view);
		const hit = raycaster.intersectObjects(hall.hitTargets, false)[0];
		const target = hit ? hall.targetFor(hit.object) : null;
		return typeof target === 'string' && target !== nearDoor ? null : target;
	}

	function setHover(next: HallTarget | null) {
		if (next === hover) return;
		hover = next;
		hall?.highlight(hover);
		if (hall?.magazineDisplay) onHoverMagazine(typeof next === 'object' && next?.kind === 'magazine' ? next.item : null);
		viewport.classList.toggle('over-interactive', Boolean(hover));
		invalidate();
	}

	function pointerdown(event: PointerEvent) {
		if (paused || gesture || event.button !== 0) return;
		viewport.focus({ preventScroll: true });
		viewport.setPointerCapture(event.pointerId);
		gesture = {
			id: event.pointerId,
			originX: event.clientX, originY: event.clientY,
			x: event.clientX, y: event.clientY, dragged: false
		};
	}

	function pointermove(event: PointerEvent) {
		if (paused) return;
		if (!gesture) {
			if (event.pointerType === 'mouse') setHover(hitAt(event.clientX, event.clientY));
			return;
		}
		if (gesture.id !== event.pointerId) return;
		const moved = Math.hypot(event.clientX - gesture.originX, event.clientY - gesture.originY);
		if (!gesture.dragged && moved < 5) return;
		gesture.dragged = true;
		viewport.classList.add('dragging');
		setHover(null);
		turnBy((event.clientX - gesture.x) * 0.005);
		targetPitch = MathUtils.clamp(targetPitch + (event.clientY - gesture.y) * 0.0037, -0.52, 0.52);
		gesture.x = event.clientX;
		gesture.y = event.clientY;
	}

	function clearGesture() {
		gesture = null;
		viewport.classList.remove('dragging');
	}

	function pointerup(event: PointerEvent) {
		if (gesture?.id !== event.pointerId) return;
		const picked = !paused && !gesture.dragged ? hitAt(event.clientX, event.clientY) : null;
		clearGesture();
		if (typeof picked === 'string') onDoor(picked);
		else if (picked?.kind === 'exhibit') onOpen(picked.item);
		else if (picked?.kind === 'magazine') onInspectMagazine(picked.item);
	}

	function wheel(event: WheelEvent) {
		if (paused || event.ctrlKey) return;
		event.preventDefault();
		const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
		moveFromView(0, 1, MathUtils.clamp(pixels * 0.014, -2.8, 2.8));
	}

	function keydown(event: KeyboardEvent) {
		const key = event.key.toLowerCase();
		const direction = movementKeys.get(key);
		if (paused || event.ctrlKey || event.metaKey || event.altKey || !direction) return;
		event.preventDefault();
		if (!keys.has(key)) {
			if (direction === 'forward') moveFromView(0, 1, 0.18);
			if (direction === 'back') moveFromView(0, -1, 0.18);
			if (direction === 'left') moveFromView(-1, 0, 0.18);
			if (direction === 'right') moveFromView(1, 0, 0.18);
			if (direction === 'turn-left') turnBy(0.08);
			if (direction === 'turn-right') turnBy(-0.08);
		}
		keys.add(key);
	}

	onMount(() => {
		scene.background = new Color(room.background);
		hall = createHall(scene, room.id, destinations, room.background, invalidate);
		invalidate();

		const events = new AbortController();
		const { signal } = events;
		viewport.addEventListener('pointerdown', pointerdown, { signal });
		viewport.addEventListener('pointermove', pointermove, { signal });
		viewport.addEventListener('pointerup', pointerup, { signal });
		viewport.addEventListener('pointercancel', clearGesture, { signal });
		viewport.addEventListener('lostpointercapture', clearGesture, { signal });
		viewport.addEventListener('pointerleave', () => setHover(null), { signal });
		viewport.addEventListener('wheel', wheel, { passive: false, signal });
		window.addEventListener('keydown', keydown, { signal });
		window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()), { signal });
		window.addEventListener('blur', () => keys.clear(), { signal });

		return () => {
			events.abort();
			hall?.dispose();
			clearGesture();
			viewport.classList.remove('over-interactive');
		};
	});
</script>

<T.PerspectiveCamera bind:ref={view} makeDefault manual near={0.065} far={60} />
