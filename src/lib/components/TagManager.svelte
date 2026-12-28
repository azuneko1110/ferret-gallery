<script lang="ts">
  import { enhance } from '$app/forms';
  import type { SubmitFunction } from '@sveltejs/kit';
  import * as m from '$lib/paraglide/messages';

  /** tag -> ids of works carrying it */
  export let tagWorks: Record<string, string[]> = {};

  let selected: Set<string> = new Set();
  let target = '';
  let filter = '';
  let isMerging = false;
  let message = '';
  let error = '';

  $: tags = Object.keys(tagWorks).sort(
    (a, b) => tagWorks[b].length - tagWorks[a].length || a.localeCompare(b)
  );
  $: visibleTags = tags.filter(
    (t) => !filter || t.toLowerCase().includes(filter.trim().toLowerCase())
  );

  $: sources = [...selected].filter((t) => t !== target.trim());
  $: affected = new Set(sources.flatMap((t) => tagWorks[t] ?? [])).size;
  $: canMerge = sources.length > 0 && target.trim().length > 0 && !isMerging;

  // ---- Duplicate suggestions ----------------------------------------------
  // Same text ignoring case/spaces, a plural "s"/"es", or a one-letter typo
  // (hanabe / hanabi). Cross-language pairs (snow / 雪) are left to the admin.

  function normalize(t: string) {
    return t
      .toLowerCase()
      .replace(/[\s_-]+/g, ' ')
      .trim();
  }

  function oneEditApart(a: string, b: string) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    let j = 0;
    let edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        i++;
        j++;
        continue;
      }
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  }

  function looksDuplicate(a: string, b: string) {
    const x = normalize(a);
    const y = normalize(b);
    if (x === y) return true;
    if (x + 's' === y || y + 's' === x || x + 'es' === y || y + 'es' === x) return true;
    const latin = /^[a-z ]+$/;
    return (
      latin.test(x) && latin.test(y) && Math.min(x.length, y.length) >= 5 && oneEditApart(x, y)
    );
  }

  $: suggestions = (() => {
    const out: { from: string; to: string }[] = [];
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        // tags are sorted by usage, so tags[i] is the more common one
        if (looksDuplicate(tags[i], tags[j])) out.push({ from: tags[j], to: tags[i] });
      }
    }
    return out;
  })();

  function toggle(tag: string) {
    if (selected.has(tag)) selected.delete(tag);
    else selected.add(tag);
    selected = selected;
    message = '';
    error = '';
  }

  function useSuggestion(s: { from: string; to: string }) {
    selected = new Set([s.from]);
    target = s.to;
    message = '';
    error = '';
  }

  function clearSelection() {
    selected = new Set();
    target = '';
  }

  const submit: SubmitFunction = ({ cancel }) => {
    const list = sources.map((s) => `「${s}」`).join('、');
    if (
      !confirm(
        m.admin_tags_confirm({ sources: list, target: target.trim(), count: String(affected) })
      )
    ) {
      cancel();
      return;
    }
    isMerging = true;
    message = '';
    error = '';
    return async ({ result, update }) => {
      isMerging = false;
      if (result.type === 'success') {
        message = m.admin_tags_merged({ count: String(result.data?.updated ?? 0) });
        clearSelection();
        await update({ reset: false });
      } else if (result.type === 'failure') {
        error = (result.data?.tagError as string) ?? m.admin_tags_error();
        await update({ reset: false });
      } else {
        error = m.admin_tags_error();
      }
    };
  };
</script>

<div>
  {#if suggestions.length > 0}
    <div class="mb-6">
      <h3 class="mb-2 text-xs font-medium uppercase tracking-wider text-gray-400">
        {m.admin_tags_suggestions()}
      </h3>
      <ul class="flex flex-wrap gap-2">
        {#each suggestions as s (s.from + '→' + s.to)}
          <li>
            <button
              type="button"
              on:click={() => useSuggestion(s)}
              class="group inline-flex items-center gap-2 rounded-full border border-dashed border-gray-300 py-1 pl-3 pr-1 text-[13px] text-gray-600 transition-colors hover:border-gray-400 hover:text-gray-900"
            >
              <span>{s.from} <span class="text-gray-400">({tagWorks[s.from].length})</span></span>
              <svg
                class="h-3.5 w-3.5 text-gray-400"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6" />
              </svg>
              <span class="font-medium text-gray-900">{s.to}</span>
              <span
                class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 group-hover:bg-gray-900 group-hover:text-white"
              >
                {m.admin_tags_use()}
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <!-- Merge bar -->
  <form
    method="POST"
    action="?/mergeTags"
    use:enhance={submit}
    class="mb-5 rounded-2xl bg-gray-50 p-4 ring-1 ring-inset ring-gray-200/60"
  >
    {#each sources as s (s)}
      <input type="hidden" name="source" value={s} />
    {/each}

    <div class="mb-3 flex min-h-[2rem] flex-wrap items-center gap-1.5">
      {#if sources.length === 0}
        <span class="text-sm text-gray-400">{m.admin_tags_select_hint()}</span>
      {:else}
        {#each sources as s (s)}
          <button type="button" on:click={() => toggle(s)} class="chip chip-active gap-1.5 pr-2.5">
            {s}
            <svg
              class="h-3 w-3 opacity-70"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        {/each}
        <button
          type="button"
          on:click={clearSelection}
          class="ml-1 text-xs text-gray-500 hover:text-gray-900"
        >
          {m.admin_tags_clear()}
        </button>
      {/if}
    </div>

    <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
      <label for="merge-target" class="shrink-0 text-sm font-medium text-gray-700"
        >{m.admin_tags_target()}</label
      >
      <input
        id="merge-target"
        name="target"
        list="tag-options"
        bind:value={target}
        maxlength="50"
        autocomplete="off"
        placeholder={m.admin_tags_target_placeholder()}
        class="input-field flex-1 rounded-full py-2"
      />
      <datalist id="tag-options">
        {#each tags as t (t)}<option value={t}></option>{/each}
      </datalist>
      <button type="submit" disabled={!canMerge} class="btn-primary shrink-0 px-5">
        {isMerging ? m.admin_tags_merging() : m.admin_tags_merge()}
        {#if canMerge}<span class="tabular-nums opacity-60">· {affected}</span>{/if}
      </button>
    </div>

    {#if message}
      <p class="mt-3 text-sm text-gray-700" role="status">{message}</p>
    {/if}
    {#if error}
      <p class="mt-3 text-sm text-red-600" role="alert">{error}</p>
    {/if}
  </form>

  <!-- All tags -->
  <div class="relative mb-3 max-w-xs">
    <svg
      class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      viewBox="0 0 24 24"
    >
      <circle cx="11" cy="11" r="7" />
      <path stroke-linecap="round" d="M20 20l-3.5-3.5" />
    </svg>
    <input
      type="search"
      bind:value={filter}
      placeholder={m.admin_tags_filter()}
      class="input-field rounded-full py-2 pl-9"
    />
  </div>

  <div class="flex flex-wrap gap-1.5">
    {#each visibleTags as tag (tag)}
      <button
        type="button"
        on:click={() => toggle(tag)}
        aria-pressed={selected.has(tag)}
        class="chip border {selected.has(tag)
          ? 'chip-active border-transparent'
          : target.trim() === tag
            ? 'border-accent-300 bg-accent-50 text-accent-700 dark:border-accent-500/40 dark:bg-accent-500/10 dark:text-accent-300'
            : 'border-gray-200 bg-white'}"
      >
        {tag}
        <span class="ml-1.5 text-[11px] tabular-nums opacity-50">{tagWorks[tag].length}</span>
      </button>
    {/each}
  </div>
</div>
