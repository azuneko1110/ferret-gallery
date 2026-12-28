/*
  # Rate limits for comments and anonymous ratings

  The app limits visitors by IP address, but the anon key is public, so anyone
  can also write through the data API directly. These triggers are the backstop.

  The database cannot tell anonymous visitors apart (visitor ids are chosen by
  the client), so anonymous limits are shared: per illustration and site-wide.
  They are set well above normal traffic. Signed-in users are limited per account.

  - Anonymous comments: 10 per illustration in 10 minutes, 60 site-wide per hour
  - Signed-in comments: 10 per user per minute
  - New anonymous ratings: 30 per illustration and 300 site-wide per hour
    (changing an existing rating is not limited)

  SQLSTATE PT429 makes PostgREST answer with HTTP 429.
*/

CREATE INDEX IF NOT EXISTS idx_comments_created_at
  ON public.comments (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ratings_created_at
  ON public.ratings (created_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_comment_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Serialize the check, so parallel requests cannot all pass it at once.
  PERFORM pg_advisory_xact_lock(
    hashtextextended('comment-rate:' || COALESCE(NEW.user_id::text, 'anon'), 0)
  );

  IF NEW.user_id IS NOT NULL THEN
    IF (SELECT count(*) FROM public.comments
        WHERE user_id = NEW.user_id
          AND created_at > clock_timestamp() - interval '1 minute') >= 10 THEN
      RAISE EXCEPTION 'too many comments' USING ERRCODE = 'PT429';
    END IF;
  ELSIF (SELECT count(*) FROM public.comments
         WHERE user_id IS NULL
           AND illustration_id = NEW.illustration_id
           AND created_at > clock_timestamp() - interval '10 minutes') >= 10
     OR (SELECT count(*) FROM public.comments
         WHERE user_id IS NULL
           AND created_at > clock_timestamp() - interval '1 hour') >= 60 THEN
    RAISE EXCEPTION 'too many comments' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_anonymous_rating_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('rating-rate:anon', 0));

  -- An upsert of an existing rating also fires this trigger; let it through.
  IF EXISTS (
    SELECT 1 FROM public.ratings
    WHERE illustration_id = NEW.illustration_id
      AND anonymous_visitor_id = NEW.anonymous_visitor_id
  ) THEN
    RETURN NEW;
  END IF;

  IF (SELECT count(*) FROM public.ratings
      WHERE user_id IS NULL
        AND illustration_id = NEW.illustration_id
        AND created_at > clock_timestamp() - interval '1 hour') >= 30
  OR (SELECT count(*) FROM public.ratings
      WHERE user_id IS NULL
        AND created_at > clock_timestamp() - interval '1 hour') >= 300 THEN
    RAISE EXCEPTION 'too many ratings' USING ERRCODE = 'PT429';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_comment_rate_limit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_anonymous_rating_rate_limit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_comment_rate_limit ON public.comments;
CREATE TRIGGER trg_comment_rate_limit
  BEFORE INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_comment_rate_limit();

DROP TRIGGER IF EXISTS trg_anonymous_rating_rate_limit ON public.ratings;
CREATE TRIGGER trg_anonymous_rating_rate_limit
  BEFORE INSERT ON public.ratings
  FOR EACH ROW WHEN (NEW.user_id IS NULL)
  EXECUTE FUNCTION public.enforce_anonymous_rating_rate_limit();
