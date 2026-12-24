<script lang="ts">
  import { supabase } from '$lib/supabase/client';
  import { favorites } from '$lib/stores/favorites';
  import { onMount } from 'svelte';
  import { goto, preloadData } from '$app/navigation';
  import * as m from '$lib/paraglide/messages';
  import ThumbnailCard from '$lib/components/ThumbnailCard.svelte';
  import MasonryGrid from '$lib/components/MasonryGrid.svelte';
  import Tag from '$lib/components/Tag.svelte';
  import StarRating from '$lib/components/StarRating.svelte';
  import ProgressiveImage from '$lib/components/ProgressiveImage.svelte';
  import { previewUrl, thumbnailUrl } from '$lib/utils/imageUrl';

  export let data;

  interface Illustration {
    id: string;
    title: string;
    image_url: string;
    preview_url: string | null;
    description: string;
    tags: string[];
    created_at: string;
  }

  type SortMode = 'newest' | 'top' | 'random';

  const QUICK_TAG_LIMIT = 12;
  const sortModes: SortMode[] = ['newest', 'top', 'random'];

  let images: Illustration[] = [];
  let searchQuery = '';
  let selectedTags: Set<string> = new Set();
  let sortMode: SortMode = 'newest';
  let shuffleOrder: Map<string, number> = new Map();

  let selectedImage: Illustration | null = null;
  let isLoading = true;
  let loadError = false;
  let commentCounts: Record<string, number> = {};
  let ratingAggregates: Record<string, { average: number; count: number }> = {};
  let modalShareCopied = false;

  let openPanel: 'tags' | 'sort' | null = null;
  let tagSearch = '';
  let innerWidth = 0;

  $: isLoggedIn = !!data?.user;

  onMount(async () => {
    if (isLoggedIn) {
      await favorites.init();
    }

    const { data: dbData, error } = await supabase
      .from('illustrations')
      .select('id, title, image_url, preview_url, description, tags, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Gallery load failed:', error);
      loadError = true;
    } else {
      images = dbData || [];
      loadCommentCounts();
      loadRatingAggregates();
    }
    isLoading = false;
  });

  async function loadRatingAggregates() {
    if (images.length === 0) return;
    const ids = images.map((img) => img.id).join(',');
    try {
      const res = await fetch(`/api/ratings?ids=${ids}`);
      if (res.ok) {
        const body = await res.json();
        const aggregates = body?.aggregates ?? {};
        const result: Record<string, { average: number; count: number }> = {};
        for (const [id, agg] of Object.entries(aggregates)) {
          result[id] = { average: (agg as { average: number }).average, count: (agg as { count: number }).count };
        }
        ratingAggregates = result;
      }
    } catch {
      // non-critical — ratings just won't show
    }
  }

  async function loadCommentCounts() {
    if (images.length === 0) return;
    const ids = images.map((img) => img.id).join(',');
    try {
      const res = await fetch(`/api/comment-counts?ids=${ids}`);
      if (res.ok) {
        const body = await res.json();
        commentCounts = body.counts ?? {};
      }
    } catch {
      // non-critical — counts just won't show
    }
  }

  // ---- Tags ---------------------------------------------------------------

  $: tagCounts = images.reduce((acc, img) => {
    for (const t of img.tags) acc.set(t, (acc.get(t) ?? 0) + 1);
    return acc;
  }, new Map<string, number>());

  // Tags on (nearly) every work carry no information: keep them out of the
  // quick filters and off the cards. They stay available under "All tags".
  $: ubiquitousTags = new Set(
    images.length >= 5
      ? [...tagCounts].filter(([, c]) => c >= images.length * 0.8).map(([t]) => t)
      : [],
  );

  $: tagsByFrequency = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([t]) => t);

  $: quickTags = (() => {
    const top = tagsByFrequency.filter((t) => !ubiquitousTags.has(t)).slice(0, QUICK_TAG_LIMIT);
    const extraSelected = [...selectedTags].filter((t) => !top.includes(t));
    return [...extraSelected, ...top];
  })();

  $: panelTags = tagsByFrequency.filter(
    (t) => tagSearch === '' || t.toLowerCase().includes(tagSearch.trim().toLowerCase()),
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
    searchQuery = '';
  }

  // ---- Filter + sort ------------------------------------------------------

  $: query = searchQuery.trim().toLowerCase();
  $: filteredImages = images.filter((img) => {
    const matchesSearch =
      query === '' ||
      img.title.toLowerCase().includes(query) ||
      img.tags.some((tag) => tag.toLowerCase().includes(query));
    const matchesTag = selectedTags.size === 0 || [...selectedTags].every((t) => img.tags.includes(t));
    return matchesSearch && matchesTag;
  });

  $: sortedImages = (() => {
    const list = [...filteredImages];
    if (sortMode === 'top') {
      list.sort((a, b) => {
        const ra = ratingAggregates[a.id];
        const rb = ratingAggregates[b.id];
        return (rb?.average ?? 0) - (ra?.average ?? 0) || (rb?.count ?? 0) - (ra?.count ?? 0);
      });
    } else if (sortMode === 'random') {
      list.sort((a, b) => (shuffleOrder.get(a.id) ?? 0) - (shuffleOrder.get(b.id) ?? 0));
    }
    return list;
  })();

  function setSort(mode: SortMode) {
    if (mode === 'random') {
      shuffleOrder = new Map(images.map((img) => [img.id, Math.random()]));
    }
    sortMode = mode;
    openPanel = null;
  }

  $: sortLabels = {
    newest: m.gallery_sort_newest(),
    top: m.gallery_sort_top(),
    random: m.gallery_sort_random(),
  } as Record<SortMode, string>;

  $: hasFilters = query !== '' || selectedTags.size > 0;

  // ---- Masonry ------------------------------------------------------------

  // Skeleton mirrors MasonryGrid's breakpoints.
  $: columnCount = innerWidth >= 1280 ? 5 : innerWidth >= 1024 ? 4 : innerWidth >= 640 ? 3 : 2;

  const skeletonRatios = ['3 / 4', '4 / 5', '2 / 3', '3 / 4', '1 / 1', '3 / 4', '4 / 5', '2 / 3'];

  function cardTags(img: Illustration) {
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
      else if (selectedImage) closeModal();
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

  function openModal(image: Illustration) {
    selectedImage = image;
    modalShareCopied = false;
  }

  function closeModal() {
    selectedImage = null;
  }

  function goToArtwork(id: string) {
    selectedImage = null;
    goto(`/artwork/${id}`);
  }

  async function modalShare(e: Event) {
    e.stopPropagation();
    if (!selectedImage) return;
    const url = `${window.location.origin}/artwork/${selectedImage.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ url, title: selectedImage.title });
      } catch {
        // user cancelled
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        modalShareCopied = true;
        setTimeout(() => (modalShareCopied = false), 2000);
      } catch {
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        modalShareCopied = true;
        setTimeout(() => (modalShareCopied = false), 2000);
      }
    }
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
      <h1 class="text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">{m.gallery_title()}</h1>
      <p class="mt-3 text-[15px] text-gray-500">
        {m.home_subtitle()}
        {#if !isLoading && images.length > 0}
          <span class="mx-1.5 text-gray-300">·</span>
          <span class="tabular-nums">{m.gallery_count({ count: images.length })}</span>
        {/if}
      </p>
    </div>

    <label class="relative block w-full sm:w-80">
      <span class="sr-only">{m.gallery_search_placeholder()}</span>
      <svg
        class="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        viewBox="0 0 24 24"
      >
        <circle cx="11" cy="11" r="7" />
        <path stroke-linecap="round" d="M20 20l-3.5-3.5" />
      </svg>
      <input
        type="search"
        bind:value={searchQuery}
        placeholder={m.gallery_search_placeholder()}
        class="input-field rounded-full py-2.5 pl-10 pr-4"
      />
    </label>
  </div>
</section>

<!-- Sticky filter bar -->
{#if !loadError && (isLoading || images.length > 0)}
  <div class="sticky top-[68px] z-40 sm:top-[72px]">
    <!-- Background lives on its own layer: a backdrop-filter on the bar itself
         would trap the mobile tag sheet (position: fixed) inside it. -->
    <div class="absolute inset-0 -top-2 bg-gray-50/85 backdrop-blur-xl [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"></div>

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
        {#if isLoading}
          {#each Array(7) as _, i (i)}
            <span class="h-8 shrink-0 animate-pulse rounded-full bg-gray-200/70" style="width: {48 + ((i * 23) % 40)}px"></span>
          {/each}
        {:else}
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
        {/if}
      </div>

      <!-- All tags -->
      <div class="relative shrink-0" data-panel-root>
        <button
          type="button"
          on:click={() => togglePanel('tags')}
          class="chip gap-1.5 border border-gray-200 bg-white {openPanel === 'tags' ? 'border-gray-300' : ''}"
          aria-haspopup="dialog"
          aria-expanded={openPanel === 'tags'}
          disabled={isLoading}
        >
          <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
            <path stroke-linecap="round" d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
          <span class="hidden sm:inline">{m.gallery_all_tags()}</span>
          {#if selectedTags.size > 0}
            <span class="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-500 px-1 text-[11px] font-semibold tabular-nums text-[#fff]">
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
                <button type="button" on:click={clearTags} class="shrink-0 px-2 text-sm text-gray-500 hover:text-gray-900">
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
                      <span class="ml-1 text-[11px] tabular-nums opacity-50">{tagCounts.get(tag)}</span>
                    </button>
                  {/each}
                </div>
              {/if}
            </div>

            <div class="border-t border-gray-100 p-3 sm:hidden">
              <button type="button" class="btn-primary w-full py-2.5" on:click={() => (openPanel = null)}>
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
          class="chip gap-1 border border-gray-200 bg-white {openPanel === 'sort' ? 'border-gray-300' : ''}"
          aria-haspopup="menu"
          aria-expanded={openPanel === 'sort'}
          aria-label={m.gallery_sort()}
          disabled={isLoading}
        >
          <svg class="h-4 w-4 sm:hidden" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />
          </svg>
          <span class="hidden sm:inline">{sortLabels[sortMode]}</span>
          <svg class="hidden h-3.5 w-3.5 text-gray-400 sm:block" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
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
                  <svg class="h-4 w-4 text-accent-500" fill="none" stroke="currentColor" stroke-width="2.25" viewBox="0 0 24 24">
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
  {#if hasFilters && !isLoading}
    <div class="mb-4 flex items-center gap-2 text-sm text-gray-500">
      <span class="tabular-nums">{m.gallery_results({ count: sortedImages.length })}</span>
      <span class="text-gray-300">·</span>
      <button type="button" on:click={clearFilters} class="font-medium text-gray-700 underline-offset-4 hover:text-gray-900 hover:underline">
        {m.gallery_clear_filters()}
      </button>
    </div>
  {/if}

  {#if isLoading}
    <div class="flex gap-3 sm:gap-4" aria-busy="true" aria-label={m.gallery_loading()}>
      {#each Array(columnCount) as _, c (c)}
        <div class="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
          {#each Array(3) as _, r (r)}
            <div
              class="animate-pulse rounded-2xl bg-gray-200/70"
              style="aspect-ratio: {skeletonRatios[(c * 3 + r) % skeletonRatios.length]}; animation-delay: {(c + r) * 80}ms"
            ></div>
          {/each}
        </div>
      {/each}
    </div>
  {:else if loadError}
    <div class="flex flex-col items-center py-24 text-center">
      <div class="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-500">
        <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v5M12 16.5h.01M10.3 3.9L2.4 17.5A2 2 0 004.1 20.5h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
        </svg>
      </div>
      <p class="text-gray-700">{m.gallery_error()}</p>
      <button type="button" class="btn-secondary mt-5" on:click={() => location.reload()}>{m.image_retry()}</button>
    </div>
  {:else if sortedImages.length === 0}
    <div class="flex flex-col items-center py-24 text-center">
      <div class="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400">
        <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          {#if images.length === 0}
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path stroke-linecap="round" d="M3 16l5-5 4 4 3-3 6 6M15 9h.01" />
          {:else}
            <circle cx="11" cy="11" r="7" />
            <path stroke-linecap="round" d="M20 20l-3.5-3.5" />
          {/if}
        </svg>
      </div>
      {#if images.length === 0}
        <p class="text-gray-600">{m.gallery_empty()}</p>
        {#if isLoggedIn && data?.role === 'admin'}
          <a href="/upload" class="btn-primary mt-5 px-6">{m.gallery_upload_first()}</a>
        {/if}
      {:else}
        <p class="text-gray-600">{m.gallery_no_results()}</p>
        <button type="button" class="btn-secondary mt-5" on:click={clearFilters}>{m.gallery_clear_filters()}</button>
      {/if}
    </div>
  {:else}
    <MasonryGrid items={sortedImages} let:item={image}>
      <ThumbnailCard
        illustration={image}
        {isLoggedIn}
        isFavorited={$favorites.includes(image.id)}
        tags={cardTags(image)}
        ratingAverage={ratingAggregates[image.id]?.average ?? 0}
        ratingCount={ratingAggregates[image.id]?.count ?? 0}
        on:favorite={handleCardFavorite}
        on:cardClick={() => openModal(image)}
      />
    </MasonryGrid>
  {/if}
</section>

{#if selectedImage}
  <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
  <div
    on:click={closeModal}
    on:keydown={(e) => e.key === 'Escape' && closeModal()}
    class="fixed inset-0 z-50 flex items-center justify-center bg-white/95 p-4 backdrop-blur-sm"
    role="button"
    tabindex="-1"
  >
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
    <div
      on:click={(e) => e.stopPropagation()}
      class="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-gray-200 bg-white"
    >
      <div class="relative">
        <ProgressiveImage
          previewSrc={selectedImage.preview_url ?? previewUrl(selectedImage.image_url)}
          placeholderSrc={thumbnailUrl(selectedImage.image_url)}
          alt={selectedImage.title}
          loadingLabel={m.image_loading()}
          errorLabel={m.image_error()}
          retryLabel={m.image_retry()}
          className="max-h-[70vh]"
        />
        <button
          on:click={closeModal}
          class="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/80 transition-colors hover:bg-gray-100"
          title={m.modal_close()}
        >
          <svg class="h-5 w-5 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 20 20">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>

      <div class="p-6">
        <div class="mb-4 flex items-start justify-between">
          <h2 class="text-2xl font-bold text-gray-900">{selectedImage.title}</h2>
        </div>

        {#if selectedImage.description}
          <p class="mb-4 text-gray-600">{selectedImage.description}</p>
        {/if}

        <div class="mb-4 flex flex-wrap gap-2">
          {#each selectedImage.tags as tag}
            <Tag {tag} variant="accent" />
          {/each}
        </div>

        {#if ratingAggregates[selectedImage.id]?.count > 0}
          <div class="mb-4">
            <StarRating
              average={ratingAggregates[selectedImage.id]?.average ?? 0}
              count={ratingAggregates[selectedImage.id]?.count ?? 0}
            />
          </div>
        {/if}

        <!-- Action bar -->
        <div class="flex items-center gap-3 border-t border-gray-100 pt-4">
          {#if isLoggedIn}
            <button
              on:click={(e) => toggleFavorite(selectedImage.id, e)}
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors {$favorites.includes(selectedImage.id)
                ? 'text-gray-900'
                : 'text-gray-500 hover:text-gray-700'}"
            >
              {#if $favorites.includes(selectedImage.id)}
                <svg class="h-5 w-5 fill-current text-accent-500" viewBox="0 0 20 20">
                  <path d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" />
                </svg>
              {:else}
                <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 20 20">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" />
                </svg>
              {/if}
            </button>
          {/if}

          <!-- Comment count -->
          <button
            on:click={() => goToArtwork(selectedImage.id)}
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-500 transition-colors hover:text-gray-700"
          >
            <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 8h10M7 12h7m-7 4h10M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {commentCounts[selectedImage.id] ?? 0}
          </button>

          <!-- Share -->
          <button
            on:click={modalShare}
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors {modalShareCopied ? 'text-gray-900' : 'text-gray-500 hover:text-gray-700'}"
          >
            {#if modalShareCopied}
              <svg class="h-5 w-5 text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
              {m.artwork_share_copied()}
            {:else}
              <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.717 2.949a3 3 0 00-4.243 0L1.121 6.302A3 3 0 000 8.424V18a3 3 0 003 3h12a3 3 0 003-3V8.424a3 3 0 00-1.121-2.122l-3.353-3.353a3 3 0 00-4.243 0L8.717 2.949zM6 12a2 2 0 11-4 0 2 2 0 014 0zm1.5 6a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
              </svg>
              {m.artwork_share()}
            {/if}
          </button>

          <div class="flex-1"></div>

          <!-- View Details -->
          <button
            on:click={() => goToArtwork(selectedImage.id)}
            on:pointerenter={() => preloadData(`/artwork/${selectedImage.id}`)}
            on:focus={() => preloadData(`/artwork/${selectedImage.id}`)}
            class="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-gray-800"
          >
            {m.artwork_view_details()}
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}
