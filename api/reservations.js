import { getAdminDatabase, readBody, clean, reply } from "../server/supabase.js";

const RESTAURANT_ID = "6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705";
const TIMES = {
  "12:00 noon": "12:00:00", "1:00 pm": "13:00:00", "2:00 pm": "14:00:00",
  "3:00 pm": "15:00:00", "4:00 pm": "16:00:00", "5:00 pm": "17:00:00",
  "6:00 pm": "18:00:00", "7:00 pm": "19:00:00", "8:00 pm": "20:00:00",
  "9:00 pm": "21:00:00"
};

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
    const date = clean(body.date, 10);
    const time = TIMES[clean(body.time, 30)];
    const guests = Number(body.guests);
    const occasion = clean(body.occasion, 100) || null;
    const requests = clean(body.requests, 1000) || null;

    if (name.length < 2 || phone.length < 7 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !time) {
      return reply(res, 400, { error: "Please check your name, phone number, reservation date and time." });
    }
    if (!Number.isInteger(guests) || guests < 1 || guests > 50) {
      return reply(res, 400, { error: "Guest count must be between 1 and 50." });
    }

    const reservationAt = new Date(date + "T" + time + "+01:00");
    if (Number.isNaN(reservationAt.getTime()) || reservationAt.getTime() <= Date.now()) {
      return reply(res, 400, { error: "Please choose a future reservation date and time." });
    }

    const db = getAdminDatabase();
    const { data: restaurant, error: restaurantError } = await db
      .from("restaurants").select("id, reservations_enabled").eq("id", RESTAURANT_ID).single();
    if (restaurantError || !restaurant?.reservations_enabled) {
      return reply(res, 503, { error: "Reservations are temporarily unavailable. Please contact the restaurant." });
    }

    const { data: reservation, error } = await db.from("reservations").insert({
      restaurant_id: RESTAURANT_ID,
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      reservation_at: reservationAt.toISOString(),
      guest_count: guests,
      occasion,
      special_requests: requests,
      status: "pending"
    }).select("reservation_number, status").single();

    if (error) {
      console.error("Maison Royale reservation insert failed:", error);
      return reply(res, 500, { error: "We couldn't save your reservation request. Please try again or contact the restaurant." });
    }

    return reply(res, 201, {
      ok: true,
      reservationNumber: reservation.reservation_number,
      status: reservation.status,
      message: "Your reservation request has been saved. It is pending until the restaurant confirms availability."
    });
  } catch (error) {
    console.error("Maison Royale reservation endpoint error:", error);
    return reply(res, 400, { error: "We couldn't process those details. Please check the form and try again." });
  }
}
