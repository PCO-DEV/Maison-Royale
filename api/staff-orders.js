import { getAdminDatabase, readBody, clean, reply } from "../server/supabase.js";

const RESTAURANT_ID = "6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705";
const DELIVERY_ROLES = new Set(["owner", "admin", "co_admin", "member", "staff", "delivery"]);
const ADMIN_ROLES = new Set(["owner", "admin", "co_admin"]);

async function hasPermission(db, userId, role, permission) {
  if (role === "owner" || role === "admin") return true;
  if (role !== "co_admin") return false;
  const { data, error } = await db.from("co_admin_permissions").select("permissions")
    .eq("restaurant_id", RESTAURANT_ID).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.permissions?.[permission] === true;
}

function validOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname;
    return host === "localhost" || (host.endsWith(".vercel.app") && host.includes("maison-royale"));
  } catch {
    return false;
  }
}

function bearer(req) {
  const value = req.headers.authorization || "";
  return value.startsWith("Bearer ") ? value.slice(7).trim() : "";
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(res, 405, { error: "Method not allowed." });
  }
  if (!validOrigin(req)) return reply(res, 403, { error: "Request origin not allowed." });

  try {
    const accessToken = bearer(req);
    if (!accessToken) return reply(res, 401, { error: "Please sign in to manage orders." });

    const db = getAdminDatabase();
    const { data: authData, error: authError } = await db.auth.getUser(accessToken);
    const user = authData?.user;
    if (authError || !user) return reply(res, 401, { error: "Your staff session is invalid or expired. Please sign in again." });

    const { data: membership, error: memberError } = await db
      .from("restaurant_members")
      .select("role")
      .eq("restaurant_id", RESTAURANT_ID)
      .eq("user_id", user.id)
      .maybeSingle();
    if (memberError) throw memberError;
    if (!membership || !DELIVERY_ROLES.has(membership.role)) {
      return reply(res, 403, { error: "Your account is not authorised to manage Maison Royale deliveries." });
    }

    if (membership.role === "co_admin" && !(await hasPermission(db, user.id, membership.role, "orders_manage"))) {
      return reply(res, 403, { error: "You do not have permission to manage orders." });
    }

    const body = readBody(req);
    const orderId = clean(body.orderId, 80);
    const action = clean(body.action, 40);
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
      return reply(res, 400, { error: "A valid order reference is required." });
    }

    const transitions = {
      accept: { from: ["new"], to: "accepted", roles: ADMIN_ROLES, event: "order_confirmed" },
      prepare: { from: ["accepted"], to: "preparing", roles: ADMIN_ROLES, event: "status_changed" },
      ready: { from: ["preparing"], to: "ready", roles: ADMIN_ROLES, event: "status_changed" },
      dispatch: { from: ["ready"], to: "out_for_delivery", roles: DELIVERY_ROLES, event: "delivery_started" },
      delivered: { from: ["out_for_delivery"], to: "delivered", roles: DELIVERY_ROLES, event: "marked_delivered" },
      cancel: { from: ["new", "accepted"], to: "cancelled", roles: ADMIN_ROLES, event: "status_changed" }
    };
    const transition = transitions[action];
    if (!transition || !transition.roles.has(membership.role)) {
      return reply(res, 403, { error: "This action is not available to your staff role." });
    }

    const { data: order, error: orderError } = await db.from("orders")
      .select("id, status, order_number, assigned_delivery_user_id")
      .eq("id", orderId)
      .eq("restaurant_id", RESTAURANT_ID)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order) return reply(res, 404, { error: "Order not found." });
    if (membership.role === "delivery" && order.assigned_delivery_user_id !== user.id) {
      return reply(res, 403, { error: "This order is not assigned to your delivery account." });
    }
    if (action === "dispatch" && !order.assigned_delivery_user_id) {
      return reply(res, 409, { error: "Assign this order to a delivery account before sending it out." });
    }
    if (!transition.from.includes(order.status)) {
      return reply(res, 409, { error: "This order cannot be moved to that stage from its current status. Refresh the dashboard." });
    }

    const now = new Date().toISOString();
    const update = { status: transition.to, updated_at: now };
    if (action === "accept") update.confirmed_at = now;
    if (action === "delivered") {
      update.delivered_at = now;
      update.delivered_by_user_id = user.id;
    }

    const { data: updated, error: updateError } = await db.from("orders")
      .update(update)
      .eq("id", order.id)
      .eq("status", order.status)
      .select("id, order_number, status, delivered_at")
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated) return reply(res, 409, { error: "Another staff member updated this order. Refresh and try again." });

    const { error: eventError } = await db.from("order_delivery_events").insert({
      restaurant_id: RESTAURANT_ID,
      order_id: order.id,
      actor_user_id: user.id,
      event_type: transition.event,
      details: { from: order.status, to: transition.to, staff_role: membership.role }
    });
    if (eventError) console.error("Maison Royale order event logging failed:", eventError);

    return reply(res, 200, {
      ok: true,
      orderNumber: updated.order_number,
      status: updated.status,
      deliveredAt: updated.delivered_at,
      message: action === "delivered"
        ? "Order marked as delivered. The customer can now accept the order or report an issue."
        : "Order status updated successfully."
    });
  } catch (error) {
    console.error("Maison Royale staff order endpoint error:", error);
    return reply(res, 500, { error: "We couldn't update this order. Please try again." });
  }
}
