<script lang="ts">
  import { resolve } from '$app/paths';
  import { favorites } from '$lib/stores/favorites';
  import { browser } from '$app/environment';
  import * as m from '$lib/paraglide/messages';
  import { goto } from '$app/navigation';
  import ThumbnailCard from '$lib/components/ThumbnailCard.svelte';
  import MasonryGrid from '$lib/components/MasonryGrid.svelte';

  export let data;

  // The server already knows the favourites, so the store starts from its list.
  if (browser) favorites.seed(data.images.map((img) => img.id));

  $: favoriteImages = browser
    ? data.images.filter((img) => $favorites.includes(img.id))
    : data.images;

  async function handleCardFavorite(e: CustomEvent<{ id: string }>) {
    await favorites.toggle(e.detail.id);
  }
</script>

<svelte:head>
  <title>{m.favorites_title()} - Ferret Gallery</title>
</svelte:head>

<section class="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
  <div class="mb-8">
    <h1 class="text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">
      {m.favorites_title()}
    </h1>
    {#if favoriteImages.length > 0}
      <p class="mt-3 text-[15px] tabular-nums text-gray-500">
        {m.favorites_count({ count: favoriteImages.length })}
      </p>
    {/if}
  </div>

  {#if favoriteImages.length === 0}
    <div class="flex flex-col items-center py-20 text-center">
      <div
        class="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-accent-50 text-accent-500 dark:bg-accent-500/10"
      >
        <svg
          class="h-7 w-7"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          viewBox="0 0 20 20"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
          />
        </svg>
      </div>
      <h2 class="mb-2 text-xl font-semibold text-gray-900">{m.favorites_empty_title()}</h2>
      <p class="mb-6 max-w-sm text-gray-500">{m.favorites_empty_description()}</p>
      <a href={resolve('/gallery')} class="btn-primary px-6 py-2.5"
        >{m.favorites_browse_gallery()}</a
      >
    </div>
  {:else}
    <MasonryGrid items={favoriteImages} let:item={image}>
      <ThumbnailCard
        illustration={image}
        isLoggedIn={true}
        isFavorited={true}
        on:favorite={handleCardFavorite}
        on:cardClick={() => goto(resolve(`/artwork/${image.id}`))}
      />
    </MasonryGrid>
  {/if}
</section>
