<script lang="ts">
  import { onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import { browser } from '$app/environment';

  export let previewSrc: string;
  export let fullSrc: string | null = null;
  export let placeholderSrc: string | null = null;
  export let alt: string;
  export let loadingLabel: string;
  export let errorLabel: string;
  export let retryLabel: string;
  export let className = '';

  const SPINNER_DELAY_MS = 175;
  const FADE_MS = 200;
  const reduceMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let ratio = 4 / 3;
  let shownSrc: string | null = null;
  let previewFailed = false;
  let fullFailed = false;
  let showSpinner = false;
  let previewAttempt = 0;
  let fullAttempt = 0;

  let token = 0;
  let spinnerTimer: ReturnType<typeof setTimeout> | undefined;

  function clearSpinner() {
    clearTimeout(spinnerTimer);
    showSpinner = false;
  }

  function loadImage(url: string, onReady: (img: HTMLImageElement) => void, onFail: () => void) {
    const id = ++token;
    clearSpinner();
    spinnerTimer = setTimeout(() => {
      if (id === token) showSpinner = true;
    }, SPINNER_DELAY_MS);

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      img.decode().catch(() => {}).then(() => {
        if (id !== token) return;
        clearSpinner();
        onReady(img);
      });
    };
    img.onerror = () => {
      if (id !== token) return;
      clearSpinner();
      onFail();
    };
    img.src = url;
  }

  function measure(img: HTMLImageElement) {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      ratio = img.naturalWidth / img.naturalHeight;
    }
  }

  function startPreview() {
    shownSrc = null;
    previewFailed = false;
    const url = previewSrc;
    loadImage(
      url,
      (img) => {
        measure(img);
        shownSrc = url;
      },
      () => {
        previewFailed = true;
      },
    );
  }

  function startFull() {
    if (!fullSrc) return;
    fullFailed = false;
    const url = fullSrc;
    loadImage(
      url,
      () => {
        shownSrc = url;
      },
      () => {
        fullFailed = true;
      },
    );
  }

  function retry() {
    if (previewFailed) {
      previewAttempt += 1;
    } else {
      fullAttempt += 1;
    }
  }

  $: if (browser) {
    previewSrc;
    previewAttempt;
    startPreview();
  }

  $: if (browser && fullSrc && shownSrc === previewSrc) {
    fullAttempt;
    startFull();
  }

  onDestroy(() => {
    token += 1;
    clearSpinner();
  });
</script>

<div class="relative w-full overflow-hidden bg-gray-100 {className}" style="aspect-ratio: {ratio};">
  {#if placeholderSrc}
    <img
      src={placeholderSrc}
      alt=""
      aria-hidden="true"
      on:load={(e) => {
        if (!shownSrc) measure(e.currentTarget);
      }}
      class="absolute inset-0 h-full w-full scale-110 object-contain blur-xl transition-opacity duration-200 motion-reduce:transition-none {shownSrc
        ? 'opacity-0'
        : 'opacity-100'}"
    />
  {/if}

  {#if shownSrc}
    <img
      src={shownSrc}
      {alt}
      in:fade={{ duration: reduceMotion ? 0 : FADE_MS }}
      class="absolute inset-0 h-full w-full object-contain"
    />
  {/if}

  {#if showSpinner && !shownSrc && !previewFailed}
    <div class="absolute inset-0 flex items-center justify-center" role="status">
      <span
        class="h-8 w-8 animate-spin rounded-full border-2 border-gray-300 border-t-gray-700 motion-reduce:animate-none"
      ></span>
      <span class="sr-only">{loadingLabel}</span>
    </div>
  {/if}

  {#if previewFailed || fullFailed}
    <div
      role="alert"
      class="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm shadow-sm"
    >
      <span class="text-red-600">{errorLabel}</span>
      <button type="button" on:click={retry} class="btn-secondary px-3 py-1 text-sm">
        {retryLabel}
      </button>
    </div>
  {/if}
</div>
