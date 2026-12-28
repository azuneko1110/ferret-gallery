import { publicArtwork } from '$lib/server/media';
import type { PageServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { limitedRead } from '$lib/server/timeLimit';
import type { Artwork, ArtworkDetails } from '$lib/types/artwork';
import { error } from '@sveltejs/kit';

type PublicDetails = Omit<ArtworkDetails, 'userRating'> & {
  artwork: Artwork;
  prevId: string | null;
  nextId: string | null;
};

export const load: PageServerLoad = async ({ params, locals, cookies }) => {
  const supabase = createServerClient(cookies);
  const [details, own] = await Promise.all([
    limitedRead((signal) =>
      supabase.rpc('artwork_details', { p_id: params.id }).abortSignal(signal)
    ),
    locals.user
      ? limitedRead((signal) =>
          supabase.rpc('get_user_rating', { p_illustration_id: params.id }).abortSignal(signal)
        )
      : null,
  ]);
  if (details?.error?.code === '22P02' || (details && !details.error && !details.data)) {
    throw error(404, 'Artwork not found');
  }
  if (!details || details.error) throw error(503, 'Artwork temporarily unavailable');
  const { artwork, ...rest } = details.data as PublicDetails;
  return {
    ...rest,
    artwork: publicArtwork(artwork),
    user: locals.user,
    role: locals.role,
    userRating: (own?.data as number | null) ?? null,
  };
};
