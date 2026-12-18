import React, { useEffect, useState } from 'react';
import { Download, Plus, Save, Trash2, Upload } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Banner, CategorySliderConfig, HomepageSection, MainSlide, SiteSettingsBundle } from '../../types/store';
import { uploadMediaFile } from './AdminCatalogPanels';

// ============================================================================
// 5. HOMEPAGE BUILDER
// ============================================================================
export function AdminHomepageBuilderPanel({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<HomepageSection['section_type']>('new_arrivals');

  const load = async () => {
    const res = await fetch('/api/admin/homepage-sections', { credentials: 'include' });
    setSections((await res.json()).sections || []);
  };
  useEffect(() => { load(); }, []);

  const addSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await fetch('/api/admin/homepage-sections', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTitle.trim(),
        section_type: newType,
        sort_order: sections.length + 1,
        is_enabled: 1,
      }),
    });
    setNewTitle('');
    notify('Section added', 'success');
    await load();
    onChanged();
  };

  const updateSection = async (sec: HomepageSection) => {
    await fetch(`/api/admin/homepage-sections/${sec.id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sec),
    });
    notify('Homepage layout updated', 'success');
    onChanged();
  };

  const deleteSection = async (id: number) => {
    await fetch(`/api/admin/homepage-sections/${id}`, { method: 'DELETE', credentials: 'include' });
    await load();
    onChanged();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={addSection} className="glass-panel p-5 flex flex-wrap gap-3 items-center">
        <input
          type="text"
          required
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="New Section Title (e.g. New Arrivals)"
          className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
        />
        <select
          value={newType}
          onChange={(e) => setNewType(e.target.value as HomepageSection['section_type'])}
          className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
        >
          <option value="featured_products">Featured Products</option>
          <option value="new_arrivals">New Arrivals</option>
          <option value="best_sellers">Best Sellers</option>
          <option value="special_offers">Special Offers</option>
          <option value="digital_services">Popular Digital Services</option>
          <option value="promo_banner">Promotional Banner</option>
        </select>
        <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">
          Add Section
        </button>
      </form>

      <div className="space-y-3">
        {sections.map((sec, idx) => (
          <div key={sec.id} className="glass-panel p-4 flex flex-wrap items-center gap-3">
            <input
              type="number"
              value={sec.sort_order}
              onChange={(e) => {
                const next = [...sections];
                next[idx] = { ...sec, sort_order: Number(e.target.value) };
                setSections(next);
              }}
              className="w-16 px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="text"
              value={sec.title}
              onChange={(e) => {
                const next = [...sections];
                next[idx] = { ...sec, title: e.target.value };
                setSections(next);
              }}
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <span className="text-xs text-slate-400">{sec.section_type}</span>
            <label className="text-xs inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={sec.is_enabled === 1}
                onChange={(e) => {
                  const next = [...sections];
                  next[idx] = { ...sec, is_enabled: e.target.checked ? 1 : 0 };
                  setSections(next);
                }}
              />
              <span>Visible</span>
            </label>
            <button type="button" onClick={() => updateSection(sec)} className="px-3 py-1.5 rounded-lg text-xs bg-blue-600 text-white">
              Save
            </button>
            <button type="button" onClick={() => deleteSection(sec.id)} className="p-1.5 text-rose-400">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 6. MAIN SLIDER MANAGEMENT
// ============================================================================
export function AdminMainSliderPanel({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [slides, setSlides] = useState<MainSlide[]>([]);
  const [editing, setEditing] = useState<Partial<MainSlide> | null>(null);

  const load = async () => {
    const res = await fetch('/api/admin/main-sliders', { credentials: 'include' });
    setSlides((await res.json()).slides || []);
  };
  useEffect(() => { load(); }, []);

  const saveSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.desktop_image_url) return;
    const isNew = !editing.id;
    await fetch(isNew ? '/api/admin/main-sliders' : `/api/admin/main-sliders/${editing.id}`, {
      method: isNew ? 'POST' : 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing),
    });
    notify('Hero slide saved', 'success');
    setEditing(null);
    await load();
    onChanged();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Main Hero Slides ({slides.length})</h2>
        <button
          type="button"
          onClick={() =>
            setEditing({
              title: '',
              subtitle: '',
              cta_label: 'Shop Now',
              cta_link: '/search',
              desktop_image_url: '',
              mobile_image_url: '',
              sort_order: slides.length + 1,
              duration_ms: 5500,
              is_enabled: 1,
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white"
        >
          <Plus className="w-4 h-4" />
          <span>Add Slide</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={saveSlide} className="glass-panel p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              placeholder="Slide Headline"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="text"
              value={editing.subtitle || ''}
              onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
              placeholder="Subtitle"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="text"
              value={editing.cta_label || ''}
              onChange={(e) => setEditing({ ...editing, cta_label: e.target.value })}
              placeholder="Button Label"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="text"
              value={editing.cta_link || ''}
              onChange={(e) => setEditing({ ...editing, cta_link: e.target.value })}
              placeholder="Destination Link (e.g. /category/general-products)"
              className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={editing.desktop_image_url || ''}
                onChange={(e) => setEditing({ ...editing, desktop_image_url: e.target.value })}
                placeholder="Desktop Banner Image URL"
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
                    if (f) setEditing({ ...editing, desktop_image_url: await uploadMediaFile(f) });
                  }}
                />
              </label>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={editing.mobile_image_url || ''}
                onChange={(e) => setEditing({ ...editing, mobile_image_url: e.target.value })}
                placeholder="Mobile Banner Image URL (optional)"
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
                    if (f) setEditing({ ...editing, mobile_image_url: await uploadMediaFile(f) });
                  }}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input
              type="number"
              value={editing.duration_ms ?? 5500}
              onChange={(e) => setEditing({ ...editing, duration_ms: Number(e.target.value) })}
              placeholder="Duration (ms)"
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="number"
              value={editing.sort_order ?? 1}
              onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
              placeholder="Order"
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="date"
              value={editing.start_at ? editing.start_at.slice(0, 10) : ''}
              onChange={(e) => setEditing({ ...editing, start_at: e.target.value })}
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="date"
              value={editing.end_at ? editing.end_at.slice(0, 10) : ''}
              onChange={(e) => setEditing({ ...editing, end_at: e.target.value })}
              className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl text-xs glass-subtle">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">Save Slide</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {slides.map((sl) => (
          <div key={sl.id} className="glass-panel overflow-hidden flex flex-col">
            <img src={sl.desktop_image_url} alt={sl.title} className="h-36 w-full object-cover" />
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">{sl.title || 'Untitled Slide'}</p>
                <p className="text-xs text-slate-400 truncate">{sl.cta_link}</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setEditing(sl)} className="px-3 py-1 rounded-lg text-xs glass-subtle">Edit</button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/main-sliders/${sl.id}`, { method: 'DELETE', credentials: 'include' });
                    await load();
                    onChanged();
                  }}
                  className="p-1 text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 7. CATEGORY SLIDER MANAGEMENT
// ============================================================================
export function AdminCategorySlidersPanel({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [sliders, setSliders] = useState<CategorySliderConfig[]>([]);

  useEffect(() => {
    fetch('/api/admin/category-sliders', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => setSliders(d.sliders || []));
  }, []);

  const saveSlider = async (sl: CategorySliderConfig) => {
    await fetch(`/api/admin/category-sliders/${sl.id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sl),
    });
    notify(`Updated ${sl.category_name} slider`, 'success');
    onChanged();
  };

  return (
    <div className="space-y-4">
      {sliders.map((sl, idx) => (
        <div key={sl.id} className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold">{sl.category_name}</h3>
            <label className="text-xs inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={sl.is_enabled === 1}
                onChange={(e) => {
                  const next = [...sliders];
                  next[idx] = { ...sl, is_enabled: e.target.checked ? 1 : 0 };
                  setSliders(next);
                }}
              />
              <span>Enabled</span>
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Products Count</label>
              <input
                type="number"
                value={sl.products_per_slider}
                onChange={(e) => {
                  const next = [...sliders];
                  next[idx] = { ...sl, products_per_slider: Number(e.target.value) };
                  setSliders(next);
                }}
                className="w-full px-3 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Speed (ms)</label>
              <input
                type="number"
                value={sl.speed_ms}
                onChange={(e) => {
                  const next = [...sliders];
                  next[idx] = { ...sl, speed_ms: Number(e.target.value) };
                  setSliders(next);
                }}
                className="w-full px-3 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Ordering</label>
              <select
                value={sl.ordering_mode}
                onChange={(e) => {
                  const next = [...sliders];
                  next[idx] = { ...sl, ordering_mode: e.target.value as CategorySliderConfig['ordering_mode'] };
                  setSliders(next);
                }}
                className="w-full px-3 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-white/15"
              >
                <option value="featured">Featured First</option>
                <option value="latest">Latest First</option>
                <option value="best_selling">Best Selling</option>
                <option value="random">Random</option>
                <option value="manual">Manual Order</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Card Style</label>
              <select
                value={sl.card_design}
                onChange={(e) => {
                  const next = [...sliders];
                  next[idx] = { ...sl, card_design: e.target.value as CategorySliderConfig['card_design'] };
                  setSliders(next);
                }}
                className="w-full px-3 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-white/15"
              >
                <option value="standard">Standard</option>
                <option value="compact">Compact</option>
              </select>
            </div>
            <div className="flex items-end gap-2">
              <label className="inline-flex items-center gap-1.5 pb-1.5">
                <input
                  type="checkbox"
                  checked={sl.autoplay === 1}
                  onChange={(e) => {
                    const next = [...sliders];
                    next[idx] = { ...sl, autoplay: e.target.checked ? 1 : 0 };
                    setSliders(next);
                  }}
                />
                <span>Autoplay</span>
              </label>
            </div>
          </div>
          <button type="button" onClick={() => saveSlider(sl)} className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 text-white">
            Save Slider Settings
          </button>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// 8. BANNER MANAGEMENT
// ============================================================================
export function AdminBannersPanel({ onChanged }: { onChanged: () => void }) {
  const { notify } = useStore();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const load = async () => {
    const res = await fetch('/api/admin/banners', { credentials: 'include' });
    setBanners((await res.json()).banners || []);
  };
  useEffect(() => { load(); }, []);

  const addBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !imageUrl.trim()) return;
    await fetch('/api/admin/banners', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, subtitle, image_url: imageUrl, link_url: '/search', placement: 'homepage', is_enabled: 1 }),
    });
    setTitle(''); setSubtitle(''); setImageUrl('');
    notify('Banner added', 'success');
    await load();
    onChanged();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={addBanner} className="glass-panel p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Banner Title" className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15" />
          <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Subtitle" className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15" />
        </div>
        <div className="flex gap-2">
          <input type="text" required value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Image URL" className="flex-1 px-3.5 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-white/15" />
          <label className="px-3 py-2 rounded-xl text-xs glass-subtle cursor-pointer inline-flex items-center gap-1">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload</span>
            <input type="file" accept="image/*" className="hidden" onChange={async (ev) => { const f = ev.target.files?.[0]; if (f) setImageUrl(await uploadMediaFile(f)); }} />
          </label>
          <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">Add Banner</button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {banners.map((b) => (
          <div key={b.id} className="glass-panel overflow-hidden">
            <img src={b.image_url} alt={b.title} className="h-32 w-full object-cover" />
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">{b.title}</p>
                <p className="text-xs text-slate-400">{b.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/admin/banners/${b.id}`, { method: 'DELETE', credentials: 'include' });
                  await load();
                  onChanged();
                }}
                className="p-1.5 text-rose-400"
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
// 13-19. SETTINGS PANELS (Theme, Glass, Animations, Nav, Footer, SEO, Website)
// ============================================================================
export function AdminSettingsPanel({
  section,
  onChanged,
}: {
  section: 'theme' | 'glass' | 'animations' | 'navigation' | 'footer' | 'seo' | 'website';
  onChanged: () => void;
}) {
  const { settings, setSettingsPreview, notify } = useStore();
  const [draft, setDraft] = useState<SiteSettingsBundle>(settings);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const applyLive = (updated: SiteSettingsBundle) => {
    setDraft(updated);
    setSettingsPreview(updated);
  };

  const publishSection = async () => {
    const res = await fetch(`/api/admin/settings/${section}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft[section]),
    });
    if (!res.ok) {
      notify('Failed to publish settings', 'error');
      return;
    }
    notify('Published live to storefront', 'success');
    onChanged();
  };

  return (
    <div className="glass-panel p-6 space-y-5">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h2 className="font-display text-lg font-bold capitalize">{section} Settings</h2>
          <p className="text-xs text-slate-400">Changes preview live; click Publish to persist for all visitors.</p>
        </div>
        <button
          type="button"
          onClick={publishSection}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white"
        >
          <Save className="w-4 h-4" />
          <span>Save & Publish</span>
        </button>
      </div>

      {section === 'theme' && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              ['primaryColor', 'Primary Color'],
              ['secondaryColor', 'Secondary Color'],
              ['accentColor', 'Accent Highlight'],
              ['buttonBg', 'Button Background'],
              ['bgColorDark', 'Dark Canvas Bg'],
              ['bgColorLight', 'Light Canvas Bg'],
              ['textColorDark', 'Dark Mode Text'],
              ['textColorLight', 'Light Mode Text'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block mb-1.5 font-medium">{label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={(draft.theme as unknown as Record<string, string>)[key] || '#3b82f6'}
                    onChange={(e) =>
                      applyLive({
                        ...draft,
                        theme: { ...draft.theme, [key]: e.target.value },
                      })
                    }
                    className="h-9 w-12 rounded cursor-pointer bg-transparent"
                  />
                  <span className="font-mono text-[11px] opacity-80">
                    {(draft.theme as unknown as Record<string, string>)[key]}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/10">
            <div>
              <label className="block mb-1.5 font-medium">Heading / Display Font</label>
              <select
                value={draft.theme.fontDisplay || 'SolaimanLipi'}
                onChange={(e) =>
                  applyLive({
                    ...draft,
                    theme: { ...draft.theme, fontDisplay: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
              >
                <option value="SolaimanLipi">SolaimanLipi (বাংলা সোলাইমানলিপি)</option>
                <option value="Outfit">Outfit (Modern Sans)</option>
              </select>
            </div>
            <div>
              <label className="block mb-1.5 font-medium">Body Font</label>
              <select
                value={draft.theme.fontBody || 'SolaimanLipi'}
                onChange={(e) =>
                  applyLive({
                    ...draft,
                    theme: { ...draft.theme, fontBody: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
              >
                <option value="SolaimanLipi">SolaimanLipi (বাংলা সোলাইমানলিপি)</option>
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {section === 'glass' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
          <div>
            <label className="flex justify-between mb-1.5 font-medium">
              <span>Glass Transparency</span>
              <span className="font-mono">{draft.glass.transparency}</span>
            </label>
            <input
              type="range"
              min="0.2"
              max="0.9"
              step="0.02"
              value={draft.glass.transparency}
              onChange={(e) =>
                applyLive({ ...draft, glass: { ...draft.glass, transparency: Number(e.target.value) } })
              }
              className="w-full"
            />
          </div>
          <div>
            <label className="flex justify-between mb-1.5 font-medium">
              <span>Blur Intensity (px)</span>
              <span className="font-mono">{draft.glass.blurIntensity}px</span>
            </label>
            <input
              type="range"
              min="4"
              max="36"
              step="1"
              value={draft.glass.blurIntensity}
              onChange={(e) =>
                applyLive({ ...draft, glass: { ...draft.glass, blurIntensity: Number(e.target.value) } })
              }
              className="w-full"
            />
          </div>
          <div>
            <label className="flex justify-between mb-1.5 font-medium">
              <span>Border Opacity</span>
              <span className="font-mono">{draft.glass.borderOpacity}</span>
            </label>
            <input
              type="range"
              min="0.04"
              max="0.45"
              step="0.02"
              value={draft.glass.borderOpacity}
              onChange={(e) =>
                applyLive({ ...draft, glass: { ...draft.glass, borderOpacity: Number(e.target.value) } })
              }
              className="w-full"
            />
          </div>
          <div>
            <label className="flex justify-between mb-1.5 font-medium">
              <span>Border Radius (px)</span>
              <span className="font-mono">{draft.glass.borderRadius}px</span>
            </label>
            <input
              type="range"
              min="8"
              max="28"
              step="1"
              value={draft.glass.borderRadius}
              onChange={(e) =>
                applyLive({ ...draft, glass: { ...draft.glass, borderRadius: Number(e.target.value) } })
              }
              className="w-full"
            />
          </div>
        </div>
      )}

      {section === 'animations' && (
        <div className="space-y-4 text-xs">
          <label className="inline-flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={draft.animations.enabled}
              onChange={(e) =>
                applyLive({ ...draft, animations: { ...draft.animations, enabled: e.target.checked } })
              }
            />
            <span>Enable Glassmorphism Animations</span>
          </label>
          <div>
            <label className="flex justify-between mb-1.5 font-medium max-w-xs">
              <span>Animation Speed Multiplier</span>
              <span className="font-mono">{draft.animations.speedMultiplier}x</span>
            </label>
            <input
              type="range"
              min="0.4"
              max="2.0"
              step="0.1"
              value={draft.animations.speedMultiplier}
              onChange={(e) =>
                applyLive({
                  ...draft,
                  animations: { ...draft.animations, speedMultiplier: Number(e.target.value) },
                })
              }
              className="w-full max-w-xs"
            />
          </div>
        </div>
      )}

      {section === 'navigation' && (
        <div className="space-y-3 text-xs">
          {draft.navigation.map((item, idx) => (
            <div key={item.id} className="glass-subtle p-3 rounded-xl flex flex-wrap gap-2 items-center">
              <input
                type="text"
                value={item.label}
                onChange={(e) => {
                  const next = [...draft.navigation];
                  next[idx] = { ...item, label: e.target.value };
                  applyLive({ ...draft, navigation: next });
                }}
                className="px-3 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
              <input
                type="text"
                value={item.target}
                onChange={(e) => {
                  const next = [...draft.navigation];
                  next[idx] = { ...item, target: e.target.value };
                  applyLive({ ...draft, navigation: next });
                }}
                className="flex-1 px-3 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
              <label className="inline-flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={item.isEnabled}
                  onChange={(e) => {
                    const next = [...draft.navigation];
                    next[idx] = { ...item, isEnabled: e.target.checked };
                    applyLive({ ...draft, navigation: next });
                  }}
                />
                <span>Visible</span>
              </label>
            </div>
          ))}
        </div>
      )}

      {section === 'footer' && (
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Brand Description</label>
            <textarea
              rows={2}
              value={draft.footer.brandDescription}
              onChange={(e) =>
                applyLive({ ...draft, footer: { ...draft.footer, brandDescription: e.target.value } })
              }
              className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Copyright Text</label>
              <input
                type="text"
                value={draft.footer.copyrightText}
                onChange={(e) =>
                  applyLive({ ...draft, footer: { ...draft.footer, copyrightText: e.target.value } })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Founder / Credit Text</label>
              <input
                type="text"
                value={draft.footer.creditText}
                onChange={(e) =>
                  applyLive({ ...draft, footer: { ...draft.footer, creditText: e.target.value } })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
            </div>
          </div>
        </div>
      )}

      {section === 'seo' && (
        <div className="space-y-3 text-xs">
          <input
            type="text"
            value={draft.seo.metaTitle}
            onChange={(e) => applyLive({ ...draft, seo: { ...draft.seo, metaTitle: e.target.value } })}
            placeholder="Meta Title"
            className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />
          <textarea
            rows={2}
            value={draft.seo.metaDescription}
            onChange={(e) =>
              applyLive({ ...draft, seo: { ...draft.seo, metaDescription: e.target.value } })
            }
            placeholder="Meta Description"
            className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />
          <textarea
            rows={3}
            value={draft.seo.robotsTxt}
            onChange={(e) => applyLive({ ...draft, seo: { ...draft.seo, robotsTxt: e.target.value } })}
            placeholder="robots.txt content"
            className="w-full font-mono px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
          />
          <div className="flex gap-4 text-cyan-400">
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="underline">View Live sitemap.xml</a>
            <a href="/robots.txt" target="_blank" rel="noreferrer" className="underline">View Live robots.txt</a>
          </div>
        </div>
      )}

      {section === 'website' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={draft.website.siteName}
              onChange={(e) => applyLive({ ...draft, website: { ...draft.website, siteName: e.target.value } })}
              placeholder="Site Name"
              className="px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="text"
              value={draft.website.currencySymbol}
              onChange={(e) => applyLive({ ...draft, website: { ...draft.website, currencySymbol: e.target.value } })}
              placeholder="Currency Symbol (৳ / $)"
              className="px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
            <input
              type="number"
              value={draft.website.deliveryFee}
              onChange={(e) => applyLive({ ...draft, website: { ...draft.website, deliveryFee: Number(e.target.value) } })}
              placeholder="Delivery Charge"
              className="px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.website.logoUrl}
                onChange={(e) => applyLive({ ...draft, website: { ...draft.website, logoUrl: e.target.value } })}
                placeholder="Logo Image URL"
                className="flex-1 px-3 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
              />
              <label className="px-3 py-2 rounded-xl glass-subtle cursor-pointer inline-flex items-center gap-1">
                <Upload className="w-3.5 h-3.5" />
                <span>Logo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (ev) => {
                    const f = ev.target.files?.[0];
                    if (f) applyLive({ ...draft, website: { ...draft.website, logoUrl: await uploadMediaFile(f) } });
                  }}
                />
              </label>
            </div>
            <input
              type="text"
              value={draft.website.contactEmail}
              onChange={(e) => applyLive({ ...draft, website: { ...draft.website, contactEmail: e.target.value } })}
              placeholder="Contact Email"
              className="px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-white/15"
            />
          </div>

          <a
            href="/api/admin/backup"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl glass-subtle font-semibold text-cyan-300"
          >
            <Download className="w-4 h-4" />
            <span>Download Full Database JSON Backup</span>
          </a>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 20. ADMIN PROFILE & SECURITY
// ============================================================================
export function AdminSecurityPanel() {
  const { notify } = useStore();
  const [admins, setAdmins] = useState<Array<{ id: number; email: string; name: string; role: string; last_login_at?: string }>>([]);
  const [logs, setLogs] = useState<Array<{ id: number; admin_email: string; action: string; target_type: string; details: string; created_at: string }>>([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');

  const load = async () => {
    const res = await fetch('/api/admin/security', { credentials: 'include' });
    const data = await res.json();
    setAdmins(data.admins || []);
    setLogs(data.auditLogs || []);
  };

  useEffect(() => { load(); }, []);

  const addAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    await fetch('/api/admin/security/admins', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, role: 'manager', permissions: ['orders', 'products'] }),
    });
    setEmail(''); setName('');
    notify('Authorized admin added', 'success');
    await load();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={addAdmin} className="glass-panel p-5 flex flex-wrap gap-3 items-center">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Authorized Google Email"
          className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
        />
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Admin Name"
          className="px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-white/15"
        />
        <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white">
          Authorize Admin
        </button>
      </form>

      <div className="glass-panel p-5 space-y-3">
        <h3 className="font-display text-base font-bold">Authorized Administrators</h3>
        <div className="space-y-2">
          {admins.map((a) => (
            <div key={a.id} className="glass-subtle p-3 rounded-xl flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold">{a.name} ({a.email})</p>
                <p className="text-slate-400 capitalize">{a.role.replace('_', ' ')}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch(`/api/admin/security/admins/${a.id}`, { method: 'DELETE', credentials: 'include' });
                  if (!r.ok) {
                    const d = await r.json();
                    notify(d.error || 'Cannot remove', 'error');
                  } else {
                    await load();
                  }
                }}
                className="text-rose-400"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-panel p-5 space-y-3">
        <h3 className="font-display text-base font-bold">Recent Audit Activity</h3>
        <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
          {logs.map((l) => (
            <div key={l.id} className="glass-subtle p-2.5 rounded-lg flex justify-between gap-3">
              <span>
                <strong className="font-mono">{l.action}</strong> — {l.target_type} {l.details && `(${l.details})`}
              </span>
              <span className="text-slate-400 font-mono shrink-0">{l.created_at}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
