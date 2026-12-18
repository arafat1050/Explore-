import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';

export function SearchPage() {
  const { products, categories, route } = useStore();
  const params = new URLSearchParams(route.split('?')[1] || '');

  const [query, setQuery] = useState(params.get('q') || '');
  const [selectedCat, setSelectedCat] = useState(params.get('category') || 'all');
  const [sortBy, setSortBy] = useState(params.get('sort') || 'featured');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  const filtered = useMemo(() => {
    let list = [...products];
    if (selectedCat !== 'all') {
      list = list.filter((p) => p.category_slug === selectedCat);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.short_desc.toLowerCase().includes(q) ||
          (p.category_name || '').toLowerCase().includes(q),
      );
    }
    if (minPrice) {
      list = list.filter((p) => (p.discount_price || p.regular_price) >= Number(minPrice));
    }
    if (maxPrice) {
      list = list.filter((p) => (p.discount_price || p.regular_price) <= Number(maxPrice));
    }

    if (sortBy === 'featured') list.sort((a, b) => b.is_featured - a.is_featured);
    else if (sortBy === 'latest') list.sort((a, b) => b.id - a.id);
    else if (sortBy === 'best_selling') list.sort((a, b) => b.sales_count - a.sales_count);
    else if (sortBy === 'price_asc')
      list.sort((a, b) => (a.discount_price || a.regular_price) - (b.discount_price || b.regular_price));
    else if (sortBy === 'price_desc')
      list.sort((a, b) => (b.discount_price || b.regular_price) - (a.discount_price || a.regular_price));

    return list;
  }, [products, selectedCat, query, minPrice, maxPrice, sortBy]);

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-8 space-y-6">
      <div className="glass-panel p-6 sm:p-8 space-y-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Explore Marketplace Catalog
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Filter physical gear, digital licenses, social growth, mobile recharge, and gaming packages.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search items, services, packages..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
          </div>

          <select
            value={selectedCat}
            onChange={(e) => setSelectedCat(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="Min"
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
            <input
              type="number"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max"
              className="w-full px-3 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
          >
            <option value="featured">Featured First</option>
            <option value="latest">Newest First</option>
            <option value="best_selling">Best Selling</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel p-14 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            No Matching Products Found
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Try clearing your price range or choosing a different category.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCat('all');
              setMinPrice('');
              setMaxPrice('');
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </main>
  );
}
