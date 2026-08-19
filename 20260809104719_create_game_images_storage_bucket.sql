/*
# Create storage bucket for game images

1. Storage
- Create a public bucket named `game-images` to store question and option images.
- Images are uploaded by teachers (no auth) and viewed by anyone with the share link.
- This is a single-tenant app with no sign-in, so public read/write is intentional.

2. Security
- Public bucket: readable by everyone (anon + authenticated).
- Upload/Update/Delete: allowed for anon + authenticated (no auth in this app).
- These policies are intentionally permissive because the app has no sign-in flow
  and game data (including images) is meant to be shared via public links.
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('game-images', 'game-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read for game-images" ON storage.objects;
CREATE POLICY "Public read for game-images" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'game-images');

DROP POLICY IF EXISTS "Public upload for game-images" ON storage.objects;
CREATE POLICY "Public upload for game-images" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'game-images');

DROP POLICY IF EXISTS "Public update for game-images" ON storage.objects;
CREATE POLICY "Public update for game-images" ON storage.objects
  FOR UPDATE TO anon, authenticated
  USING (bucket_id = 'game-images')
  WITH CHECK (bucket_id = 'game-images');

DROP POLICY IF EXISTS "Public delete for game-images" ON storage.objects;
CREATE POLICY "Public delete for game-images" ON storage.objects
  FOR DELETE TO anon, authenticated
  USING (bucket_id = 'game-images');
