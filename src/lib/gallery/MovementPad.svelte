<script lang="ts">
	import type { MoveInput } from './walking';

	let { onMove }: { onMove: (input: MoveInput) => void } = $props();
	let pad = $state<HTMLDivElement>();
	let input = $state<MoveInput>({ right: 0, forward: 0 });
	let drag = $state<{ id: number; x: number; y: number; radius: number } | null>(null);

	function move(event: PointerEvent) {
		if (!drag || drag.id !== event.pointerId) return;
		const dx = event.clientX - drag.x;
		const dy = event.clientY - drag.y;
		const distance = Math.hypot(dx, dy);
		const scale = distance < 3 ? 0 : 1 / Math.max(drag.radius, distance);
		input = { right: dx * scale, forward: -dy * scale };
		onMove(input);
	}

	function start(event: PointerEvent) {
		if (!pad || drag || event.button !== 0) return;
		event.preventDefault();
		const bounds = pad.getBoundingClientRect();
		pad.setPointerCapture(event.pointerId);
		drag = {
			id: event.pointerId,
			x: bounds.left + bounds.width / 2,
			y: bounds.top + bounds.height / 2,
			radius: bounds.width * 0.34
		};
		move(event);
	}

	function stop(event?: PointerEvent) {
		if (!drag || (event && drag.id !== event.pointerId)) return;
		drag = null;
		input = { right: 0, forward: 0 };
		onMove(input);
	}
</script>

<svelte:window onblur={() => stop()} />

<div
	class="pad"
	class:active={Boolean(drag)}
	bind:this={pad}
	title="Drag to move"
	aria-hidden="true"
	onpointerdown={start}
	onpointermove={move}
	onpointerup={stop}
	onpointercancel={stop}
	onlostpointercapture={stop}
>
	<div class="stick" style:--x={input.right * 1.05 + 'rem'} style:--y={input.forward * -1.05 + 'rem'}></div>
	<span>Move</span>
</div>

<style>
	.pad {
		position: relative;
		flex: none;
		width: 4.3rem;
		height: 4.3rem;
		border: 1px solid var(--hud-border);
		border-radius: 50%;
		background: #26221ede;
		box-shadow: 0 8px 28px #211b1650, inset 0 0 0 0.3rem #e3c89810;
		backdrop-filter: blur(12px);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}

	.pad.active { cursor: grabbing; }
	.pad:hover, .pad.active { border-color: #e4c693a0; }

	.stick {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 1.58rem;
		height: 1.58rem;
		border: 1px solid #fff2d4a0;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 30%, #fcf0d9, #c5aa80);
		box-shadow: 0 2px 7px #17110ecc;
		transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y)));
		transition: transform 130ms ease-out;
		pointer-events: none;
	}

	.active .stick { transition: none; }
	span {
		position: absolute;
		right: 0;
		bottom: 0.39rem;
		left: 0;
		color: var(--hud-muted);
		font-size: 0.64rem;
		font-weight: 550;
		text-align: center;
		pointer-events: none;
	}
</style>
