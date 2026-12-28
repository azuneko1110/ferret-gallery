-- Aggregate before the API applies its row limit. Only public rating columns
-- are read. The invoker's existing grants and RLS policies still apply.
CREATE FUNCTION public.rating_summary(p_ids uuid[] DEFAULT NULL)
RETURNS TABLE(illustration_id uuid, average numeric, count bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, pg_temp
AS $$
  SELECT r.illustration_id, round(avg(r.rating), 1), count(*)
  FROM public.ratings r
  WHERE p_ids IS NULL OR r.illustration_id = ANY(p_ids)
  GROUP BY r.illustration_id;
$$;

-- Keep private caller-specific ratings in the existing get_user_rating RPC.
-- Name each returned field explicitly so future columns stay private.
CREATE FUNCTION public.artwork_details(p_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'artwork', jsonb_build_object(
      'id', i.id, 'title', i.title, 'image_url', i.image_url,
      'thumbnail_url', i.thumbnail_url, 'preview_url', i.preview_url,
      'description', i.description, 'tags', i.tags, 'created_at', i.created_at
    ),
    'prevId', (SELECT id FROM public.illustrations
               WHERE (created_at, id) < (i.created_at, i.id)
               ORDER BY created_at DESC, id DESC LIMIT 1),
    'nextId', (SELECT id FROM public.illustrations
               WHERE (created_at, id) > (i.created_at, i.id)
               ORDER BY created_at, id LIMIT 1),
    'favoriteCount', public.get_favorite_count(i.id),
    'ratingAverage', coalesce(s.average, 0),
    'ratingCount', coalesce(s.count, 0),
    'comments', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'user_id', c.user_id, 'content', c.content,
        'created_at', c.created_at, 'updated_at', c.updated_at,
        'author_username', coalesce(p.username, 'Anonymous')
      ) ORDER BY c.created_at, c.id)
      FROM public.comments c
      LEFT JOIN public.profiles p ON p.id = c.user_id
      WHERE c.illustration_id = i.id
    ), '[]'::jsonb)
  )
  FROM public.illustrations i
  LEFT JOIN public.rating_summary(ARRAY[p_id]) s ON s.illustration_id = i.id
  WHERE i.id = p_id;
$$;

REVOKE EXECUTE ON FUNCTION public.rating_summary(uuid[]), public.artwork_details(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rating_summary(uuid[]), public.artwork_details(uuid) TO anon, authenticated;
