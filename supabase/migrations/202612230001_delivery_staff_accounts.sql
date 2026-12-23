-- Maison Royale: delivery staff accounts and order-level courier privacy
-- Apply after the existing restaurant and delivery migrations.

BEGIN;

-- Expand the role values used by the staff dashboard.
ALTER TABLE public.restaurant_members
  DROP CONSTRAINT IF EXISTS restaurant_members_role_check;

ALTER TABLE public.restaurant_members
  ADD CONSTRAINT restaurant_members_role_check
  CHECK (role IN ('owner', 'admin', 'co_admin', 'member', 'staff', 'delivery'));

-- Restrictive policies preserve access for every non-delivery team role while
-- limiting delivery accounts to orders assigned to their own user.

DROP POLICY IF EXISTS "Restrict delivery order visibility" ON public.orders;
CREATE POLICY "Restrict delivery order visibility"
  ON public.orders
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    public.is_restaurant_admin(restaurant_id)
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = orders.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND (
          rm.role IN ('owner', 'admin', 'co_admin', 'member', 'staff')
          OR (rm.role = 'delivery' AND orders.assigned_delivery_user_id = (SELECT auth.uid()))
        )
    )
  );

DROP POLICY IF EXISTS "Restrict delivery direct order updates" ON public.orders;
CREATE POLICY "Restrict delivery direct order updates"
  ON public.orders
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (
    public.is_restaurant_admin(restaurant_id)
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = orders.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin', 'member', 'staff')
    )
  )
  WITH CHECK (
    public.is_restaurant_admin(restaurant_id)
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = orders.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin', 'member', 'staff')
    )
  );

DROP POLICY IF EXISTS "Restrict delivery reservation visibility" ON public.reservations;
CREATE POLICY "Restrict delivery reservation visibility"
  ON public.reservations
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    public.is_restaurant_admin(restaurant_id)
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = reservations.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin', 'member', 'staff')
    )
  );

-- Delivery accounts must not update reservations through the browser/API.
DROP POLICY IF EXISTS "Restrict delivery reservation updates" ON public.reservations;
CREATE POLICY "Restrict delivery reservation updates"
  ON public.reservations
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (
    public.is_restaurant_admin(restaurant_id)
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = reservations.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin', 'member', 'staff')
    )
  )
  WITH CHECK (
    public.is_restaurant_admin(restaurant_id)
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = reservations.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin', 'member', 'staff')
    )
  );

-- Delivery personnel can see event history only for orders assigned to them.
DROP POLICY IF EXISTS "Restrict delivery event visibility" ON public.order_delivery_events;
CREATE POLICY "Restrict delivery event visibility"
  ON public.order_delivery_events
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    public.is_restaurant_admin(restaurant_id)
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_members rm
      WHERE rm.restaurant_id = order_delivery_events.restaurant_id
        AND rm.user_id = (SELECT auth.uid())
        AND rm.role IN ('owner', 'admin', 'co_admin', 'member', 'staff')
    )
    OR (
      EXISTS (
        SELECT 1
        FROM public.restaurant_members rm
        WHERE rm.restaurant_id = order_delivery_events.restaurant_id
          AND rm.user_id = (SELECT auth.uid())
          AND rm.role = 'delivery'
      )
      AND EXISTS (
        SELECT 1
        FROM public.orders o
        WHERE o.id = order_delivery_events.order_id
          AND o.restaurant_id = order_delivery_events.restaurant_id
          AND o.assigned_delivery_user_id = (SELECT auth.uid())
      )
    )
  );

COMMIT;
