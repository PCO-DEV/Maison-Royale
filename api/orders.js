import { getAdminDatabase, readBody, clean, reply } from "../server/supabase.js";
import { MENU } from "../server/catalog.js";

const RESTAURANT_ID = "6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705";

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

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(res, 405, { error: "Method not allowed." });
  }
  if (!validOrigin(req)) return reply(res, 403, { error: "Request origin not allowed." });

  try {
    const body = readBody(req);
    const name = clean(body.name, 100);
    const phone = clean(body.phone, 40);
    const email = clean(body.email, 160) || null;
    const address = clean(body.address, 500);
    const area = clean(body.area, 120);
    const landmark = clean(body.landmark, 180) || null;
    const payment = clean(body.payment, 100);
    const instructions = clean(body.instructions, 1000) || null;
    const date = clean(body.date, 10);
    const time = clean(body.time, 30);
    const items = Array.isArray(body.items) ? body.items : [];

    if (name.length < 2 || phone.length < 7 || !address || !area) {
      return reply(res, 400, { error: "Please provide your name, a valid phone number and complete delivery address." });
    }
    if (!["Bank transfer (details after confirmation)", "Pay on delivery (subject to confirmation)", "Card / POS (subject to availability)"].includes(payment)) {
      return reply(res, 400, { error: "Please choose a valid payment preference." });
    }
    if (items.length < 1 || items.length > 20) {
      return reply(res, 400, { error: "Choose between 1 and 20 menu items." });
    }

    const normalized = [];
    for (const item of items) {
      const itemName = clean(item?.name, 120);
      const quantity = Number(item?.quantity);
      const priceNaira = MENU[itemName];
      if (!priceNaira || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
        return reply(res, 400, { error: "One or more selected meals or quantities are invalid. Please review your order." });
      }
      normalized.push({
        item_name_snapshot: itemName,
        unit_price_minor: priceNaira * 100,
        quantity,
        line_total_minor: priceNaira * 100 * quantity
      });
    }

    const subtotal = normalized.reduce((sum, item) => sum + item.line_total_minor, 0);
    if (!Number.isSafeInteger(subtotal) || subtotal > 1000000000) {
      return reply(res, 400, { error: "The order total is outside the allowed range." });
    }

    const db = getAdminDatabase();
    const { data: restaurant, error: restaurantError } = await db
      .from("restaurants").select("id, delivery_enabled").eq("id", RESTAURANT_ID).single();
    if (restaurantError || !restaurant?.delivery_enabled) {
      return reply(res, 503, { error: "Home delivery is temporarily unavailable. Please contact the restaurant." });
    }

    const notes = [
      "Customer request — delivery fee and final total must be confirmed by the restaurant.",
      "Requested delivery: " + (date || "As soon as possible") + " · " + (time || "Flexible"),
      "Payment preference: " + payment,
      "Landmark: " + (landmark || "Not provided"),
      "Customer instructions: " + (instructions || "None")
    ].join("\n");

    const { data: order, error: orderError } = await db.from("orders").insert({
      restaurant_id: RESTAURANT_ID,
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      delivery_address: address,
      delivery_area: area,
      landmark,
      payment_method: payment,
      special_instructions: notes,
      subtotal_minor: subtotal,
      delivery_fee_minor: 0,
      total_minor: subtotal,
      status: "new",
      payment_status: "unpaid"
    }).select("id, order_number, total_minor").single();

    if (orderError) {
      console.error("Maison Royale order insert failed:", orderError);
      return reply(res, 500, { error: "We couldn't save your order. Please try again or contact the restaurant." });
    }

    const { error: itemsError } = await db.from("order_items").insert(
      normalized.map(item => ({ ...item, order_id: order.id }))
    );
    if (itemsError) {
      console.error("Maison Royale order items insert failed:", itemsError);
      await db.from("orders").delete().eq("id", order.id);
      return reply(res, 500, { error: "We couldn't complete saving your order. Please try again." });
    }

    return reply(res, 201, {
      ok: true,
      orderNumber: order.order_number,
      totalMinor: order.total_minor,
      message: "Your order request has been saved. The restaurant will confirm availability, delivery fee and payment arrangements."
    });
  } catch (error) {
    console.error("Maison Royale order endpoint error:", error);
    return reply(res, 400, { error: "We couldn't process those details. Please check the form and try again." });
  }
}
