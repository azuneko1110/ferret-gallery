<script lang="ts">
  import * as m from '$lib/paraglide/messages';

  /**
   * Reusable 5-star rating component.
   *
   * - Interactive mode: five clickable stars with hover preview.
   *   Emits a "select" event with the chosen rating (1-5).
   * - Display-only mode: renders average as filled/half/empty stars.
   */

  export let interactive = false;
  export let average = 0;
  export let count = 0;
  export let userRating: number | null = null;
  export let disabled = false;
  export let size = 'md';

  let hoverRating = 0;

  $: starSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  $: displayValue =
    interactive && hoverRating > 0 ? hoverRating : interactive && userRating ? userRating : average;

  function handleStarClick(rating: number, e: Event) {
    e.stopPropagation();
    if (disabled || rating < 1 || rating > 5) return;
    dispatchSelect(rating);
  }

  function handleStarEnter(rating: number) {
    if (disabled) return;
    hoverRating = rating;
  }

  function handleStarLeave() {
    hoverRating = 0;
  }

  import { createEventDispatcher } from 'svelte';
  const dispatch = createEventDispatcher<{ select: { rating: number } }>();

  function dispatchSelect(rating: number) {
    dispatch('select', { rating });
  }

  // For display mode: compute fill percentage for each star position
  function starFill(position: number, value: number): 'full' | 'half' | 'empty' {
    if (value >= position) return 'full';
    if (value >= position - 0.5) return 'half';
    return 'empty';
  }
</script>

{#if interactive}
  <!-- Interactive: clickable star buttons -->
  <div
    class="flex items-center gap-1"
    on:mouseleave={handleStarLeave}
    role="radiogroup"
    aria-label={m.rating_title()}
    tabindex="-1"
  >
    {#each Array(5) as _, i (i)}
      {@const starValue = i + 1}
      {@const filled = starValue <= displayValue}
      <button
        type="button"
        on:click={(e) => handleStarClick(starValue, e)}
        on:mouseenter={() => handleStarEnter(starValue)}
        {disabled}
        class="{starSize} transition-transform hover:scale-110 {disabled
          ? 'cursor-default'
          : 'cursor-pointer'}"
        aria-label="{starValue} star{starValue > 1 ? 's' : ''}"
        role="radio"
        tabindex={starValue === (userRating ?? 1) ? 0 : -1}
        on:keydown={(e) => {
          const direction = ['ArrowRight', 'ArrowDown'].includes(e.key)
            ? 1
            : ['ArrowLeft', 'ArrowUp'].includes(e.key)
              ? -1
              : 0;
          if (!direction) return;
          e.preventDefault();
          e.stopPropagation();
          const next = (i + direction + 5) % 5;
          e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
          dispatchSelect(next + 1);
        }}
        aria-checked={userRating === starValue}
      >
        <svg class="{starSize} {filled ? 'fill-amber-400' : 'fill-gray-300'}" viewBox="0 0 20 20">
          <path
            d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z"
          />
        </svg>
      </button>
    {/each}
  </div>
{:else}
  <!-- Display-only: filled/half/empty stars with average + count -->
  <div class="flex items-center gap-1.5">
    <div class="relative flex items-center" aria-label="Average rating {average} out of 5">
      {#each Array(5) as _, i (i)}
        {@const position = i + 1}
        {@const fill = starFill(position, displayValue)}
        <div class="relative {starSize}">
          <!-- Base (empty) star -->
          <svg class="{starSize} fill-gray-300" viewBox="0 0 20 20">
            <path
              d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z"
            />
          </svg>
          {#if fill === 'full'}
            <svg class="absolute inset-0 {starSize} fill-amber-400" viewBox="0 0 20 20">
              <path
                d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z"
              />
            </svg>
          {:else if fill === 'half'}
            <div class="absolute inset-0 overflow-hidden" style="width: 50%;">
              <svg class="{starSize} fill-amber-400" viewBox="0 0 20 20">
                <path
                  d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z"
                />
              </svg>
            </div>
          {/if}
        </div>
      {/each}
    </div>
    {#if count > 0}
      <span class="text-sm font-medium text-gray-700">{average.toFixed(1)}</span>
      <span class="text-xs text-gray-500">
        ({count > 1 ? m.rating_count({ count }) : m.rating_single()})
      </span>
    {:else}
      <span class="text-xs text-gray-400">{m.rating_none()}</span>
    {/if}
  </div>
{/if}
