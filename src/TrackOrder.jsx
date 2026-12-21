import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle, CircleAlert, PackageCheck, RefreshCw } from 'lucide-react';

const reasons = [
  'Wrong order received',
  'Missing item(s)',
  'Incorrect quantity',
  'Order arrived damaged',
  'Order did not meet expectations',
  'Other'
];
const money = value => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format((value || 0) / 100);
const date = value => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : 'Awaiting update';

export default function TrackOrder() {
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [selected, setSelected] = useState([]);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    if (!token) { setError('This tracking link is missing its secure order token.'); setBusy(false); return; }
    try {
      const response = await fetch('/api/order-tracking?token=' + encodeURIComponent(token), { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load this order.');
      setOrder(result.order);
      setItems(result.order.items || []);
      setError('');
    } catch (e) {
      setError(e.message || 'Unable to load this order.');
    } finally {
      setBusy(false);
    }
  }, [token]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 20000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function act(action) {
    setActionBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/order-tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, action, reasons: selected, note })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to update this order.');
      setNotice(result.message || 'Your response has been recorded.');
      setShowReject(false);
      await load();
    } catch (e) {
      setError(e.message || 'Unable to update this order.');
    } finally {
      setActionBusy(false);
    }
  }

  const statusLabel = {
    new: 'Order sent to Maison Royale',
    accepted: 'Order confirmed',
    preparing: 'Being prepared',
    ready: 'Ready for dispatch',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered — awaiting your response',
    accepted_by_customer: 'Order accepted by customer',
    rejected_by_customer: 'Customer reported an issue',
    cancelled: 'Order cancelled',
    completed: 'Completed'
  };

  return <main style={{ minHeight: '100vh', background: '#f5f2ec', color: '#29251f', fontFamily: 'DM Sans, sans-serif', padding: '28px 16px 60px' }}>
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <a href="/" style={{ color: '#80683f', textDecoration: 'none', letterSpacing: 2, fontSize: 12 }}>MAISON ROYALE</a>
      <header style={{ margin: '28px 0 22px' }}>
        <p style={{ color: '#927747', letterSpacing: 2, fontSize: 11 }}>CUSTOMER ORDER PORTAL</p>
        <h1 style={{ fontFamily: 'Georgia,serif', fontWeight: 400, fontSize: 'clamp(32px,7vw,48px)', margin: '8px 0' }}>Track your <em>order.</em></h1>
        <p style={{ color: '#716b61', lineHeight: 1.6 }}>Your order status will refresh automatically while this page is open.</p>
      </header>
      {busy && !order ? <Panel>Loading your order…</Panel> : error && !order ? <Panel><CircleAlert/><p>{error}</p><a href="/delivery">Return to home delivery</a></Panel> : order && <>
        <Panel>
          <p style={{ color: '#81796d', fontSize: 11, letterSpacing: 1 }}>ORDER REFERENCE</p>
          <h2 style={{ fontFamily: 'Georgia,serif', fontWeight: 400, fontSize: 30, margin: '5px 0 12px' }}>#{order.orderNumber}</h2>
          <div style={{ background: '#f5f0e7', borderRadius: 6, padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
            <PackageCheck color="#927747"/>
            <div><b>{statusLabel[order.status] || order.status}</b><div style={{ fontSize: 12, color: '#756d60', marginTop: 4 }}>Order placed {date(order.createdAt)}</div></div>
          </div>
          <h3 style={heading}>Order summary</h3>
          {items.map((item, index) => <div key={index} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid #eee9e0', fontSize: 13 }}><span>{item.quantity} × {item.item_name_snapshot}</span><b>{money(item.line_total_minor)}</b></div>)}
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 14 }}><span>Menu subtotal</span><b>{money(order.subtotalMinor)}</b></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8 }}><span>Delivery fee</span><b>{money(order.deliveryFeeMinor)}</b></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 12, fontSize: 18 }}><b>Total</b><b>{money(order.totalMinor)}</b></div>
          {order.confirmedAt && <p style={muted}>Confirmed: {date(order.confirmedAt)}</p>}
          {order.deliveredAt && <p style={muted}>Marked delivered: {date(order.deliveredAt)}</p>}
        </Panel>
        {order.status === 'delivered' && <Panel>
          <h2 style={heading}>Has your order arrived?</h2>
          <p style={muted}>Please confirm receipt or tell us if something is wrong.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
            <button disabled={actionBusy} onClick={() => act('accept')} style={primary}> <CheckCircle size={16}/> Accept order</button>
            <button disabled={actionBusy} onClick={() => setShowReject(v => !v)} style={secondary}>Report an issue</button>
          </div>
          {showReject && <div style={{ marginTop: 18 }}>
            <b>Select at least one reason</b>
            {reasons.map(reason => <label key={reason} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 0', fontSize: 14 }}><input type="checkbox" checked={selected.includes(reason)} onChange={e => setSelected(current => e.target.checked ? [...current, reason] : current.filter(x => x !== reason))}/>{reason}</label>)}
            {selected.includes('Other') && <label style={field}>Please explain<textarea value={note} onChange={e => setNote(e.target.value)} rows="3" maxLength="1000" placeholder="Tell us what happened"/></label>}
            <button disabled={actionBusy || !selected.length || (selected.includes('Other') && !note.trim())} onClick={() => act('reject')} style={danger}>{actionBusy ? 'Sending…' : 'Submit issue'}</button>
          </div>}
        </Panel>}
        {order.status === 'accepted_by_customer' && <Panel><h2 style={heading}>Thank you for your patronage!</h2><p>Maison Royale appreciates your order.</p></Panel>}
        {order.status === 'rejected_by_customer' && <Panel><h2 style={heading}>Your feedback has been recorded.</h2><p>Maison Royale will review the issue and follow up.</p>{order.rejectionReasons?.length > 0 && <p style={muted}>Reason(s): {order.rejectionReasons.join(', ')}</p>}{order.rejectionNote && <p style={muted}>{order.rejectionNote}</p>}</Panel>}
        {order.status === 'cancelled' && <Panel><b>This order has been cancelled.</b></Panel>}
        {['new', 'accepted', 'preparing', 'ready'].includes(order.status) && <Panel><b>Need to cancel this order?</b><p style={muted}>Cancellation is available before dispatch.</p><button disabled={actionBusy} style={danger} onClick={() => act('cancel')}>Cancel order</button></Panel>}
      </>}
      {notice && <p role="status" style={{ background: '#eaf2e8', padding: 14, borderRadius: 6, marginTop: 16 }}>{notice}</p>}
      {error && order && <p role="alert" style={{ color: '#963d32', marginTop: 14 }}>{error}</p>}
      <button onClick={load} disabled={busy} style={{ ...secondary, marginTop: 16 }}><RefreshCw size={15}/> Refresh order status</button>
    </div>
  </main>;
}

function Panel({ children }) {
  return <section style={{ background: '#fff', border: '1px solid #e7e0d4', borderRadius: 8, padding: 22, marginBottom: 16 }}>{children}</section>;
}
const heading = { fontFamily: 'Georgia,serif', fontWeight: 400, fontSize: 23, margin: '22px 0 10px' };
const muted = { color: '#716b61', lineHeight: 1.6, fontSize: 13 };
const primary = { display: 'inline-flex', alignItems: 'center', gap: 8, background: '#b8955b', border: 0, borderRadius: 5, padding: '12px 16px', cursor: 'pointer', fontWeight: 700 };
const secondary = { display: 'inline-flex', alignItems: 'center', gap: 8, background: '#fff', border: '1px solid #d8d0c3', borderRadius: 5, padding: '12px 16px', cursor: 'pointer' };
const danger = { background: '#f8e9e6', color: '#963d32', border: '1px solid #e7c9c3', borderRadius: 5, padding: '12px 16px', cursor: 'pointer', fontWeight: 700 };
const field = { display: 'block', margin: '14px 0', fontSize: 13 };
