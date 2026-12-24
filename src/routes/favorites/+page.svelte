<script lang="ts">
  import { supabase } from '$lib/supabase/client';
  import { favorites } from '$lib/stores/favorites';
  import { onMount } from 'svelte';
  import * as m from '$lib/paraglide/messages';
  import { goto } from '$app/navigation';
  import ThumbnailCard from '$lib/components/ThumbnailCard.svelte';
  import MasonryGrid from '$lib/components/MasonryGrid.svelte';

  export let data;

  interface Illustration {
    id: string;
    title: string;
    image_url: string;
    thumbnail_url: string | null;
    description: string;
    tags: string[];
  }

  let allImages: Illustration[] = [];
  let isLoading = true;

  onMount(async () => {
    await favorites.init();

    let favIds: string[] = [];
    const unsubscribe = favorites.subscribe((favs) => {
      favIds = favs;
    });
    unsubscribe();

    if (favIds.length === 0) {
      isLoading = false;
      return;
    }

    const { data: imgData, error } = await supabase
      .from('illustrations')
      .select('id, title, image_url, thumbnail_url, description, tags')
      .in('id', favIds)
      .order('created_at', { ascending: false });

    if (!error && imgData) {
      allImages = imgData;
    }
    isLoading = false;
  });

  $: favoriteImages = allImages.filter((img) => $favorites.includes(img.id));

  async function handleCardFavorite(e: CustomEvent<{ id: string }>) {
    await favorites.toggle(e.detail.id);
  }
</script>

<svelte:head>
  <title>{m.favorites_title()} - Ferret Gallery</title>
</svelte:head>

<section class="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
  <div class="mb-8">
    <h1 class="text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">{m.favorites_title()}</h1>
    {#if !isLoading && favoriteImages.length > 0}
      <p class="mt-3 text-[15px] tabular-nums text-gray-500">
        {m.favorites_count({ count: favoriteImages.length })}
      </p>
    {/if}
  </div>

  {#if isLoading}
    <div class="flex gap-3 sm:gap-4" aria-busy="true" aria-label={m.gallery_loading()}>
      {#each Array(4) as _, c (c)}
        <div class="flex min-w-0 flex-1 flex-col gap-4 {c >= 2 ? 'hidden sm:flex' : ''}">
          {#each Array(2) as _, r (r)}
            <div class="animate-pulse rounded-2xl bg-gray-200/70" style="aspect-ratio: {(c + r) % 2 ? '4 / 5' : '3 / 4'}"></div>
          {/each}
        </div>
      {/each}
    </div>
  {:else if favoriteImages.length === 0}
    <div class="flex flex-col items-center py-20 text-center">
      <div class="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-accent-50 text-accent-500 dark:bg-accent-500/10">
        <svg class="h-7 w-7" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 20 20">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
          />
        </svg>
      </div>
      <h2 class="mb-2 text-xl font-semibold text-gray-900">{m.favorites_empty_title()}</h2>
      <p class="mb-6 max-w-sm text-gray-500">{m.favorites_empty_description()}</p>
      <a href="/gallery" class="btn-primary px-6 py-2.5">{m.favorites_browse_gallery()}</a>
    </div>
  {:else}
    <MasonryGrid items={favoriteImages} let:item={image}>
      <ThumbnailCard
        illustration={image}
        isLoggedIn={true}
        isFavorited={true}
        on:favorite={handleCardFavorite}
        on:cardClick={() => goto(`/artwork/${image.id}`)}
      />
    </MasonryGrid>
  {/if}
</section>
