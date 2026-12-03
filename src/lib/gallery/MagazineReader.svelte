<script lang="ts">
	import { MAGAZINES, type Magazine } from './magazines';

	type Props = {
		panel: Magazine | 'index' | null;
		preserveSelection: boolean;
		onClose: () => void;
		onBrowse: () => void;
		onSelect: (magazine: Magazine) => void;
	};

	let { panel, preserveSelection, onClose, onBrowse, onSelect }: Props = $props();
	let dialog = $state<HTMLDialogElement>();
	let closeButton = $state<HTMLButtonElement>();
	let selection = $state<HTMLUListElement>();
	let pageIndex = $state(0);
	let selectedIssue: number | undefined;
	let selectionScroll = 0;
	const magazine = $derived(panel && panel !== 'index' ? panel : null);
	const page = $derived(magazine?.pages[pageIndex] ?? magazine?.pages[0]);

	$effect(() => {
		if (!dialog) return;
		if (panel) {
			pageIndex = 0;
			if (!dialog.open) dialog.showModal();
			dialog.scrollTop = 0;
			if (panel === 'index' && selection) {
				selection.scrollTop = selectionScroll;
				const selectedButton = selection.querySelector<HTMLButtonElement>('button[data-issue="' + selectedIssue + '"]');
				(selectedButton ?? closeButton)?.focus({ preventScroll: true });
			} else {
				closeButton?.focus({ preventScroll: true });
			}
		} else {
			if (dialog.open) dialog.close();
			if (!preserveSelection) {
				selectedIssue = undefined;
				selectionScroll = 0;
			}
		}
	});

	function pick(item: Magazine) {
		selectedIssue = item.issue;
		selectionScroll = selection?.scrollTop ?? 0;
		onSelect(item);
	}

	function turn(direction: number) {
		if (!magazine) return;
		pageIndex = Math.max(0, Math.min(magazine.pages.length - 1, pageIndex + direction));
	}

	function handleKeys(event: KeyboardEvent) {
		if (!magazine || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
		event.preventDefault();
		turn(event.key === 'ArrowRight' ? 1 : -1);
	}
</script>

<dialog
	bind:this={dialog}
	class:reader={Boolean(magazine)}
	aria-labelledby="magazine-title"
	oncancel={(event) => { event.preventDefault(); onClose(); }}
	onpointerdown={(event) => { if (event.target === dialog) onClose(); }}
	onkeydown={handleKeys}
>
	{#if panel}
		<div class="reading-room">
			<header>
				<div>
					<h2 id="magazine-title">{magazine?.title ?? 'Choose a magazine'}</h2>
					<p class="issue-detail">{magazine ? 'Issue ' + magazine.issue : MAGAZINES.length + ' issues on the reading table'}</p>
				</div>
				<div class="header-actions">
					{#if magazine}
						<button type="button" class="all-magazines" onclick={onBrowse}>All magazines</button>
					{/if}
					<button type="button" class="close" aria-label="Close magazines" bind:this={closeButton} onclick={onClose}>
						<span aria-hidden="true">×</span>
					</button>
				</div>
			</header>

			{#if magazine && page}
				<div class="book">
					<div class="cover" style:--cover={magazine.cover} style:--ink={magazine.ink} aria-hidden="true">
						<span class="arch"></span>
						{#each magazine.coverTitle as line (line)}
							<span class="cover-line">{line}</span>
						{/each}
						<span class="cover-credit">RVA Museum</span>
					</div>
					<div class="paper" aria-live="polite">
						<h3>{page.heading}</h3>
						{#each page.paragraphs as paragraph (paragraph)}
							<p>{paragraph}</p>
						{/each}
					</div>
				</div>
				<nav class="pagination" aria-label="Magazine pages">
					<button type="button" disabled={pageIndex === 0} onclick={() => turn(-1)}>Previous page</button>
					<span>Page {pageIndex + 1} of {magazine.pages.length}</span>
					<button type="button" disabled={pageIndex === magazine.pages.length - 1} onclick={() => turn(1)}>Next page</button>
				</nav>
			{:else}
				<ul class="selection" bind:this={selection} aria-label="Magazines on the reading table">
					{#each MAGAZINES as item (item.id)}
						<li>
							<button type="button" class="selection-item" data-issue={item.issue} onclick={() => pick(item)}>
								<span class="cover-swatch" style:--cover={item.cover} style:--ink={item.ink} aria-hidden="true">
									<span class="cover-mark"></span>
								</span>
								<span class="selection-text">
									<strong>{item.title}</strong>
									<span class="description">{item.description}</span>
									<span class="issue-number">Issue {item.issue}</span>
								</span>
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
		inset: 0;
		margin: auto;
		width: min(62rem, calc(100% - 1.5rem));
		max-width: none;
		max-height: calc(100dvh - 1.5rem);
		padding: 0;
		overflow: auto;
		border: 1px solid #ccb898;
		border-radius: 0.6rem;
		background: #f7f0e2;
		color: #332a21;
		box-shadow: 0 22px 78px #1d160ed0;
	}

	dialog::backdrop { background: #1f170fa8; backdrop-filter: blur(7px); }
	dialog.reader { width: min(49rem, calc(100% - 1.5rem)); }
	dialog:not(.reader) { overflow: hidden; }
	.reading-room { padding: clamp(0.9rem, 3vw, 1.65rem); }
	dialog:not(.reader) .reading-room {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		max-height: min(44rem, calc(100dvh - 1.5rem - 2px));
	}

	header { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.9rem; }
	h2 { font: 400 clamp(1.45rem, 4vw, 2.08rem)/1.08 Georgia, serif; }
	.issue-detail { margin-top: 0.3rem; font-size: 0.875rem; color: #66543e; }
	.header-actions { display: flex; align-items: center; gap: 0.55rem; }
	.all-magazines {
		min-height: 2.7rem;
		padding: 0 0.72rem;
		border: 1px solid #d5c2a3;
		border-radius: 0.35rem;
		font-size: 0.875rem;
		white-space: nowrap;
	}
	.all-magazines:hover { background: #e9dfcb; }
	.close {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.7rem;
		height: 2.7rem;
		border: 1px solid #d5c2a3;
		border-radius: 50%;
		font: 1.65rem/1 Georgia, serif;
	}

	.book {
		display: grid;
		grid-template-columns: minmax(10rem, 0.92fr) 1.45fr;
		border: 1px solid #b09773;
		border-radius: 0.28rem;
		overflow: hidden;
		box-shadow: 0 5px 22px #4230202d;
	}

	.cover {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		min-height: 20rem;
		margin: 0;
		padding: 1.35rem 0.95rem;
		outline: 1px solid var(--ink);
		outline-offset: -0.67rem;
		background: linear-gradient(90deg, #ffffff15, transparent 9%, transparent 94%, #12090340), var(--cover);
		color: var(--ink);
		text-align: center;
	}

	.arch { width: 1.65rem; height: 1.95rem; margin-bottom: 1.15rem; border: 1px solid; border-radius: 1rem 1rem 0 0; }
	.cover-line { font: 400 clamp(1.5rem, 4vw, 2.25rem)/1.08 Georgia, serif; }
	.cover-credit { margin-top: 1.2rem; font-size: 0.75rem; font-weight: 600; }

	.paper {
		padding: clamp(1.1rem, 4vw, 2.1rem);
		background: linear-gradient(90deg, #d5bd922b, transparent 14%), #fbf5e7;
	}

	h3 { margin-bottom: 0.9rem; font: 400 clamp(1.45rem, 3vw, 1.95rem)/1.1 Georgia, serif; }
	.paper p { margin-top: 0.8rem; font: 400 1.05rem/1.62 Georgia, serif; }

	.pagination { display: flex; align-items: center; justify-content: space-between; gap: 0.55rem; margin-top: 0.8rem; }
	.pagination span { font-size: 0.875rem; }
	.pagination button {
		min-height: 2.65rem;
		padding: 0 0.7rem;
		border: 1px solid #d5c2a3;
		border-radius: 0.35rem;
		font-size: 0.875rem;
	}
	.pagination button:disabled { opacity: 0.45; cursor: default; }
	.pagination button:hover:not(:disabled), .close:hover, .selection-item:hover { background: #e9dfcb; }

	.selection {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.58rem;
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		scrollbar-color: #9c8766 transparent;
		scrollbar-gutter: stable;
		padding: 0.14rem 0.36rem 0.18rem 0.16rem;
	}
	.selection-item {
		display: flex;
		align-items: center;
		gap: 0.62rem;
		width: 100%;
		height: 100%;
		min-height: 6.2rem;
		padding: 0.58rem;
		border: 1px solid #dbcab0;
		border-radius: 0.35rem;
		text-align: left;
	}

	.cover-swatch {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.7rem;
		height: 3.7rem;
		outline: 1px solid var(--ink);
		outline-offset: -0.26rem;
		background: linear-gradient(90deg, #24140945, transparent 20%), var(--cover);
		color: var(--ink);
		box-shadow: 1px 2px 4px #2b1c2238;
	}
	.cover-mark { width: 0.76rem; height: 1rem; border: 1px solid; border-radius: 0.5rem 0.5rem 0 0; }
	.selection-text { display: grid; gap: 0.2rem; min-width: 0; }
	.selection-text strong { font: 400 1.075rem/1.15 Georgia, serif; }
	.selection-text .description { font-size: 0.8125rem; line-height: 1.28; color: #654f37; }
	.issue-number { font-size: 0.75rem; font-weight: 600; color: #66543e; }

	@media (max-width: 820px) { .selection { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

	@media (max-width: 580px) {
		.selection { grid-template-columns: 1fr; }
		.book { grid-template-columns: 1fr; }
		.cover { display: none; }
		.paper { min-height: 14rem; }
	}

	@media (max-width: 390px) {
		.header-actions { gap: 0.33rem; }
		.all-magazines { padding-inline: 0.45rem; font-size: 0.8125rem; }
		.pagination { gap: 0.35rem; }
		.pagination button { padding: 0 0.43rem; font-size: 0.8125rem; }
	}
</style>
