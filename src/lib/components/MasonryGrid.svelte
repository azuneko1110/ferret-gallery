<script lang="ts">
  // Items are dealt into columns left-to-right, so reading order follows the
  // list order and a card never jumps columns while its image loads.
  //
  // The server cannot know card heights, so it renders a plain CSS grid. Once
  // mounted, the same elements become a masonry: 1px rows, and each card spans
  // its measured height. The nodes must not be recreated for this, because
  // removing a pending lazy image from the page makes Chrome download it.
  import { onMount } from 'svelte';

  type T = $$Generic<{ id: string }>;

  export let items: T[] = [];

  let innerWidth = 0;
  let mounted = false;
  let grid: HTMLDivElement;
  let heights: Record<string, number> = {};
  let observer: ResizeObserver | undefined;

  $: columnCount = innerWidth >= 1280 ? 5 : innerWidth >= 1024 ? 4 : innerWidth >= 640 ? 3 : 2;
  $: rowGap = innerWidth >= 640 ? 20 : 16;

  function measure(nodes: Iterable<Element>) {
    for (const node of nodes) {
      const { cardId } = (node as HTMLElement).dataset;
      const height = Math.ceil(node.getBoundingClientRect().height);
      if (cardId && height > 0) heights[cardId] = height;
    }
    heights = heights;
  }

  function observe(node: HTMLElement) {
    observer?.observe(node);
    return { destroy: () => observer?.unobserve(node) };
  }

  onMount(() => {
    // Measure now rather than in the observer's first callback, so the page has
    // its full height when the scroll position is restored.
    measure(grid.children);
    mounted = true;
    observer = new ResizeObserver((entries) => measure(entries.map((e) => e.target)));
    for (const node of grid.children) observer.observe(node);
    return () => observer?.disconnect();
  });
</script>

<svelte:window bind:innerWidth />

<div
  bind:this={grid}
  class="grid grid-cols-2 items-start gap-x-3 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5 {mounted
    ? 'grid-flow-row-dense auto-rows-[1px]'
    : 'gap-y-4 sm:gap-y-5'}"
>
  {#each items as item, index (item.id)}
    <div
      class="min-w-0 animate-card-in"
      data-card-id={item.id}
      style={mounted
        ? `grid-column:${(index % columnCount) + 1};grid-row:span ${(heights[item.id] ?? 0) + rowGap}`
        : ''}
      use:observe
    >
      <slot {item} {index} />
    </div>
  {/each}
</div>
