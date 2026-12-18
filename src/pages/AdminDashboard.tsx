import { useEffect, useState } from 'react';
import {
  BarChart3,
  CreditCard,
  ExternalLink,
  FileText,
  FolderTree,
  Globe,
  Image,
  LayoutGrid,
  LogOut,
  Menu,
  Navigation,
  Package,
  Palette,
  Search,
  Shield,
  ShoppingCart,
  Sliders,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { firebaseSignOut, syncAdminCatalogToFirestore } from '../lib/firebase';
import {
  AdminCategoriesPanel,
  AdminCustomersPanel,
  AdminFormBuilderPanel,
  AdminOrdersPanel,
  AdminOverviewPanel,
  AdminPaymentsPanel,
  AdminProductsPanel,
  AdminSubcategoriesPanel,
} from '../components/admin/AdminCatalogPanels';
import {
  AdminBannersPanel,
  AdminCategorySlidersPanel,
  AdminHomepageBuilderPanel,
  AdminMainSliderPanel,
  AdminSecurityPanel,
  AdminSettingsPanel,
} from '../components/admin/AdminVisualPanels';

const MODULES = [
  { id: 'overview', label: 'Overview & Analytics', icon: BarChart3 },
  { id: 'categories', label: 'Category Management', icon: FolderTree },
  { id: 'subcategories', label: 'Subcategory Management', icon: LayoutGrid },
  { id: 'products', label: 'Product Management', icon: Package },
  { id: 'homepage', label: 'Homepage Builder', icon: Sparkles },
  { id: 'main_slider', label: 'Main Slider', icon: Image },
  { id: 'cat_sliders', label: 'Category Sliders', icon: Sliders },
  { id: 'banners', label: 'Banner Management', icon: Image },
  { id: 'orders', label: 'Order Management', icon: ShoppingCart },
  { id: 'customers', label: 'Customer Management', icon: Users },
  { id: 'payments', label: 'Payment Management', icon: CreditCard },
  { id: 'forms', label: 'Custom Form Builder', icon: FileText },
  { id: 'theme', label: 'Theme Customization', icon: Palette },
  { id: 'glass', label: 'Glass Effect Studio', icon: Wand2 },
  { id: 'animations', label: 'Animation Settings', icon: Sparkles },
  { id: 'navigation', label: 'Navigation Menu', icon: Navigation },
  { id: 'footer', label: 'Footer Management', icon: LayoutGrid },
  { id: 'seo', label: 'SEO Settings', icon: Search },
  { id: 'website', label: 'Website & Backup', icon: Globe },
  { id: 'security', label: 'Admin Security', icon: Shield },
] as const;

type ModuleId = (typeof MODULES)[number]['id'];

export function AdminDashboard() {
  const { navigate, refreshStore, notify, firebaseUid } = useStore();
  const [checking, setChecking] = useState(true);
  const [admin, setAdmin] = useState<{ email: string; name: string } | null>(null);
  const [activeTab, setActiveTab] = useState<ModuleId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    fetch('/api/admin-auth/status', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => {
        if (!d.authenticated) {
          navigate('/admin-access');
          return;
        }
        setAdmin(d.admin);
        setChecking(false);
      })
      .catch(() => navigate('/admin-access'));
  }, [navigate]);

  const handleCatalogChanged = async () => {
    const fresh = await refreshStore();
    if (firebaseUid && fresh) {
      await syncAdminCatalogToFirestore({
        categories: fresh.categories.map((c) => ({
          slug: c.slug,
          name: c.name,
          description: c.description,
          isEnabled: Boolean(c.is_enabled),
          sortOrder: Number(c.sort_order) || 0,
        })),
        products: fresh.products.map((p) => ({
          slug: p.slug,
          categorySlug: p.category_slug || 'general-products',
          name: p.name,
          productType: p.product_type,
          regularPrice: Number(p.regular_price) || 0,
          discountPrice: p.discount_price,
          isEnabled: Boolean(p.is_enabled),
        })),
      });
    }
  };

  const handleLogout = async () => {
    await Promise.all([
      fetch('/api/admin-auth/logout', { method: 'POST', credentials: 'include' }),
      firebaseSignOut().catch(() => undefined),
    ]);
    notify('Administrator signed out', 'info');
    navigate('/');
  };

  if (checking || !admin) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
        Verifying administrator authorization...
      </div>
    );
  }

  const activeModule = MODULES.find((m) => m.id === activeTab)!;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row gap-4 p-3 sm:p-5 max-w-[1600px] mx-auto">
      {/* Sidebar */}
      <aside className="lg:w-64 shrink-0">
        <div className="glass-panel p-4 lg:sticky lg:top-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-white">EXPLORE</p>
              <p className="text-[11px] text-slate-400 truncate max-w-[170px]">{admin.email}</p>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="lg:hidden p-2 rounded-xl glass-subtle"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>

          <nav className={`${mobileNavOpen ? 'block' : 'hidden'} lg:block space-y-1 max-h-[72vh] overflow-y-auto pr-1`}>
            {MODULES.map((mod) => {
              const Icon = mod.icon;
              const active = activeTab === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(mod.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left transition-colors ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{mod.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 space-y-5">
        <header className="glass-panel px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">Admin Console / {activeModule.label}</p>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {activeModule.label}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold glass-subtle"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Storefront</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold glass-subtle text-rose-400"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <section>
          {activeTab === 'overview' && <AdminOverviewPanel />}
          {activeTab === 'categories' && <AdminCategoriesPanel onChanged={handleCatalogChanged} />}
          {activeTab === 'subcategories' && <AdminSubcategoriesPanel onChanged={refreshStore} />}
          {activeTab === 'products' && <AdminProductsPanel onChanged={handleCatalogChanged} />}
          {activeTab === 'homepage' && <AdminHomepageBuilderPanel onChanged={refreshStore} />}
          {activeTab === 'main_slider' && <AdminMainSliderPanel onChanged={refreshStore} />}
          {activeTab === 'cat_sliders' && <AdminCategorySlidersPanel onChanged={refreshStore} />}
          {activeTab === 'banners' && <AdminBannersPanel onChanged={refreshStore} />}
          {activeTab === 'orders' && <AdminOrdersPanel />}
          {activeTab === 'customers' && <AdminCustomersPanel />}
          {activeTab === 'payments' && <AdminPaymentsPanel onChanged={refreshStore} />}
          {activeTab === 'forms' && <AdminFormBuilderPanel onChanged={refreshStore} />}
          {(activeTab === 'theme' ||
            activeTab === 'glass' ||
            activeTab === 'animations' ||
            activeTab === 'navigation' ||
            activeTab === 'footer' ||
            activeTab === 'seo' ||
            activeTab === 'website') && (
            <AdminSettingsPanel
              section={activeTab}
              onChanged={async () => {
                await refreshStore();
                if (firebaseUid) {
                  await syncAdminCatalogToFirestore({ settingKey: activeTab });
                }
              }}
            />
          )}
          {activeTab === 'security' && <AdminSecurityPanel />}
        </section>
      </div>
    </div>
  );
}
