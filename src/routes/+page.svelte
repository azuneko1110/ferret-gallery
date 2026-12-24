<script lang="ts">
  import { supabase } from '$lib/supabase/client';
  import { favorites } from '$lib/stores/favorites';
  import { onMount, onDestroy } from 'svelte';
  import { browser } from '$app/environment';
  import { goto } from '$app/navigation';
  import * as m from '$lib/paraglide/messages';
  import backgroundImage from '../assets/background.png';
  import ThumbnailCard from '$lib/components/ThumbnailCard.svelte';

  export let data;

  interface Illustration {
    id: string;
    title: string;
    image_url: string;
    thumbnail_url: string | null;
    tags: string[];
  }

  let images: Illustration[] = [];
  let activeIndex = 0;
  let isAnimating = false;
  let touchStartX = 0;
  let touchEndX = 0;
  let carouselContainer: HTMLDivElement;

  $: isLoggedIn = !!data?.user;

  onMount(async () => {
    if (isLoggedIn) {
      await favorites.init();
    }

    const { data: dbData, error } = await supabase
      .from('illustrations')
      .select('id, title, image_url, thumbnail_url, tags')
      .limit(10);

    if (!error && dbData) {
      for (let i = dbData.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [dbData[i], dbData[j]] = [dbData[j], dbData[i]];
      }
      images = dbData;
    }

    window.addEventListener('keydown', handleKeydown);
  });

  onDestroy(() => {
    if (browser) {
      window.removeEventListener('keydown', handleKeydown);
    }
  });

  $: cardCount = images.length;
  $: canPrev = activeIndex > 0;
  $: canNext = activeIndex < cardCount - 1;

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowLeft') prev();
    if (e.key === 'ArrowRight') next();
  }

  function next() {
    if (isAnimating || activeIndex >= cardCount - 1) return;
    isAnimating = true;
    activeIndex++;
    setTimeout(() => (isAnimating = false), 450);
  }

  function prev() {
    if (isAnimating || activeIndex <= 0) return;
    isAnimating = true;
    activeIndex--;
    setTimeout(() => (isAnimating = false), 450);
  }

  function goTo(index: number) {
    if (isAnimating || index === activeIndex) return;
    isAnimating = true;
    activeIndex = index;
    setTimeout(() => (isAnimating = false), 450);
  }

  function handleTouchStart(e: TouchEvent) {
    touchStartX = e.touches[0].clientX;
  }

  function handleTouchEnd(e: TouchEvent) {
    touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX - touchEndX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) next();
      else prev();
    }
  }

  function getCardTransform(offset: number) {
    if (offset === 0) {
      return 'translateX(0) scale(1)';
    }
    const absOffset = Math.abs(offset);
    const direction = offset > 0 ? -1 : 1;
    const translateX = direction * (280 + (absOffset - 1) * 130);
    const scale = Math.max(0.55, 0.72 - (absOffset - 1) * 0.15);
    return `translateX(${translateX}px) scale(${scale})`;
  }

  function getCardOpacity(offset: number) {
    if (offset === 0) return '1';
    const absOffset = Math.abs(offset);
    if (absOffset === 1) return '0.65';
    if (absOffset === 2) return '0.4';
    return '0.2';
  }

  function getCardZIndex(offset: number) {
    if (offset === 0) return 30;
    return 20 - Math.abs(offset);
  }

  function getCardBlur(offset: number) {
    if (offset === 0) return 'blur(0px)';
    return `blur(${Math.min(3, Math.abs(offset))}px)`;
  }

  async function toggleFavorite(id: string, e: Event) {
    e.stopPropagation();
    if (!isLoggedIn) return;
    await favorites.toggle(id);
  }

  function handleCardFavorite(e: CustomEvent) {
    toggleFavorite(e.detail.id, e.detail.event);
  }
</script>

<div class="relative min-h-screen">
  <img
    src={backgroundImage}
    alt=""
    aria-hidden="true"
    class="pointer-events-none fixed inset-0 h-full w-full object-cover"
    style="opacity: 0.70; z-index: 0;"
  />
  <div class="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
     <section class="py-20 text-center">
      <a
        href="/gallery"
        class="inline-flex items-center justify-center rounded-md bg-gray-900 px-10 py-4 text-lg font-medium text-white transition-colors duration-200 hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 focus-visible:ring-offset-2 active:scale-[0.98]"
      >
        {m.home_view_gallery()}
      </a>
    </section>
    {#if images.length > 0}
      <section class="py-12">
        <h2 class="mb-10 text-center text-2xl font-semibold text-gray-900">
          {m.home_featured()}
        </h2>

        <div class="relative">
          <!-- Carousel -->
          <div
            bind:this={carouselContainer}
            class="relative flex h-[420px] items-center justify-center overflow-hidden"
            on:touchstart={handleTouchStart}
            on:touchend={handleTouchEnd}
            role="region"
            aria-label="Featured works gallery"
            tabindex="0"
          >
            {#each images as illustration, i (illustration.id)}
              {@const offset = i - activeIndex}
              {#if Math.abs(offset) <= 3}
                <div
                  class="absolute flex-shrink-0 transition-all duration-500 ease-out"
                  style="
                    transform: {getCardTransform(offset)};
                    opacity: {getCardOpacity(offset)};
                    z-index: {getCardZIndex(offset)};
                    filter: {getCardBlur(offset)};
                    width: 288px;
                    box-shadow: {offset === 0 ? '0 20px 50px rgba(0,0,0,0.25)' : '0 8px 20px rgba(0,0,0,0.12)'};
                    cursor: {Math.abs(offset) <= 1 ? 'pointer' : 'default'};
                  "
                  on:click={() => {
                    if (offset === 0) {
                      goto(`/artwork/${illustration.id}`);
                    } else if (Math.abs(offset) === 1) {
                      goTo(i);
                    }
                  }}
                >
                  <ThumbnailCard
                    illustration={illustration}
                    {isLoggedIn}
                    isFavorited={$favorites.includes(illustration.id)}
                    on:favorite={handleCardFavorite}
                  />
                </div>
              {/if}
            {/each}
          </div>

          <!-- Left arrow -->
          {#if canPrev}
            <button
              on:click={prev}
              class="absolute left-0 top-1/2 z-40 flex h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white transition-colors duration-200 hover:bg-gray-100 active:scale-95"
              aria-label="Previous"
            >
              <svg class="h-7 w-7 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          {/if}

          <!-- Right arrow -->
          {#if canNext}
            <button
              on:click={next}
              class="absolute right-0 top-1/2 z-40 flex h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white transition-colors duration-200 hover:bg-gray-100 active:scale-95"
              aria-label="Next"
            >
              <svg class="h-7 w-7 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          {/if}

          <!-- Progress dots -->
          <div class="mt-6 flex items-center justify-center gap-2">
            {#each images as _, i (images[i].id)}
              <button
                on:click={() => goTo(i)}
                class="transition-all duration-300 rounded-full {i === activeIndex ? 'w-8 bg-gray-900' : 'w-2 bg-gray-400 hover:bg-gray-500'}"
                style="height: 8px;"
                aria-label="Go to image {i + 1}"
              ></button>
            {/each}
          </div>
        </div>
      </section>
    {/if}
  </div>
</div>

<style>
  @media (max-width: 640px) {
    /* On mobile, the transforms are computed in JS but the container clips */
  }
</style>
