-- The preview and the update must cover the same collection, even when
-- more than one PostgREST page of illustrations carries a tag.
CREATE FUNCTION public.admin_tag_works() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF public.is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_object_agg(tag, ids), '{}'::jsonb)
    FROM (SELECT tag, array_agg(DISTINCT i.id) ids
          FROM public.illustrations i, unnest(i.tags) tag
          WHERE tag IS NOT NULL GROUP BY tag) t
  );
END;
$$;

CREATE FUNCTION public.admin_merge_tags(p_sources text[], p_target text) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
  updated integer;
BEGIN
  IF public.is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  p_target := btrim(p_target);
  IF p_target IS NULL OR length(p_target) NOT BETWEEN 1 AND 50
     OR NOT EXISTS (SELECT FROM unnest(p_sources) s WHERE s <> p_target AND btrim(s) <> '') THEN
    RAISE EXCEPTION 'invalid merge';
  END IF;
  -- One statement, preserving the first occurrence of each resulting tag.
  UPDATE public.illustrations i SET tags = ARRAY(
    SELECT CASE WHEN tag = ANY(p_sources) THEN p_target ELSE tag END
    FROM unnest(i.tags) WITH ORDINALITY AS t(tag, pos)
    GROUP BY 1 ORDER BY min(pos)
  ) WHERE i.tags && array_remove(p_sources, p_target);
  GET DIAGNOSTICS updated = ROW_COUNT;
  RETURN updated;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_tag_works(), public.admin_merge_tags(text[],text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_tag_works(), public.admin_merge_tags(text[],text) TO authenticated;
