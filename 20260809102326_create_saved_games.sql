/*
# Create saved_games table (single-tenant, no auth)

1. New Tables
- `saved_games`
  - `id` (uuid, primary key) - unique game identifier
  - `share_code` (text, unique) - short shareable code for URL
  - `game_data` (jsonb) - full game configuration including title, teacher, class, school, teams, questions
  - `created_at` (timestamptz) - creation timestamp
  - `updated_at` (timestamptz) - last update timestamp

2. Security
- Enable RLS on `saved_games`.
- Allow anon + authenticated CRUD because the data is intentionally shared/public (teacher saves at home, opens at school via share link).
- No user_id / no sign-in required for this app.
*/

CREATE TABLE IF NOT EXISTS saved_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_code text UNIQUE NOT NULL,
  game_data jsonb NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE saved_games ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_saved_games" ON saved_games;
CREATE POLICY "anon_select_saved_games" ON saved_games FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_saved_games" ON saved_games;
CREATE POLICY "anon_insert_saved_games" ON saved_games FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_saved_games" ON saved_games;
CREATE POLICY "anon_update_saved_games" ON saved_games FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_saved_games" ON saved_games;
CREATE POLICY "anon_delete_saved_games" ON saved_games FOR DELETE
  TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_saved_games_share_code ON saved_games(share_code);
