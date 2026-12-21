-- Maison Royale: secure customer order tracking and delivery workflow
-- Apply this migration in the Supabase SQL Editor after reviewing it.
-- It is additive and preserves existing orders and order-item snapshots.

BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS tracking_token_hash text,
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS assigned_delivery_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivered_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_response_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_rejection_reasons text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS customer_rejection_note text,
  ADD COLUMN IF NOT EXISTS customer_cancelled_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS orders_tracking_token_hash_uidx
  ON public.orders (tracking_token_hash)
  WHERE tracking_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_assigned_delivery_status_idx
  ON public.orders (restaurant_id, assigned_delivery_user_id, status);

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (
    status = ANY (
      ARRAY[
        'new',
        'accepted',
        'preparing',
        'ready',
        'out_for_delivery',
        'delivered',
        'accepted_by_customer',
        'rejected_by_customer',
        'completed',
        'cancelled'
      ]::text[]
    )
  );

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_customer_response_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_customer_response_check
  CHECK (
    (status <> 'accepted_by_customer' OR customer_response_at IS NOT NULL)
    AND
    (status <> 'rejected_by_customer' OR (
      customer_response_at IS NOT NULL
      AND cardinality(customer_rejection_reasons) > 0
    ))
  );

CREATE TABLE IF NOT EXISTS public.order_delivery_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (
    event_type = ANY (
      ARRAY[
        'order_confirmed',
        'delivery_assigned',
        'delivery_started',
        'marked_delivered',
        'customer_accepted',
        'customer_rejected',
        'customer_cancelled',
        'status_changed'
      ]::text[]
    )
  ),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_delivery_events_order_created_idx
  ON public.order_delivery_events (order_id, created_at DESC);

ALTER TABLE public.order_delivery_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Restaurant members can view order delivery events"
  ON public.order_delivery_events;

CREATE POLICY "Restaurant members can view order delivery events"
  ON public.order_delivery_events
  FOR SELECT
  TO authenticated
  USING (public.is_restaurant_member(restaurant_id));

-- Owners/admins retain existing authority; co-admins can also manage the menu.
CREATE OR REPLACE FUNCTION public.is_restaurant_admin(target_restaurant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.restaurant_members rm
    WHERE rm.restaurant_id = target_restaurant_id
      AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner', 'admin', 'co_admin')
  );
$function$;

-- Operational members may mark delivery only through the authenticated server workflow.
CREATE OR REPLACE FUNCTION public.can_manage_restaurant_delivery(target_restaurant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.restaurant_members rm
    WHERE rm.restaurant_id = target_restaurant_id
      AND rm.user_id = (SELECT auth.uid())
      AND rm.role IN ('owner', 'admin', 'co_admin', 'member', 'staff', 'delivery')
  );
$function$;

COMMIT;
