<script lang="ts">
  import * as m from '$lib/paraglide/messages';
  import { goto } from '$app/navigation';
  import { fade } from 'svelte/transition';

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
    const file = e.dataTransfer?.files?.[0];
    if (file && fileInput) {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      fileInput.files = transfer.files;
      handleFileSelect({ target: fileInput } as Event);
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

<div class="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
  <h1 class="mb-2 text-3xl font-bold text-gray-900">{m.upload_title()}</h1>
  <p class="mb-8 text-gray-500">{m.upload_subtitle()}</p>

  <div class="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
    <form on:submit={handleUpload} class="space-y-6">
      {#if uploadSuccess}
        <div
          class="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3"
          transition:fade
        >
          <svg
            class="h-5 w-5 flex-shrink-0 text-gray-900"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M5 13l4 4L19 7"
            />
          </svg>
          <div>
            <p class="text-sm font-medium text-gray-900">{m.upload_success()}</p>
            <p class="text-xs text-gray-600">{m.upload_redirecting()}</p>
          </div>
        </div>
      {/if}
      {#if uploadError}
        <div
          class="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3"
          transition:fade
        >
          <svg
            class="h-5 w-5 flex-shrink-0 text-red-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p class="text-sm font-medium text-red-700">{uploadError}</p>
        </div>
      {/if}
      <div>
        <label for="dropzone-file" class="mb-2 block text-sm font-medium text-gray-700">
          {m.upload_image()}
        </label>
        <label
          for="dropzone-file"
          class="flex h-48 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 transition-colors hover:bg-gray-100"
          on:drop={handleDrop}
          on:dragover={handleDragOver}
        >
          {#if previewUrl}
            <img
              src={previewUrl}
              alt="Preview"
              class="h-full w-full rounded-lg object-cover"
            />
          {:else}
            <div class="flex flex-col items-center justify-center pb-6 pt-5">
              <svg
                class="mb-3 h-10 w-10 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M7 16a4 4 0 01-.88 7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
              <p class="mb-2 text-sm text-gray-500">
                {m.upload_click_or_drag()}
              </p>
              <p class="text-xs text-gray-400">{m.upload_file_types()}</p>
            </div>
          {/if}
          <input
            id="dropzone-file"
            bind:this={fileInput}
            type="file"
            class="hidden"
            required
            accept="image/jpeg,image/png,image/gif,image/webp,image/avif"
            on:change={handleFileSelect}
          />
        </label>
      </div>

      <div>
        <label for="title" class="mb-2 block text-sm font-medium text-gray-700">
          {m.upload_title_label()}
        </label>
        <input
          type="text"
          id="title"
          bind:value={title}
          required
          maxlength="200"
          class="w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 placeholder-gray-400 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          placeholder={m.upload_title_placeholder()}
        />
      </div>

      <div>
        <label for="tags" class="mb-2 block text-sm font-medium text-gray-700">
          {m.upload_tags()}
        </label>
        <input
          type="text"
          id="tags"
          bind:value={tags}
          required
          class="w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 placeholder-gray-400 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          placeholder={m.upload_tags_placeholder()}
        />
        <p class="mt-1 text-xs text-gray-400">{m.upload_tags_helper()}</p>
      </div>

      <div class="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
        <div>
          <p class="text-sm font-medium text-gray-700">AI-generated artwork</p>
          <p class="text-xs text-gray-400">When enabled, the tag "ai art" is added automatically.</p>
        </div>
        <button
          type="button"
          on:click={() => (isAiGenerated = !isAiGenerated)}
          class="relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors {isAiGenerated ? 'bg-gray-900' : 'bg-gray-300'}"
          aria-pressed={isAiGenerated}
          aria-label="Toggle AI-generated artwork"
        >
          <span
            class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform {isAiGenerated ? 'translate-x-6' : 'translate-x-1'}"
          ></span>
        </button>
      </div>

      <div>
        <label for="description" class="mb-2 block text-sm font-medium text-gray-700">
          {m.upload_description()}
        </label>
        <textarea
          id="description"
          bind:value={description}
          rows={4}
          maxlength="5000"
          class="w-full resize-none rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 placeholder-gray-400 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          placeholder={m.upload_description_placeholder()}
        ></textarea>
      </div>

      <div class="flex gap-4">
        <a
          href="/gallery"
          class="flex-1 rounded-lg bg-gray-200 px-6 py-3 text-center font-medium text-gray-900 transition-colors hover:bg-gray-300"
        >
          {m.upload_cancel()}
        </a>
        <button
          type="submit"
          disabled={isUploading}
          class="flex-1 rounded-md bg-gray-900 px-6 py-3 font-medium text-white transition-colors duration-200 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {#if isUploading}
            <span class="flex items-center justify-center gap-2">
              <svg class="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="4"
                />
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              {m.upload_submit()}
            </span>
          {:else}
            {m.upload_submit()}
          {/if}
        </button>
      </div>
    </form>
  </div>
</div>
