import { useState } from 'react';
import { ChevronDown, Menu, Moon, Search, ShoppingBag, Sun, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CategoryIcon } from './IconResolver';

export function Navbar() {
  const {
    settings,
    categories,
    navigate,
    route,
    themeMode,
    toggleThemeMode,
    cartCount,
    setCartOpen,
    setSearchOpen,
    customer,
  } = useStore();

  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = settings.navigation
    .filter((n) => n.isEnabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3">
      <div className="max-w-7xl mx-auto glass-panel px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg"
        >
          {settings.website.logoUrl && (
            <img
              src={settings.website.logoUrl}
              alt={settings.website.siteName}
              referrerPolicy="no-referrer"
              className="h-7 w-7 object-contain rounded"
            />
          )}
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {settings.website.siteName || 'EXPLORE'}
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-700 dark:text-slate-200">
          {navItems.map((item) => {
            if (item.label.toLowerCase() === 'categories') {
              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => setCatDropdownOpen(true)}
                  onMouseLeave={() => setCatDropdownOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => setCatDropdownOpen((v) => !v)}
                    className="flex items-center gap-1 py-2 hover:text-blue-600 dark:hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{item.label}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                  </button>
                  {catDropdownOpen && (
                    <div className="absolute left-0 top-full pt-2 w-72 z-50">
                      <div className="glass-panel p-2 shadow-2xl">
                        {categories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setCatDropdownOpen(false);
                              navigate(`/category/${cat.slug}`);
                            }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm text-slate-800 dark:text-slate-100 hover:bg-blue-500/10 dark:hover:bg-white/10 transition-colors"
                          >
                            <span className="p-1.5 rounded-lg bg-blue-500/15 text-blue-600 dark:text-cyan-300 shrink-0">
                              <CategoryIcon iconName={cat.icon_name} iconUrl={cat.icon_url} className="w-4 h-4" />
                            </span>
                            <span className="truncate font-medium">{cat.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            const active = route === item.target;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.target)}
                className={`py-2 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'border-blue-600 dark:border-cyan-400 text-blue-600 dark:text-cyan-300'
                    : 'border-transparent hover:text-blue-600 dark:hover:text-cyan-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary action controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search marketplace"
            className="p-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleThemeMode}
            aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
          >
            {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => navigate('/account')}
            aria-label="Customer account"
            className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            <User className="w-4 h-4" />
            <span className="max-w-[100px] truncate">{customer ? customer.name.split(' ')[0] : 'Account'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold text-white transition-all whitespace-nowrap shrink-0 shadow-sm hover:opacity-95"
            style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Cart</span>
            <span className="tabular-nums text-xs px-1.5 py-0.5 rounded-md bg-white/20">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="lg:hidden p-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden max-w-7xl mx-auto mt-2 glass-panel p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate(item.target === '#categories' ? '/search' : item.target);
                }}
                className="px-3 py-2.5 rounded-xl text-left text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-900/5 dark:bg-white/5 hover:bg-blue-500/15"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigate('/account');
              }}
              className="px-3 py-2.5 rounded-xl text-left text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-900/5 dark:bg-white/5"
            >
              {customer ? customer.name : 'Customer Account'}
            </button>
          </div>
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/10">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Categories</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate(`/category/${cat.slug}`);
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-sm text-slate-800 dark:text-slate-200 hover:bg-blue-500/10"
                >
                  <CategoryIcon iconName={cat.icon_name} iconUrl={cat.icon_url} className="w-4 h-4 text-cyan-400" />
                  <span className="truncate">{cat.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
