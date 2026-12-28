<script lang="ts">
  import { page } from '$app/stores';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { favorites } from '$lib/stores/favorites';
  import { previewUrl } from '$lib/utils/imageUrl';
  import ArtworkView from '$lib/components/ArtworkView.svelte';

  export let data;

  // The gallery is newest-first, so "previous" (left) is the newer neighbour
  // and "next" (right) the older one, matching the order of the grid.
  $: newerId = data.nextId;
  $: olderId = data.prevId;

  onMount(() => {
    if (data.user) favorites.init();
  });
</script>

<svelte:head>
  <title>{data.artwork.title} - Ferret Gallery</title>
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Ferret Gallery" />
  <meta property="og:title" content={data.artwork.title} />
  <meta property="og:image" content={new URL(previewUrl(data.artwork), $page.url.origin).href} />
  {#if data.artwork.description}
    <meta property="og:description" content={data.artwork.description} />
  {/if}
  <meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<div class="mx-auto max-w-[1600px] px-3 pb-8 pt-4 sm:px-6 lg:h-[calc(100dvh-5.5rem)] lg:pb-6">
  {#key data.artwork.id}
    <ArtworkView
      artwork={data.artwork}
      details={{
        favoriteCount: data.favoriteCount,
        comments: data.comments ?? [],
        ratingAverage: data.ratingAverage,
        ratingCount: data.ratingCount,
        userRating: data.userRating,
      }}
      viewer={{ user: data.user, role: data.role }}
      hasPrev={!!newerId}
      hasNext={!!olderId}
      on:prev={() => newerId && goto(resolve(`/artwork/${newerId}`), { noScroll: true })}
      on:next={() => olderId && goto(resolve(`/artwork/${olderId}`), { noScroll: true })}
    />
  {/key}
</div>
