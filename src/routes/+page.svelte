<script lang="ts">
	import { asset } from '$app/paths';
	import { Canvas } from '@threlte/core';
	import { onMount } from 'svelte';
	import { ACESFilmicToneMapping } from 'three';
	import GalleryDialog from '../lib/gallery/GalleryDialog.svelte';
	import GalleryScene from '../lib/gallery/GalleryScene.svelte';
	import MagazineReader from '../lib/gallery/MagazineReader.svelte';
	import MovementPad from '../lib/gallery/MovementPad.svelte';
	import { EXHIBITS, type Exhibit } from '../lib/gallery/exhibits';
	import { HALLS, ROOMS, stopsFor, type GalleryCommand, type GalleryView, type HallEnd } from '../lib/gallery/halls';
	import type { MagazineInspection, MagazineMotion } from '../lib/gallery/magazine-display';
	import type { Magazine } from '../lib/gallery/magazines';
	import type { MoveInput } from '../lib/gallery/walking';

	let museum = $state<HTMLElement>();
	let viewport = $state<HTMLDivElement>();
	let fullscreenAvailable = $state(false);
	let fullscreen = $state(false);
	let fullscreenMessage = $state('');
	const musicVolume = 0.1;
	let music = $state<HTMLAudioElement>();
	let musicPlaying = $state(false);
	let musicMessage = $state('');
	let musicContext: AudioContext | undefined;
	let musicStarted = false;
	let roomIndex = $state(0);
	let stop = $state(0);
	let arrival = $state<HallEnd>('entrance');
	let command = $state<GalleryCommand | null>(null);
	let moveInput = $state<MoveInput>({ right: 0, forward: 0 });
	let view = $state<GalleryView>({ facingExit: true, nearDoor: 'entrance' });
	let panel = $state<Exhibit | 'index' | null>(null);
	let magazinePanel = $state<Magazine | 'index' | null>(null);
	let inspection = $state<MagazineInspection | null>(null);
	let hoveredMagazine = $state<Magazine | null>(null);
	let openMagazineButton = $state<HTMLButtonElement>();
	let sceneUnavailable = $state(false);
	let reopenPicker = false;
	const room = $derived(ROOMS[roomIndex]);
	const foyer = $derived(room.id === 'foyer');
	const destinations = $derived({
		entrance: ROOMS[adjacentIndex('entrance')].name,
		exit: ROOMS[adjacentIndex('exit')].name
	});
	const exhibits = $derived(room.id === 'foyer' ? [] : EXHIBITS[room.id]);
	const stops = $derived(stopsFor(room.id));
	const browseLabel = $derived(foyer ? 'Browse magazines' : 'Browse frames');
	const selectionHint = $derived(foyer ? 'Pick a magazine from the stack' : 'Select a frame to view it');
	const activeDoor = $derived(view.nearDoor === (view.facingExit ? 'exit' : 'entrance') ? view.nearDoor : null);
	const atBack = $derived(view.nearDoor !== null && activeDoor === null);
	const inspectReady = $derived(inspection?.phase === 'ready' && magazinePanel === null);

	$effect(() => {
		if (inspectReady) openMagazineButton?.focus({ preventScroll: true });
	});

	onMount(() => {
		fullscreenAvailable = document.fullscreenEnabled && typeof museum?.requestFullscreen === 'function';
		const updateFullscreen = () => {
			fullscreen = document.fullscreenElement === museum;
			fullscreenMessage = '';
		};
		document.addEventListener('fullscreenchange', updateFullscreen);
		return () => {
			document.removeEventListener('fullscreenchange', updateFullscreen);
			music?.pause();
			void musicContext?.close().catch(() => {});
		};
	});

	async function toggleFullscreen() {
		if (!museum) return;
		fullscreenMessage = '';
		try {
			if (document.fullscreenElement === museum) await document.exitFullscreen();
			else await museum.requestFullscreen();
		} catch {
			fullscreenMessage = 'Use your browser’s fullscreen command.';
		}
	}

	function playMusic() {
		if (!music) return;
		musicStarted = true;
		musicMessage = '';
		if (!musicContext && typeof AudioContext === 'function') {
			// A gain node keeps the level low on devices that ignore the element's volume.
			musicContext = new AudioContext();
			const gain = musicContext.createGain();
			gain.gain.value = musicVolume;
			musicContext.createMediaElementSource(music).connect(gain).connect(musicContext.destination);
		} else if (!musicContext) {
			music.volume = musicVolume;
		}
		void musicContext?.resume().catch(() => {});
		void music.play().catch((error: DOMException) => {
			if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') {
				musicMessage = 'Background music is unavailable.';
			}
		});
	}

	function startMusicOnFirstClick() {
		if (!musicStarted) playMusic();
	}

	function toggleMusic() {
		if (music && !music.paused) music.pause();
		else playMusic();
	}

	function adjacentIndex(end: HallEnd) {
		return (roomIndex + (end === 'exit' ? 1 : -1) + ROOMS.length) % ROOMS.length;
	}

	function walk(direction: number) {
		const next = Math.min(stops.length - 1, Math.max(0, stop + (view.facingExit ? direction : -direction)));
		stop = next;
		command = { type: 'walk', z: stops[next].z };
	}

	function openFrame(exhibit: Exhibit) {
		panel = exhibit;
	}

	function browseMagazines() {
		magazinePanel = 'index';
	}

	function inspectMagazine(magazine: Magazine) {
		if (sceneUnavailable) {
			magazinePanel = magazine;
			return;
		}
		hoveredMagazine = null;
		magazinePanel = null;
		inspection = { magazine, phase: 'lifting' };
	}

	function placeBack(browse = false) {
		if (!inspection || inspection.phase === 'returning') return;
		reopenPicker = browse;
		magazinePanel = null;
		inspection = { magazine: inspection.magazine, phase: 'returning' };
	}

	function settleMagazine(phase: Exclude<MagazineMotion, 'ready'>) {
		if (!inspection || inspection.phase !== phase) return;
		if (phase === 'lifting') {
			inspection = { magazine: inspection.magazine, phase: 'ready' };
			return;
		}
		inspection = null;
		if (reopenPicker) browseMagazines();
		else viewport?.focus({ preventScroll: true });
		reopenPicker = false;
	}

	function handleInspectKeys(event: KeyboardEvent) {
		if (event.key === 'Escape' && inspection && !magazinePanel) {
			event.preventDefault();
			placeBack();
		}
	}

	function handleSceneError() {
		sceneUnavailable = true;
		if (inspection) {
			magazinePanel = inspection.magazine;
			inspection = null;
		}
	}

	function browseRoom() {
		if (foyer) browseMagazines();
		else panel = 'index';
	}

	function useDoor(end: HallEnd) {
		const onward = end === 'exit';
		const next = adjacentIndex(end);
		arrival = onward ? 'entrance' : 'exit';
		stop = onward ? 0 : stopsFor(ROOMS[next].id).length - 1;
		command = null;
		moveInput = { right: 0, forward: 0 };
		view = { facingExit: onward, nearDoor: arrival };
		panel = null;
		magazinePanel = null;
		inspection = null;
		hoveredMagazine = null;
		roomIndex = next;
		viewport?.focus({ preventScroll: true });
	}
</script>

<svelte:window onkeydown={handleInspectKeys} onclick={startMusicOnFirstClick} />

<svelte:head>
	<title>RVA Museum · {room.name}</title>
	<meta name="description" content="Choose a magazine in the entrance foyer, then explore four galleries at the RVA Museum." />
	<meta name="theme-color" content="#25221e" />
</svelte:head>

<main class="museum" class:inspecting={Boolean(inspection)} bind:this={museum} style:--stage-color={room.background}>
	<audio src={asset('audio/ang-pasko-ay-sumapit.mp3')} loop preload="none"
		bind:this={music} onplay={() => (musicPlaying = true)} onpause={() => (musicPlaying = false)}></audio>
	<header class="masthead" inert={inspection !== null}>
		<div class="brand glass">
			<span class="brand-mark" aria-hidden="true"><i></i></span>
			<div class="brand-detail">
				<h1>RVA Museum</h1>
				<div class="room" aria-live="polite">
					<span class="room-name">{room.name}</span>
					{#if !foyer}
						<span class="room-count" aria-label={'Hall ' + roomIndex + ' of ' + HALLS.length}>
							{roomIndex} / {HALLS.length}
						</span>
					{/if}
				</div>
			</div>
		</div>
		<div class="toolbox">
			<div class="tools glass">
				<button type="button" class="catalogue" aria-label={browseLabel} title={browseLabel} onclick={browseRoom}>
					<span class="grid-icon" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
					<span class="catalogue-label">{browseLabel}</span>
				</button>
				<button type="button" class="music" aria-label="Background music" aria-pressed={musicPlaying}
					title={musicPlaying ? 'Pause music' : 'Play music'} onclick={toggleMusic}>
					<span aria-hidden="true">♫</span>
				</button>
				{#if fullscreenAvailable}
					<button type="button" class="fullscreen"
						aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
						title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
						onclick={toggleFullscreen}>
						<span class="fullscreen-icon" class:exit-fullscreen={fullscreen} aria-hidden="true">
							<i></i><i></i><i></i><i></i>
						</span>
					</button>
				{/if}
			</div>
			{#if fullscreenMessage || musicMessage}
				<p class="tool-notice glass" role="status">{fullscreenMessage || musicMessage}</p>
			{/if}
		</div>
	</header>

	<div class="stage">
		<div class="viewport" role="region" aria-label={'3D view of ' + room.name} aria-describedby="gallery-controls" tabindex="-1" bind:this={viewport}>
			{#if viewport}
				<svelte:boundary onerror={handleSceneError}>
					<Canvas toneMapping={ACESFilmicToneMapping} dpr={[1, 1.65]} shadows={false}>
						{#key room.id}
							<GalleryScene
								{viewport}
								{room}
								{destinations}
								{arrival}
								{command}
								{moveInput}
								{inspection}
								paused={panel !== null || magazinePanel !== null || inspection !== null}
								onOpen={openFrame}
								onInspectMagazine={inspectMagazine}
								onHoverMagazine={(magazine) => { hoveredMagazine = magazine; }}
								onMagazineSettled={settleMagazine}
								onDoor={useDoor}
								onViewChange={(updatedView) => { view = updatedView; }}
								onStopChange={(index) => { stop = index; }}
							/>
						{/key}
					</Canvas>
					{#snippet failed()}
						<div class="unavailable">
							<p>The 3D view is unavailable on this device.</p>
							<button type="button" onclick={browseRoom}>{browseLabel}</button>
							<button type="button" onclick={() => useDoor('entrance')}>Enter {destinations.entrance}</button>
							<button type="button" onclick={() => useDoor('exit')}>Enter {destinations.exit}</button>
						</div>
					{/snippet}
				</svelte:boundary>
			{/if}
		</div>

		{#key room.id}
			<div class="arrival" aria-hidden="true"></div>
		{/key}
	</div>

	<div class="navigation" inert={inspection !== null}>
		{#if activeDoor}
			<p class="door-destination glass" role="status">
				<span>{activeDoor === 'entrance' ? 'Previous room' : 'Next room'}</span>
				<strong>{destinations[activeDoor]}</strong>
			</p>
		{:else if hoveredMagazine}
			<p class="door-destination glass">
				<span>Issue {hoveredMagazine.issue}</span>
				<strong>{hoveredMagazine.title}</strong>
			</p>
		{:else}
			<p class="navigation-hint">Drag to look <span aria-hidden="true">·</span> {selectionHint}</p>
		{/if}
		<nav class="walk glass" aria-label="Walk through the room">
			<button type="button" class="turn-around" aria-label="Turn around"
				onclick={() => { command = { type: 'turn' }; }}>
				Turn<span class="turn-long">&nbsp;around</span>
			</button>
			<button type="button" class="walk-back" disabled={atBack} onclick={() => walk(-1)}>Back</button>
			<div class="location">
				<span aria-live="polite">{stops[stop].label}</span>
				<div class="stops" aria-hidden="true">
					{#each stops as position, index (position.z)}
						<i class:current={index === stop}></i>
					{/each}
				</div>
			</div>
			{#if activeDoor}
				<button type="button" class="walk-forward" aria-label={'Open door to ' + destinations[activeDoor]}
					onclick={() => { if (activeDoor) useDoor(activeDoor); }}>Open door</button>
			{:else}
				<button type="button" class="walk-forward" onclick={() => walk(1)}>Walk forward</button>
			{/if}
		</nav>
	</div>

	<div class="movement" inert={inspection !== null}>
		{#key room.id}
			<MovementPad onMove={(input) => { moveInput = input; }} />
		{/key}
		<div class="keyboard glass" aria-hidden="true">
			<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move</span>
		</div>
	</div>
	<p id="gallery-controls" class="sr-only">Use W, A, S, and D or the joystick to move. Drag or use the left and right arrow keys to look around. {selectionHint}.</p>

	{#if inspection}
		<section class="inspect-controls glass" class:inspect-ready={inspectReady}
			aria-label="Magazine preview" aria-hidden={!inspectReady} inert={!inspectReady}>
			<div>
				<h2>{inspection.magazine.title}</h2>
				<p>Issue {inspection.magazine.issue}</p>
			</div>
			<div class="inspect-actions">
				<button type="button" onclick={() => placeBack()}>Place back</button>
				<button type="button" class="open-magazine" bind:this={openMagazineButton}
					onclick={() => { if (inspection) magazinePanel = inspection.magazine; }}>Open magazine</button>
			</div>
		</section>
	{/if}

	<GalleryDialog {panel} {exhibits} onClose={() => { panel = null; }} onBrowse={() => { panel = 'index'; }} onOpen={openFrame} />
	<MagazineReader panel={magazinePanel} preserveSelection={inspection !== null}
		onClose={() => { magazinePanel = null; }}
		onBrowse={() => { if (inspection) placeBack(true); else browseMagazines(); }}
		onSelect={inspectMagazine} />
</main>

<style>
	.museum {
		--hud-text: #f8efdd;
		--hud-muted: #e0d0b2;
		--hud-border: #d8c1a05c;
		--hud-gutter: clamp(0.875rem, 2.8vw, 2.25rem);
		position: relative;
		isolation: isolate;
		width: 100%;
		height: 100vh;
		height: 100dvh;
		overflow: hidden;
		background: var(--stage-color);
		color: var(--hud-text);
	}

	.museum:fullscreen { width: 100%; height: 100%; }
	.museum:fullscreen::backdrop { background: #25221e; }

	.glass {
		border: 1px solid var(--hud-border);
		background: #26221eea;
		box-shadow: 0 8px 28px #211b1640, inset 0 1px #fff4d70f;
		backdrop-filter: blur(14px);
	}

	.masthead {
		position: absolute;
		inset: max(var(--hud-gutter), env(safe-area-inset-top))
			max(var(--hud-gutter), env(safe-area-inset-right)) auto
			max(var(--hud-gutter), env(safe-area-inset-left));
		z-index: 2;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.65rem;
		pointer-events: none;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
		padding: 0.56rem 0.95rem 0.56rem 0.56rem;
		border-radius: 0.62rem;
	}

	.brand-mark {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.6rem;
		height: 2.6rem;
		border: 1px solid #decc9b70;
		border-radius: 0.34rem;
		background: #4a4c3980;
		color: #e9d6aa;
	}

	.brand-mark i {
		position: relative;
		width: 1.04rem;
		height: 1.23rem;
		border: 1px solid currentColor;
		border-radius: 0.6rem 0.6rem 0.05rem 0.05rem;
	}

	.brand-mark i::before {
		position: absolute;
		inset: 0.21rem 0.21rem 0;
		border: 1px solid currentColor;
		border-bottom: 0;
		border-radius: 0.4rem 0.4rem 0 0;
		content: '';
	}

	.brand-detail { display: grid; gap: 0.28rem; min-width: 0; }
	.brand h1 { font: 400 1.36rem/1 Georgia, serif; letter-spacing: -0.027em; white-space: nowrap; }

	.room { display: flex; align-items: center; gap: 0.55rem; min-width: 0; }
	.room-name, .room-count { font-size: 0.8125rem; line-height: 1.1; white-space: nowrap; }
	.room-name { overflow: hidden; text-overflow: ellipsis; color: var(--hud-muted); }
	.room-count {
		flex: none;
		padding-left: 0.55rem;
		border-left: 1px solid var(--hud-border);
		color: #dec69c;
		font-variant-numeric: tabular-nums;
	}

	.toolbox { position: relative; flex: none; }
	.tools { display: flex; padding: 0.26rem; border-radius: 0.62rem; pointer-events: auto; }
	.tools button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.58rem;
		min-height: 2.65rem;
		padding: 0 0.8rem;
		border-radius: 0.34rem;
		font-size: 0.875rem;
		font-weight: 550;
		white-space: nowrap;
	}

	.tools button:hover, .walk button:not(.walk-forward):hover:not(:disabled) { background: #fff1d51f; }
	.tools button:focus-visible, .walk button:focus-visible { outline: 2px solid #f6dfaf; outline-offset: 1px; }
	.tools .music { width: 2.65rem; padding: 0; font-size: 1.2rem; }
	.tools .music[aria-pressed='false'] { color: #fff1d599; }
	.tools .fullscreen { position: relative; width: 2.65rem; margin-left: 0.3rem; padding: 0; }
	.fullscreen::before {
		position: absolute;
		left: -0.16rem;
		top: 24%;
		width: 1px;
		height: 52%;
		background: var(--hud-border);
		content: '';
	}

	.grid-icon, .fullscreen-icon {
		display: grid;
		grid-template-columns: repeat(2, 0.33rem);
		gap: 0.18rem;
	}

	.grid-icon i { width: 0.33rem; height: 0.33rem; border: 1px solid currentColor; }
	.fullscreen-icon { grid-template-columns: repeat(2, 0.38rem); gap: 0.21rem; }
	.fullscreen-icon i { width: 0.38rem; height: 0.38rem; border-top: 1.5px solid; border-left: 1.5px solid; }
	.fullscreen-icon i:nth-child(2) { rotate: 90deg; }
	.fullscreen-icon i:nth-child(3) { rotate: -90deg; }
	.fullscreen-icon i:nth-child(4) { rotate: 180deg; }
	.fullscreen-icon.exit-fullscreen i { transform: rotate(180deg); }

	.tool-notice {
		position: absolute;
		top: calc(100% + 0.5rem);
		right: 0;
		width: min(15rem, calc(100vw - 2rem));
		padding: 0.6rem 0.8rem;
		border-radius: 0.42rem;
		font-size: 0.875rem;
	}

	.stage, .viewport { position: absolute; inset: 0; }
	.stage { isolation: isolate; }
	.stage::after {
		position: absolute;
		inset: 0;
		z-index: 1;
		background: linear-gradient(180deg, #201a1436, transparent 19%, transparent 75%, #201a1468);
		pointer-events: none;
		content: '';
	}

	.arrival {
		position: absolute;
		inset: 0;
		z-index: 1;
		background: var(--stage-color);
		pointer-events: none;
		animation: arrive 380ms ease-out both;
	}

	@keyframes arrive {
		from { opacity: 0.82; }
		to { opacity: 0; }
	}

	@media (prefers-reduced-motion: reduce) { .arrival { animation: none; opacity: 0; } }

	.viewport { cursor: grab; touch-action: none; user-select: none; }
	.viewport:focus { outline: none; }
	.viewport:focus-visible { outline: 2px solid #f6e1b5; outline-offset: -3px; }
	.viewport:global(.over-interactive) { cursor: pointer; }
	.viewport:global(.dragging) { cursor: grabbing; }

	.navigation {
		position: absolute;
		inset: auto 0 max(var(--hud-gutter), env(safe-area-inset-bottom));
		z-index: 2;
		display: grid;
		justify-items: center;
		gap: 0.48rem;
		padding-inline: 0.6rem;
		pointer-events: none;
	}

	.masthead, .navigation, .movement { transition: opacity 180ms ease; }
	.inspecting .masthead, .inspecting .navigation, .inspecting .movement { opacity: 0; }

	.inspect-controls {
		position: absolute;
		left: 50%;
		bottom: max(var(--hud-gutter), env(safe-area-inset-bottom));
		z-index: 3;
		display: flex;
		align-items: center;
		gap: clamp(0.8rem, 4vw, 2.1rem);
		max-width: calc(100% - 1.4rem);
		padding: 0.68rem;
		padding-left: 1rem;
		transform: translate(-50%, 0.45rem);
		border-radius: 0.7rem;
		opacity: 0;
		transition: opacity 200ms ease, transform 200ms ease;
	}

	.inspect-controls.inspect-ready { transform: translate(-50%, 0); opacity: 1; }
	.inspect-controls h2 { font: 400 clamp(1.2rem, 2.5vw, 1.6rem)/1.12 Georgia, serif; }
	.inspect-controls p { margin-top: 0.2rem; color: var(--hud-muted); font-size: 0.8125rem; }
	.inspect-actions { display: flex; gap: 0.43rem; }
	.inspect-actions button {
		min-height: 2.7rem;
		padding-inline: 0.7rem;
		border: 1px solid var(--hud-border);
		border-radius: 0.42rem;
		font-size: 0.875rem;
		font-weight: 575;
		white-space: nowrap;
	}

	.inspect-actions button:hover { background: #fff1d51f; }
	.inspect-actions button:focus-visible { outline: 2px solid #f6dfaf; outline-offset: 2px; }
	.inspect-actions .open-magazine { background: #f3e4c8; color: #312619; }
	.inspect-actions .open-magazine:hover { background: #fff1d6; }

	@media (max-width: 530px) {
		.inspect-controls { flex-direction: column; gap: 0.65rem; padding: 0.7rem; text-align: center; }
	}

	@media (prefers-reduced-motion: reduce) {
		.masthead, .navigation, .movement, .inspect-controls { transition: none; }
	}

	.navigation-hint {
		font-size: 0.8125rem;
		font-weight: 550;
		text-shadow: 0 1px 4px #1b140b, 0 1px 12px #1b140b;
	}

	.navigation-hint span { margin-inline: 0.24rem; color: #eed2a1; }

	.door-destination {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.37rem 0.76rem;
		border-radius: 2rem;
		font-size: 0.8125rem;
		color: var(--hud-muted);
	}

	.door-destination strong { font: 400 1rem/1.15 Georgia, serif; color: var(--hud-text); }

	.walk {
		display: grid;
		grid-template-columns: auto auto minmax(5.7rem, 1fr) auto;
		align-items: center;
		gap: 0.36rem;
		max-width: 100%;
		padding: 0.38rem;
		border-radius: 0.72rem;
		pointer-events: auto;
	}

	.walk button {
		min-height: 2.65rem;
		padding: 0 0.72rem;
		border: 1px solid #dabf9852;
		border-radius: 0.42rem;
		font-size: 0.875rem;
		font-weight: 575;
		white-space: nowrap;
	}

	.walk .walk-forward {
		min-width: 7.4rem;
		background: #f3e4c8;
		color: #312619;
		box-shadow: inset 0 1px #fff5e1;
	}

	.walk .walk-forward:hover { background: #fff1d6; }
	.walk button:disabled { opacity: 0.47; cursor: default; }

	.location {
		display: grid;
		justify-items: center;
		gap: 0.42rem;
		padding-inline: 0.35rem;
		font: 400 1.02rem/1 Georgia, serif;
		white-space: nowrap;
	}

	.stops { display: flex; align-items: center; gap: 0.26rem; }
	.stops i { width: 0.23rem; height: 0.23rem; border-radius: 1rem; background: #9e8a6c; }
	.stops .current { width: 0.65rem; background: #f3d49b; }

	.movement {
		position: absolute;
		left: max(var(--hud-gutter), env(safe-area-inset-left));
		bottom: max(var(--hud-gutter), env(safe-area-inset-bottom));
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 0.52rem;
	}

	.keyboard {
		padding: 0.55rem 0.66rem;
		border-radius: 0.45rem;
		color: var(--hud-muted);
		font-size: 0.8125rem;
		pointer-events: none;
	}

	.keyboard span { display: flex; align-items: center; gap: 0.22rem; }
	.keyboard kbd {
		display: grid;
		place-items: center;
		width: 1.18rem;
		height: 1.18rem;
		border: 1px solid #dcc59a72;
		border-radius: 0.2rem;
		color: var(--hud-text);
		font: 600 0.72rem/1 system-ui, sans-serif;
	}

	.keyboard kbd:last-of-type { margin-right: 0.12rem; }

	.unavailable {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.75rem;
		padding: 1.5rem;
		background: radial-gradient(ellipse at center, #f2e3c8, #bfa480);
		color: #342c20;
		text-align: center;
		cursor: auto;
	}

	.unavailable button {
		min-height: 2.65rem;
		padding: 0 0.85rem;
		border-radius: 0.25rem;
		background: #26392e;
		color: #fff2db;
	}

	@media (max-width: 940px), (hover: none) { .keyboard { display: none; } }

	@media (max-width: 600px) {
		.movement { bottom: calc(max(var(--hud-gutter), env(safe-area-inset-bottom)) + 4.05rem); }
	}

	@media (max-width: 550px) {
		.museum { --hud-gutter: 0.7rem; }
		.brand { gap: 0.48rem; padding: 0.44rem 0.6rem 0.44rem 0.44rem; }
		.brand-mark { width: 2.25rem; height: 2.25rem; }
		.brand h1 { font-size: 1.18rem; }
		.room { gap: 0.35rem; }
		.room-name, .room-count { font-size: 0.75rem; }
		.room-count { padding-left: 0.35rem; }
		.tools .catalogue { width: 2.65rem; padding: 0; }
		.catalogue-label, .turn-long { display: none; }
		.walk { grid-template-columns: auto auto minmax(4.65rem, 1fr) auto; gap: 0.26rem; }
		.walk button { padding-inline: 0.54rem; font-size: 0.8125rem; }
		.walk .walk-forward { min-width: 6rem; }
		.location { padding-inline: 0.18rem; font-size: 0.91rem; line-height: 1.08; text-align: center; white-space: normal; }
	}

	@media (max-height: 390px) and (orientation: landscape) {
		.museum { --hud-gutter: 0.55rem; }
		.navigation { gap: 0.24rem; }
		.keyboard { display: none; }
	}
</style>
