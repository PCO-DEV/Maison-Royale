import React, { useEffect, useState } from 'react';
import { getSupabaseClient } from './lib/supabase';

const RESTAURANT_ID = '6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705';
const gold = '#b8955b';
const field = { width: '100%', padding: '12px', border: '1px solid #ded8ce', background: '#faf9f6', borderRadius: 4, boxSizing: 'border-box', color: '#24221e' };
const labelStyle = { display: 'grid', gap: 6, fontSize: 12, color: '#514b42' };
const button = { border: 0, borderRadius: 4, background: gold, color: '#171510', padding: '12px 16px', fontWeight: 600, cursor: 'pointer', minHeight: 42 };
const secondary = { ...button, background: '#fff', border: '1px solid #d8d0c3' };

const money = value => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format((Number(value) || 0) / 100);
const blankDish = { name: '', description: '', category_id: '', price: '', image_url: '', is_available: true };

export default function MenuManagement() {
  const [supabase] = useState(() => getSupabaseClient());
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(blankDish);
  const [editingId, setEditingId] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadMenu() {
    setLoading(true);
    setError('');
    try {
      const [{ data: categoryRows, error: categoryError }, { data: itemRows, error: itemError }] = await Promise.all([
        supabase.from('menu_categories').select('id,name,sort_order').eq('restaurant_id', RESTAURANT_ID).eq('is_active', true).order('sort_order'),
        supabase.from('menu_items').select('id,category_id,name,description,image_url,price_minor,is_available,sort_order').eq('restaurant_id', RESTAURANT_ID).order('sort_order').order('name')
      ]);
      if (categoryError) throw categoryError;
      if (itemError) throw itemError;
      setCategories(categoryRows || []);
      setItems(itemRows || []);
    } catch (err) {
      setError(err?.message || 'Unable to load menu items.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadMenu(); }, []);

  function change(key, value) {
    setForm(current => ({ ...current, [key]: value }));
  }

  function editDish(item) {
    setEditingId(item.id);
    setImageFile(null);
    setForm({
      name: item.name || '',
      description: item.description || '',
      category_id: item.category_id || '',
      price: String((Number(item.price_minor) || 0) / 100),
      image_url: item.image_url || '',
      is_available: !!item.is_available
    });
    setNotice('');
    setError('');
  }

  function resetForm() {
    setEditingId('');
    setForm(blankDish);
    setImageFile(null);
  }

  async function saveDish(event) {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const name = form.name.trim();
      const price = Number(form.price);
      if (!name) throw new Error('Enter the dish name.');
      if (!Number.isFinite(price) || price < 0 || !Number.isSafeInteger(Math.round(price * 100))) throw new Error('Enter a valid price in naira.');
      if (!form.category_id) throw new Error('Choose a menu category.');

      let imageUrl = form.image_url.trim();
      if (imageFile) {
        const extension = (imageFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const path = RESTAURANT_ID + '/' + crypto.randomUUID() + '.' + extension;
        const { error: uploadError } = await supabase.storage.from('menu-images').upload(path, imageFile, {
          cacheControl: '3600',
          upsert: false,
          contentType: imageFile.type || 'image/jpeg'
        });
        if (uploadError) throw uploadError;
        imageUrl = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl;
      }

      const payload = {
        restaurant_id: RESTAURANT_ID,
        category_id: form.category_id,
        name,
        description: form.description.trim(),
        image_url: imageUrl || null,
        price_minor: Math.round(price * 100),
        is_available: !!form.is_available,
        updated_at: new Date().toISOString()
      };
      const query = editingId
        ? supabase.from('menu_items').update(payload).eq('id', editingId).eq('restaurant_id', RESTAURANT_ID).select('id').maybeSingle()
        : supabase.from('menu_items').insert({ ...payload, sort_order: items.length }).select('id').single();
      const { data: saved, error: saveError } = await query;
      if (saveError) throw saveError;
      if (!saved) throw new Error('No menu item was saved. Refresh and try again.');
      setNotice(editingId ? 'Dish updated. The customer menu will show the new details.' : 'Dish added to the menu.');
      resetForm();
      await loadMenu();
    } catch (err) {
      setError(err?.message || 'Unable to save this dish.');
    } finally {
      setSaving(false);
    }
  }

  async function removeDish(item) {
    if (!window.confirm('Remove ' + item.name + ' from the customer menu? Existing order history will be preserved.')) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const { data: updated, error: updateError } = await supabase.from('menu_items')
        .update({ is_available: false, updated_at: new Date().toISOString() })
        .eq('id', item.id).eq('restaurant_id', RESTAURANT_ID).select('id').maybeSingle();
      if (updateError) throw updateError;
      if (!updated) throw new Error('No dish was removed. Refresh and try again.');
      setNotice(item.name + ' has been removed from the customer menu. Its past order records are preserved.');
      if (editingId === item.id) resetForm();
      await loadMenu();
    } catch (err) {
      setError(err?.message || 'Unable to remove this dish.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(item) {
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const { error: updateError } = await supabase.from('menu_items')
        .update({ is_available: !item.is_available, updated_at: new Date().toISOString() })
        .eq('id', item.id).eq('restaurant_id', RESTAURANT_ID);
      if (updateError) throw updateError;
      setNotice(item.name + (item.is_available ? ' is now unavailable.' : ' is now available on the customer menu.'));
      await loadMenu();
    } catch (err) {
      setError(err?.message || 'Unable to change dish availability.');
    } finally {
      setSaving(false);
    }
  }

  return <section style={{ background: '#fff', border: '1px solid #e7e0d4', borderRadius: 8, padding: 22, margin: '18px 0' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
      <div><p style={{ color: gold, letterSpacing: 1.5, fontSize: 10, margin: '0 0 6px' }}>CUSTOMER MENU CONTROLS</p><h2 style={{ font: '23px Georgia,serif', fontWeight: 400, margin: 0 }}>Menu Management</h2></div>
      <button type="button" onClick={loadMenu} disabled={loading || saving} style={secondary}>Refresh menu</button>
    </div>
    <p style={{ color: '#716d65', fontSize: 13, lineHeight: 1.7 }}>Add dishes, change prices and photos, edit descriptions, or temporarily remove dishes from the customer-facing menu.</p>
    {notice && <p role="status" style={{ color: '#315a3b', background: '#edf5ed', padding: 11, fontSize: 12, lineHeight: 1.5 }}>{notice}</p>}
    {error && <p role="alert" style={{ color: '#9a382d', background: '#fbefed', padding: 11, fontSize: 12, lineHeight: 1.5 }}>{error}</p>}
    <form onSubmit={saveDish} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))', gap: 12, padding: '16px 0', borderTop: '1px solid #eee9e0', borderBottom: '1px solid #eee9e0' }}>
      <h3 style={{ gridColumn: '1 / -1', font: '18px Georgia,serif', fontWeight: 400, margin: '0 0 4px' }}>{editingId ? 'Edit dish' : 'Add a new dish'}</h3>
      <label style={labelStyle}>Dish name *<input required value={form.name} onChange={e => change('name', e.target.value)} style={field} placeholder="e.g. Grilled Chicken"/></label>
      <label style={labelStyle}>Category *<select required value={form.category_id} onChange={e => change('category_id', e.target.value)} style={field}><option value="">Choose category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label style={labelStyle}>Price in naira *<input required type="number" min="0" step="0.01" value={form.price} onChange={e => change('price', e.target.value)} style={field} placeholder="e.g. 8500"/></label>
      <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>Description<textarea rows="2" value={form.description} onChange={e => change('description', e.target.value)} style={field} placeholder="Describe the dish"/></label>
      <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>Image URL<input type="url" value={form.image_url} onChange={e => { change('image_url', e.target.value); setImageFile(null); }} style={field} placeholder="https://…"/></label>
      <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>Or upload a dish photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setImageFile(e.target.files?.[0] || null)} style={{ ...field, background: '#fff' }}/><small style={{ color: '#81796d' }}>JPG, PNG or WebP. Uploading a new photo replaces the image URL for this dish.</small></label>
      <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={form.is_available} onChange={e => change('is_available', e.target.checked)}/> Available to customers</label>
      <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="submit" disabled={saving || loading || !categories.length} style={{ ...button, opacity: saving || loading || !categories.length ? .6 : 1 }}>{saving ? 'Saving…' : editingId ? 'Save dish changes' : 'Add dish to menu'}</button>
        {editingId && <button type="button" onClick={resetForm} disabled={saving} style={secondary}>Cancel edit</button>}
      </div>
    </form>
    <h3 style={{ font: '18px Georgia,serif', fontWeight: 400, margin: '20px 0 10px' }}>Current dishes ({items.length})</h3>
    {loading ? <p style={{ color: '#716d65', fontSize: 13 }}>Loading menu…</p> : !items.length ? <p style={{ color: '#716d65', fontSize: 13 }}>No dishes found.</p> :
      <div style={{ display: 'grid', gap: 10 }}>
        {items.map(item => <article key={item.id} style={{ display: 'grid', gridTemplateColumns: '76px minmax(0,1fr)', gap: 12, padding: '12px 0', borderTop: '1px solid #eee9e0', opacity: item.is_available ? 1 : .65 }}>
          <img src={item.image_url || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=200&q=75'} alt="" style={{ width: 76, height: 76, objectFit: 'cover', borderRadius: 5, background: '#eee' }}/>
          <div style={{ minWidth: 0 }}>
            <b style={{ fontSize: 13 }}>{item.name}</b><div style={{ color: '#81796d', fontSize: 11, margin: '4px 0' }}>{categories.find(c => c.id === item.category_id)?.name || 'Uncategorised'} · {money(item.price_minor)} · {item.is_available ? 'Available' : 'Unavailable'}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 8 }}>
              <button type="button" disabled={saving} onClick={() => editDish(item)} style={secondary}>Edit</button>
              <button type="button" disabled={saving} onClick={() => toggleAvailability(item)} style={secondary}>{item.is_available ? 'Mark unavailable' : 'Make available'}</button>
              {item.is_available && <button type="button" disabled={saving} onClick={() => removeDish(item)} style={{ ...secondary, color: '#963d32' }}>Remove from menu</button>}
            </div>
          </div>
        </article>)}
      </div>}
    {!categories.length && !loading && <p style={{ color: '#9a382d', fontSize: 12 }}>No active menu categories exist. Add or activate a category in Supabase before adding a dish.</p>}
  </section>;
}
