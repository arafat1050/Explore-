import { useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductMedia } from './ProductMedia';

export function SearchModal() {
  const { searchOpen, setSearchOpen, products, categories, navigate, settings } = useStore();
  const [query, setQuery] = useState('');
  const currency = settings.website.currencySymbol || '৳';

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.short_desc.toLowerCase().includes(q) ||
          (p.category_name || '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [query, products]);

  const catMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [query, categories]);

  if (!searchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-3 bg-slate-950/70 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-2xl p-4 sm:p-6 shadow-2xl">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-200/60 dark:border-white/10">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                setSearchOpen(false);
                navigate(`/search?q=${encodeURIComponent(query.trim())}`);
              }
            }}
            placeholder="Search products, digital keys, diamonds, recharge..."
            className="flex-1 bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Suggestions */}
        {catMatches.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Categories</p>
            <div className="flex flex-wrap gap-2">
              {catMatches.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    navigate(`/category/${cat.slug}`);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium glass-subtle hover:bg-blue-500/15 transition-colors"
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Product Results */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {query.trim() ? 'Matching Products' : 'Popular Suggestions'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                navigate(`/search${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-cyan-300"
            >
              <span>Full Catalog</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {matches.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No products matched "{query}". Try another term or browse categories above.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
              {matches.map((p) => {
                const price = p.discount_price && p.discount_price > 0 ? p.discount_price : p.regular_price;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      navigate(`/product/${p.slug}`);
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-xl glass-subtle text-left hover:bg-blue-500/10 transition-colors"
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                      <ProductMedia
                        src={p.images?.[0]?.image_url}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{p.name}</p>
                      <p className="text-xs font-mono tabular-nums text-cyan-500 dark:text-cyan-300">
                        {currency}{price.toLocaleString()}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
