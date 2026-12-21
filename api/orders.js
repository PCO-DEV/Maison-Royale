import { createClient } from '@supabase/supabase-js';

const RESTAURANT_ID = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705';

function reply(res, status, body) {
  return res.status(status).json(body);
}

function validOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const url = new URL(origin);
    return url.hostname === 'localhost' || (url.hostname.endsWith('.vercel.app') && url.hostname.includes('maison-royale'));
  } catch {
    return false;
  }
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
    const address = clean(body.address).slice(0, 500);
    const area = clean(body.area).slice(0, 160);
    const landmark = clean(body.landmark).slice(0, 250) || null;
    const payment = clean(body.payment).slice(0, 100);
    const instructions = clean(body.instructions).slice(0, 1000);
    const items = Array.isArray(body.items) ? body.items : [];

    if (name.length < 2 || phone.length < 7 || address.length < 5 || area.length < 2 || !payment) {
      return reply(res, 400, { error: 'Please provide your name, valid phone number, delivery address, area and payment preference.' });
    }
    if (!items.length || items.length > 20 || items.some(item => !clean(item.name) || clean(item.name).length > 120 || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 50)) {
      return reply(res, 400, { error: 'Please check your selected meals and quantities.' });
    }

    const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const requestNotes = [
      'CUSTOMER REQUEST — price, availability and delivery fee must be confirmed by the restaurant.',
      'Requested delivery: ' + (clean(body.date) || 'As soon as possible') + ' · ' + (clean(body.time) || 'Flexible'),
      'Payment preference: ' + payment,
      'Landmark: ' + (landmark || 'Not provided'),
      'Customer instructions: ' + (instructions || 'None')
    ].join('\n');

    const { data: order, error: orderError } = await supabase.from('orders').insert({
      restaurant_id: RESTAURANT_ID,
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      delivery_address: address,
      delivery_area: area,
      landmark,
      payment_method: payment,
      status: 'new',
      payment_status: 'unpaid',
      subtotal_minor: 0,
      delivery_fee_minor: 0,
      total_minor: 0,
      special_instructions: requestNotes
    }).select('id, order_number').single();

    if (orderError) throw orderError;

    const orderItems = items.map(item => ({
      order_id: order.id,
      item_name_snapshot: clean(item.name).slice(0, 120),
      unit_price_minor: 0,
      quantity: Number(item.quantity),
      line_total_minor: 0
    }));
    const { error: itemsError } = await supabase.from('order_items').insert(orderItems);
    if (itemsError) {
      await supabase.from('orders').delete().eq('id', order.id);
      throw itemsError;
    }

    return reply(res, 201, { ok: true, orderNumber: order.order_number, message: 'Your order request has been received. The restaurant must confirm price, availability and delivery fee.' });
  } catch (error) {
    console.error('Order request failed:', error);
    return reply(res, 500, { error: 'We could not save your order request. Please try again or contact the restaurant on WhatsApp.' });
  }
}
