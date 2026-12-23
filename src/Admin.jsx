import React, { useEffect, useState } from 'react';
import { getSupabaseClient } from './lib/supabase';
import MenuManagement from './MenuManagement';
import CoAdminManagement from './CoAdminManagement';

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


function Detail({ label, children }) {
  return <div style={{ minWidth: 0, padding: '9px 0', borderBottom: '1px solid #eee9e0' }}><div style={{ color: '#81796d', fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 5 }}>{label}</div><div style={{ color: '#29251f', fontSize: 13, lineHeight: 1.6, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{children || 'Not provided'}</div></div>;
}
function ContactActions({ phone, email, message }) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '234' + digits.slice(1);
  return <div style={actionRow}>
    {digits.length >= 10 && <a style={linkButton} href={'https://wa.me/' + digits + '?text=' + encodeURIComponent(message)} target="_blank" rel="noreferrer">Reply on WhatsApp</a>}
    {phone && <a style={plainLinkButton} href={'tel:' + phone.replace(/[^+\d]/g, '')}>Call customer</a>}
    {email && <a style={plainLinkButton} href={'mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent('Maison Royale') + '&body=' + encodeURIComponent(message)}>Reply by email</a>}
  </div>;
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
  const [deliveryStaff, setDeliveryStaff] = useState([]);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '' });
  const [staffBusy, setStaffBusy] = useState(false);
  const [data, setData] = useState({ orders: [], reservations: [], counts: { orders: 0, reservations: 0, menu: 0 } });

  async function loadWorkspace(user) {
    setBusy(true);
    setMessage('');
    try {
      const { data: membership, error: memberError } = await supabase
        .from('restaurant_members').select('restaurant_id, role')
        .eq('restaurant_id', RESTAURANT_ID).eq('user_id', user.id).maybeSingle();
      if (memberError) throw memberError;
      if (!membership || !['owner', 'admin', 'co_admin', 'member', 'staff', 'delivery'].includes(membership.role)) {
        await supabase.auth.signOut();
        setSession(null);
        throw new Error('This account does not have staff access to Maison Royale.');
      }

      const { data: restaurant, error: restaurantError } = await supabase
        .from('restaurants').select('id, name, slug').eq('id', RESTAURANT_ID).single();
      if (restaurantError) throw restaurantError;

      const { data: permissionData, error: permissionError } = await supabase.rpc('get_my_restaurant_permissions', { p_restaurant_id: RESTAURANT_ID });
      if (permissionError) throw permissionError;
      const permissions = permissionData || {};
      const isDelivery = membership.role === 'delivery';
      const isCoAdmin = membership.role === 'co_admin';
      const canSeeOrders = !isCoAdmin || permissions.orders_view;
      const canSeeReservations = !isCoAdmin || permissions.reservations_view;
      const canSeeOverview = !isCoAdmin || permissions.overview;
      const [orders, reservations, orderCount, reservationCount, menuCount] = await Promise.all([
        isDelivery
          ? supabase.from('orders').select('*').eq('restaurant_id', RESTAURANT_ID).eq('assigned_delivery_user_id', user.id).in('status', ['ready', 'out_for_delivery']).order('created_at', { ascending: false }).limit(30)
          : canSeeOrders ? supabase.from('orders').select('*').eq('restaurant_id', RESTAURANT_ID).order('created_at', { ascending: false }).limit(20) : Promise.resolve({ data: [], error: null }),
        isDelivery || !canSeeReservations ? Promise.resolve({ data: [], error: null }) : supabase.from('reservations').select('*').eq('restaurant_id', RESTAURANT_ID).order('reservation_at', { ascending: true }).limit(20),
        isDelivery || isCoAdmin || !canSeeOverview ? Promise.resolve({ count: 0, error: null }) : supabase.from('orders').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID),
        isDelivery || isCoAdmin || !canSeeOverview ? Promise.resolve({ count: 0, error: null }) : supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID),
        isDelivery || isCoAdmin || !canSeeOverview ? Promise.resolve({ count: 0, error: null }) : supabase.from('menu_items').select('id', { count: 'exact', head: true }).eq('restaurant_id', RESTAURANT_ID)
      ]);
      const firstError = [orders, reservations, orderCount, reservationCount, menuCount].find(x => x.error);
      if (firstError) throw firstError.error;
      let overviewCounts = null;
      if (isCoAdmin && canSeeOverview) {
        const { data: counts, error: countsError } = await supabase.rpc('get_my_restaurant_overview_counts', { p_restaurant_id: RESTAURANT_ID });
        if (countsError) throw countsError;
        overviewCounts = counts || {};
      }
      setWorkspace({ restaurant, role: membership.role, user, permissions });
      if (['owner', 'admin'].includes(membership.role) || (isCoAdmin && permissions.delivery_manage)) loadDeliveryStaff().catch(error => setMessage(error.message));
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
        counts: { orders: overviewCounts?.orders ?? orderCount.count ?? 0, reservations: overviewCounts?.reservations ?? reservationCount.count ?? 0, menu: overviewCounts?.menu ?? menuCount.count ?? 0 }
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

  async function loadDeliveryStaff() {
    const { data: { session: currentSession } } = await supabase.auth.getSession();
    if (!currentSession?.access_token) return;
    const response = await fetch('/api/staff-management', {
      headers: { Authorization: 'Bearer ' + currentSession.access_token }
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to load delivery accounts.');
    setDeliveryStaff(result.staff || []);
  }

  async function createDeliveryAccount(event) {
    event.preventDefault();
    setStaffBusy(true);
    setMessage('');
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      const response = await fetch('/api/staff-management', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + currentSession.access_token },
        body: JSON.stringify({ action: 'create_delivery', ...staffForm })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to create the delivery account.');
      setMessage(result.message);
      setStaffForm({ name: '', email: '', password: '' });
      await loadDeliveryStaff();
    } catch (error) {
      setMessage(error?.message || 'Unable to create the delivery account.');
    } finally { setStaffBusy(false); }
  }

  async function assignDelivery(orderId, deliveryUserId) {
    if (!deliveryUserId) return;
    setStaffBusy(true);
    setMessage('');
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      const response = await fetch('/api/staff-management', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + currentSession.access_token },
        body: JSON.stringify({ action: 'assign_delivery', orderId, deliveryUserId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to assign delivery.');
      setMessage(result.message);
      await loadWorkspace(workspace.user);
    } catch (error) {
      setMessage(error?.message || 'Unable to assign delivery.');
    } finally { setStaffBusy(false); }
  }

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

  async function updateOrderStage(order, action, label) {
    const key = 'orders:' + order.id;
    setActionKey(key);
    setMessage('');
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!currentSession?.access_token) throw new Error('Your staff session has expired. Please sign in again.');
      const response = await fetch('/api/staff-orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + currentSession.access_token
        },
        body: JSON.stringify({ orderId: order.id, action })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to update this order.');
      setMessage(result.message || label + ' successfully.');
      await loadWorkspace(workspace.user);
    } catch (error) {
      setMessage(error?.message || 'Unable to update this order.');
    } finally {
      setActionKey('');
    }
  }

  const money = value => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format((value || 0) / 100);
  const date = value => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';
  const orderActions = item => {
    if (['owner', 'admin'].includes(workspace?.role) || (workspace?.role === 'co_admin' && workspace.permissions?.orders_manage)) {
      if (item.status === 'new') return [['accept', 'Accept order'], ['cancel', 'Cancel', 'danger']];
      if (item.status === 'accepted') return [['prepare', 'Start preparing'], ['cancel', 'Cancel', 'danger']];
      if (item.status === 'preparing') return [['ready', 'Mark ready']];
    }
    if (['owner', 'admin', 'member', 'staff', 'delivery'].includes(workspace?.role) || (workspace?.role === 'co_admin' && workspace.permissions?.orders_manage)) {
      if (item.status === 'ready') return [['dispatch', 'Send for delivery']];
      if (item.status === 'out_for_delivery') return [['delivered', 'Mark delivered']];
    }
    return [];
  };
  const reservationActions = item => {
    if (workspace?.role === 'co_admin' && !workspace.permissions?.reservations_manage) return [];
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
        {workspace.role === 'delivery' && <p style={muted}>Delivery workspace · Only orders assigned to your account appear here.</p>}
        {['owner', 'admin', 'co_admin'].includes(workspace.role) && <button type="button" onClick={() => loadDeliveryStaff().catch(error => setMessage(error.message))} style={{ display: 'none' }}>Load delivery staff</button>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <ActionButton onClick={() => loadWorkspace(workspace.user)} disabled={busy}>Refresh dashboard</ActionButton>
          <span style={{ alignSelf: 'center', color: '#81796d', fontSize: 12 }}>Tap an action below to update a record.</span>
        </div>
        {message && <p role="status" style={notice}>{message}</p>}
        {workspace.role !== 'delivery' && (workspace.role !== 'co_admin' || workspace.permissions.overview) && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 14, margin: '26px 0' }}>
          {[['Orders', data.counts.orders], ['Reservations', data.counts.reservations], ['Menu items', data.counts.menu]].map(([label, value]) => <Panel key={label}><p style={{ color: '#827969', fontSize: 12, margin: 0 }}>{label}</p><strong style={{ display: 'block', font: '36px Georgia,serif', marginTop: 8 }}>{value}</strong></Panel>)}
        </div>}
        {(['owner', 'admin'].includes(workspace.role) || (workspace.role === 'co_admin' && workspace.permissions.menu_manage)) && <MenuManagement />}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,360px),1fr))', gap: 18 }}>
          {(workspace.role !== 'co_admin' || workspace.permissions.orders_view || workspace.role === 'delivery') && <Panel>

            <h2 style={sectionTitle}>Recent orders</h2>
            {data.orders.length ? data.orders.map(item => <details key={item.id} style={recordCard}>
              <summary style={summaryStyle}><span><b>Order #{item.order_number} · {item.customer_name}</b><small>{date(item.created_at)} · {item.status.replaceAll('_', ' ')}</small></span><span style={summaryHint}>Open full order ▼</span></summary>
              <div style={detailsBody}>
                <h3 style={subheading}>Customer details</h3>
                <div style={detailGrid}><Detail label="Name">{item.customer_name}</Detail><Detail label="Phone">{item.customer_phone}</Detail>{workspace.role !== 'delivery' && <Detail label="Email">{item.customer_email}</Detail>}<Detail label="Order reference">#{item.order_number}</Detail></div>
                <h3 style={subheading}>Delivery details</h3><div style={detailGrid}><Detail label="Address">{item.delivery_address}</Detail><Detail label="Area">{item.delivery_area}</Detail><Detail label="Landmark">{item.landmark}</Detail><Detail label="Requested delivery">{item.requested_delivery_at ? date(item.requested_delivery_at) : 'See notes below'}</Detail></div>
                <h3 style={subheading}>Items ordered</h3>
                {item.items?.length ? <div style={tableWrap}><table style={itemsTable}><thead><tr><th>Meal</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>{item.items.map(row => <tr key={row.id}><td>{row.item_name_snapshot}</td><td>{row.quantity}</td><td>{money(row.unit_price_minor)}</td><td>{money(row.line_total_minor)}</td></tr>)}</tbody></table></div> : <p style={muted}>No item breakdown found.</p>}
                {workspace.role !== 'delivery' && <div style={detailGrid}><Detail label="Subtotal">{money(item.subtotal_minor)}</Detail><Detail label="Delivery fee">{money(item.delivery_fee_minor)}</Detail><Detail label="Total recorded">{money(item.total_minor)}</Detail><Detail label="Payment preference">{item.payment_method}</Detail><Detail label="Payment status">{item.payment_status}</Detail><Detail label="Order status">{item.status}</Detail></div>}
                <h3 style={subheading}>Customer instructions / requested date and time</h3><Detail label="Message">{item.special_instructions}</Detail>
                <h3 style={subheading}>Respond to customer</h3><ContactActions phone={item.customer_phone} email={workspace.role === 'delivery' ? '' : item.customer_email} message={'Hello ' + item.customer_name + ', regarding your Maison Royale order #' + item.order_number + '. Current status: ' + item.status + '. We will confirm availability, delivery fee and payment arrangements. Please reply if you have questions.'}/>
                {workspace.role !== 'delivery' && <h3 style={subheading}>Manage order</h3>}
                {(['owner', 'admin'].includes(workspace.role) || (workspace.role === 'co_admin' && workspace.permissions.delivery_manage)) && ['ready', 'out_for_delivery'].includes(item.status) && <div style={{ margin: '10px 0', display: 'grid', gap: 6, maxWidth: 360 }}>
                  <label style={{ fontSize: 12 }}>Assign delivery person</label>
                  <select value={item.assigned_delivery_user_id || ''} onChange={e => assignDelivery(item.id, e.target.value)} disabled={staffBusy || !deliveryStaff.length} style={field}>
                    <option value="">Choose delivery account</option>
                    {deliveryStaff.map(person => <option key={person.userId} value={person.userId}>{person.name || person.email}</option>)}
                  </select>
                  {!deliveryStaff.length && <small style={muted}>Create a delivery account above, then refresh the account list.</small>}
                </div>}
                {item.assigned_delivery_user_id && <Detail label="Delivery assignment">Assigned to a delivery account</Detail>}
                <div style={actionRow}>{orderActions(item).map(([action, label, tone]) => <ActionButton key={action} tone={tone} disabled={!!actionKey} onClick={() => updateOrderStage(item, action, label)}>{actionKey === 'orders:' + item.id ? 'Updating…' : label}</ActionButton>)}</div>{item.delivered_at && <Detail label="Marked delivered">{date(item.delivered_at)}{item.delivered_by_user_id ? ' · Staff delivery confirmed' : ''}</Detail>}{item.status === 'delivered' && <p style={muted}>Waiting for the customer to accept the order or report an issue from their secure tracking page.</p>}{['accepted_by_customer', 'rejected_by_customer'].includes(item.status) && <Detail label="Customer response">{item.status.replaceAll('_', ' ')}{item.customer_rejection_reasons?.length ? ' · ' + item.customer_rejection_reasons.join(', ') : ''}{item.customer_rejection_note ? ' · ' + item.customer_rejection_note : ''}</Detail>}
              </div>
            </details>) : <p style={muted}>No orders have been recorded yet.</p>}
          </Panel>}

          {workspace.role !== 'delivery' && (workspace.role !== 'co_admin' || workspace.permissions.reservations_view) && <Panel>

            <h2 style={sectionTitle}>Reservations</h2>
            {data.reservations.length ? data.reservations.map(item => <details key={item.id} style={recordCard}>
              <summary style={summaryStyle}><span><b>Reservation #{item.reservation_number} · {item.customer_name}</b><small>{date(item.reservation_at)} · {item.guest_count} guests · {item.status}</small></span><span style={summaryHint}>Open full reservation ▼</span></summary>
              <div style={detailsBody}>
                <h3 style={subheading}>Customer details</h3><div style={detailGrid}><Detail label="Name">{item.customer_name}</Detail><Detail label="Phone">{item.customer_phone}</Detail><Detail label="Email">{item.customer_email}</Detail><Detail label="Booking reference">#{item.reservation_number}</Detail></div>
                <h3 style={subheading}>Reservation details</h3><div style={detailGrid}><Detail label="Preferred date and time">{date(item.reservation_at)}</Detail><Detail label="Number of guests">{item.guest_count}</Detail><Detail label="Occasion">{item.occasion}</Detail><Detail label="Current status">{item.status}</Detail></div>
                <h3 style={subheading}>Special requests from customer</h3><Detail label="Message">{item.special_requests}</Detail>
                <h3 style={subheading}>Respond to customer</h3><ContactActions phone={item.customer_phone} email={item.customer_email} message={'Hello ' + item.customer_name + ', regarding your Maison Royale reservation #' + item.reservation_number + ' for ' + date(item.reservation_at) + ' (' + item.guest_count + ' guests). Please contact us if you have questions.'}/>
                <h3 style={subheading}>Manage reservation</h3><div style={actionRow}>{reservationActions(item).map(([status, label, tone]) => <ActionButton key={status} tone={tone} disabled={!!actionKey} onClick={() => updateStatus('reservations', item.id, status, 'Reservation #' + item.reservation_number + ' ' + status)}>{actionKey === 'reservations:' + item.id ? 'Updating…' : label}</ActionButton>)}</div>
              </div>
            </details>) : <p style={muted}>No reservations have been recorded yet.</p>}
          </Panel>}
        </div>
        {(['owner', 'admin'].includes(workspace.role) || (workspace.role === 'co_admin' && workspace.permissions.delivery_manage)) && <Panel style={{ marginTop: 18 }}>
          <h2 style={sectionTitle}>Staff &amp; Delivery Accounts</h2>
          <p style={muted}>Create a separate sign-in for each delivery person. They will use this same /admin login page, but will only see orders assigned to their account.</p>
          <form onSubmit={createDeliveryAccount} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,190px),1fr))', gap: 12, alignItems: 'end' }}>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Full name<input required value={staffForm.name} onChange={e => setStaffForm(v => ({ ...v, name: e.target.value }))} style={field}/></label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Email address<input required type="email" value={staffForm.email} onChange={e => setStaffForm(v => ({ ...v, email: e.target.value }))} style={field}/></label>
            <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Initial password<input required type="password" minLength={12} autoComplete="new-password" value={staffForm.password} onChange={e => setStaffForm(v => ({ ...v, password: e.target.value }))} style={field}/></label>
            <button type="submit" disabled={staffBusy} style={primaryButton}>{staffBusy ? 'Creating account…' : 'Create delivery login'}</button>
          </form>
          <p style={{ ...muted, fontSize: 11 }}>Use at least 12 characters. Share the sign-in details privately with the delivery person.</p>
          <div style={{ marginTop: 14 }}>
            <ActionButton tone="plain" disabled={staffBusy} onClick={() => loadDeliveryStaff().catch(error => setMessage(error.message))}>Refresh delivery accounts</ActionButton>
            {deliveryStaff.map(person => <div key={person.userId} style={{ padding: '12px 0', borderTop: '1px solid #eee9e0', fontSize: 13 }}>
              <b>{person.name || 'Delivery staff'}</b><div style={muted}>{person.email} · Delivery account</div>
            </div>)}
          </div>
        </Panel>}
        {['owner', 'admin'].includes(workspace.role) && <CoAdminManagement />}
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

const summaryStyle = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, cursor: 'pointer', listStylePosition: 'inside', padding: '8px 0', fontSize: 13 };
const summaryHint = { color: '#8b7042', fontSize: 11, whiteSpace: 'nowrap' };
const detailsBody = { padding: '12px 0 8px' };
const detailGrid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))', columnGap: 20 };
const tableWrap = { overflowX: 'auto', width: '100%' };
const itemsTable = { width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' };
const subheading = { font: '17px Georgia,serif', fontWeight: 400, margin: '22px 0 8px', color: '#6e542d' };
const linkButton = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 42, padding: '0 14px', borderRadius: 5, background: '#176b43', color: '#fff', textDecoration: 'none', fontSize: 12, fontWeight: 600 };
const plainLinkButton = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 42, padding: '0 14px', borderRadius: 5, border: '1px solid #d8d0c3', background: '#fff', color: '#30291f', textDecoration: 'none', fontSize: 12, fontWeight: 600 };
