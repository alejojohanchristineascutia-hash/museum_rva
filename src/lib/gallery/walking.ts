export type FloorPoint = { x: number; z: number };
export type MoveInput = { right: number; forward: number };

type Rectangle = { minX: number; maxX: number; minZ: number; maxZ: number };

export type WalkableFloor = {
	bounds: Rectangle;
	obstacles: Rectangle[];
};

const PLAYER_RADIUS = 0.24;

export function furnitureFootprint(x: number, z: number, width: number, depth: number): Rectangle {
	const halfWidth = width / 2 + PLAYER_RADIUS;
	const halfDepth = depth / 2 + PLAYER_RADIUS;
	return { minX: x - halfWidth, maxX: x + halfWidth, minZ: z - halfDepth, maxZ: z + halfDepth };
}

function isBlocked(floor: WalkableFloor, x: number, z: number) {
	return floor.obstacles.some((obstacle) =>
		x > obstacle.minX && x < obstacle.maxX && z > obstacle.minZ && z < obstacle.maxZ
	);
}

export function stepOnFloor(floor: WalkableFloor, position: FloorPoint, dx: number, dz: number) {
	const { minX, minZ, maxX, maxZ } = floor.bounds;
	const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
	const stepX = dx / steps;
	const stepZ = dz / steps;
	const startX = position.x;
	const startZ = position.z;

	for (let step = 0; step < steps; step++) {
		const x = Math.max(minX, Math.min(maxX, position.x + stepX));
		if (!isBlocked(floor, x, position.z)) position.x = x;
		const z = Math.max(minZ, Math.min(maxZ, position.z + stepZ));
		if (!isBlocked(floor, position.x, z)) position.z = z;
	}

	return position.x !== startX || position.z !== startZ;
}

export function aisleRoute(floor: WalkableFloor, position: FloorPoint, targetZ: number): FloorPoint[] {
	const left = Math.min(position.x, 0);
	const right = Math.max(position.x, 0);
	let aisleZ = position.z;

	// The bays share a clear center aisle. Pass the end of furniture before crossing into it.
	for (const obstacle of floor.obstacles) {
		if (obstacle.maxX <= left || obstacle.minX >= right || aisleZ <= obstacle.minZ || aisleZ >= obstacle.maxZ) continue;
		aisleZ = targetZ < position.z ? obstacle.minZ - 0.025 : obstacle.maxZ + 0.025;
	}

	return [{ x: position.x, z: aisleZ }, { x: 0, z: aisleZ }, { x: 0, z: targetZ }];
}
