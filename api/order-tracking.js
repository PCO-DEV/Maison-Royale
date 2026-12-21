import { createHash } from "node:crypto";
import { getAdminDatabase, readBody, clean, reply } from "../server/supabase.js";

const RESTAURANT_ID = "6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705";
const REJECTION_REASONS = new Set([
  "Wrong order received",
  "Missing item(s)",
  "Incorrect quantity",
  "Order arrived damaged",
  "Order did not meet expectations",
  "Other"
]);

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

function tokenHash(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function findOrder(db, token) {
  if (!/^[a-f0-9]{64}$/i.test(token)) return null;
  const { data, error } = await db.from("orders")
    .select("id, restaurant_id, order_number, status, subtotal_minor, delivery_fee_minor, total_minor, payment_status, confirmed_at, delivered_at, customer_response_at, customer_rejection_reasons, customer_rejection_note, customer_cancelled_at, created_at")
    .eq("restaurant_id", RESTAURANT_ID)
    .eq("tracking_token_hash", tokenHash(token))
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function loadItems(db, orderId) {
  const { data, error } = await db.from("order_items")
    .select("item_name_snapshot, unit_price_minor, quantity, line_total_minor")
    .eq("order_id", orderId);
  if (error) throw error;
  return data || [];
}

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return reply(res, 405, { error: "Method not allowed." });
  }
  if (req.method === "POST" && !validOrigin(req)) {
    return reply(res, 403, { error: "Request origin not allowed." });
  }

  try {
    const body = req.method === "POST" ? readBody(req) : {};
    const token = clean(req.method === "GET" ? req.query?.token : body.token, 100);
    if (!token) return reply(res, 400, { error: "A valid order tracking link is required." });

    const db = getAdminDatabase();
    const order = await findOrder(db, token);
    if (!order) return reply(res, 404, { error: "This tracking link is invalid or unavailable." });

    if (req.method === "GET") {
      const items = await loadItems(db, order.id);
      return reply(res, 200, {
        order: {
          orderNumber: order.order_number,
          status: order.status,
          subtotalMinor: order.subtotal_minor,
          deliveryFeeMinor: order.delivery_fee_minor,
          totalMinor: order.total_minor,
          paymentStatus: order.payment_status,
          confirmedAt: order.confirmed_at,
          deliveredAt: order.delivered_at,
          customerResponseAt: order.customer_response_at,
          rejectionReasons: order.customer_rejection_reasons || [],
          rejectionNote: order.customer_rejection_note,
          cancelledAt: order.customer_cancelled_at,
          createdAt: order.created_at,
          items
        }
      });
    }

    const action = clean(body.action, 30);
    const now = new Date().toISOString();
    let update = null;
    let eventType = null;
    let details = {};

    if (action === "cancel") {
      if (!["new", "accepted", "preparing", "ready"].includes(order.status)) {
        return reply(res, 409, { error: "This order can no longer be cancelled online. Please contact Maison Royale." });
      }
      update = { status: "cancelled", customer_cancelled_at: now, updated_at: now };
      eventType = "customer_cancelled";
    } else if (action === "accept") {
      if (order.status !== "delivered") {
        return reply(res, 409, { error: "You can accept the order after Maison Royale marks it as delivered." });
      }
      update = { status: "accepted_by_customer", customer_response_at: now, updated_at: now };
      eventType = "customer_accepted";
    } else if (action === "reject") {
      if (order.status !== "delivered") {
        return reply(res, 409, { error: "You can report an issue after Maison Royale marks the order as delivered." });
      }
      const reasons = Array.isArray(body.reasons)
        ? [...new Set(body.reasons.map(value => clean(value, 80)).filter(value => REJECTION_REASONS.has(value)))]
        : [];
      const note = clean(body.note, 1000) || null;
      if (!reasons.length) return reply(res, 400, { error: "Please select at least one reason for rejecting the order." });
      if (reasons.includes("Other") && !note) return reply(res, 400, { error: "Please explain the reason when selecting Other." });
      update = {
        status: "rejected_by_customer",
        customer_response_at: now,
        customer_rejection_reasons: reasons,
        customer_rejection_note: note,
        updated_at: now
      };
      eventType = "customer_rejected";
      details = { reasons, note };
    } else {
      return reply(res, 400, { error: "Choose a valid order action." });
    }

    const { data: updated, error: updateError } = await db.from("orders")
      .update(update)
      .eq("id", order.id)
      .eq("status", order.status)
      .select("id, order_number, status")
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated) return reply(res, 409, { error: "The order status has changed. Refresh the tracking page and try again." });

    const { error: eventError } = await db.from("order_delivery_events").insert({
      restaurant_id: RESTAURANT_ID,
      order_id: order.id,
      event_type: eventType,
      details
    });
    if (eventError) console.error("Order event logging failed:", eventError);

    return reply(res, 200, {
      ok: true,
      orderNumber: updated.order_number,
      status: updated.status,
      message: action === "accept"
        ? "Thank you for your patronage! Maison Royale appreciates your order."
        : action === "reject"
          ? "Your feedback has been recorded. Maison Royale will review the issue."
          : "Your cancellation request has been recorded."
    });
  } catch (error) {
    console.error("Maison Royale tracking endpoint error:", error);
    return reply(res, 500, { error: "We couldn't process your tracking request. Please try again." });
  }
}
