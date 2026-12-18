import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { OrderModal } from './components/OrderModal';
import { SearchModal } from './components/SearchModal';
import { HomePage } from './pages/HomePage';
import { CategoryPage } from './pages/CategoryPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { SearchPage } from './pages/SearchPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { AccountPage } from './pages/AccountPage';
import { AdminAuthPage } from './pages/AdminAuthPage';
import { AdminDashboard } from './pages/AdminDashboard';

function StoreShell() {
  const { loading, error, route, settings, themeMode, toasts, refreshStore } = useStore();
  const pathname = route.split('?')[0];

  const isAdminRoute = pathname === '/admin' || pathname === '/admin-access';

  const bgGradient =
    themeMode === 'dark'
      ? `radial-gradient(circle at 12% 10%, ${settings.theme.primaryColor}28, transparent 42%), radial-gradient(circle at 88% 18%, ${settings.theme.accentColor}20, transparent 40%), radial-gradient(circle at 50% 88%, ${settings.theme.secondaryColor}22, transparent 45%)`
      : `radial-gradient(circle at 12% 10%, ${settings.theme.primaryColor}1a, transparent 42%), radial-gradient(circle at 88% 18%, ${settings.theme.accentColor}1a, transparent 40%)`;

  const renderRoute = () => {
    if (pathname === '/admin') return <AdminDashboard />;
    if (pathname === '/admin-access') return <AdminAuthPage />;
    if (pathname === '/search') return <SearchPage />;
    if (pathname === '/track') return <TrackOrderPage />;
    if (pathname === '/account') return <AccountPage />;
    if (pathname.startsWith('/category/')) {
      const slug = decodeURIComponent(pathname.replace('/category/', '').replace(/\/+$/, ''));
      return <CategoryPage slug={slug} />;
    }
    if (pathname.startsWith('/product/')) {
      const slug = decodeURIComponent(pathname.replace('/product/', '').replace(/\/+$/, ''));
      return <ProductDetailPage slug={slug} />;
    }
    return <HomePage />;
  };

  return (
    <div
      className="min-h-screen relative flex flex-col transition-colors duration-300"
      style={{
        backgroundImage: settings.theme.backgroundImageUrl
          ? `url(${settings.theme.backgroundImageUrl})`
          : bgGradient,
        backgroundSize: 'cover',
        backgroundAttachment: 'fixed',
      }}
    >
      {!isAdminRoute && <Navbar />}

      {loading ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-8 space-y-6">
          <div className="glass-panel h-[420px] animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="glass-panel h-24 animate-pulse" />
            ))}
          </div>
        </main>
      ) : error ? (
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="glass-panel p-8 max-w-md text-center space-y-4">
            <h1 className="font-display text-xl font-bold">Connection Interrupted</h1>
            <p className="text-sm text-slate-500 dark:text-slate-300">{error}</p>
            <button
              type="button"
              onClick={refreshStore}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 text-white"
            >
              Retry
            </button>
          </div>
        </main>
      ) : (
        <div className="flex-1">{renderRoute()}</div>
      )}

      {!isAdminRoute && <Footer />}
      <CartDrawer />
      <OrderModal />
      <SearchModal />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-[60] space-y-2 max-w-xs w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`glass-panel px-4 py-3 text-xs font-medium shadow-xl pointer-events-auto border ${
                t.tone === 'error'
                  ? 'border-rose-400/40 text-rose-300'
                  : t.tone === 'success'
                    ? 'border-emerald-400/40 text-emerald-300'
                    : 'border-cyan-400/30 text-slate-100'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <StoreShell />
    </StoreProvider>
  );
}
