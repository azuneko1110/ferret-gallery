<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Tag from '$lib/components/Tag.svelte';
  import StarRating from '$lib/components/StarRating.svelte';
  import * as m from '$lib/paraglide/messages';
  import { thumbnailUrl } from '$lib/utils/imageUrl';

  let imgLoaded = false;

  interface Illustration {
    id: string;
    title: string;
    image_url: string;
    thumbnail_url?: string | null;
    tags: string[];
  }

  export let illustration: Illustration;
  export let isLoggedIn = false;
  export let isFavorited = false;
  export let imageHeight = 'h-80';
  export let compact = false;
  export let ratingAverage = 0;
  export let ratingCount = 0;

  const dispatch = createEventDispatcher();

  const thumbSrc = thumbnailUrl(illustration);

  function handleFavorite(e: Event) {
    e.stopPropagation();
    if (!isLoggedIn) return;
    dispatch('favorite', { id: illustration.id, event: e });
  }

  function handleCardClick() {
    dispatch('cardClick', { illustration });
  }
</script>

<div
  class="group overflow-hidden rounded-lg border border-gray-200 bg-white text-left transition-[border-color,box-shadow,transform] duration-200 hover:border-gray-300 hover:shadow-sm"
  on:click={handleCardClick}
  role="button"
  tabindex="0"
>
  <div class="relative overflow-hidden bg-gray-100 {imageHeight}">
    {#if !imgLoaded}
      <div class="absolute inset-0 animate-pulse bg-gray-200"></div>
    {/if}

    <img
      src={thumbSrc}
      alt={illustration.title}
      loading="lazy"
      decoding="async"
      class="absolute inset-0 h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-90 {imgLoaded
        ? 'opacity-100'
        : 'opacity-0'}"
      style="object-position: center 30%;"
      on:load={() => (imgLoaded = true)}
    />

    {#if isLoggedIn}
      <button
        on:click={handleFavorite}
        class="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 transition-colors duration-200 hover:bg-white"
        aria-label="Toggle favorite"
      >
        {#if isFavorited}
          <svg class="h-5 w-5 fill-current text-gray-900" viewBox="0 0 20 20">
            <path
              d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
            />
          </svg>
        {:else}
          <svg class="h-5 w-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 20 20">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
            />
          </svg>
        {/if}
      </button>
    {/if}
  </div>
  <div class={compact ? 'p-2.5' : 'p-4'}>
    <h3 class="truncate {compact ? 'text-sm' : 'text-base'} font-medium text-gray-900">
      {illustration.title}
    </h3>
    <div class="mt-2 flex flex-wrap gap-1">
      {#each illustration.tags.slice(0, 3) as tag}
        <Tag {tag} size="sm" />
      {/each}
      {#if illustration.tags.length > 3}
        <span class="tag-pill">
          {m.gallery_more_tags({ count: illustration.tags.length - 3 })}
        </span>
      {/if}
    </div>
    {#if ratingCount > 0}
      <div class="mt-2">
        <StarRating average={ratingAverage} count={ratingCount} size="sm" />
      </div>
    {/if}
  </div>
</div>
