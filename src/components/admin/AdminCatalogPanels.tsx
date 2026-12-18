import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Image as ImageIcon, Link2, Plus, Save, Star, Trash2, Upload } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductMedia } from '../ProductMedia';
import type { Category, CustomForm, CustomerUser, FormField, OrderRecord, PaymentMethod, Product, Subcategory } from '../../types/store';

function validatePostimagesDirectLink(raw: string): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please paste a Postimages direct image URL (https://i.postimg.cc/...).' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Enter a valid URL starting with https://i.postimg.cc/...' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only http/https Postimages links are allowed.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'postimg.cc' || host === 'www.postimg.cc' || host === 'postimages.org' || host === 'www.postimages.org') {
    return {
      valid: false,
      error: "This is a Postimages gallery page URL. Copy the 'Direct link' that starts with https://i.postimg.cc/...",
    };
  }
  if ((host !== 'i.postimg.cc' && host !== 'i.postimages.org') || parsed.pathname.length <= 1) {
    return {
      valid: false,
      error: 'Direct uploads are disabled. Only Postimages Direct Links (https://i.postimg.cc/...) are accepted.',
    };
  }
  return { valid: true, url: trimmed };
}

export async function uploadMediaFile(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/admin/upload', {
    method: 'POST',
    credentials: 'include',
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data.url;
}

// ============================================================================
// 1. OVERVIEW & ANALYTICS
// ============================================================================
export function AdminOverviewPanel() {
  const { settings } = useStore();
  const [data, setData] = useState<{
    metrics: Record<string, number>;
    recentOrders: Array<{
      id: number;
      order_code: string;
      customer_name: string;
      total_amount: number;
      order_status: string;
      payment_status: string;
      payment_method_name: string;
      created_at: string;
    }>;
    categoryBreakdown: Array<{ name: string; product_count: number; total_sales: number }>;
  } | null>(null);

  useEffect(() => {
    fetch('/api/admin/overview', { credentials: 'include' })
      .then((r) => r.json())
      .then(setData);
  }, []);

  if (!data) return <div className="glass-panel p-6 text-sm text-slate-400">Loading analytics...</div>;
  const currency = settings.website.currencySymbol || '৳';
  const m = data.metrics;

  const cards = [
    { label: 'Total Revenue', val: `${currency}${Number(m.totalRevenue || 0).toLocaleString()}` },
    { label: 'Total Orders', val: String(m.totalOrders || 0) },
    { label: 'Pending Orders', val: String(m.pendingOrders || 0) },
    { label: 'Completed Orders', val: String(m.completedOrders || 0) },
    { label: 'Customers', val: String(m.totalCustomers || 0) },
    { label: 'Active Products', val: String(m.totalProducts || 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="glass-panel p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{c.label}</p>
            <p className="font-mono text-xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
              {c.val}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5 space-y-3">
          <h3 className="font-display text-base font-bold">Recent Orders</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-white/10">
                  <th className="py-2">Order ID</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.recentOrders.map((o) => (
                  <tr key={o.id} className="border-b border-white/5">
                    <td className="py-2.5 font-mono">{o.order_code}</td>
                    <td className="py-2.5">{o.customer_name}</td>
                    <td className="py-2.5 capitalize">{o.order_status}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {currency}{o.total_amount.toLocaleString()}
                    </td>
                  </tr>
                ))}
                {data.recentOrders.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No orders submitted yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-panel p-5 space-y-3">
          <h3 className="font-display text-base font-bold">Category Performance</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-white/10">
                  <th className="py-2">Category</th>
                  <th className="py-2 text-right">Products</th>
                  <th className="py-2 text-right">Total Sales</th>
                </tr>
              </thead>
              <tbody>
                {data.categoryBreakdown.map((c) => (
                  <tr key={c.name} className="border-b border-white/5">
                    <td className="py-2.5 font-medium">{c.name}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{c.product_count}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{c.total_sales}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. CATEGORY MANAGEMENT
// ============================================================================
export function AdminCategoriesPanel({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [list, setList] = useState<Category[]>([]);
  const [forms, setForms] = useState<CustomForm[]>([]);
  const [editing, setEditing] = useState<Partial<Category> | null>(null);

  const load = async () => {
    const [cRes, fRes] = await Promise.all([
      fetch('/api/admin/categories', { credentials: 'include' }),
      fetch('/api/admin/forms', { credentials: 'include' }),
    ]);
    const cData = await cRes.json();
    const fData = await fRes.json();
    setList(cData.categories || []);
    setForms(fData.forms || []);
  };

  useEffect(() => {
    load();
  }, []);

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name) return;
    const isNew = !editing.id;
    const res = await fetch(isNew ? '/api/admin/categories' : `/api/admin/categories/${editing.id}`, {
      method: isNew ? 'POST' : 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing),
    });
    if (!res.ok) {
      notify('Failed to save category', 'error');
      return;
    }
    notify('Category saved', 'success');
    setEditing(null);
    await load();
    onChanged();
  };

  const removeCategory = async (id: number) => {
    await fetch(`/api/admin/categories/${id}`, { method: 'DELETE', credentials: 'include' });
    notify('Category deleted', 'info');
    await load();
    onChanged();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Categories ({list.length})</h2>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: '',
              slug: '',
              description: '',
              icon_name: 'Package',
              icon_url: '',
              banner_url: '',
              sort_order: list.length + 1,
              is_enabled: 1,
              page_settings: { cardColumns: 3, showBanner: true, showOrderForm: true },
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white"
        >
          <Plus className="w-4 h-4" />
          <span>Add Category</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={saveCategory} className="glass-panel p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Category Name"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="text"
              value={editing.slug || ''}
              onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
              placeholder="URL Slug (auto if blank)"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="number"
              value={editing.sort_order ?? 1}
              onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
              placeholder="Sort Order"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
          </div>

          <textarea
            rows={2}
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            placeholder="Category description"
            className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={editing.icon_name || 'Package'}
              onChange={(e) => setEditing({ ...editing, icon_name: e.target.value })}
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              {['ShoppingBag', 'KeyRound', 'TrendingUp', 'Smartphone', 'Gem', 'Layers', 'Package', 'Headphones', 'Cpu', 'Globe'].map((ic) => (
                <option key={ic} value={ic}>{ic}</option>
              ))}
            </select>
            <select
              value={editing.form_id || ''}
              onChange={(e) => setEditing({ ...editing, form_id: e.target.value ? Number(e.target.value) : null })}
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              <option value="">Assigned Order Form (Optional)</option>
              {forms.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs font-medium px-3 py-2 glass-subtle rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={editing.is_enabled === 1}
                onChange={(e) => setEditing({ ...editing, is_enabled: e.target.checked ? 1 : 0 })}
              />
              <span>Enabled on Storefront</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={editing.banner_url || ''}
                onChange={(e) => setEditing({ ...editing, banner_url: e.target.value })}
                placeholder="Banner Image URL"
                className="flex-1 px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
              <label className="px-3 py-2 rounded-xl text-xs glass-subtle cursor-pointer inline-flex items-center gap-1">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (ev) => {
                    const f = ev.target.files?.[0];
                    if (f) setEditing({ ...editing, banner_url: await uploadMediaFile(f) });
                  }}
                />
              </label>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={editing.icon_url || ''}
                onChange={(e) => setEditing({ ...editing, icon_url: e.target.value })}
                placeholder="Custom Icon Image URL (optional)"
                className="flex-1 px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
              <label className="px-3 py-2 rounded-xl text-xs glass-subtle cursor-pointer inline-flex items-center gap-1">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (ev) => {
                    const f = ev.target.files?.[0];
                    if (f) setEditing({ ...editing, icon_url: await uploadMediaFile(f) });
                  }}
                />
              </label>
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl text-xs glass-subtle">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">
              Save Category
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {list.map((cat) => (
          <div key={cat.id} className="glass-panel p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate">
                {cat.sort_order}. {cat.name}{' '}
                {!cat.is_enabled && <span className="text-xs text-amber-400">(Disabled)</span>}
              </p>
              <p className="text-xs text-slate-500 truncate">/category/{cat.slug}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditing(cat)}
                className="px-3 py-1.5 rounded-lg text-xs glass-subtle"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => removeCategory(cat.id)}
                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 3. SUBCATEGORY MANAGEMENT
// ============================================================================
export function AdminSubcategoriesPanel({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [subs, setSubs] = useState<Array<Subcategory & { category_name?: string }>>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number>(0);

  const load = async () => {
    const [sRes, cRes] = await Promise.all([
      fetch('/api/admin/subcategories', { credentials: 'include' }),
      fetch('/api/admin/categories', { credentials: 'include' }),
    ]);
    const sData = await sRes.json();
    const cData = await cRes.json();
    setSubs(sData.subcategories || []);
    setCats(cData.categories || []);
    if (!categoryId && cData.categories?.[0]) setCategoryId(cData.categories[0].id);
  };

  useEffect(() => {
    load();
  }, []);

  const addSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !categoryId) return;
    await fetch('/api/admin/subcategories', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), category_id: categoryId, is_enabled: 1 }),
    });
    setName('');
    notify('Subcategory created', 'success');
    await load();
    onChanged();
  };

  const delSub = async (id: number) => {
    await fetch(`/api/admin/subcategories/${id}`, { method: 'DELETE', credentials: 'include' });
    await load();
    onChanged();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={addSub} className="glass-panel p-5 flex flex-wrap gap-3 items-center">
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(Number(e.target.value))}
          className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
        >
          {cats.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New Subcategory Name"
          className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
        />
        <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">
          Add Subcategory
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {subs.map((s) => (
          <div key={s.id} className="glass-panel p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{s.name}</p>
              <p className="text-xs text-slate-500">{s.category_name}</p>
            </div>
            <button type="button" onClick={() => delSub(s.id)} className="p-1.5 text-rose-400">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 4. PRODUCT MANAGEMENT
// ============================================================================
export function AdminProductsPanel({ onChanged }: { onChanged: () => void }) {
  const { notify, settings } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [subs, setSubs] = useState<Subcategory[]>([]);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [postimageInput, setPostimageInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'loaded' | 'error'>('idle');
  const currency = settings.website.currencySymbol || '৳';

  const load = async () => {
    const [pRes, cRes, sRes] = await Promise.all([
      fetch('/api/admin/products', { credentials: 'include' }),
      fetch('/api/admin/categories', { credentials: 'include' }),
      fetch('/api/admin/subcategories', { credentials: 'include' }),
    ]);
    setProducts((await pRes.json()).products || []);
    setCats((await cRes.json()).categories || []);
    setSubs((await sRes.json()).subcategories || []);
  };

  useEffect(() => {
    load();
  }, []);

  const openEditor = (prod: Partial<Product>) => {
    setEditing(prod);
    setPostimageInput('');
    setLinkError(null);
    setPreviewStatus('idle');
  };

  const handleAddPostimageLink = () => {
    if (!editing) return;
    const check = validatePostimagesDirectLink(postimageInput);
    if (!check.valid) {
      setLinkError(check.error);
      notify(check.error, 'error');
      return;
    }
    const existingImages = editing.images || [];
    if (existingImages.some((im) => im.image_url === check.url)) {
      setLinkError('This Postimages direct link is already added.');
      return;
    }
    setEditing({
      ...editing,
      images: [
        ...existingImages,
        {
          image_url: check.url,
          alt_text: editing.name || 'Product image',
          is_primary: existingImages.length === 0 ? 1 : 0,
          sort_order: existingImages.length + 1,
        },
      ],
    });
    setPostimageInput('');
    setLinkError(null);
  };

  const setPrimaryImage = (targetIdx: number) => {
    if (!editing) return;
    setEditing({
      ...editing,
      images: (editing.images || []).map((im, idx) => ({
        ...im,
        is_primary: idx === targetIdx ? 1 : 0,
      })),
    });
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name || !editing?.category_id) return;

    let payloadToSave = editing;
    if (postimageInput.trim()) {
      const check = validatePostimagesDirectLink(postimageInput);
      if (!check.valid) {
        setLinkError(check.error);
        notify(check.error, 'error');
        return;
      }
      const existingImages = editing.images || [];
      if (!existingImages.some((im) => im.image_url === check.url)) {
        payloadToSave = {
          ...editing,
          images: [
            ...existingImages,
            {
              image_url: check.url,
              alt_text: editing.name || 'Product image',
              is_primary: existingImages.length === 0 ? 1 : 0,
              sort_order: existingImages.length + 1,
            },
          ],
        };
      }
    }

    const isNew = !payloadToSave.id;
    const res = await fetch(isNew ? '/api/admin/products' : `/api/admin/products/${payloadToSave.id}`, {
      method: isNew ? 'POST' : 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadToSave),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(data.error || 'Could not save product', 'error');
      return;
    }
    notify('Product saved', 'success');
    setEditing(null);
    setPostimageInput('');
    setLinkError(null);
    await load();
    onChanged();
  };

  const duplicateProduct = async (id: number) => {
    await fetch(`/api/admin/products/${id}/duplicate`, { method: 'POST', credentials: 'include' });
    notify('Product duplicated', 'success');
    await load();
    onChanged();
  };

  const deleteProduct = async (id: number) => {
    await fetch(`/api/admin/products/${id}`, { method: 'DELETE', credentials: 'include' });
    notify('Product removed', 'info');
    await load();
    onChanged();
  };

  const primaryPreviewImage =
    postimageInput.trim() ||
    editing?.images?.find((im) => im.is_primary)?.image_url ||
    editing?.images?.[0]?.image_url ||
    '';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Products ({products.length})</h2>
        <button
          type="button"
          onClick={() =>
            openEditor({
              category_id: cats[0]?.id || 1,
              name: '',
              short_desc: '',
              description: '',
              product_type: 'physical',
              regular_price: 0,
              discount_price: null,
              stock_qty: 50,
              stock_status: 'in_stock',
              is_featured: 1,
              is_new_arrival: 1,
              is_best_seller: 0,
              is_enabled: 1,
              images: [],
              variations: [],
              specs: [],
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white"
        >
          <Plus className="w-4 h-4" />
          <span>Add Product</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={saveProduct} className="glass-panel p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Product Name"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <select
              value={editing.category_id || ''}
              onChange={(e) => setEditing({ ...editing, category_id: Number(e.target.value) })}
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              {cats.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={editing.subcategory_id || ''}
              onChange={(e) => setEditing({ ...editing, subcategory_id: e.target.value ? Number(e.target.value) : null })}
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              <option value="">No Subcategory</option>
              {subs
                .filter((s) => s.category_id === editing.category_id)
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <select
              value={editing.product_type || 'physical'}
              onChange={(e) => setEditing({ ...editing, product_type: e.target.value as 'physical' | 'digital' })}
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              <option value="physical">Physical</option>
              <option value="digital">Digital</option>
            </select>
            <input
              type="number"
              required
              value={editing.regular_price ?? 0}
              onChange={(e) => setEditing({ ...editing, regular_price: Number(e.target.value) })}
              placeholder="Regular Price"
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="number"
              value={editing.discount_price ?? ''}
              onChange={(e) => setEditing({ ...editing, discount_price: e.target.value ? Number(e.target.value) : null })}
              placeholder="Discount Price"
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="number"
              value={editing.stock_qty ?? 50}
              onChange={(e) => setEditing({ ...editing, stock_qty: Number(e.target.value) })}
              placeholder="Stock Qty"
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <select
              value={editing.stock_status || 'in_stock'}
              onChange={(e) => setEditing({ ...editing, stock_status: e.target.value as Product['stock_status'] })}
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              <option value="in_stock">In Stock</option>
              <option value="instant">Instant Digital</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
            </select>
          </div>

          <input
            type="text"
            value={editing.short_desc || ''}
            onChange={(e) => setEditing({ ...editing, short_desc: e.target.value })}
            placeholder="Short summary"
            className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />
          <textarea
            rows={3}
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            placeholder="Full product description"
            className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />

          {/* Postimages Direct Link Gallery + Live Website Preview (Direct Upload Disabled) */}
          <div className="glass-subtle rounded-2xl p-4 space-y-4 border border-cyan-400/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Product Images — Postimages Direct Link Only</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Direct file upload is disabled. Host your image on Postimages and paste the Direct Link (<code className="font-mono">https://i.postimg.cc/...</code>).
                </p>
              </div>
              <a
                href="https://postimages.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-400/25 hover:bg-cyan-500/25 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Host on Postimages</span>
              </a>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={postimageInput}
                onChange={(e) => {
                  setPostimageInput(e.target.value);
                  setLinkError(null);
                  setPreviewStatus('idle');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPostimageLink();
                  }
                }}
                placeholder="https://i.postimg.cc/xxxxxxxx/product-image.jpg"
                className="flex-1 px-3.5 py-2 rounded-xl text-xs bg-white/80 dark:bg-slate-900/70 border border-white/15 font-mono"
              />
              <button
                type="button"
                onClick={handleAddPostimageLink}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Direct Link</span>
              </button>
            </div>

            {linkError && (
              <p role="alert" className="text-xs font-medium text-rose-400">
                {linkError}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* Added Gallery Links */}
              <div className="md:col-span-7 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Gallery Links ({(editing.images || []).length})
                </p>
                {(editing.images || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 p-4 text-center text-xs text-slate-400">
                    No Postimages links added yet. Paste a direct link above to preview and add.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(editing.images || []).map((im, idx) => (
                      <div key={`${im.image_url}-${idx}`} className="glass-panel p-2 rounded-xl flex items-center justify-between gap-2.5 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={im.image_url}
                            alt={im.alt_text || editing.name || ''}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 object-cover rounded-lg shrink-0 bg-slate-900"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {im.is_primary === 1 ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                                  Primary
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setPrimaryImage(idx)}
                                  className="text-[10px] text-slate-400 hover:text-cyan-300 inline-flex items-center gap-0.5"
                                >
                                  <Star className="w-3 h-3" />
                                  <span>Set Primary</span>
                                </button>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-slate-400 truncate max-w-[240px]">
                              {im.image_url}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              images: (editing.images || [])
                                .filter((_, i) => i !== idx)
                                .map((item, newIdx) => ({
                                  ...item,
                                  is_primary:
                                    editing.images?.some((orig, oIdx) => oIdx !== idx && orig.is_primary === 1)
                                      ? item.is_primary
                                      : newIdx === 0
                                        ? 1
                                        : 0,
                                })),
                            })
                          }
                          className="text-rose-400 hover:bg-rose-500/10 px-2 py-1 rounded-lg shrink-0"
                          title="Remove image"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Storefront Card Preview */}
              <div className="md:col-span-5 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Website Preview
                  </p>
                  {primaryPreviewImage && previewStatus === 'loaded' && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Preview Ready</span>
                    </span>
                  )}
                  {primaryPreviewImage && previewStatus === 'error' && (
                    <span className="text-[10px] text-rose-400 font-medium">
                      Image failed to load
                    </span>
                  )}
                </div>
                <div className="glass-panel overflow-hidden rounded-2xl border border-white/15">
                  <div className="aspect-[4/3] bg-slate-900/70 relative flex items-center justify-center overflow-hidden">
                    {primaryPreviewImage ? (
                      <img
                        key={primaryPreviewImage}
                        src={primaryPreviewImage}
                        alt={editing.name || 'Preview'}
                        referrerPolicy="no-referrer"
                        onLoad={() => setPreviewStatus('loaded')}
                        onError={() => setPreviewStatus('error')}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-slate-400 p-4 text-center">
                        <ImageIcon className="w-7 h-7 opacity-50" />
                        <span className="text-[11px]">Paste a Postimages Direct Link to preview</span>
                      </div>
                    )}
                    {editing.discount_price &&
                      editing.regular_price &&
                      editing.discount_price < editing.regular_price && (
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-slate-950/80 text-cyan-300 border border-white/15">
                          -{Math.round(((editing.regular_price - editing.discount_price) / editing.regular_price) * 100)}%
                        </span>
                      )}
                  </div>
                  <div className="p-3 space-y-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {editing.name || 'Product Title Preview'}
                    </p>
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {currency}
                        {Number(
                          editing.discount_price && editing.discount_price > 0
                            ? editing.discount_price
                            : editing.regular_price || 0,
                        ).toLocaleString()}
                      </span>
                      {editing.discount_price &&
                        editing.regular_price &&
                        editing.discount_price < editing.regular_price && (
                          <span className="font-mono text-[11px] line-through text-slate-400">
                            {currency}{Number(editing.regular_price).toLocaleString()}
                          </span>
                        )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={editing.is_enabled === 1} onChange={(e) => setEditing({ ...editing, is_enabled: e.target.checked ? 1 : 0 })} />
              <span>Enabled</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={editing.is_featured === 1} onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked ? 1 : 0 })} />
              <span>Featured</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={editing.is_new_arrival === 1} onChange={(e) => setEditing({ ...editing, is_new_arrival: e.target.checked ? 1 : 0 })} />
              <span>New Arrival</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={editing.is_best_seller === 1} onChange={(e) => setEditing({ ...editing, is_best_seller: e.target.checked ? 1 : 0 })} />
              <span>Best Seller</span>
            </label>
          </div>

          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl text-xs glass-subtle">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">
              Save Product
            </button>
          </div>
        </form>
      )}

      <div className="glass-panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500 border-b border-white/10">
              <th className="p-3">Product</th>
              <th className="p-3">Category</th>
              <th className="p-3 text-right">Price</th>
              <th className="p-3 text-right">Stock</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const thumb = p.images?.find((im) => im.is_primary)?.image_url || p.images?.[0]?.image_url;
              return (
              <tr key={p.id} className="border-b border-white/5 hover:bg-white/5">
                <td className="p-3 font-medium">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                      <ProductMedia src={thumb} alt={p.name} className="w-full h-full object-cover" />
                    </div>
                    <span className="truncate max-w-[240px]">
                      {p.name} {!p.is_enabled && <span className="text-amber-400">(Hidden)</span>}
                    </span>
                  </div>
                </td>
                <td className="p-3 text-slate-400">{p.category_name}</td>
                <td className="p-3 text-right font-mono tabular-nums">
                  {currency}{(p.discount_price || p.regular_price).toLocaleString()}
                </td>
                <td className="p-3 text-right font-mono tabular-nums">{p.stock_qty}</td>
                <td className="p-3 text-right space-x-2 whitespace-nowrap">
                  <button type="button" onClick={() => openEditor(p)} className="px-2.5 py-1 rounded-lg glass-subtle">
                    Edit
                  </button>
                  <button type="button" onClick={() => duplicateProduct(p.id)} title="Duplicate" className="p-1.5 rounded-lg glass-subtle">
                    <Copy className="w-3.5 h-3.5 inline" />
                  </button>
                  <button type="button" onClick={() => deleteProduct(p.id)} title="Delete" className="p-1.5 rounded-lg text-rose-400">
                    <Trash2 className="w-3.5 h-3.5 inline" />
                  </button>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 9. ORDER MANAGEMENT
// ============================================================================
export function AdminOrdersPanel() {
  const { notify, settings } = useStore();
  const [statusFilter, setStatusFilter] = useState('all');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [selected, setSelected] = useState<OrderRecord | null>(null);
  const [trackingNote, setTrackingNote] = useState('');
  const currency = settings.website.currencySymbol || '৳';

  const load = async (status = statusFilter) => {
    const res = await fetch(`/api/admin/orders?status=${encodeURIComponent(status)}`, { credentials: 'include' });
    const data = await res.json();
    setOrders(data.orders || []);
  };

  useEffect(() => {
    load(statusFilter);
  }, [statusFilter]);

  const updateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    await fetch(`/api/admin/orders/${selected.id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_status: selected.order_status,
        payment_status: selected.payment_status,
        admin_notes: selected.admin_notes,
        tracking_note: trackingNote,
      }),
    });
    setTrackingNote('');
    notify(`Updated ${selected.order_code}`, 'success');
    setSelected(null);
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {['all', 'pending', 'processing', 'completed', 'cancelled'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize ${
              statusFilter === st ? 'bg-blue-600 text-white' : 'glass-subtle'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {selected && (
        <form onSubmit={updateOrder} className="glass-panel p-5 space-y-4">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-mono text-base font-bold">{selected.order_code}</h3>
              <p className="text-xs text-slate-400">
                {selected.customer_name} · {selected.customer_phone} · {selected.shipping_address || 'Digital Delivery'}
              </p>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="text-xs glass-subtle px-3 py-1 rounded-lg">
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="glass-subtle p-3 rounded-xl space-y-1">
              <p className="font-semibold text-cyan-300">Order Items</p>
              {(selected.items || []).map((it) => (
                <p key={it.id}>
                  {it.product_name} × {it.quantity} — {currency}{it.line_total}
                </p>
              ))}
              {selected.payment_reference && <p className="font-mono text-amber-300">Ref: {selected.payment_reference}</p>}
            </div>

            <div className="glass-subtle p-3 rounded-xl space-y-1">
              <p className="font-semibold text-cyan-300">Form Submission Data</p>
              <pre className="text-[11px] whitespace-pre-wrap font-mono opacity-80">
                {JSON.stringify(selected.form_submission || {}, null, 2)}
              </pre>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={selected.order_status}
              onChange={(e) => setSelected({ ...selected, order_status: e.target.value as OrderRecord['order_status'] })}
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={selected.payment_status}
              onChange={(e) => setSelected({ ...selected, payment_status: e.target.value as OrderRecord['payment_status'] })}
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              <option value="pending">Payment Pending</option>
              <option value="awaiting_verification">Awaiting Verification</option>
              <option value="paid">Paid / Verified</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          <input
            type="text"
            value={trackingNote}
            onChange={(e) => setTrackingNote(e.target.value)}
            placeholder="Public tracking timeline update note (optional)"
            className="w-full px-3.5 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />
          <textarea
            rows={2}
            value={selected.admin_notes || ''}
            onChange={(e) => setSelected({ ...selected, admin_notes: e.target.value })}
            placeholder="Internal admin notes"
            className="w-full px-3.5 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />

          <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">
            Save Order Update
          </button>
        </form>
      )}

      <div className="glass-panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500 border-b border-white/10">
              <th className="p-3">Order ID</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Method</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Order</th>
              <th className="p-3 text-right">Total</th>
              <th className="p-3 text-right">Manage</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-white/5 hover:bg-white/5">
                <td className="p-3 font-mono font-semibold">{o.order_code}</td>
                <td className="p-3">{o.customer_name}</td>
                <td className="p-3">{o.payment_method_name}</td>
                <td className="p-3 capitalize">{o.payment_status.replace('_', ' ')}</td>
                <td className="p-3 capitalize">{o.order_status}</td>
                <td className="p-3 text-right font-mono tabular-nums">{currency}{o.total_amount.toLocaleString()}</td>
                <td className="p-3 text-right">
                  <button type="button" onClick={() => setSelected(o)} className="px-3 py-1 rounded-lg glass-subtle">
                    Inspect
                  </button>
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">No orders in this status.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 10. CUSTOMER MANAGEMENT
// ============================================================================
export function AdminCustomersPanel() {
  const { settings } = useStore();
  const [customers, setCustomers] = useState<CustomerUser[]>([]);
  const currency = settings.website.currencySymbol || '৳';

  useEffect(() => {
    fetch('/api/admin/customers', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => setCustomers(d.customers || []));
  }, []);

  return (
    <div className="glass-panel overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-slate-500 border-b border-white/10">
            <th className="p-3">Customer</th>
            <th className="p-3">Email</th>
            <th className="p-3">Phone</th>
            <th className="p-3 text-right">Orders</th>
            <th className="p-3 text-right">Total Spent</th>
            <th className="p-3 text-right">Points</th>
          </tr>
        </thead>
        <tbody>
          {customers.map((c) => (
            <tr key={c.id} className="border-b border-white/5">
              <td className="p-3 font-medium">{c.name}</td>
              <td className="p-3">{c.email}</td>
              <td className="p-3 font-mono">{c.phone || '—'}</td>
              <td className="p-3 text-right font-mono tabular-nums">{c.order_count || 0}</td>
              <td className="p-3 text-right font-mono tabular-nums">{currency}{Number(c.total_spent || 0).toLocaleString()}</td>
              <td className="p-3 text-right font-mono tabular-nums">{c.loyalty_points}</td>
            </tr>
          ))}
          {customers.length === 0 && (
            <tr>
              <td colSpan={6} className="p-8 text-center text-slate-500">No registered customers yet.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ============================================================================
// 11. PAYMENT MANAGEMENT
// ============================================================================
export function AdminPaymentsPanel({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [methods, setMethods] = useState<PaymentMethod[]>([]);

  const load = async () => {
    const res = await fetch('/api/admin/payment-methods', { credentials: 'include' });
    setMethods((await res.json()).paymentMethods || []);
  };

  useEffect(() => {
    load();
  }, []);

  const saveMethod = async (pm: PaymentMethod) => {
    await fetch(`/api/admin/payment-methods/${pm.id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pm),
    });
    notify(`Updated ${pm.name}`, 'success');
    onChanged();
  };

  return (
    <div className="space-y-4">
      {methods.map((pm, idx) => (
        <div key={pm.id} className="glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold">{pm.name}</h3>
            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pm.is_enabled === 1}
                onChange={(e) => {
                  const next = [...methods];
                  next[idx] = { ...pm, is_enabled: e.target.checked ? 1 : 0 };
                  setMethods(next);
                }}
              />
              <span>Enabled</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={pm.account_number}
              onChange={(e) => {
                const next = [...methods];
                next[idx] = { ...pm, account_number: e.target.value };
                setMethods(next);
              }}
              placeholder="Account / Merchant Number"
              className="px-3.5 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="text"
              value={pm.account_type}
              onChange={(e) => {
                const next = [...methods];
                next[idx] = { ...pm, account_type: e.target.value };
                setMethods(next);
              }}
              placeholder="Account Type (Personal / Merchant)"
              className="px-3.5 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
          </div>
          <textarea
            rows={2}
            value={pm.instructions}
            onChange={(e) => {
              const next = [...methods];
              next[idx] = { ...pm, instructions: e.target.value };
              setMethods(next);
            }}
            className="w-full px-3.5 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />
          <button
            type="button"
            onClick={() => saveMethod(pm)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save {pm.name}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// 12. VISUAL CUSTOM FORM BUILDER
// ============================================================================
export function AdminFormBuilderPanel({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [forms, setForms] = useState<CustomForm[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [editing, setEditing] = useState<CustomForm | null>(null);

  const load = async () => {
    const [fRes, cRes] = await Promise.all([
      fetch('/api/admin/forms', { credentials: 'include' }),
      fetch('/api/admin/categories', { credentials: 'include' }),
    ]);
    setForms((await fRes.json()).forms || []);
    setCats((await cRes.json()).categories || []);
  };

  useEffect(() => {
    load();
  }, []);

  const saveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const isNew = !editing.id;
    await fetch(isNew ? '/api/admin/forms' : `/api/admin/forms/${editing.id}`, {
      method: isNew ? 'POST' : 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing),
    });
    notify('Custom form saved', 'success');
    setEditing(null);
    await load();
    onChanged();
  };

  const addField = () => {
    if (!editing) return;
    const nextField: FormField = {
      field_key: `field_${editing.fields.length + 1}`,
      label: 'New Field',
      field_type: 'text',
      placeholder: '',
      options: [],
      validation: {},
      is_required: 0,
      sort_order: editing.fields.length + 1,
    };
    setEditing({ ...editing, fields: [...editing.fields, nextField] });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Custom Order Forms ({forms.length})</h2>
        <button
          type="button"
          onClick={() =>
            setEditing({
              id: 0,
              name: 'New Order Form',
              description: '',
              category_id: null,
              submit_label: 'Submit Order',
              is_enabled: 1,
              fields: [],
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white"
        >
          <Plus className="w-4 h-4" />
          <span>Create Form</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={saveForm} className="glass-panel p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Form Name"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <select
              value={editing.category_id || ''}
              onChange={(e) => setEditing({ ...editing, category_id: e.target.value ? Number(e.target.value) : null })}
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            >
              <option value="">Assign to Category</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              type="text"
              value={editing.submit_label}
              onChange={(e) => setEditing({ ...editing, submit_label: e.target.value })}
              placeholder="Submit Button Label"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Fields ({editing.fields.length})</span>
              <button type="button" onClick={addField} className="px-3 py-1.5 rounded-lg text-xs glass-subtle">
                + Add Field
              </button>
            </div>
            {editing.fields.map((fld, idx) => (
              <div key={idx} className="glass-subtle p-3 rounded-xl grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
                <input
                  type="text"
                  value={fld.label}
                  onChange={(e) => {
                    const next = [...editing.fields];
                    next[idx] = { ...fld, label: e.target.value };
                    setEditing({ ...editing, fields: next });
                  }}
                  placeholder="Label"
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
                />
                <select
                  value={fld.field_type}
                  onChange={(e) => {
                    const next = [...editing.fields];
                    next[idx] = { ...fld, field_type: e.target.value as FormField['field_type'] };
                    setEditing({ ...editing, fields: next });
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
                >
                  {['text', 'tel', 'email', 'number', 'url', 'select', 'radio', 'checkbox', 'textarea'].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={fld.placeholder}
                  onChange={(e) => {
                    const next = [...editing.fields];
                    next[idx] = { ...fld, placeholder: e.target.value };
                    setEditing({ ...editing, fields: next });
                  }}
                  placeholder="Placeholder"
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
                />
                <input
                  type="text"
                  value={(fld.options || []).join(', ')}
                  onChange={(e) => {
                    const next = [...editing.fields];
                    next[idx] = { ...fld, options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) };
                    setEditing({ ...editing, fields: next });
                  }}
                  placeholder="Options (comma-separated)"
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={fld.is_required === 1}
                      onChange={(e) => {
                        const next = [...editing.fields];
                        next[idx] = { ...fld, is_required: e.target.checked ? 1 : 0 };
                        setEditing({ ...editing, fields: next });
                      }}
                    />
                    <span>Req</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        fields: editing.fields.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-rose-400 text-xs"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl text-xs glass-subtle">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">
              Save Form
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {forms.map((f) => (
          <div key={f.id} className="glass-panel p-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-sm">{f.name}</p>
              <p className="text-xs text-slate-500">{f.fields.length} fields</p>
            </div>
            <button type="button" onClick={() => setEditing(f)} className="px-3 py-1.5 rounded-lg text-xs glass-subtle">
              Edit Fields
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
