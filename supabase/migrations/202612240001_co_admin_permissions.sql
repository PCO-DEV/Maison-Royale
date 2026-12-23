-- Maison Royale: delegated co-admin permissions and protected access
BEGIN;

CREATE TABLE IF NOT EXISTS public.co_admin_permissions (
  restaurant_id uuid NOT NULL,
  user_id uuid NOT NULL,
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (restaurant_id, user_id)
);

ALTER TABLE public.co_admin_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.co_admin_permissions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.has_restaurant_permission(p_restaurant_id uuid, p_permission text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_permissions jsonb;
BEGIN
  SELECT role INTO v_role
  FROM public.restaurant_members
  WHERE restaurant_id = p_restaurant_id AND user_id = auth.uid()
  LIMIT 1;

  IF v_role IN ('owner', 'admin') THEN RETURN true; END IF;
  IF v_role <> 'co_admin' THEN RETURN false; END IF;

  SELECT permissions INTO v_permissions
  FROM public.co_admin_permissions
  WHERE restaurant_id = p_restaurant_id AND user_id = auth.uid();

  IF p_permission = 'orders_view' THEN
    RETURN coalesce((v_permissions ->> 'orders_view')::boolean, false)
        OR coalesce((v_permissions ->> 'orders_manage')::boolean, false);
  ELSIF p_permission = 'reservations_view' THEN
    RETURN coalesce((v_permissions ->> 'reservations_view')::boolean, false)
        OR coalesce((v_permissions ->> 'reservations_manage')::boolean, false);
  END IF;

  RETURN coalesce((v_permissions ->> p_permission)::boolean, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_restaurant_permissions(p_restaurant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_permissions jsonb;
BEGIN
  SELECT role INTO v_role
  FROM public.restaurant_members
  WHERE restaurant_id = p_restaurant_id AND user_id = auth.uid()
  LIMIT 1;

  IF v_role IN ('owner', 'admin') THEN
    RETURN '{"overview":true,"orders_view":true,"orders_manage":true,"reservations_view":true,"reservations_manage":true,"menu_manage":true,"delivery_manage":true}'::jsonb;
  END IF;

  IF v_role IS NULL OR v_role <> 'co_admin' THEN
    RETURN '{}'::jsonb;
  END IF;

  SELECT permissions INTO v_permissions
  FROM public.co_admin_permissions
  WHERE restaurant_id = p_restaurant_id AND user_id = auth.uid();

  v_permissions := coalesce(v_permissions, '{}'::jsonb);
  RETURN jsonb_build_object(
    'overview', coalesce((v_permissions ->> 'overview')::boolean, false),
    'orders_view', coalesce((v_permissions ->> 'orders_view')::boolean, false) OR coalesce((v_permissions ->> 'orders_manage')::boolean, false),
    'orders_manage', coalesce((v_permissions ->> 'orders_manage')::boolean, false),
    'reservations_view', coalesce((v_permissions ->> 'reservations_view')::boolean, false) OR coalesce((v_permissions ->> 'reservations_manage')::boolean, false),
    'reservations_manage', coalesce((v_permissions ->> 'reservations_manage')::boolean, false),
    'menu_manage', coalesce((v_permissions ->> 'menu_manage')::boolean, false),
    'delivery_manage', coalesce((v_permissions ->> 'delivery_manage')::boolean, false)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.has_restaurant_permission(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_restaurant_permissions(uuid) FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.get_my_restaurant_overview_counts(p_restaurant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_permissions jsonb;
  v_orders bigint;
  v_reservations bigint;
  v_menu bigint;
BEGIN
  SELECT role INTO v_role
  FROM public.restaurant_members
  WHERE restaurant_id = p_restaurant_id AND user_id = auth.uid()
  LIMIT 1;

  IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
    SELECT permissions INTO v_permissions
    FROM public.co_admin_permissions
    WHERE restaurant_id = p_restaurant_id AND user_id = auth.uid();
    IF v_role <> 'co_admin' OR NOT coalesce((v_permissions ->> 'overview')::boolean, false) THEN
      RAISE EXCEPTION 'Not authorised to view dashboard overview';
    END IF;
  END IF;

  SELECT count(*) INTO v_orders FROM public.orders WHERE restaurant_id = p_restaurant_id;
  SELECT count(*) INTO v_reservations FROM public.reservations WHERE restaurant_id = p_restaurant_id;
  SELECT count(*) INTO v_menu FROM public.menu_items WHERE restaurant_id = p_restaurant_id;

  RETURN jsonb_build_object('orders', v_orders, 'reservations', v_reservations, 'menu', v_menu);
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_restaurant_overview_counts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_restaurant_overview_counts(uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.has_restaurant_permission(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_restaurant_permissions(uuid) TO authenticated;

-- Order line items and delivery events must follow the parent order's visibility.
DROP POLICY IF EXISTS "Co-admin permission order item visibility" ON public.order_items;
CREATE POLICY "Co-admin permission order item visibility"
  ON public.order_items AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          EXISTS (SELECT 1 FROM public.restaurant_members rm
            WHERE rm.restaurant_id = o.restaurant_id AND rm.user_id = (SELECT auth.uid())
            AND rm.role IN ('owner','admin','member','staff'))
          OR public.has_restaurant_permission(o.restaurant_id, 'orders_view')
          OR EXISTS (SELECT 1 FROM public.restaurant_members rm
            WHERE rm.restaurant_id = o.restaurant_id AND rm.user_id = (SELECT auth.uid())
            AND rm.role = 'delivery' AND o.assigned_delivery_user_id = (SELECT auth.uid()))
        )
    )
  );

DROP POLICY IF EXISTS "Co-admin permission delivery event visibility" ON public.order_delivery_events;
CREATE POLICY "Co-admin permission delivery event visibility"
  ON public.order_delivery_events AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = order_delivery_events.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner','admin','member','staff')
    )
    OR public.has_restaurant_permission(order_delivery_events.restaurant_id, 'orders_view')
    OR (
      EXISTS (SELECT 1 FROM public.restaurant_members rm
        WHERE rm.restaurant_id = order_delivery_events.restaurant_id
          AND rm.user_id = (SELECT auth.uid()) AND rm.role = 'delivery')
      AND EXISTS (SELECT 1 FROM public.orders o
        WHERE o.id = order_delivery_events.order_id
          AND o.restaurant_id = order_delivery_events.restaurant_id
          AND o.assigned_delivery_user_id = (SELECT auth.uid()))
    )
  );

-- Co-admin order visibility and update rights are controlled by explicit permissions.
DROP POLICY IF EXISTS "Co-admin permission order visibility" ON public.orders;
CREATE POLICY "Co-admin permission order visibility"
  ON public.orders AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = orders.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin','member','staff'))
    OR public.has_restaurant_permission(orders.restaurant_id, 'orders_view')
    OR EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = orders.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role = 'delivery' AND orders.assigned_delivery_user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Co-admin permission order updates" ON public.orders;
CREATE POLICY "Co-admin permission order updates"
  ON public.orders AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = orders.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin','member','staff'))
    OR public.has_restaurant_permission(orders.restaurant_id, 'orders_manage')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = orders.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin','member','staff'))
    OR public.has_restaurant_permission(orders.restaurant_id, 'orders_manage')
  );

DROP POLICY IF EXISTS "Co-admin permission reservation visibility" ON public.reservations;
CREATE POLICY "Co-admin permission reservation visibility"
  ON public.reservations AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = reservations.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin','member','staff'))
    OR public.has_restaurant_permission(reservations.restaurant_id, 'reservations_view')
  );

DROP POLICY IF EXISTS "Co-admin permission reservation updates" ON public.reservations;
CREATE POLICY "Co-admin permission reservation updates"
  ON public.reservations AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = reservations.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin','member','staff'))
    OR public.has_restaurant_permission(reservations.restaurant_id, 'reservations_manage')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = reservations.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin','member','staff'))
    OR public.has_restaurant_permission(reservations.restaurant_id, 'reservations_manage')
  );

DROP POLICY IF EXISTS "Co-admin permission menu writes" ON public.menu_items;
DROP POLICY IF EXISTS "Co-admin permission menu inserts" ON public.menu_items;
DROP POLICY IF EXISTS "Co-admin permission menu updates" ON public.menu_items;
DROP POLICY IF EXISTS "Co-admin permission menu deletes" ON public.menu_items;
CREATE POLICY "Co-admin permission menu inserts"
  ON public.menu_items AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = menu_items.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin'))
    OR public.has_restaurant_permission(menu_items.restaurant_id, 'menu_manage')
  );
CREATE POLICY "Co-admin permission menu updates"
  ON public.menu_items AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = menu_items.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin'))
    OR public.has_restaurant_permission(menu_items.restaurant_id, 'menu_manage')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = menu_items.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin'))
    OR public.has_restaurant_permission(menu_items.restaurant_id, 'menu_manage')
  );
CREATE POLICY "Co-admin permission menu deletes"
  ON public.menu_items AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.restaurant_members rm
      WHERE rm.restaurant_id = menu_items.restaurant_id AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner','admin'))
    OR public.has_restaurant_permission(menu_items.restaurant_id, 'menu_manage')
  );

-- Menu photo uploads and mutations require the menu-management permission.
DROP POLICY IF EXISTS "Admins can upload Maison Royale menu images" ON storage.objects;
CREATE POLICY "Admins can upload Maison Royale menu images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND public.has_restaurant_permission('6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid, 'menu_manage')
  );

DROP POLICY IF EXISTS "Admins can update Maison Royale menu images" ON storage.objects;
CREATE POLICY "Admins can update Maison Royale menu images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND public.has_restaurant_permission('6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid, 'menu_manage')
  )
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND public.has_restaurant_permission('6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid, 'menu_manage')
  );

DROP POLICY IF EXISTS "Admins can delete Maison Royale menu images" ON storage.objects;
CREATE POLICY "Admins can delete Maison Royale menu images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND public.has_restaurant_permission('6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid, 'menu_manage')
  );

-- Restrictive checks ensure any older permissive storage policies cannot bypass co-admin permissions.
DROP POLICY IF EXISTS "Co-admin permission menu image inserts" ON storage.objects;
CREATE POLICY "Co-admin permission menu image inserts"
  ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND public.has_restaurant_permission('6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid, 'menu_manage')
  );

DROP POLICY IF EXISTS "Co-admin permission menu image updates" ON storage.objects;
CREATE POLICY "Co-admin permission menu image updates"
  ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND public.has_restaurant_permission('6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid, 'menu_manage')
  )
  WITH CHECK (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND public.has_restaurant_permission('6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid, 'menu_manage')
  );

DROP POLICY IF EXISTS "Co-admin permission menu image deletes" ON storage.objects;
CREATE POLICY "Co-admin permission menu image deletes"
  ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    bucket_id = 'menu-images'
    AND (storage.foldername(name))[1] = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'
    AND public.has_restaurant_permission('6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705'::uuid, 'menu_manage')
  );

COMMIT;
