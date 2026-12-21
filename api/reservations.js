import { createClient } from '@supabase/supabase-js';

const RESTAURANT_ID = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705';
const TIMES = {
  '12:00 noon': '12:00:00', '1:00 pm': '13:00:00', '2:00 pm': '14:00:00',
  '3:00 pm': '15:00:00', '4:00 pm': '16:00:00', '5:00 pm': '17:00:00',
  '6:00 pm': '18:00:00', '7:00 pm': '19:00:00', '8:00 pm': '20:00:00',
  '9:00 pm': '21:00:00'
};

function reply(res, status, body) { return res.status(status).json(body); }
function validOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname;
    return host === 'localhost' || (host.endsWith('.vercel.app') && host.includes('maison-royale'));
  } catch { return false; }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed.' });
  if (!validOrigin(req)) return reply(res, 403, { error: 'Request origin not allowed.' });
  if (!process.env.VITE_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return reply(res, 500, { error: 'The server database connection is not configured.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const clean = value => String(value ?? '').trim();
    const name = clean(body.name).slice(0, 120);
    const phone = clean(body.phone).slice(0, 40);
    const email = clean(body.email).slice(0, 160) || null;
    const date = clean(body.date);
    const time = TIMES[clean(body.time)];
    const guests = clean(body.guests) === '13+' ? 13 : Number(body.guests);
    const occasion = clean(body.occasion).slice(0, 100) || null;
    const requests = clean(body.requests).slice(0, 1000) || null;

    if (name.length < 2 || phone.length < 7 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !time || !Number.isInteger(guests) || guests < 1 || guests > 50) {
      return reply(res, 400, { error: 'Please check your name, phone number, reservation date, time and guest count.' });
    }
    const reservationAt = new Date(date + 'T' + time + '+01:00');
    if (Number.isNaN(reservationAt.getTime()) || reservationAt.getTime() < Date.now() - 60000) {
      return reply(res, 400, { error: 'Please choose a future reservation date and time.' });
    }

    const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: reservation, error } = await supabase.from('reservations').insert({
      restaurant_id: RESTAURANT_ID,
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      reservation_at: reservationAt.toISOString(),
      guest_count: guests,
      occasion,
      special_requests: requests,
      status: 'pending'
    }).select('reservation_number').single();

    if (error) throw error;
    return reply(res, 201, { ok: true, reservationNumber: reservation.reservation_number, message: 'Your reservation request has been received. It is not confirmed until the restaurant replies.' });
  } catch (error) {
    console.error('Reservation request failed:', error);
    return reply(res, 500, { error: 'We could not save your reservation request. Please try again or contact the restaurant.' });
  }
}
