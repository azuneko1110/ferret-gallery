<script lang="ts">
  // Items are dealt into columns left-to-right, so reading order follows the
  // list order and a card never jumps columns while its image loads.
  type T = $$Generic<{ id: string }>;

  export let items: T[] = [];

  let innerWidth = 0;

  $: columnCount = innerWidth >= 1280 ? 5 : innerWidth >= 1024 ? 4 : innerWidth >= 640 ? 3 : 2;
  $: columns = items.reduce<T[][]>(
    (cols, item, i) => {
      cols[i % columnCount].push(item);
      return cols;
    },
    Array.from({ length: columnCount }, () => []),
  );
</script>

<svelte:window bind:innerWidth />

<div class="flex gap-3 sm:gap-4">
  {#each columns as column, c (c)}
    <div class="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5">
      {#each column as item (item.id)}
        <div class="animate-card-in">
          <slot {item} />
        </div>
      {/each}
    </div>
  {/each}
</div>
