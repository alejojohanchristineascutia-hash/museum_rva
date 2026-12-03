import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Exhibit } from './exhibits';
import type { Magazine } from './magazines';

function randomSource(seed: number) {
	return () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
}

function canvas2d(width: number, height = width) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('Canvas 2D is unavailable');
	return { canvas, context };
}

export function texture(canvas: HTMLCanvasElement) {
	const map = new CanvasTexture(canvas);
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 8;
	return map;
}

export function plasterTexture([red, green, blue]: readonly [number, number, number]) {
	const size = 512;
	const { canvas, context } = canvas2d(size);
	const random = randomSource(912);
	const image = context.createImageData(size, size);

	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const i = (y * size + x) * 4;
			const mottling = Math.sin(x / 17 + Math.cos(y / 38)) * 1.5 + (random() - 0.5) * 13;
			image.data[i] = red + mottling;
			image.data[i + 1] = green + mottling;
			image.data[i + 2] = blue + mottling;
			image.data[i + 3] = 255;
		}
	}

	context.putImageData(image, 0, 0);
	const map = texture(canvas);
	map.wrapS = map.wrapT = RepeatWrapping;
	map.repeat.set(7, 1.4);
	return map;
}

export function oakFloorTexture() {
	const size = 768;
	const { canvas, context } = canvas2d(size);
	const random = randomSource(27);
	const colors = ['#91653f', '#9e7048', '#a77a4f', '#89603c', '#a17246', '#936841'];
	const width = 64;
	const length = 192;
	context.fillStyle = '#35241a';
	context.fillRect(0, 0, size, size);

	for (let column = 0; column < size / width; column++) {
		const x = column * width;
		const offset = (column % 4) * length / 4;
		for (let y = offset - length; y < size; y += length) {
			context.save();
			context.beginPath();
			context.rect(x + 0.6, y + 0.9, width - 1.3, length - 1.7);
			context.clip();
			context.fillStyle = colors[Math.floor(random() * colors.length)];
			context.fillRect(x, y, width, length);

			for (let line = 0; line < 84; line++) {
				const grainX = x + random() * width;
				const grainY = y + random() * length;
				const grainLength = 10 + random() * 133;
				const curve = (random() - 0.5) * 6;
				context.strokeStyle = random() > 0.28 ? '#34211920' : '#f8cb8d29';
				context.lineWidth = 0.35 + random() * 0.9;
				context.beginPath();
				context.moveTo(grainX, grainY);
				context.bezierCurveTo(grainX + curve, grainY + grainLength / 3,
					grainX - curve, grainY + grainLength * 0.7, grainX, grainY + grainLength);
				context.stroke();
			}

			context.fillStyle = '#e7b98340';
			context.fillRect(x + 1, y, 1, length);
			context.restore();
		}
	}

	const map = texture(canvas);
	map.wrapS = map.wrapT = RepeatWrapping;
	map.repeat.set(2, 4.5);
	return map;
}

export function tiledFloorTexture(style: 'skylight' | 'garden' | 'foyer') {
	const size = 768;
	const { canvas, context } = canvas2d(size);
	const random = randomSource(style === 'garden' ? 75 : 26);
	const finishes = {
		garden: { stones: ['#b18b69', '#ac8460', '#ba9870', '#bd987b', '#b99372'], joint: '#8d6e54' },
		skylight: { stones: ['#6d7b80', '#78858a', '#707b82', '#737f82', '#7b878c'], joint: '#505f65' },
		foyer: { stones: ['#b5a18a', '#c5af94', '#bca486', '#c4af96', '#b7a38d'], joint: '#97836b' }
	};
	const { stones, joint } = finishes[style];
	const tile = size / 4;
	context.fillStyle = joint;
	context.fillRect(0, 0, size, size);

	for (let row = 0; row < 4; row++) {
		for (let column = 0; column < 4; column++) {
			const x = column * tile;
			const y = row * tile;
			context.fillStyle = stones[Math.floor(random() * stones.length)];
			context.fillRect(x + 1.8, y + 1.8, tile - 3.6, tile - 3.6);
			context.fillStyle = '#fff7db26';
			context.fillRect(x + 2, y + 2, tile - 4, 1.5);
			context.fillRect(x + 2, y + 2, 1.5, tile - 4);

			for (let i = 0; i < 430; i++) {
				context.fillStyle = random() > 0.5 ? '#2b24191e' : '#f5ebd62b';
				const grain = 0.4 + random() ** 3 * 2.6;
				context.fillRect(x + 4 + random() * (tile - 8), y + 4 + random() * (tile - 8), grain, grain * 0.76);
			}
		}
	}

	const map = texture(canvas);
	map.wrapS = map.wrapT = RepeatWrapping;
	map.repeat.set(2.25, style === 'foyer' ? 3.25 : 6.75);
	return map;
}

export function featherTexture() {
	const { canvas, context } = canvas2d(128);
	const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
	gradient.addColorStop(0, '#ffffff');
	gradient.addColorStop(0.56, '#ffffff70');
	gradient.addColorStop(1, '#ffffff00');
	context.fillStyle = gradient;
	context.fillRect(0, 0, 128, 128);
	return texture(canvas);
}

export function placeholderArtwork(exhibit: Exhibit) {
	const width = 720;
	const height = 500;
	const { canvas, context } = canvas2d(width, height);
	const [base, light, ink] = exhibit.palette;
	const gradient = context.createLinearGradient(32, height, width, 0);
	gradient.addColorStop(0, base);
	gradient.addColorStop(1, light);
	context.fillStyle = gradient;
	context.fillRect(0, 0, width, height);

	const random = randomSource(Number(exhibit.id) * 1667);
	const grains = context.getImageData(0, 0, width, height);
	for (let i = 0; i < grains.data.length; i += 4) {
		const grain = (random() - 0.5) * 14;
		grains.data[i] += grain;
		grains.data[i + 1] += grain;
		grains.data[i + 2] += grain;
	}
	context.putImageData(grains, 0, 0);

	const variant = Number(exhibit.id);
	context.fillStyle = ink;
	context.globalAlpha = 0.36;
	context.beginPath();
	context.arc(225 + (variant % 3) * 132, 163 + (variant % 2) * 29, 54 + (variant % 3) * 15, 0, Math.PI * 2);
	context.fill();

	for (let i = 0; i < 22; i++) {
		const offset = i * 10.5;
		const turn = variant % 2 === 0 ? -1 : 1;
		context.globalAlpha = 0.22 + i * 0.011;
		context.strokeStyle = ink;
		context.lineWidth = 1.1;
		context.beginPath();
		context.moveTo(-40, 323 + offset * 0.56);
		context.bezierCurveTo(134, 204 + turn * 48 + offset, 235, 425 + offset * 0.55, 442, 304 + offset * 0.7);
		context.bezierCurveTo(560, 223 - turn * 24 + offset, 608, 198 + offset, 760, 256 + offset);
		context.stroke();
	}

	context.globalAlpha = 0.55;
	context.strokeStyle = ink;
	context.lineWidth = 1;
	context.strokeRect(26, 26, width - 52, height - 52);
	return canvas;
}

export function roomSignTexture(destination: string, heading: string, color: string) {
	const { canvas, context } = canvas2d(768, 220);
	context.textAlign = 'center';
	context.fillStyle = color;
	context.font = '600 22px Arial, sans-serif';
	context.fillText(heading, 384, 74);
	context.font = '54px Georgia, serif';
	context.fillText(destination, 384, 137, 580);
	context.fillRect(85, 71, 110, 2);
	context.fillRect(573, 71, 110, 2);
	return texture(canvas);
}

export function magazineCoverTexture(magazine: Magazine) {
	const { canvas, context } = canvas2d(480, 604);
	context.fillStyle = magazine.cover;
	context.fillRect(0, 0, 480, 604);
	context.strokeStyle = magazine.ink;
	context.lineWidth = 3;
	context.strokeRect(27, 28, 426, 548);
	context.globalAlpha = 0.55;
	context.strokeRect(39, 40, 402, 524);
	context.globalAlpha = 1;

	for (const radius of [38, 25]) {
		context.beginPath();
		context.moveTo(240 - radius, 202);
		context.lineTo(240 - radius, 144);
		context.arc(240, 144, radius, Math.PI, 0);
		context.lineTo(240 + radius, 202);
		context.closePath();
		context.stroke();
	}

	context.fillStyle = magazine.ink;
	context.textAlign = 'center';
	context.font = magazine.coverTitle.length > 1 ? '65px Georgia, serif' : '52px Georgia, serif';
	const titleLines: string[] = [];
	for (const section of magazine.coverTitle) {
		let line = '';
		for (const word of section.split(' ')) {
			const candidate = line ? line + ' ' + word : word;
			if (line && context.measureText(candidate).width > 370) {
				titleLines.push(line);
				line = word;
			} else {
				line = candidate;
			}
		}
		titleLines.push(line);
	}
	for (const [index, line] of titleLines.entries()) {
		context.fillText(line, 240, 341 + (index - (titleLines.length - 1) / 2) * 67, 370);
	}
	context.fillRect(191, 454, 98, 2);
	context.font = '600 22px Arial, sans-serif';
	context.fillText('R V A   M U S E U M', 240, 509);
	return texture(canvas);
}

export function tableSignTexture() {
	const { canvas, context } = canvas2d(384, 88);
	context.fillStyle = '#d9b471';
	context.fillRect(0, 0, 384, 88);
	context.strokeStyle = '#77592c';
	context.strokeRect(8, 8, 368, 72);
	context.fillStyle = '#412b20';
	context.textAlign = 'center';
	context.font = '600 30px Georgia, serif';
	context.fillText('M A G A Z I N E S', 192, 56, 345);
	return texture(canvas);
}

export function labelTexture(exhibit: Exhibit) {
	const { canvas, context } = canvas2d(360, 164);
	context.fillStyle = '#ece1c8';
	context.fillRect(0, 0, 360, 164);
	context.fillStyle = '#aa8960';
	context.fillRect(26, 28, 2, 108);
	context.fillStyle = '#493628';
	context.font = '33px Georgia, serif';
	context.fillText(exhibit.title, 45, 72, 288);
	context.font = '21px Arial, sans-serif';
	context.fillText(exhibit.image ? 'RVA MUSEUM' : 'ARTWORK PLACEHOLDER', 45, 109, 288);
	return texture(canvas);
}
