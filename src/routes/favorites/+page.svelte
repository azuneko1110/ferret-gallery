<script lang="ts">
  import { supabase } from '$lib/supabase/client';
  import { favorites } from '$lib/stores/favorites';
  import { onMount } from 'svelte';
  import * as m from '$lib/paraglide/messages';
  import Tag from '$lib/components/Tag.svelte';
  import { thumbnailUrl } from '$lib/utils/imageUrl';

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

  async function toggleFavorite(id: string, e: Event) {
    e.stopPropagation();
    await favorites.toggle(id);
  }
</script>

<svelte:head>
  <title>{m.favorites_title()} - Ferret Gallery</title>
</svelte:head>

<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
  <h1 class="mb-8 text-3xl font-bold text-gray-900">{m.favorites_title()}</h1>

  {#if isLoading}
    <div class="py-16 text-center">
      <p class="text-lg text-gray-500">{m.gallery_loading()}</p>
    </div>
  {:else if favoriteImages.length === 0}
    <div class="py-16 text-center">
      <div class="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-gray-200">
        <svg class="h-10 w-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 20 20">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
          />
        </svg>
      </div>
      <h2 class="mb-2 text-xl font-semibold text-gray-900">{m.favorites_empty_title()}</h2>
      <p class="mb-6 text-gray-500">{m.favorites_empty_description()}</p>
      <a
        href="/gallery"
        class="inline-flex items-center rounded-md bg-gray-900 px-6 py-3 font-medium text-white transition-colors duration-200 hover:bg-gray-800"
      >
        {m.favorites_browse_gallery()}
      </a>
    </div>
  {:else}
    <p class="mb-6 text-gray-500">
      {m.favorites_count({ count: favoriteImages.length })}
    </p>

    <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {#each favoriteImages as image (image.id)}
        {@const thumbSrc = thumbnailUrl(image)}
        <a
          href="/gallery"
          class="group overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors duration-200 hover:border-gray-400"
        >
          <div class="relative h-48 overflow-hidden bg-gray-100">
            <img
              src={thumbSrc}
              alt={image.title}
              loading="lazy"
              decoding="async"
              class="absolute inset-0 h-full w-full object-cover transition-opacity group-hover:opacity-90"
              style="object-position: center 30%;"
            />
            <button
              on:click={(e) => toggleFavorite(image.id, e)}
              class="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/80 transition-colors hover:bg-gray-100"
            >
              <svg class="h-5 w-5 fill-current text-gray-900" viewBox="0 0 20 20">
                <path
                  d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
                />
              </svg>
            </button>
          </div>
          <div class="p-4">
            <h3 class="mb-2 font-semibold text-gray-900">{image.title}</h3>
            <div class="flex flex-wrap gap-1">
              {#each image.tags.slice(0, 3) as tag}
                <Tag {tag} size="sm" />
              {/each}
            </div>
          </div>
        </a>
      {/each}
    </div>
  {/if}
</div>
