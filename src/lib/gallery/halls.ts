import type { HallId } from './exhibits';

export type HallEnd = 'entrance' | 'exit';

export type GalleryCommand = { type: 'walk'; z: number } | { type: 'turn' };

export type GalleryView = { facingExit: boolean; nearDoor: HallEnd | null };

export type RoomId = HallId | 'foyer';
export type Room = { id: RoomId; name: string; background: string };

export const HALLS = [
	{ id: 'main', name: 'Main Hall', background: '#d4bfa1' },
	{ id: 'skylight', name: 'Skylight Gallery', background: '#b2c2c4' },
	{ id: 'salon', name: 'The Salon', background: '#5d3437' },
	{ id: 'garden', name: 'Garden Hall', background: '#bbc1a1' }
] as const satisfies readonly { id: HallId; name: string; background: string }[];

export const ROOMS = [
	{ id: 'foyer', name: 'Entrance Foyer', background: '#c4ab8f' },
	...HALLS
] as const satisfies readonly Room[];

const HALL_STOPS = [
	{ z: 4.5, label: 'Entrance' },
	{ z: -0.7, label: 'First bay' },
	{ z: -6.1, label: 'Second bay' },
	{ z: -11.5, label: 'Third bay' },
	{ z: -16.9, label: 'End of hall' }
];

const FOYER_STOPS = [
	{ z: 4.5, label: 'Entrance' },
	{ z: 2.25, label: 'Magazine table' },
	{ z: -2.9, label: 'Main Hall door' }
];

export function stopsFor(id: RoomId) {
	return id === 'foyer' ? FOYER_STOPS : HALL_STOPS;
}

type Finish = {
	plaster: readonly [number, number, number];
	trim: string;
	edge: string;
	inset: string;
	ceiling: string;
	framing: readonly [back: string, edge: string, metal: string, mat: string];
	bench: string;
	floorTint: string;
	skyLight: string;
	bounceLight: string;
	ambient: number;
	light: string;
	lamp: number;
	door: readonly [panel: string, raised: string, shadow: string];
	sign: string;
};

export const FINISHES: Record<RoomId, Finish> = {
	foyer: {
		plaster: [218, 199, 170], trim: '#d0b191', edge: '#ecd3aa', inset: '#a18667', ceiling: '#a28c70',
		framing: ['#402b22', '#714735', '#c09a5d', '#eee0be'], bench: '#6c5748', floorTint: '#ffffff',
		skyLight: '#fff1db', bounceLight: '#b59a7f', ambient: 2.3, light: '#ffdeb0', lamp: 32,
		door: ['#454b3e', '#59604c', '#33362f'], sign: '#594231'
	},
	main: {
		plaster: [229, 217, 193], trim: '#d7c5a6', edge: '#e8d4b0', inset: '#ad9475', ceiling: '#c8b294',
		framing: ['#3b2621', '#603c2b', '#b18a52', '#e3d4b5'], bench: '#59554a', floorTint: '#ffffff',
		skyLight: '#fff3e0', bounceLight: '#a9957d', ambient: 2.1, light: '#ffe6c4', lamp: 23,
		door: ['#36413f', '#47514b', '#342c29'], sign: '#644f36'
	},
	skylight: {
		plaster: [220, 230, 230], trim: '#d4dbd7', edge: '#eff2e8', inset: '#8d9b9c', ceiling: '#aebfbe',
		framing: ['#262f32', '#47575a', '#788a88', '#f3efe3'], bench: '#b6b7a8', floorTint: '#ffffff',
		skyLight: '#e2f3ff', bounceLight: '#93a7b2', ambient: 2.35, light: '#e1f2ff', lamp: 27,
		door: ['#314b58', '#46646c', '#273437'], sign: '#34474c'
	},
	salon: {
		plaster: [104, 43, 57], trim: '#512f2b', edge: '#99704b', inset: '#4c242f', ceiling: '#472931',
		framing: ['#2e1c25', '#604132', '#d5a362', '#e5cba5'], bench: '#653645', floorTint: '#9f776c',
		skyLight: '#ffe4cc', bounceLight: '#976b5b', ambient: 1.95, light: '#ffcf99', lamp: 34,
		door: ['#472d2e', '#6a4139', '#2b1e22'], sign: '#f0cb91'
	},
	garden: {
		plaster: [177, 186, 151], trim: '#a5a985', edge: '#e1caa4', inset: '#77856a', ceiling: '#b8b694',
		framing: ['#524537', '#796448', '#b3986f', '#f1e8c9'], bench: '#64785b', floorTint: '#ffffff',
		skyLight: '#fffee4', bounceLight: '#a9b48b', ambient: 2.55, light: '#fff0bc', lamp: 23,
		door: ['#667963', '#7a8a70', '#485747'], sign: '#415344'
	}
};
