/**
 * One-off backfill: generates the ~400px thumbnail and ~1200px preview WebP
 * variants for illustrations uploaded before the app generated them itself, and
 * stores their public URLs in thumbnail_url / preview_url.
 *
 * Needs Node 22.18+ (runs TypeScript directly) and the service role key, which
 * is read from the environment and must never be committed:
 *
 *   node --env-file=.env scripts/backfill-thumbnails.ts --dry-run
 *   node --env-file=.env scripts/backfill-thumbnails.ts
 *
 * Environment:
 *   VITE_SUPABASE_URL           project URL (same as the app uses)
 *   SUPABASE_SERVICE_ROLE_KEY   service role key (bypasses RLS)
 *
 * Flags:
 *   --dry-run   list the rows that would be processed, change nothing
 *   --force     regenerate variants for every row, not just missing ones
 *   --limit=N   process at most N rows
 *
 * Safe to re-run: variants are uploaded with upsert, and by default only rows
 * without stored variants are touched.
 */
import { createClient } from '@supabase/supabase-js';
import { generateVariantsFor } from '../src/lib/server/imageVariants.ts';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
const limitArg = args.find((a) => a.startsWith('--limit='));
const limit = limitArg ? Number(limitArg.split('=')[1]) : Infinity;

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. via --env-file=.env).');
  process.exit(1);
}
if (!Number.isFinite(limit) && limitArg) {
  console.error('--limit must be a number.');
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

interface Row {
  id: string;
  title: string;
  storage_path: string;
  thumbnail_url: string | null;
  preview_url: string | null;
}

function needsBackfill(row: Row): boolean {
  if (force) return true;
  const previewMissing = !row.preview_url || row.preview_url.includes('/storage/v1/render/image/');
  return !row.thumbnail_url || previewMissing;
}

const { data, error } = await supabase
  .from('illustrations')
  .select('id, title, storage_path, thumbnail_url, preview_url')
  .order('created_at', { ascending: true });

if (error || !data) {
  console.error('Could not list illustrations:', error);
  process.exit(1);
}

const todo = (data as Row[]).filter(needsBackfill).slice(0, limit);
console.log(`${data.length} illustrations, ${todo.length} to process${dryRun ? ' (dry run)' : ''}.`);

let ok = 0;
let failed = 0;
for (const row of todo) {
  const label = `${row.id} "${row.title}" (${row.storage_path})`;
  if (dryRun) {
    console.log(`would process ${label}`);
    continue;
  }
  try {
    const variants = await generateVariantsFor(supabase, row.storage_path, { upsert: true });
    const { error: updateErr } = await supabase
      .from('illustrations')
      .update({ thumbnail_url: variants.thumbnailUrl, preview_url: variants.previewUrl })
      .eq('id', row.id);
    if (updateErr) throw updateErr;
    ok++;
    console.log(`ok   ${label}`);
  } catch (err) {
    failed++;
    console.error(`FAIL ${label}:`, err instanceof Error ? err.message : err);
  }
}

if (!dryRun) console.log(`Done: ${ok} updated, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
