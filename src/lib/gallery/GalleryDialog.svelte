<script lang="ts">
	import type { Exhibit } from './exhibits';
	import { placeholderArtwork } from './textures';

	type Props = {
		panel: Exhibit | 'index' | null;
		exhibits: readonly Exhibit[];
		onClose: () => void;
		onBrowse: () => void;
		onOpen: (exhibit: Exhibit) => void;
	};
	let { panel, exhibits, onClose, onBrowse, onOpen }: Props = $props();
	let dialog = $state<HTMLDialogElement>();
	let closeButton = $state<HTMLButtonElement>();
	let preview = $state<HTMLCanvasElement>();
	let failedImage = $state<string | null>(null);
	const exhibit = $derived(panel && panel !== 'index' ? panel : null);

	$effect(() => {
		if (!dialog) return;
		if (panel) {
			if (!dialog.open) dialog.showModal();
			closeButton?.focus({ preventScroll: true });
		} else if (dialog.open) {
			dialog.close();
		}
	});

	$effect(() => {
		if (!preview || !exhibit) return;
		const art = placeholderArtwork(exhibit);
		preview.width = art.width;
		preview.height = art.height;
		preview.getContext('2d')?.drawImage(art, 0, 0);
	});
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="gallery-dialog-title"
	class:artwork-dialog={Boolean(exhibit)}
	oncancel={(event) => { event.preventDefault(); onClose(); }}
	onpointerdown={(event) => { if (event.target === dialog) onClose(); }}
>
	{#if panel}
		<div class="dialog-body">
			<header class="dialog-header">
				<h2 id="gallery-dialog-title">{exhibit?.title ?? 'Browse frames'}</h2>
				<button type="button" class="close" aria-label="Close" bind:this={closeButton} onclick={onClose}>
					<span aria-hidden="true">×</span>
				</button>
			</header>

			{#if exhibit}
				<div class="artwork">
					{#if exhibit.image && failedImage !== exhibit.id}
						<img src={exhibit.image} alt={exhibit.alt ?? exhibit.title}
							onerror={() => { failedImage = exhibit?.id ?? null; }} />
					{:else}
						<div class="artwork-preview" role="img" aria-label="Abstract artwork placeholder">
							<canvas bind:this={preview} aria-hidden="true"></canvas>
						</div>
					{/if}
				</div>
				<div class="artwork-footer">
					<p>{exhibit.image ? (failedImage === exhibit.id ? 'Image unavailable' : exhibit.credit ?? '') : 'Artwork placeholder'}</p>
					<button type="button" class="browse" onclick={onBrowse}>All frames</button>
				</div>
			{:else}
				<ul class="exhibits">
					{#each exhibits as entry (entry.id)}
						<li>
							<button type="button" class="exhibit" onclick={() => onOpen(entry)}>
								<span class="swatch" style:--swatch={entry.palette[0]} style:--tint={entry.palette[1]} aria-hidden="true"></span>
								<span class="exhibit-text">
									<strong>{entry.title}</strong>
									<span>{entry.side === 'left' ? 'Left wall' : 'Right wall'} · Bay {entry.bay + 1}</span>
								</span>
								<span class="view-label">View</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</dialog>

<style>
	dialog {
		box-sizing: border-box;
		inset: 0;
		margin: auto;
		width: min(31rem, calc(100% - 2rem));
		max-height: calc(100dvh - 2rem);
		max-width: none;
		padding: 0;
		overflow: auto;
		border: 1px solid #d8c8ab;
		border-radius: 0.375rem;
		background: #f8f3e8;
		color: #2b3228;
		box-shadow: 0 22px 85px #18130eb3;
	}

	dialog::backdrop {
		background: #201a12b8;
		backdrop-filter: blur(7px);
	}

	.artwork-dialog { width: min(53rem, calc(100% - 2rem)); }
	.dialog-body { padding: clamp(1rem, 3vw, 1.8rem); }

	.dialog-header, .artwork-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.dialog-header { margin-bottom: 1rem; }
	h2 { font: 400 clamp(1.7rem, 4vw, 2.3rem)/1.05 Georgia, serif; }

	.close {
		display: grid;
		place-items: center;
		width: 2.65rem;
		height: 2.65rem;
		flex: none;
		border: 1px solid #d6c7af;
		border-radius: 50%;
		font: 1.65rem/1 Georgia, serif;
	}

	.close:hover, .browse:hover, .exhibit:hover { background: #ede5d5; }

	.artwork {
		display: grid;
		place-items: center;
		padding: clamp(0.65rem, 3vw, 1.65rem);
		border: 1px solid #d9c7a5;
		background: #eae0cb;
		box-shadow: inset 0 0 0 4px #f1e7d3;
	}

	.artwork canvas, .artwork img {
		display: block;
		max-width: 100%;
		max-height: min(60dvh, 33rem);
		width: auto;
		height: auto;
		object-fit: contain;
		box-shadow: 0 3px 12px #59422a35;
	}

	.artwork-preview { display: grid; place-items: center; max-width: 100%; }

	.artwork-footer { margin-top: 0.85rem; color: #65594a; font-size: 0.875rem; }
	.browse {
		min-height: 2.5rem;
		padding: 0 0.75rem;
		border: 1px solid #d6c7af;
		border-radius: 0.22rem;
		white-space: nowrap;
		color: #2b3228;
	}

	.exhibits { display: grid; gap: 0.38rem; list-style: none; }
	.exhibit {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		width: 100%;
		padding: 0.55rem;
		border: 1px solid #e2d7c4;
		border-radius: 0.22rem;
		text-align: left;
	}

	.swatch {
		width: 3rem;
		height: 2.4rem;
		flex: none;
		border: 3px solid #614738;
		box-shadow: inset 0 0 0 2px #f0dfbe;
		background: linear-gradient(145deg, var(--tint), var(--swatch));
	}

	.exhibit-text { display: grid; gap: 0.12rem; }
	.exhibit-text strong { font: 400 1.1rem/1.1 Georgia, serif; }
	.exhibit-text span, .view-label { font-size: 0.8125rem; color: #65594a; }
	.view-label { margin-left: auto; margin-right: 0.25rem; }
</style>
