<script lang="ts">
  import * as m from '$lib/paraglide/messages';
  import { goto } from '$app/navigation';
  import { fade } from 'svelte/transition';
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase/client';

  let title = '';
  let tags = '';
  let description = '';
  let isAiGenerated = false;
  let fileInput: HTMLInputElement;
  let selectedFile: File | null = null;
  let previewUrl: string | null = null;
  let isUploading = false;
  let uploadError = '';
  let uploadSuccess = false;

  const ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/avif',
  ];
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const MAX_TITLE_LENGTH = 200;
  const MAX_DESCRIPTION_LENGTH = 5000;
  const MAX_TAGS = 20;
  const MAX_TAG_LENGTH = 50;

  // ---- Tag helper: reuse existing tags instead of creating near-duplicates.
  let existingTags: { tag: string; count: number }[] = [];
  let isDragging = false;

  onMount(async () => {
    const { data } = await supabase.from('illustrations').select('tags');
    const counts = new Map<string, number>();
    for (const row of data ?? []) {
      for (const t of (row.tags as string[]) ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    existingTags = [...counts]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  });

  $: parsedTags = tags
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  $: currentToken = tags.trim().endsWith(',') ? '' : (tags.split(',').pop() ?? '').trim().toLowerCase();
  $: tagSuggestions = existingTags
    .filter(
      ({ tag }) =>
        tag !== 'ai art' &&
        !(currentToken ? parsedTags.slice(0, -1) : parsedTags).includes(tag) &&
        (currentToken === '' || tag.toLowerCase().includes(currentToken)),
    )
    .slice(0, 14);

  function addTag(tag: string) {
    const kept = currentToken ? parsedTags.slice(0, -1) : parsedTags;
    tags = [...kept, tag].join(', ') + ', ';
  }

  function removeTag(tag: string) {
    tags = parsedTags.filter((t) => t !== tag).join(', ');
  }

  function handleDragLeave(e: DragEvent) {
    const zone = e.currentTarget as HTMLElement;
    if (!zone.contains(e.relatedTarget as Node | null)) isDragging = false;
  }

  function clearImage() {
    selectedFile = null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    if (fileInput) fileInput.value = '';
  }

  function handleFileSelect(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      uploadError = 'Only JPEG, PNG, GIF, WebP or AVIF images can be uploaded.';
      input.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      uploadError = 'Images must be 10 MB or smaller.';
      input.value = '';
      return;
    }

    selectedFile = file;
    previewUrl = URL.createObjectURL(file);
    uploadError = '';
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    isDragging = false;
    const file = e.dataTransfer?.files?.[0];
    if (file && fileInput) {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      fileInput.files = transfer.files;
      handleFileSelect({ target: fileInput } as unknown as Event);
    }
  }

  function handleDragOver(e: Event) {
    e.preventDefault();
  }

  function resetForm() {
    title = '';
    tags = '';
    description = '';
    isAiGenerated = false;
    selectedFile = null;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
    if (fileInput) fileInput.value = '';
  }

  async function handleUpload(e: Event) {
    e.preventDefault();
    if (!selectedFile) {
      uploadError = 'Please choose an image file to upload.';
      return;
    }

    if (!title || title.length > MAX_TITLE_LENGTH) {
      uploadError = 'Please enter a title of up to 200 characters.';
      return;
    }

    if (description.length > MAX_DESCRIPTION_LENGTH) {
      uploadError = 'The description is too long.';
      return;
    }

    const userTags = tags
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0 && t.length <= MAX_TAG_LENGTH);

    const tagsArray = isAiGenerated
      ? ['ai art', ...userTags.filter((t) => t.toLowerCase() !== 'ai art')].slice(0, MAX_TAGS)
      : userTags.slice(0, MAX_TAGS);

    if (tagsArray.length === 0) {
      uploadError = 'Please add at least one tag.';
      return;
    }

    isUploading = true;
    uploadError = '';
    uploadSuccess = false;

    try {
      // Step 1: get a signed upload URL from the server (admin-gated)
      const urlRes = await fetch('/api/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentType: selectedFile.type }),
      });

      if (!urlRes.ok) {
        const err = await urlRes.json().catch(() => ({}));
        throw new Error(err.message ?? 'Could not create upload URL.');
      }

      const { signedUrl, path } = await urlRes.json();

      // Step 2: upload the file directly to Supabase Storage from the browser.
      // Supabase's signed upload endpoint expects FormData with the file in a
      // keyless field, matching the SDK's uploadToSignedUrl implementation.
      const formData = new FormData();
      formData.append('cacheControl', '3600');
      formData.append('', selectedFile);

      const uploadRes = await fetch(signedUrl, {
        method: 'PUT',
        headers: { 'x-upsert': 'false' },
        body: formData,
      });

      if (!uploadRes.ok) {
        throw new Error('Storage upload failed. Please try again.');
      }

      // Step 3: send metadata to the server to create the database record
      const metaRes = await fetch('/api/upload-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: description || null,
          tags: tagsArray,
          storagePath: path,
          contentType: selectedFile.type,
        }),
      });

      if (!metaRes.ok) {
        const err = await metaRes.json().catch(() => ({}));
        throw new Error(err.message ?? 'Could not save the artwork record.');
      }

      uploadSuccess = true;
      resetForm();
      setTimeout(() => goto('/gallery'), 1500);
    } catch (err) {
      uploadError = err instanceof Error ? err.message : 'Upload failed. Please try again.';
    } finally {
      isUploading = false;
    }
  }
</script>

<svelte:head>
  <title>{m.upload_title()} - Ferret Gallery</title>
</svelte:head>

<section class="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
  <div class="mb-8">
    <h1 class="text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">{m.upload_title()}</h1>
    <p class="mt-3 text-[15px] text-gray-500">{m.upload_subtitle()}</p>
  </div>

  <form on:submit={handleUpload} class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
    <!-- Image -->
    <div>
      <label
        for="dropzone-file"
        class="group relative flex min-h-[20rem] w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl transition-all duration-200 lg:h-full lg:min-h-[32rem] {previewUrl
          ? 'bg-[#0c0c0d]'
          : isDragging
            ? 'border-2 border-dashed border-accent-400 bg-accent-50/60 dark:bg-accent-500/10'
            : 'border-2 border-dashed border-gray-300 bg-white hover:border-gray-400 hover:bg-gray-100/50'}"
        on:drop={handleDrop}
        on:dragover={handleDragOver}
        on:dragenter={() => (isDragging = true)}
        on:dragleave={handleDragLeave}
      >
        {#if previewUrl}
          <img src={previewUrl} alt="" aria-hidden="true" class="absolute inset-0 h-full w-full scale-125 object-cover opacity-30 blur-3xl" />
          <img src={previewUrl} alt={title || 'Preview'} class="relative max-h-[70vh] max-w-[calc(100%-3rem)] rounded-xl object-contain shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]" />
          <div class="absolute right-3 top-3 flex gap-2">
            <span class="glass-btn w-auto px-4 text-sm font-medium">{m.upload_change_image()}</span>
            <button
              type="button"
              class="glass-btn"
              aria-label={m.upload_remove_image()}
              title={m.upload_remove_image()}
              on:click|preventDefault|stopPropagation={clearImage}
            >
              <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          {#if selectedFile}
            <span class="absolute bottom-3 left-3 max-w-[70%] truncate rounded-full bg-black/40 px-3 py-1 text-xs text-[#fff]/80 backdrop-blur-md">
              {selectedFile.name} · {(selectedFile.size / 1024 / 1024).toFixed(1)} MB
            </span>
          {/if}
        {:else}
          <div class="flex flex-col items-center px-6 text-center">
            <div
              class="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-500 transition-transform duration-300 group-hover:-translate-y-0.5 {isDragging
                ? '-translate-y-1 bg-accent-100 text-accent-600'
                : ''}"
            >
              <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m0 0L8 8m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
              </svg>
            </div>
            <p class="text-[15px] font-medium text-gray-900">{m.upload_click_or_drag()}</p>
            <p class="mt-1 text-sm text-gray-400">{m.upload_file_types()}</p>
          </div>
        {/if}
        <input
          id="dropzone-file"
          bind:this={fileInput}
          type="file"
          class="sr-only"
          required
          accept="image/jpeg,image/png,image/gif,image/webp,image/avif"
          on:change={handleFileSelect}
        />
      </label>
    </div>

    <!-- Details -->
    <div class="flex flex-col rounded-3xl border border-gray-200/70 bg-white p-6 shadow-soft sm:p-7">
      {#if uploadSuccess}
        <div class="mb-5 flex items-center gap-3 rounded-2xl bg-gray-50 px-4 py-3 ring-1 ring-inset ring-gray-200/60" transition:fade role="status">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-500 text-[#fff]">
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </span>
          <div>
            <p class="text-sm font-medium text-gray-900">{m.upload_success()}</p>
            <p class="text-xs text-gray-500">{m.upload_redirecting()}</p>
          </div>
        </div>
      {/if}
      {#if uploadError}
        <div class="mb-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700" transition:fade role="alert">{uploadError}</div>
      {/if}

      <div class="space-y-5">
        <div>
          <label for="title" class="mb-1.5 block text-sm font-medium text-gray-700">{m.upload_title_label()}</label>
          <input
            type="text"
            id="title"
            bind:value={title}
            required
            maxlength="200"
            class="input-field py-2.5"
            placeholder={m.upload_title_placeholder()}
          />
        </div>

        <div>
          <label for="tags" class="mb-1.5 block text-sm font-medium text-gray-700">{m.upload_tags()}</label>
          <input
            type="text"
            id="tags"
            bind:value={tags}
            required
            autocomplete="off"
            class="input-field py-2.5"
            placeholder={m.upload_tags_placeholder()}
          />
          {#if parsedTags.length > 0 || isAiGenerated}
            <div class="mt-2 flex flex-wrap gap-1.5">
              {#if isAiGenerated}
                <span class="chip chip-active h-7 cursor-default px-3 text-xs">ai art</span>
              {/if}
              {#each parsedTags as tag (tag)}
                <button type="button" on:click={() => removeTag(tag)} class="chip chip-active h-7 gap-1 px-3 text-xs">
                  {tag}
                  <svg class="h-3 w-3 opacity-70" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                    <path stroke-linecap="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              {/each}
            </div>
          {/if}
          {#if tagSuggestions.length > 0}
            <p class="mb-1.5 mt-3 text-xs text-gray-400">{m.upload_existing_tags()}</p>
            <div class="flex flex-wrap gap-1.5">
              {#each tagSuggestions as s (s.tag)}
                <button type="button" on:click={() => addTag(s.tag)} class="chip h-7 border border-gray-200 bg-white px-3 text-xs">
                  {s.tag}
                  <span class="ml-1 text-[10px] tabular-nums opacity-50">{s.count}</span>
                </button>
              {/each}
            </div>
          {:else}
            <p class="mt-1.5 text-xs text-gray-400">{m.upload_tags_helper()}</p>
          {/if}
        </div>

        <div class="flex items-center justify-between gap-4 rounded-2xl bg-gray-50 px-4 py-3 ring-1 ring-inset ring-gray-200/60">
          <div>
            <p class="text-sm font-medium text-gray-800">{m.upload_ai_label()}</p>
            <p class="text-xs text-gray-500">{m.upload_ai_helper()}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isAiGenerated}
            aria-label={m.upload_ai_label()}
            on:click={() => (isAiGenerated = !isAiGenerated)}
            class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 {isAiGenerated
              ? 'bg-accent-500'
              : 'bg-gray-300'}"
          >
            <span
              class="inline-block h-5 w-5 rounded-full bg-[#fff] shadow transition-transform duration-200 {isAiGenerated
                ? 'translate-x-[22px]'
                : 'translate-x-0.5'}"
            ></span>
          </button>
        </div>

        <div>
          <label for="description" class="mb-1.5 block text-sm font-medium text-gray-700">{m.upload_description()}</label>
          <textarea
            id="description"
            bind:value={description}
            rows={4}
            maxlength="5000"
            class="input-field resize-none py-2.5"
            placeholder={m.upload_description_placeholder()}
          ></textarea>
        </div>
      </div>

      <div class="mt-auto flex gap-3 pt-6">
        <a href="/gallery" class="btn-secondary flex-1 py-2.5">{m.upload_cancel()}</a>
        <button type="submit" disabled={isUploading} class="btn-primary flex-1 py-2.5">
          {#if isUploading}
            <span class="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
            {m.upload_uploading()}
          {:else}
            {m.upload_submit()}
          {/if}
        </button>
      </div>
    </div>
  </form>
</section>
