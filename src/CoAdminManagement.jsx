import React, { useEffect, useState } from 'react';
import { getSupabaseClient } from './lib/supabase';

const gold = '#b8955b';
const field = { width: '100%', padding: '12px', border: '1px solid #ded8ce', background: '#faf9f6', borderRadius: 4, boxSizing: 'border-box', color: '#24221e' };
const button = { border: 0, borderRadius: 4, background: gold, color: '#171510', padding: '11px 15px', fontWeight: 600, cursor: 'pointer', minHeight: 40 };
const plain = { ...button, background: '#fff', border: '1px solid #d8d0c3' };
const permissionsList = [
  { key: 'overview', label: 'Dashboard overview', detail: 'View summary counts and activity overview.' },
  { key: 'orders_view', label: 'View orders', detail: 'See customer orders and customer/order details.' },
  { key: 'orders_manage', label: 'Manage orders', detail: 'Accept, cancel, prepare and update order stages.' },
  { key: 'reservations_view', label: 'View reservations', detail: 'See customer bookings and reservation details.' },
  { key: 'reservations_manage', label: 'Manage reservations', detail: 'Confirm, decline, complete and cancel bookings.' },
  { key: 'menu_manage', label: 'Manage menu', detail: 'Add dishes, edit prices/photos and change availability.' },
  { key: 'delivery_manage', label: 'Manage delivery staff', detail: 'Create delivery logins and assign delivery orders.' }
];
const emptyPermissions = Object.fromEntries(permissionsList.map(item => [item.key, false]));

export default function CoAdminManagement() {
  const [supabase] = useState(() => getSupabaseClient());
  const [people, setPeople] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', permissions: { ...emptyPermissions } });
  const [editing, setEditing] = useState('');
  const [editPermissions, setEditPermissions] = useState({ ...emptyPermissions });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function request(action, extra = {}) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Your session has expired. Please sign in again.');
    const response = await fetch('/api/co-admin-management', {
      method: action === 'list' ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
      ...(action === 'list' ? {} : { body: JSON.stringify({ action, ...extra }) })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to complete this co-admin action.');
    return result;
  }

  async function load() {
    setLoading(true);
    setError('');
    try {
      const result = await request('list');
      setPeople(result.coAdmins || []);
    } catch (err) { setError(err.message || 'Unable to load co-admin accounts.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  function toggle(target, key, value) {
    if (target === 'new') setForm(current => ({ ...current, permissions: { ...current.permissions, [key]: value } }));
    else setEditPermissions(current => ({ ...current, [key]: value }));
  }

  async function create(event) {
    event.preventDefault();
    setBusy(true); setMessage(''); setError('');
    try {
      const result = await request('create_co_admin', form);
      setMessage(result.message);
      setForm({ name: '', email: '', password: '', permissions: { ...emptyPermissions } });
      await load();
    } catch (err) { setError(err.message || 'Unable to create co-admin login.'); }
    finally { setBusy(false); }
  }

  function beginEdit(person) {
    setEditing(person.userId);
    setEditPermissions({ ...emptyPermissions, ...(person.permissions || {}) });
    setMessage(''); setError('');
  }
  async function savePermissions(userId) {
    setBusy(true); setMessage(''); setError('');
    try {
      const result = await request('update_permissions', { userId, permissions: editPermissions });
      setMessage(result.message);
      setEditing('');
      await load();
    } catch (err) { setError(err.message || 'Unable to update permissions.'); }
    finally { setBusy(false); }
  }
  async function revoke(person) {
    if (!window.confirm('Revoke Maison Royale dashboard access for ' + (person.name || person.email) + '? This will not delete their Supabase login or past activity.')) return;
    setBusy(true); setMessage(''); setError('');
    try {
      const result = await request('revoke_co_admin', { userId: person.userId });
      setMessage(result.message);
      if (editing === person.userId) setEditing('');
      await load();
    } catch (err) { setError(err.message || 'Unable to revoke access.'); }
    finally { setBusy(false); }
  }

  function PermissionChoices({ value, target }) {
    return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,230px),1fr))', gap: 9 }}>
      {permissionsList.map(item => <label key={item.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 9, padding: 11, border: '1px solid #eee9e0', borderRadius: 5, fontSize: 12 }}>
        <input type="checkbox" checked={!!value[item.key]} onChange={e => toggle(target, item.key, e.target.checked)} style={{ marginTop: 2 }}/>
        <span><b>{item.label}</b><small style={{ display: 'block', color: '#81796d', lineHeight: 1.5, marginTop: 3 }}>{item.detail}</small></span>
      </label>)}
    </div>;
  }

  return <section style={{ background: '#fff', border: '1px solid #e7e0d4', borderRadius: 8, padding: 22, margin: '18px 0' }}>
    <p style={{ color: gold, letterSpacing: 1.5, fontSize: 10, margin: '0 0 6px' }}>TEAM ACCESS CONTROL</p>
    <h2 style={{ font: '23px Georgia,serif', fontWeight: 400, margin: 0 }}>Co-Admin Accounts</h2>
    <p style={{ color: '#716d65', fontSize: 13, lineHeight: 1.7 }}>Create individual staff logins and choose which parts of the administration dashboard each co-admin can use. Permissions can be changed or revoked later.</p>
    {message && <p role="status" style={{ color: '#315a3b', background: '#edf5ed', padding: 11, fontSize: 12 }}>{message}</p>}
    {error && <p role="alert" style={{ color: '#9a382d', background: '#fbefed', padding: 11, fontSize: 12 }}>{error}</p>}
    <form onSubmit={create} style={{ display: 'grid', gap: 12, padding: '16px 0', borderTop: '1px solid #eee9e0', borderBottom: '1px solid #eee9e0' }}>
      <h3 style={{ font: '18px Georgia,serif', fontWeight: 400, margin: 0 }}>Create co-admin login</h3>
      <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Full name<input required value={form.name} onChange={e => setForm(v => ({ ...v, name: e.target.value }))} style={field}/></label>
      <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Email address<input required type="email" value={form.email} onChange={e => setForm(v => ({ ...v, email: e.target.value }))} style={field}/></label>
      <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>Initial password<input required type="password" minLength={12} autoComplete="new-password" value={form.password} onChange={e => setForm(v => ({ ...v, password: e.target.value }))} style={field}/><small style={{ color: '#81796d' }}>Use at least 12 characters. Share it privately and ask the co-admin to change it after signing in.</small></label>
      <h4 style={{ font: '16px Georgia,serif', fontWeight: 400, margin: '6px 0 0' }}>Choose access permissions</h4>
      <PermissionChoices value={form.permissions} target="new"/>
      <button type="submit" disabled={busy} style={{ ...button, opacity: busy ? .6 : 1 }}>{busy ? 'Creating…' : 'Create co-admin account'}</button>
    </form>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 20 }}>
      <h3 style={{ font: '18px Georgia,serif', fontWeight: 400, margin: 0 }}>Existing co-admins ({people.length})</h3>
      <button type="button" disabled={busy || loading} onClick={load} style={plain}>Refresh</button>
    </div>
    {loading ? <p style={{ color: '#716d65', fontSize: 13 }}>Loading co-admin accounts…</p> : !people.length ? <p style={{ color: '#716d65', fontSize: 13 }}>No co-admin accounts have been created yet.</p> :
      <div style={{ display: 'grid', gap: 12, marginTop: 10 }}>
        {people.map(person => <article key={person.userId} style={{ borderTop: '1px solid #eee9e0', paddingTop: 14 }}>
          <b style={{ fontSize: 13 }}>{person.name || 'Co-admin'}</b>
          <div style={{ color: '#81796d', fontSize: 12, margin: '4px 0 10px' }}>{person.email}</div>
          {editing === person.userId ? <>
            <h4 style={{ font: '15px Georgia,serif', fontWeight: 400 }}>Update permissions</h4>
            <PermissionChoices value={editPermissions} target="edit"/>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <button type="button" disabled={busy} onClick={() => savePermissions(person.userId)} style={button}>Save permissions</button>
              <button type="button" disabled={busy} onClick={() => setEditing('')} style={plain}>Cancel</button>
            </div>
          </> : <>
            <div style={{ color: '#716d65', fontSize: 11, lineHeight: 1.8 }}>{permissionsList.filter(item => person.permissions?.[item.key]).map(item => item.label).join(' · ') || 'No dashboard permissions assigned'}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <button type="button" disabled={busy} onClick={() => beginEdit(person)} style={plain}>Edit permissions</button>
              <button type="button" disabled={busy} onClick={() => revoke(person)} style={{ ...plain, color: '#963d32' }}>Revoke access</button>
            </div>
          </>}
        </article>)}
      </div>}
  </section>;
}
