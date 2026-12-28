<script lang="ts">
  import { resolve } from '$app/paths';
  import { readDetails } from '$lib/details';
  import { favorites } from '$lib/stores/favorites';
  import { gallerySearch } from '$lib/stores/search';
  import { onMount, tick } from 'svelte';
  import { browser } from '$app/environment';
  import { page } from '$app/stores';
  import { preloadData, pushState, replaceState } from '$app/navigation';
  import * as m from '$lib/paraglide/messages';
  import ThumbnailCard from '$lib/components/ThumbnailCard.svelte';
  import MasonryGrid from '$lib/components/MasonryGrid.svelte';
  import ArtworkView from '$lib/components/ArtworkView.svelte';
  import { thumbnailUrl } from '$lib/utils/imageUrl';
  import type { Artwork, ArtworkDetails } from '$lib/types/artwork';

  export let data;

  type SortMode = 'newest' | 'top' | 'random';

  const QUICK_TAG_LIMIT = 12;
  const sortModes: SortMode[] = ['newest', 'top', 'random'];

  const { total: collectionSize, loadError, tagCounts: counts } = data;
  let images: Artwork[] = data.images;
  let total = collectionSize;
  let offset = images.length;
  let loading = false;
  let pageFailed = false;
  let request: AbortController | undefined;
  let debounce: ReturnType<typeof setTimeout>;
  let activeFilters = '';
  let seed = '';
  let selectedTags: Set<string> = new Set();
  let sortMode: SortMode = 'newest';

  // Kept locally so ratings given in the lightbox update the cards.
  let ratingAggregates = data.ratingAggregates;

  let openPanel: 'tags' | 'sort' | null = null;
  let tagSearch = '';
  let innerWidth = 0;

  $: isLoggedIn = !!data?.user;

  onMount(() => {
    if (isLoggedIn) favorites.init();
    return () => {
      clearTimeout(debounce);
      request?.abort();
      document.documentElement.style.overflow = '';
    };
  });

  // ---- Tags ---------------------------------------------------------------

  const tagCounts = new Map<string, number>(Object.entries(counts));

  // Tags on (nearly) every work carry no information: keep them out of the
  // quick filters and off the cards. They stay available under "All tags".
  const ubiquitousTags = new Set(
    collectionSize >= 5
      ? [...tagCounts].filter(([, c]) => c >= collectionSize * 0.8).map(([t]) => t)
      : []
  );

  const tagsByFrequency = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([t]) => t);

  $: quickTags = (() => {
    const top = tagsByFrequency.filter((t) => !ubiquitousTags.has(t)).slice(0, QUICK_TAG_LIMIT);
    const extraSelected = [...selectedTags].filter((t) => !top.includes(t));
    return [...extraSelected, ...top];
  })();

  $: panelTags = tagsByFrequency.filter(
    (t) => tagSearch === '' || t.toLowerCase().includes(tagSearch.trim().toLowerCase())
  );

  function toggleTag(tag: string) {
    if (selectedTags.has(tag)) selectedTags.delete(tag);
    else selectedTags.add(tag);
    selectedTags = selectedTags;
  }

  function clearTags() {
    selectedTags = new Set();
  }

  function clearFilters() {
    selectedTags = new Set();
    gallerySearch.set('');
  }

  // ---- Filter + sort ------------------------------------------------------

  $: query = $gallerySearch.trim().toLowerCase();
  $: sortedImages = images;
  $: if (browser) changeFilters(query, selectedTags, sortMode, seed);

  function changeFilters(q: string, tags: Set<string>, sort: SortMode, shuffle: string) {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    for (const tag of tags) params.append('tag', tag);
    if (sort !== 'newest') params.set('sort', sort);
    if (sort === 'random') params.set('seed', shuffle);
    const key = params.toString();
    if (key === activeFilters) return;
    activeFilters = key;
    request?.abort();
    clearTimeout(debounce);
    offset = 0;
    loading = true;
    pageFailed = false;
    images = [];
    total = 0;
    debounce = setTimeout(() => fetchPage(), q ? 220 : 0);
  }

  async function fetchPage() {
    if (request && !request.signal.aborted) return;
    const controller = new AbortController();
    request = controller;
    loading = true;
    pageFailed = false;
    const params = new URLSearchParams(activeFilters);
    params.set('offset', String(offset));
    try {
      const res = await fetch('/api/gallery?' + params, { signal: controller.signal });
      if (!res.ok) throw new Error('Gallery unavailable');
      const pageData = (await res.json()) as typeof data;
      if (controller.signal.aborted) return;
      const known = new Set(images.map((img) => img.id));
      images = [...images, ...pageData.images.filter((img) => !known.has(img.id))];
      offset += pageData.images.length;
      total = pageData.total;
      ratingAggregates = { ...ratingAggregates, ...pageData.ratingAggregates };
    } catch {
      if (!controller.signal.aborted) pageFailed = true;
    } finally {
      if (request === controller) {
        request = undefined;
        if (!controller.signal.aborted) loading = false;
      }
    }
  }

  function observeEnd(node: HTMLElement) {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !loading && !pageFailed && offset < total) fetchPage();
      },
      { rootMargin: '600px' }
    );
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  function setSort(mode: SortMode) {
    if (mode === 'random') {
      seed = String(Math.random());
    }
    sortMode = mode;
    openPanel = null;
  }

  const sortLabels = {
    newest: m.gallery_sort_newest(),
    top: m.gallery_sort_top(),
    random: m.gallery_sort_random(),
  } as Record<SortMode, string>;

  $: hasFilters = query !== '' || selectedTags.size > 0;

  function cardTags(img: Artwork) {
    return img.tags.filter((t) => !ubiquitousTags.has(t));
  }

  // ---- Panels -------------------------------------------------------------

  function togglePanel(name: 'tags' | 'sort') {
    openPanel = openPanel === name ? null : name;
    if (openPanel === 'tags') tagSearch = '';
  }

  function handleWindowClick(e: MouseEvent) {
    const inside = e
      .composedPath()
      .some((el) => el instanceof HTMLElement && el.hasAttribute('data-panel-root'));
    if (openPanel && !inside) openPanel = null;
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (openPanel) openPanel = null;
    }
  }

  async function toggleFavorite(id: string, e: Event) {
    e.stopPropagation();
    if (!isLoggedIn) return;
    await favorites.toggle(id);
  }

  function handleCardFavorite(e: CustomEvent) {
    toggleFavorite(e.detail.id, e.detail.event);
  }

  // ---- Lightbox -------------------------------------------------------------
  // Shallow routing: opening an artwork pushes /artwork/<id> onto the history
  // with page.state.artworkId, so the URL is shareable, a reload lands on the
  // full artwork page, and the browser back button closes the lightbox.

  let detailsCache: Record<string, ArtworkDetails> = {};
  let failed: Record<string, boolean> = {};
  const inflight = new Set<string>();
  let aspects: Record<string, number> = {};
  let closeResolver: (() => void) | null = null;

  const reduceMotion = browser && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canTransition = () =>
    browser && !reduceMotion && typeof document.startViewTransition === 'function';

  $: openId = $page.state.artworkId ?? null;
  $: current = openId ? (images.find((img) => img.id === openId) ?? null) : null;
  $: openIndex = openId ? sortedImages.findIndex((img) => img.id === openId) : -1;

  $: if (openId) {
    loadDetails(openId);
    prefetchNeighbour(openIndex - 1);
    prefetchNeighbour(openIndex + 1);
    extendLightbox(openIndex);
  }

  function extendLightbox(index: number) {
    if (index >= 0 && index >= images.length - 3 && offset < total && !loading && !pageFailed)
      fetchPage();
  }

  $: if (browser) document.documentElement.style.overflow = current ? 'hidden' : '';

  // Finish a pending close transition once the lightbox has unmounted.
  $: if (!openId && closeResolver) {
    const resolve = closeResolver;
    closeResolver = null;
    tick().then(resolve);
  }

  async function loadDetails(id: string) {
    if (detailsCache[id] || inflight.has(id)) return;
    inflight.add(id);
    // Give retries a fresh preload key if the previous request is still pending.
    const href = `/artwork/${id}` + (failed[id] ? `?retry=${Date.now()}` : '');
    failed[id] = false;
    try {
      const details = await readDetails(() => preloadData(href));
      if (details) detailsCache[id] = details;
      else failed[id] = true;
    } finally {
      inflight.delete(id);
    }
  }

  function handleDetailsChange(e: CustomEvent<{ id: string; details: ArtworkDetails }>) {
    const { id, details } = e.detail;
    detailsCache = { ...detailsCache, [id]: details };
    ratingAggregates = {
      ...ratingAggregates,
      [id]: { average: details.ratingAverage, count: details.ratingCount },
    };
  }

  function prefetchNeighbour(index: number) {
    const img = sortedImages[index];
    if (!img) return;
    new Image().src = thumbnailUrl(img);
  }

  function cardImage(id: string) {
    return document.querySelector<HTMLImageElement>(`[data-artwork-id="${id}"] img`);
  }

  function rememberAspect(id: string) {
    const img = cardImage(id);
    if (img?.naturalWidth) aspects = { ...aspects, [id]: img.naturalWidth / img.naturalHeight };
  }

  function inViewport(el: Element) {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
  }

  function openArtwork(image: Artwork) {
    loadDetails(image.id);
    rememberAspect(image.id);

    const cardImg = cardImage(image.id);

    if (!canTransition() || !cardImg) {
      pushState(resolve('/artwork/[id]', { id: image.id }), { artworkId: image.id });
      return;
    }
    // The card image becomes the shared element; it hands its name over to
    // the lightbox image inside the transition callback.
    cardImg.style.viewTransitionName = 'artwork-hero';
    document.startViewTransition(async () => {
      cardImg.style.viewTransitionName = '';
      pushState(resolve('/artwork/[id]', { id: image.id }), { artworkId: image.id });
      await tick();
    });
  }

  function step(delta: number) {
    const target = sortedImages[openIndex + delta];
    if (!target) return;
    rememberAspect(target.id);
    const go = () =>
      replaceState(resolve('/artwork/[id]', { id: target.id }), { artworkId: target.id });
    if (!canTransition()) return go();
    document.startViewTransition(async () => {
      go();
      await tick();
    });
  }

  function closeArtwork() {
    const cardImg = openId ? cardImage(openId) : null;
    if (!canTransition() || !cardImg || !inViewport(cardImg)) {
      history.back();
      return;
    }
    const transition = document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          const done = () => {
            cardImg.style.viewTransitionName = 'artwork-hero';
            resolve();
          };
          closeResolver = done;
          // Never leave the page frozen if popstate does not arrive.
          setTimeout(() => {
            if (closeResolver === done) {
              closeResolver = null;
              done();
            }
          }, 600);
          history.back();
        })
    );
    transition.finished.finally(() => {
      cardImg.style.viewTransitionName = '';
    });
  }
</script>

<svelte:window bind:innerWidth on:click={handleWindowClick} on:keydown={handleWindowKeydown} />

<svelte:head>
  <title>{m.gallery_title()} - Ferret Gallery</title>
</svelte:head>

<!-- Title area -->
<section class="mx-auto max-w-7xl px-4 pb-6 pt-10 sm:px-6 sm:pt-14 lg:px-8">
  <div class="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <h1 class="text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">
        {m.gallery_title()}
      </h1>
      <p class="mt-3 text-[15px] text-gray-500">
        {m.home_subtitle()}
        {#if collectionSize > 0}
          <span class="mx-1.5 text-gray-300">·</span>
          <span class="tabular-nums">{m.gallery_count({ count: collectionSize })}</span>
        {/if}
      </p>
    </div>
  </div>
</section>

<!-- Sticky filter bar -->
{#if !loadError && collectionSize > 0}
  <div class="sticky top-[68px] z-40 sm:top-[72px]">
    <!-- Background lives on its own layer: a backdrop-filter on the bar itself
         would trap the mobile tag sheet (position: fixed) inside it. -->
    <div
      class="absolute inset-0 -top-2 bg-gray-50/85 backdrop-blur-xl [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"
    ></div>

    <div class="relative mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 sm:px-6 lg:px-8">
      <!-- Quick tags -->
      <div
        class="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]"
      >
        <button
          type="button"
          on:click={clearTags}
          class="chip {selectedTags.size === 0 ? 'chip-active' : ''}"
          aria-pressed={selectedTags.size === 0}
        >
          {m.gallery_tag_all()}
        </button>
        {#each quickTags as tag (tag)}
          <button
            type="button"
            on:click={() => toggleTag(tag)}
            class="chip {selectedTags.has(tag) ? 'chip-active' : ''}"
            aria-pressed={selectedTags.has(tag)}
          >
            {tag}
          </button>
        {/each}
        <span class="w-6 shrink-0" aria-hidden="true"></span>
      </div>

      <!-- All tags -->
      <div class="relative shrink-0" data-panel-root>
        <button
          type="button"
          on:click={() => togglePanel('tags')}
          class="chip gap-1.5 border border-gray-200 bg-white {openPanel === 'tags'
            ? 'border-gray-300'
            : ''}"
          aria-haspopup="dialog"
          aria-expanded={openPanel === 'tags'}
        >
          <svg
            class="h-4 w-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
          <span class="hidden sm:inline">{m.gallery_all_tags()}</span>
          {#if selectedTags.size > 0}
            <span
              class="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-500 px-1 text-[11px] font-semibold tabular-nums text-[#fff]"
            >
              {selectedTags.size}
            </span>
          {/if}
        </button>

        {#if openPanel === 'tags'}
          <!-- Mobile backdrop -->
          <button
            type="button"
            class="fixed inset-0 z-[70] animate-fade-in bg-black/40 sm:hidden"
            aria-label={m.gallery_done()}
            on:click={() => (openPanel = null)}
          ></button>

          <div
            class="fixed inset-x-0 bottom-0 z-[71] flex max-h-[75vh] animate-sheet-up flex-col rounded-t-3xl border border-gray-200/80 bg-white shadow-float sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[min(60vh,28rem)] sm:w-[26rem] sm:animate-pop-in sm:rounded-2xl"
            role="dialog"
            aria-label={m.gallery_all_tags()}
          >
            <div class="mx-auto mt-2.5 h-1 w-10 rounded-full bg-gray-200 sm:hidden"></div>
            <div class="flex items-center gap-2 border-b border-gray-100 p-3">
              <div class="relative flex-1">
                <svg
                  class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path stroke-linecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <!-- svelte-ignore a11y-autofocus -->
                <input
                  type="search"
                  bind:value={tagSearch}
                  placeholder={m.gallery_tag_search()}
                  class="input-field rounded-full py-2 pl-9"
                  autofocus={innerWidth >= 640}
                />
              </div>
              {#if selectedTags.size > 0}
                <button
                  type="button"
                  on:click={clearTags}
                  class="shrink-0 px-2 text-sm text-gray-500 hover:text-gray-900"
                >
                  {m.gallery_clear_filters()}
                </button>
              {/if}
            </div>

            <div class="flex-1 overflow-y-auto p-3">
              {#if panelTags.length === 0}
                <p class="py-8 text-center text-sm text-gray-400">{m.gallery_no_tags()}</p>
              {:else}
                <div class="flex flex-wrap gap-1.5">
                  {#each panelTags as tag (tag)}
                    <button
                      type="button"
                      on:click={() => toggleTag(tag)}
                      class="chip {selectedTags.has(tag) ? 'chip-active' : ''}"
                      aria-pressed={selectedTags.has(tag)}
                    >
                      {tag}
                      <span class="ml-1 text-[11px] tabular-nums opacity-50"
                        >{tagCounts.get(tag)}</span
                      >
                    </button>
                  {/each}
                </div>
              {/if}
            </div>

            <div class="border-t border-gray-100 p-3 sm:hidden">
              <button
                type="button"
                class="btn-primary w-full py-2.5"
                on:click={() => (openPanel = null)}
              >
                {m.gallery_done()}
              </button>
            </div>
          </div>
        {/if}
      </div>

      <!-- Sort -->
      <div class="relative shrink-0" data-panel-root>
        <button
          type="button"
          on:click={() => togglePanel('sort')}
          class="chip gap-1 border border-gray-200 bg-white {openPanel === 'sort'
            ? 'border-gray-300'
            : ''}"
          aria-haspopup="menu"
          aria-expanded={openPanel === 'sort'}
          aria-label={m.gallery_sort()}
        >
          <svg
            class="h-4 w-4 sm:hidden"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"
            />
          </svg>
          <span class="hidden sm:inline">{sortLabels[sortMode]}</span>
          <svg
            class="hidden h-3.5 w-3.5 text-gray-400 sm:block"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6" />
          </svg>
        </button>
        {#if openPanel === 'sort'}
          <div class="menu-panel" role="menu">
            {#each sortModes as mode (mode)}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={sortMode === mode}
                class="menu-item justify-between"
                on:click={() => setSort(mode)}
              >
                {sortLabels[mode]}
                {#if sortMode === mode}
                  <svg
                    class="h-4 w-4 text-accent-500"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.25"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                {/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Content -->
<section class="mx-auto max-w-7xl px-4 pb-16 pt-2 sm:px-6 lg:px-8">
  {#if hasFilters}
    <div class="mb-4 flex items-center gap-2 text-sm text-gray-500">
      <span class="tabular-nums">{m.gallery_results({ count: total })}</span>
      <span class="text-gray-300">·</span>
      <button
        type="button"
        on:click={clearFilters}
        class="font-medium text-gray-700 underline-offset-4 hover:text-gray-900 hover:underline"
      >
        {m.gallery_clear_filters()}
      </button>
    </div>
  {/if}

  {#if loadError}
    <div class="flex flex-col items-center py-24 text-center">
      <div
        class="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-500"
      >
        <svg
          class="h-6 w-6"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M12 8v5M12 16.5h.01M10.3 3.9L2.4 17.5A2 2 0 004.1 20.5h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"
          />
        </svg>
      </div>
      <p class="text-gray-700">{m.gallery_error()}</p>
      <button type="button" class="btn-secondary mt-5" on:click={() => location.reload()}
        >{m.image_retry()}</button
      >
    </div>
  {:else if !loading && !pageFailed && sortedImages.length === 0}
    <div class="flex flex-col items-center py-24 text-center">
      <div
        class="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400"
      >
        <svg
          class="h-6 w-6"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          viewBox="0 0 24 24"
        >
          {#if collectionSize === 0}
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path stroke-linecap="round" d="M3 16l5-5 4 4 3-3 6 6M15 9h.01" />
          {:else}
            <circle cx="11" cy="11" r="7" />
            <path stroke-linecap="round" d="M20 20l-3.5-3.5" />
          {/if}
        </svg>
      </div>
      {#if collectionSize === 0}
        <p class="text-gray-600">{m.gallery_empty()}</p>
        {#if isLoggedIn && data?.role === 'admin'}
          <a href={resolve('/upload')} class="btn-primary mt-5 px-6">{m.gallery_upload_first()}</a>
        {/if}
      {:else}
        <p class="text-gray-600">{m.gallery_no_results()}</p>
        <button type="button" class="btn-secondary mt-5" on:click={clearFilters}
          >{m.gallery_clear_filters()}</button
        >
      {/if}
    </div>
  {:else}
    <MasonryGrid items={sortedImages} let:item={image} let:index>
      <ThumbnailCard
        illustration={image}
        priority={index < 8}
        {isLoggedIn}
        isFavorited={$favorites.includes(image.id)}
        tags={cardTags(image)}
        ratingAverage={ratingAggregates[image.id]?.average ?? 0}
        ratingCount={ratingAggregates[image.id]?.count ?? 0}
        on:favorite={handleCardFavorite}
        on:cardClick={() => openArtwork(image)}
      />
    </MasonryGrid>
    <div class="mt-6 text-center" aria-live="polite">
      {#if loading}
        <p>{m.gallery_loading()}</p>
      {:else if pageFailed}
        <p>{m.gallery_error()}</p>
        <button class="btn-secondary" on:click={fetchPage}>{m.image_retry()}</button>
      {:else if offset < total}
        <button use:observeEnd class="btn-secondary" on:click={fetchPage}
          >{m.gallery_load_more()}</button
        >
      {/if}
    </div>
  {/if}
</section>

{#if current}
  <div
    class="fixed inset-0 z-[80] animate-fade-in overflow-y-auto overscroll-contain bg-[#0a0a0b]/85 backdrop-blur-2xl lg:overflow-hidden"
    role="dialog"
    aria-modal="true"
    aria-label={current.title}
  >
    {#key current.id}
      <ArtworkView
        mode="overlay"
        artwork={current}
        details={detailsCache[current.id] ?? null}
        detailsFailed={failed[current.id] ?? false}
        on:retry={() => loadDetails(current.id)}
        viewer={{ user: data?.user ?? null, role: data?.role ?? null }}
        hasPrev={openIndex > 0}
        hasNext={openIndex >= 0 && openIndex < sortedImages.length - 1}
        position={openIndex >= 0 ? `${openIndex + 1} / ${total}` : ''}
        aspect={aspects[current.id] ?? null}
        on:prev={() => step(-1)}
        on:next={() => step(1)}
        on:close={closeArtwork}
        on:detailschange={handleDetailsChange}
      />
    {/key}
  </div>
{/if}
