/*
# Admin Notification Center: notifications table, triggers, and RLS

## Purpose
Creates a notification system that automatically alerts the site administrator
whenever someone posts a new comment or submits a new rating on an artwork.
Notifications are created by database triggers, not by the application, so the
browser can never insert fake notifications or change the recipient.

## New Tables

### `notifications`
- `id` (uuid, primary key)
- `recipient_id` (uuid, not null, references auth.users, cascade on delete) — the admin who receives the notification
- `type` (text, not null, check in 'comment','rating') — what kind of action
- `illustration_id` (uuid, not null, references illustrations, cascade on delete) — which artwork
- `comment_id` (uuid, references comments, cascade on delete, nullable) — the comment that triggered it
- `actor_id` (uuid, references auth.users, set null on delete, nullable) — who performed the action; not exposed to the client
- `actor_name` (text, not null, default 'Guest') — display name snapshot (username or 'Guest')
- `comment_preview` (text, nullable) — first 200 chars of the comment, snapshot
- `rating_value` (smallint, nullable) — the star rating given
- `dedup_key` (text, nullable) — internal key for rating-change dedup; not exposed to the client
- `is_read` (boolean, not null, default false) — read/unread state
- `created_at` (timestamptz, not null, default now())
- `updated_at` (timestamptz, not null, default now())

## New Functions

### `handle_comment_notification()`
AFTER INSERT trigger on `comments`. For each admin user (except the commenter
themselves), inserts a notification with type='comment', a snapshot of the
commenter's display name, and a 200-character preview of the comment text.

### `handle_rating_notification()`
AFTER INSERT OR UPDATE trigger on `ratings`. For each admin user (except the
rater themselves), upserts a notification with type='rating'. On first rating,
a new notification is created. When the same person later changes their rating,
the existing notification's `rating_value` is updated in place — no duplicate
notifications are created. The anonymous visitor UUID is hashed (md5) inside
the dedup key so the raw identifier is never stored in this table.

### `update_notifications_updated_at()`
BEFORE UPDATE trigger on `notifications`. Stamps `updated_at` with `now()`.

## Security (RLS)

- RLS enabled on `notifications`.
- `select_own_notifications` (SELECT, authenticated): `auth.uid() = recipient_id`
- `update_own_notifications_read` (UPDATE, authenticated): `auth.uid() = recipient_id` — column-restricted to `is_read` only
- `delete_own_notifications` (DELETE, authenticated): `auth.uid() = recipient_id`
- No INSERT policy — notifications are created only by triggers, never by the client.
- No `anon` access of any kind.
- Column-level SELECT grant excludes `dedup_key` and `actor_id` (internal fields).
- Column-level UPDATE grant covers only `is_read`.

## Important Notes

1. Deleting a notification deletes only the notification record — never the
   original artwork, comment, rating, or user.
2. Deleting an artwork cascades to its notifications (the FK has ON DELETE CASCADE).
3. The admin is never notified about their own comments or ratings.
4. Anonymous ratings use a hashed dedup key so the raw visitor UUID is not stored.
5. All trigger functions have `SET search_path = public, pg_temp` to prevent
   search-path hijacking, matching the hardening applied to existing triggers.
*/

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('comment', 'rating')),
  illustration_id uuid NOT NULL REFERENCES illustrations(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name text NOT NULL DEFAULT 'Guest',
  comment_preview text,
  rating_value smallint,
  dedup_key text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON notifications(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON notifications(recipient_id) WHERE is_read = false;
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_dedup_recipient
  ON notifications(dedup_key, recipient_id) WHERE dedup_key IS NOT NULL;

-- Trigger function: create comment notifications
CREATE OR REPLACE FUNCTION public.handle_comment_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_name text;
  v_preview text;
  v_admin_id uuid;
BEGIN
  SELECT username INTO v_actor_name FROM public.profiles WHERE id = NEW.user_id;
  v_actor_name := COALESCE(v_actor_name, 'Guest');
  v_preview := left(NEW.content, 200);

  FOR v_admin_id IN SELECT id FROM public.profiles WHERE role = 'admin' LOOP
    IF v_admin_id IS DISTINCT FROM NEW.user_id THEN
      INSERT INTO public.notifications
        (recipient_id, type, illustration_id, comment_id, actor_id, actor_name, comment_preview)
      VALUES
        (v_admin_id, 'comment', NEW.illustration_id, NEW.id, NEW.user_id, v_actor_name, v_preview);
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

-- Trigger function: create or update rating notifications
CREATE OR REPLACE FUNCTION public.handle_rating_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_name text;
  v_dedup text;
  v_admin_id uuid;
BEGIN
  SELECT username INTO v_actor_name FROM public.profiles WHERE id = NEW.user_id;
  v_actor_name := COALESCE(v_actor_name, 'Guest');

  v_dedup := NEW.illustration_id::text || ':' ||
    COALESCE(NEW.user_id::text, 'anon:' || md5(NEW.anonymous_visitor_id::text));

  FOR v_admin_id IN SELECT id FROM public.profiles WHERE role = 'admin' LOOP
    IF v_admin_id IS DISTINCT FROM NEW.user_id THEN
      INSERT INTO public.notifications
        (recipient_id, type, illustration_id, actor_id, actor_name, rating_value, dedup_key)
      VALUES
        (v_admin_id, 'rating', NEW.illustration_id, NEW.user_id, v_actor_name, NEW.rating, v_dedup)
      ON CONFLICT (dedup_key, recipient_id) WHERE dedup_key IS NOT NULL
      DO UPDATE SET rating_value = EXCLUDED.rating_value;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

-- Trigger function: stamp updated_at
CREATE OR REPLACE FUNCTION public.update_notifications_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Triggers
DROP TRIGGER IF EXISTS trg_comment_notification ON public.comments;
CREATE TRIGGER trg_comment_notification
  AFTER INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.handle_comment_notification();

DROP TRIGGER IF EXISTS trg_rating_notification ON public.ratings;
CREATE TRIGGER trg_rating_notification
  AFTER INSERT OR UPDATE ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.handle_rating_notification();

DROP TRIGGER IF EXISTS trg_notifications_updated_at ON public.notifications;
CREATE TRIGGER trg_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.update_notifications_updated_at();

-- RLS policies: only the recipient can read, mark-read, or delete
DROP POLICY IF EXISTS "select_own_notifications" ON public.notifications;
CREATE POLICY "select_own_notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "update_own_notifications_read" ON public.notifications;
CREATE POLICY "update_own_notifications_read"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "delete_own_notifications" ON public.notifications;
CREATE POLICY "delete_own_notifications"
  ON public.notifications FOR DELETE
  TO authenticated
  USING (auth.uid() = recipient_id);

-- Column-level grants: exclude internal fields from client reads,
-- restrict UPDATE to is_read only
REVOKE ALL ON public.notifications FROM anon, authenticated;

GRANT SELECT (id, recipient_id, type, illustration_id, comment_id, actor_name, comment_preview, rating_value, is_read, created_at, updated_at)
  ON public.notifications TO authenticated;

GRANT UPDATE (is_read) ON public.notifications TO authenticated;

GRANT DELETE ON public.notifications TO authenticated;
