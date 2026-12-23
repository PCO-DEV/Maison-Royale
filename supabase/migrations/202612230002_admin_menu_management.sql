-- Maison Royale: admin-only menu editing and public menu image storage
BEGIN;

-- Replace the broad membership-based menu write policy with admin-level access.
DROP POLICY IF EXISTS "Members can manage menu items" ON public.menu_items;
DROP POLICY IF EXISTS "Admins can manage menu items" ON public.menu_items;
CREATE POLICY "Admins can manage menu items"
  ON public.menu_items
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = menu_items.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = menu_items.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin')
    )
  );

-- Publicly readable images; only this restaurant's owner/admin/co-admin accounts
-- may upload, replace, or delete files inside its folder.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('menu-images', 'menu-images', true, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS "Public can view Maison Royale menu images" ON storage.objects;
CREATE POLICY "Public can view Maison Royale menu images"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'menu-images');

DROP POLICY IF EXISTS "Admins can upload Maison Royale menu images" ON storage.objects;
CREATE POLICY "Admins can upload Maison Royale menu images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND EXISTS (
      SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin')
    )
  );

DROP POLICY IF EXISTS "Admins can update Maison Royale menu images" ON storage.objects;
CREATE POLICY "Admins can update Maison Royale menu images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND EXISTS (
      SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin')
    )
  )
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND EXISTS (
      SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin')
    )
  );

DROP POLICY IF EXISTS "Admins can delete Maison Royale menu images" ON storage.objects;
CREATE POLICY "Admins can delete Maison Royale menu images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND EXISTS (
      SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin')
    )
  );

COMMIT;
