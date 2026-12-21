import React, { useEffect, useState } from 'react';
import { getSupabaseClient } from './lib/supabase';

const RESTAURANT_ID = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705';
const shell = { minHeight: '100vh', background: '#f5f2ec', color: '#24221e', fontFamily: 'DM Sans, sans-serif' };
const gold = '#b8955b';

function Panel({ children, style = {} }) {
  return <section style={{ background: '#fff', border: '1px solid #e7e0d4', borderRadius: 8, padding: 22, ...style }}>{children}</section>;
}

function ActionButton({ children, onClick, disabled, tone = 'gold' }) {
  return <button type="button" onClick={onClick} disabled={disabled} style={{
    border: tone === 'plain' ? '1px solid #d8d0c3' : 0,
    borderRadius: 5, background: tone === 'danger' ? '#f8e9e6' : tone === 'plain' ? '#fff' : gold,
    color: tone === 'danger' ? '#963d32' : '#211d16', padding: '10px 12px',
    fontSize: 12, fontWeight: 600, cursor: disabled ? 'wait' : 'pointer',
    opacity: disabled ? 0.55 : 1, minHeight: 40
  }}>{children}</button>;
}

export default function Admin() {
  const [supabase] = useState(() => getSupabaseClient());
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [workspace, setWorkspace] = useState(null);
  const [actionKey, setActionKey] = useState('');
  const [data, setData] = useState({ orders: [], reservations: [], counts: { orders: 0, reservations: 0, menu: 0 } });

  async function loadWorkspace(user) {
    setBusy(true);
    setMessage('');
    try {
      const { data: membership, error: memberError } = await supabase
        .from('restaurant_members').select('restaurant_id, role')
        .eq('restaurant_id', RESTAURANT_ID).eq('user_id', user.id).maybeSingle();
      if (memberError) throw memberError;
      if (!membership || !['owner', 'admin'].includes(membership.role)) {
        await supabase.auth.signOut();
        setSession(null);
        throw new Error('This account does not have owner or administrator access to Maison Royale.');
      }

      const { data: restaurant, error: restaurantError } = await supabase
        .from('restaurants').select('id, name, slug').eq('id', RESTAURANT_ID).single();
      if (restaurantError) throw restaurantError;

      const [orders, reservations, orderCount, reservationCount, menuCount] = await Promise.all([
        supabase.from('orders').select('*').eq('restaurant_id', RESTAURANT_ID).order('created_at', { ascending: false }).limit(20),
        supabase.from('reservations').select('*').eq('restaurant_id', RESTAURANT_ID).order('reservation_at', { ascending: true }).limit(20),
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID),
        supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID),
        supabase.from('menu_items').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID)
      ]);
      const firstError = [orders, reservations, orderCount, reservationCount, menuCount].find(x => x.error);
      if (firstError) throw firstError.error;
      setWorkspace({ restaurant, role: membership.role, user });
      const orderRows = orders.data || [];
      let itemRows = [];
      if (orderRows.length) {
        const { data: rows, error: itemError } = await supabase.from('order_items').select('id, order_id, item_name_snapshot, unit_price_minor, quantity, line_total_minor').in('order_id', orderRows.map(order => order.id));
        if (itemError) throw itemError;
        itemRows = rows || [];
      }
      setData({
        orders: orderRows.map(order => ({ ...order, items: itemRows.filter(row => row.order_id === order.id) })),
        reservations: reservations.data || [],
        counts: { orders: orderCount.count || 0, reservations: reservationCount.count || 0, menu: menuCount.count || 0 }
      });
    } catch (error) {
      setWorkspace(null);
      setMessage(error?.message || 'Unable to load the admin workspace.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data: { session: current } }) => {
      if (!alive) return;
      setSession(current);
      if (current?.user) loadWorkspace(current.user);
      else setBusy(false);
    }).catch(error => {
      if (alive) { setMessage(error.message); setBusy(false); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => {
      if (!alive) return;
      setSession(current);
      if (!current) { setWorkspace(null); setBusy(false); }
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [supabase]);

  async function signIn(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const { data: result, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setMessage(error.message);
      setBusy(false);
      return;
    }
    setSession(result.session);
    await loadWorkspace(result.user);
    setPassword('');
  }

  async function signOut() {
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    setWorkspace(null);
    setSession(null);
    setBusy(false);
    setMessage(error?.message || '');
  }

  async function updateStatus(table, id, status, label) {
    const key = table + ':' + id;
    setActionKey(key);
    setMessage('');
    try {
      const { data: updated, error } = await supabase.from(table)
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id).eq('restaurant_id', RESTAURANT_ID)
        .select('id, status').maybeSingle();
      if (error) throw error;
      if (!updated) throw new Error('No record was updated. Please refresh and try again.');
      setMessage(label + ' successfully.');
      await loadWorkspace(workspace.user);
    } catch (error) {
      setMessage(error?.message || 'Unable to update this record.');
    } finally {
      setActionKey('');
    }
  }

  const money = value => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format((value || 0) / 100);
  const date = value => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';
  const orderActions = item => {
    if (item.status === 'new') return [['accepted', 'Accept order'], ['cancelled', 'Cancel', 'danger']];
    if (item.status === 'accepted') return [['preparing', 'Start preparing'], ['cancelled', 'Cancel', 'danger']];
    if (item.status === 'preparing') return [['ready', 'Mark ready']];
    if (item.status === 'ready') return [['out_for_delivery', 'Send for delivery'], ['completed', 'Complete']];
    if (item.status === 'out_for_delivery') return [['completed', 'Complete order']];
    return [];
  };
  const reservationActions = item => {
    if (item.status === 'pending') return [['confirmed', 'Confirm booking'], ['declined', 'Decline', 'danger']];
    if (item.status === 'confirmed') return [['completed', 'Mark completed'], ['cancelled', 'Cancel', 'danger']];
    return [];
  };

  return <main style={shell}>
    <header style={{ background: '#171612', color: '#f7f2e8', padding: '20px clamp(20px, 6vw, 76px)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
      <a href="/" style={{ color: 'inherit', textDecoration: 'none', letterSpacing: 2, fontFamily: 'Georgia,serif' }}>MAISON <b style={{ color: '#c8a96a' }}>ROYALE</b><small style={{ display: 'block', font: '9px DM Sans,sans-serif', letterSpacing: 2, color: '#aaa49a', marginTop: 5 }}>ADMINISTRATION</small></a>
      {session && <button onClick={signOut} style={{ background: 'transparent', border: '1px solid #9e8452', color: '#e1c58b', padding: '10px 14px', borderRadius: 4 }}>Sign out</button>}
    </header>
    <div style={{ width: 'min(calc(100% - 32px), 1050px)', margin: '38px auto' }}>
      {busy && <Panel><p>Loading your secure workspace…</p></Panel>}
      {!busy && !session && <Panel style={{ maxWidth: 460, margin: '7vh auto', padding: 30 }}>
        <p style={{ color: gold, letterSpacing: 2, fontSize: 11 }}>OWNER & STAFF ACCESS</p>
        <h1 style={{ font: '36px Georgia,serif', fontWeight: 400, margin: '10px 0' }}>Welcome <em>back.</em></h1>
        <p style={{ color: '#716d65', lineHeight: 1.7, fontSize: 13 }}>Sign in with the Maison Royale staff account created in Supabase Authentication.</p>
        <form onSubmit={signIn} style={{ display: 'grid', gap: 15, marginTop: 24 }}>
          <label style={{ display: 'grid', gap: 7, fontSize: 12 }}>Email address<input required type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} style={field}/></label>
          <label style={{ display: 'grid', gap: 7, fontSize: 12 }}>Password<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} style={field}/></label>
          <button disabled={busy} style={primaryButton}>Sign in securely</button>
        </form>
        {message && <p role="alert" style={alert}>{message}</p>}
        <p style={{ fontSize: 11, color: '#8a8378', lineHeight: 1.6, marginTop: 20 }}>Your password is sent directly to Supabase Auth. This website does not store it.</p>
      </Panel>}
      {!busy && session && workspace && <>
        <p style={{ color: '#927747', letterSpacing: 2, fontSize: 11 }}>MAISON ROYALE · OVERVIEW</p>
        <h1 style={{ font: 'clamp(30px,5vw,44px) Georgia,serif', fontWeight: 400, margin: '8px 0' }}>Good day.</h1>
        <p style={{ color: '#716d65', marginTop: 0 }}>Signed in as {workspace.user.email} · {workspace.role}</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <ActionButton onClick={() => loadWorkspace(workspace.user)} disabled={busy}>Refresh dashboard</ActionButton>
          <span style={{ alignSelf: 'center', color: '#81796d', fontSize: 12 }}>Tap an action below to update a record.</span>
        </div>
        {message && <p role="status" style={notice}>{message}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 14, margin: '26px 0' }}>
          {[['Orders', data.counts.orders], ['Reservations', data.counts.reservations], ['Menu items', data.counts.menu]].map(([label, value]) => <Panel key={label}><p style={{ color: '#827969', fontSize: 12, margin: 0 }}>{label}</p><strong style={{ display: 'block', font: '36px Georgia,serif', marginTop: 8 }}>{value}</strong></Panel>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,360px),1fr))', gap: 18 }}>
          <Panel>
            <h2 style={sectionTitle}>Recent orders</h2>
            {data.orders.length ? data.orders.map(item => <article key={item.id} style={recordCard}>
              <div style={recordTop}><div><b>Order #{item.order_number}</b><small>{item.customer_name} · {item.customer_phone}</small><small>{date(item.created_at)}</small></div><div style={{ textAlign: 'right' }}><b>{money(item.total_minor)}</b><small style={statusText}>{item.status.replaceAll('_', ' ')}</small></div></div>
              <div style={actionRow}>{orderActions(item).map(([status, label, tone]) => <ActionButton key={status} tone={tone} disabled={actionKey === 'orders:' + item.id || !!actionKey} onClick={() => updateStatus('orders', item.id, status, 'Order #' + item.order_number + ' updated to ' + status.replaceAll('_', ' '))}>{actionKey === 'orders:' + item.id ? 'Updating…' : label}</ActionButton>)}</div>
              {!orderActions(item).length && <small style={muted}>No further actions for this order.</small>}
            </article>) : <p style={muted}>No orders have been recorded yet.</p>}
          </Panel>
          <Panel>
            <h2 style={sectionTitle}>Reservations</h2>
            {data.reservations.length ? data.reservations.map(item => <article key={item.id} style={recordCard}>
              <div style={recordTop}><div><b>Booking #{item.reservation_number}</b><small>{item.customer_name} · {item.customer_phone}</small><small>{item.guest_count} guests · {date(item.reservation_at)}</small>{item.occasion && <small>Occasion: {item.occasion}</small>}{item.special_requests && <small>Note: {item.special_requests}</small>}</div><div style={{ textAlign: 'right' }}><small style={statusText}>{item.status}</small></div></div>
              <div style={actionRow}>{reservationActions(item).map(([status, label, tone]) => <ActionButton key={status} tone={tone} disabled={actionKey === 'reservations:' + item.id || !!actionKey} onClick={() => updateStatus('reservations', item.id, status, 'Booking #' + item.reservation_number + ' ' + status)}>{actionKey === 'reservations:' + item.id ? 'Updating…' : label}</ActionButton>)}</div>
              {!reservationActions(item).length && <small style={muted}>No further actions for this reservation.</small>}
            </article>) : <p style={muted}>No reservations have been recorded yet.</p>}
          </Panel>
        </div>
        <Panel style={{ marginTop: 18 }}><h2 style={sectionTitle}>Order workflow</h2><p style={muted}>New → Accepted → Preparing → Ready → Out for delivery → Completed. Reservations can be confirmed, declined, completed or cancelled. Changes are saved to Supabase and protected by the restaurant's membership policies. Delivery fees, availability and payment still require manual confirmation; no online payment is collected.</p><p style={{ fontSize: 11, color: '#8a8378' }}>Workspace: {workspace.restaurant.name}</p></Panel>
      </>}
      {!busy && session && !workspace && message && <Panel><p role="alert" style={alert}>{message}</p><button onClick={signOut} style={primaryButton}>Return to sign in</button></Panel>}
    </div>
  </main>;
}

const field = { width: '100%', padding: '13px 12px', border: '1px solid #ded8ce', background: '#faf9f6', borderRadius: 4, boxSizing: 'border-box', color: '#24221e' };
const primaryButton = { border: 0, borderRadius: 4, background: gold, color: '#171510', padding: '14px 18px', fontWeight: 600, cursor: 'pointer' };
const alert = { color: '#9a382d', background: '#fbefed', border: '1px solid #f0d2cd', borderRadius: 4, padding: 12, fontSize: 12, lineHeight: 1.6 };
const notice = { color: '#315a3b', background: '#edf5ed', border: '1px solid #d3e5d4', borderRadius: 4, padding: 12, fontSize: 12, lineHeight: 1.6 };
const muted = { color: '#716d65', fontSize: 13, lineHeight: 1.8 };
const sectionTitle = { font: '23px Georgia,serif', fontWeight: 400, margin: '0 0 16px' };
const recordCard = { borderTop: '1px solid #eee9e0', padding: '15px 0' };
const recordTop = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, fontSize: 12 };
const actionRow = { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 13 };
const statusText = { display: 'block', marginTop: 6, color: '#8b7042', textTransform: 'capitalize' };
