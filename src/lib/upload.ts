// Retain only the last successful PUT. A metadata retry must use the
// original path, even if the first completion response was lost.
export function createUpload() {
  let pending: { file: File; path: string } | undefined;
  async function put(file: File): Promise<string> {
    // Step 1: get a signed upload URL from the server (admin-gated)
    const urlRes = await fetch('/api/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: file.type }),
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
    formData.append('', file);

    const uploadRes = await fetch(signedUrl, {
      method: 'PUT',
      headers: { 'x-upsert': 'false' },
      body: formData,
    });

    if (!uploadRes.ok) {
      throw new Error('Storage upload failed. Please try again.');
    }

    return path;
  }
  return async (
    file: File,
    metadata: { title: string; description: string | null; tags: string[] }
  ) => {
    if (pending?.file !== file) pending = { file, path: await put(file) };
    const response = await fetch('/api/upload-complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...metadata, storagePath: pending.path }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.message ?? 'Could not save the artwork record.');
    }
    pending = undefined;
  };
}
