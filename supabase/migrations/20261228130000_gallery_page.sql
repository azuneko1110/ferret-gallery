-- Apply search and sort to the whole collection before returning 40 cards.
CREATE FUNCTION public.gallery_page(
  p_query text, p_tags text[], p_sort text, p_seed text, p_offset integer, p_facets boolean
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, pg_temp AS $$
  WITH matches AS (
    SELECT i.id, i.created_at
    FROM public.illustrations i
    WHERE i.tags @> p_tags AND (
      p_query = '' OR strpos(lower(i.title), lower(p_query)) > 0
      OR EXISTS (SELECT FROM unnest(i.tags) t WHERE strpos(lower(t), lower(p_query)) > 0)
    )
  ), ranked AS (
    SELECT m.id, row_number() OVER (ORDER BY
      CASE WHEN p_sort = 'top' THEN s.average END DESC NULLS LAST,
      CASE WHEN p_sort = 'top' THEN s.count END DESC NULLS LAST,
      CASE WHEN p_sort = 'random' THEN md5(m.id::text || p_seed) END,
      m.created_at DESC, m.id DESC
    ) AS position
    FROM matches m
    LEFT JOIN public.rating_summary() s ON p_sort = 'top' AND m.id = s.illustration_id
    ORDER BY position LIMIT 40 OFFSET greatest(0, p_offset)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM matches),
    'images', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id, 'title', i.title, 'tags', i.tags, 'description', i.description,
        'thumbnail_url', i.thumbnail_url, 'preview_url', i.preview_url,
        'image_url', i.image_url, 'created_at', i.created_at
      ) ORDER BY r.position)
      FROM ranked r JOIN public.illustrations i ON i.id = r.id
    ), '[]'::jsonb),
    'tagCounts', CASE WHEN p_facets THEN (
      SELECT coalesce(jsonb_object_agg(tag, uses), '{}'::jsonb)
      FROM (SELECT tag, count(DISTINCT i.id) AS uses
            FROM public.illustrations i, unnest(i.tags) tag
            WHERE tag IS NOT NULL GROUP BY tag) counts
    ) END
  );
$$;
REVOKE EXECUTE ON FUNCTION public.gallery_page(text,text[],text,text,integer,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gallery_page(text,text[],text,text,integer,boolean) TO anon, authenticated;
