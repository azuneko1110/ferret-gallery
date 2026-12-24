<script lang="ts">
  import { supabase } from '$lib/supabase/client';
  import { favorites } from '$lib/stores/favorites';
  import { onMount } from 'svelte';
  import { goto, preloadData } from '$app/navigation';
  import * as m from '$lib/paraglide/messages';
  import ThumbnailCard from '$lib/components/ThumbnailCard.svelte';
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
  }

  let images: Illustration[] = [];
  let searchQuery = '';
  let selectedTags: Set<string> = new Set();

  function toggleTag(tag: string) {
    if (selectedTags.has(tag)) {
      selectedTags.delete(tag);
    } else {
      selectedTags.add(tag);
    }
    selectedTags = selectedTags;
  }

  function clearTags() {
    selectedTags = new Set();
  }
  let selectedImage: Illustration | null = null;
  let isLoading = true;
  let loadError = false;
  let commentCounts: Record<string, number> = {};
  let ratingAggregates: Record<string, { average: number; count: number }> = {};
  let modalShareCopied = false;

  $: isLoggedIn = !!data?.user;

  onMount(async () => {
    if (isLoggedIn) {
      await favorites.init();
    }

    const { data: dbData, error } = await supabase
      .from('illustrations')
      .select('id, title, image_url, preview_url, description, tags')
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

  $: allTags = [...new Set(images.flatMap((img) => img.tags))].sort();
  $: filteredImages = images.filter((img) => {
    const matchesSearch =
      searchQuery === '' ||
      img.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      img.tags.some((tag) => tag.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesTag = selectedTags.size === 0 || [...selectedTags].every((t) => img.tags.includes(t));

    return matchesSearch && matchesTag;
  });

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

<svelte:head>
  <title>{m.gallery_title()} - Ferret Gallery</title>
</svelte:head>

<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
  <h1 class="mb-8 text-3xl font-bold text-gray-900">{m.gallery_title()}</h1>

  {#if isLoading}
    <div class="py-16 text-center">
      <p class="text-lg text-gray-500">{m.gallery_loading()}</p>
    </div>
  {:else if loadError}
    <div class="py-16 text-center">
      <p class="text-lg text-red-500">{m.gallery_error()}</p>
    </div>
  {:else}
    <div class="mb-6">
      <div class="relative max-w-md">
        <input
          type="text"
          bind:value={searchQuery}
          placeholder={m.gallery_search_placeholder()}
          class="w-full rounded-lg border border-gray-200 bg-white px-4 py-3 pl-10 text-gray-900 placeholder-gray-400 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
        />
        <svg
          class="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 20 20"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
      </div>
    </div>

    <div class="mb-8 hidden flex-wrap items-center gap-2 sm:flex">
      <button
        on:click={clearTags}
        class="rounded-full px-4 py-2 text-sm font-medium transition-colors {selectedTags.size === 0
          ? 'bg-gray-900 text-white'
          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}"
      >
        {m.gallery_tag_all()}
      </button>
      {#each allTags as tag}
        <button
          on:click={() => toggleTag(tag)}
          class="rounded-full px-4 py-2 text-sm font-medium transition-colors {selectedTags.has(tag)
            ? 'bg-gray-900 text-white'
            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}"
        >
          {tag}
        </button>
      {/each}

      {#if selectedTags.size > 0}
        <span class="ml-1 text-sm text-gray-500">
          {selectedTags.size} {selectedTags.size === 1 ? 'tag' : 'tags'}
        </span>
        <button
          on:click={clearTags}
          class="rounded-full px-3 py-1.5 text-xs font-medium text-gray-500 underline-offset-2 transition-colors hover:text-gray-700 hover:underline"
        >
          Clear
        </button>
      {/if}
    </div>

    {#if filteredImages.length === 0}
      <div class="py-16 text-center">
        {#if images.length === 0}
          <p class="mb-4 text-lg text-gray-500">{m.gallery_empty()}</p>
          {#if isLoggedIn && data?.role === 'admin'}
            <a
              href="/upload"
              class="inline-flex items-center rounded-md bg-gray-900 px-6 py-3 font-medium text-white transition-colors duration-200 hover:bg-gray-800"
            >
              {m.gallery_upload_first()}
            </a>
          {/if}
        {:else}
          <p class="text-lg text-gray-500">{m.gallery_no_results()}</p>
        {/if}
      </div>
    {:else}
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5 xl:grid-cols-5">
        {#each filteredImages as image (image.id)}
          <ThumbnailCard
            illustration={image}
            {isLoggedIn}
            isFavorited={$favorites.includes(image.id)}
            imageHeight="aspect-[3/4]"
            compact={true}
            ratingAverage={ratingAggregates[image.id]?.average ?? 0}
            ratingCount={ratingAggregates[image.id]?.count ?? 0}
            on:favorite={handleCardFavorite}
            on:cardClick={(e) => openModal(e.detail.illustration)}
          />
        {/each}
      </div>
    {/if}
  {/if}
</div>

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
