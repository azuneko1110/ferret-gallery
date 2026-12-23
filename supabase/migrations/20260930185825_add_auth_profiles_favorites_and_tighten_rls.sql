/*
# Add authentication foundation: profiles, favorites, and tightened RLS

## Purpose
Set up the database layer for user authentication with two roles (user, admin),
per-user favorites, and tightened security on the illustrations table and storage
bucket so that only authenticated users can read and only admins can write.

## 1. New Tables

### profiles
- `id` (uuid, primary key) — references auth.users(id), one row per user
- `email` (text, not null) — copied from the auth user's email for convenience
- `role` (text, not null, default 'user') — either 'user' or 'admin'
- `created_at` (timestamptz, default now()) — when the profile was created

### favorites
- `id` (uuid, primary key, auto-generated)
- `user_id` (uuid, not null, default auth.uid()) — references auth.users(id)
- `illustration_id` (uuid, not null) — references illustrations(id)
- `created_at` (timestamptz, default now())
- Unique constraint on (user_id, illustration_id) to prevent duplicate favorites

## 2. Trigger: auto-create profile on signup
- `handle_new_user()` function runs AFTER INSERT on auth.users
- Creates a profile row with role='user' and the user's email
- `on_auth_user_created` trigger invokes this function

## 3. Security Changes

### illustrations table (tightened from previous wide-open policies)
- SELECT: authenticated users only (was anon + authenticated)
- INSERT: admin users only (was anon + authenticated)
- UPDATE: admin users only (was anon + authenticated)
- DELETE: admin users only (was anon + authenticated)

### profiles table
- SELECT: users can read their own profile
- UPDATE: users can update their own profile (but NOT the role column —
  role is managed via the admin panel or direct DB access only)

### favorites table
- SELECT: users can see only their own favorites
- INSERT: users can favorite images (authenticated only)
- DELETE: users can remove their own favorites
- No UPDATE needed (favorites are toggled via insert/delete)

### storage.objects (tightened)
- SELECT: authenticated users can read illustrations bucket (was anon + authenticated)
- INSERT: admin users only can upload to illustrations bucket
- DELETE: admin users only can delete from illustrations bucket

## 4. Important Notes
1. The first admin account must be created by signing up normally, then manually
   updating their profile row: UPDATE profiles SET role = 'admin' WHERE email = '...';
2. Gallery and home page remain publicly viewable because the illustrations SELECT
   policy is now `TO authenticated` — this will work once the auth flow is built
   in the next steps. Until then, anonymous browsing will not see illustrations.
3. The role column is enforced at the policy level using a subquery:
   EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
4. Old anon policies on illustrations and storage are dropped and replaced.
*/