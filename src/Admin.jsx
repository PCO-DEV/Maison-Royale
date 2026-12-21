import React, { useEffect, useState } from 'react';
import { getSupabaseClient } from './lib/supabase';

const RESTAURANT_ID = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705';
const shell = { minHeight: '100vh', background: '#f5f2ec', color: '#24221e', fontFamily: 'DM Sans, sans-serif' };
const gold = '#b8955b';

function Panel({ children, style = {} }) {
  return <section style={{ background: '#fff', border: '1px solid #e7e0d4', borderRadius: 8, padding: 22, ...style }}>{children}</section>;
}

export default function Admin() {
  const [supabase] = useState(() => getSupabaseClient());
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [workspace, setWorkspace] = useState(null);
  const [data, setData] = useState({ orders: [], reservations: [], counts: { orders: 0, reservations: 0, menu: 0 } });

  async function loadWorkspace(user) {
    setBusy(true);
    setMessage('');
    try {
      const { data: membership, error: memberError } = await supabase
        .from('restaurant_members')
        .select('restaurant_id, role')
        .eq('restaurant_id', RESTAURANT_ID)
        .eq('user_id', user.id)
        .maybeSingle();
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
        supabase.from('orders').select('id, order_number, customer_name, status, total_minor, created_at').eq('restaurant_id', RESTAURANT_ID).order('created_at', { ascending: false }).limit(6),
        supabase.from('reservations').select('id, reservation_number, customer_name, reservation_at, guest_count, status').eq('restaurant_id', RESTAURANT_ID).order('reservation_at', { ascending: false }).limit(6),
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID),
        supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID),
        supabase.from('menu_items').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID)
      ]);
      const firstError = [orders, reservations, orderCount, reservationCount, menuCount].find(x => x.error);
      if (firstError) throw firstError.error;
      setWorkspace({ restaurant, role: membership.role, user });
      setData({
        orders: orders.data || [],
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

  const money = value => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format((value || 0) / 100);
  const date = value => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';

  return <main style={shell}>
    <header style={{ background: '#171612', color: '#f7f2e8', padding: '20px clamp(20px, 6vw, 76px)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
      <a href="/" style={{ color: 'inherit', textDecoration: 'none', letterSpacing: 2, fontFamily: 'Georgia,serif' }}>MAISON <b style={{ color: '#c8a96a' }}>ROYALE</b><small style={{ display: 'block', font: '9px DM Sans,sans-serif', letterSpacing: 2, color: '#aaa49a', marginTop: 5 }}>ADMINISTRATION</small></a>
      {session && <button onClick={signOut} style={{ background: 'transparent', border: '1px solid #9e8452', color: '#e1c58b', padding: '10px 14px', borderRadius: 4 }}>Sign out</button>}
    </header>
    <div style={{ width: 'min(100% - 32px, 1050px)', margin: '38px auto' }}>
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
        <button onClick={() => loadWorkspace(workspace.user)} disabled={busy} style={{ border: '1px solid #b8955b', background: 'transparent', color: '#5c4829', padding: '9px 14px', borderRadius: 4, cursor: 'pointer' }}>Refresh dashboard</button>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 14, margin: '26px 0' }}>
          {[['Orders', data.counts.orders], ['Reservations', data.counts.reservations], ['Menu items', data.counts.menu]].map(([label, value]) => <Panel key={label}><p style={{ color: '#827969', fontSize: 12, margin: 0 }}>{label}</p><strong style={{ display: 'block', font: '36px Georgia,serif', marginTop: 8 }}>{value}</strong></Panel>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,360px),1fr))', gap: 18 }}>
          <Panel><h2 style={sectionTitle}>Recent orders</h2>{data.orders.length ? data.orders.map(item => <div key={item.id} style={itemRow}><span><b>Order #{item.order_number}</b><small>{item.customer_name} · {date(item.created_at)}</small></span><span style={{ textAlign: 'right' }}><b>{money(item.total_minor)}</b><small>{item.status}</small></span></div>) : <p style={muted}>No orders have been recorded yet.</p>}</Panel>
          <Panel><h2 style={sectionTitle}>Reservations</h2>{data.reservations.length ? data.reservations.map(item => <div key={item.id} style={itemRow}><span><b>Booking #{item.reservation_number}</b><small>{item.customer_name} · {item.guest_count} guests</small></span><span style={{ textAlign: 'right' }}><b>{date(item.reservation_at)}</b><small>{item.status}</small></span></div>) : <p style={muted}>No reservations have been recorded yet.</p>}</Panel>
        </div>
        <Panel style={{ marginTop: 18 }}><h2 style={sectionTitle}>Next steps</h2><p style={muted}>Customer delivery orders and reservation requests are now saved through protected server-side endpoints before WhatsApp or email follow-up. Order subtotals are calculated from the server-side demo menu catalogue. Delivery fees and availability still require manual confirmation; no online payment is collected.</p><p style={{ fontSize: 11, color: '#8a8378' }}>Workspace: {workspace.restaurant.name}</p></Panel>
      </>}
      {!busy && session && !workspace && message && <Panel><p role="alert" style={alert}>{message}</p><button onClick={signOut} style={primaryButton}>Return to sign in</button></Panel>}
    </div>
  </main>;
}

const field = { width: '100%', padding: '13px 12px', border: '1px solid #ded8ce', background: '#faf9f6', borderRadius: 4, boxSizing: 'border-box', color: '#24221e' };
const primaryButton = { border: 0, borderRadius: 4, background: gold, color: '#171510', padding: '14px 18px', fontWeight: 600, cursor: 'pointer' };
const alert = { color: '#9a382d', background: '#fbefed', border: '1px solid #f0d2cd', borderRadius: 4, padding: 12, fontSize: 12, lineHeight: 1.6 };
const muted = { color: '#716d65', fontSize: 13, lineHeight: 1.8 };
const sectionTitle = { font: '23px Georgia,serif', fontWeight: 400, margin: '0 0 16px' };
const itemRow = { display: 'flex', justifyContent: 'space-between', gap: 12, borderTop: '1px solid #eee9e0', padding: '14px 0', fontSize: 12 };
itemRow.span = undefined;
