import { useMemo, useState } from 'react';
import { ArrowLeft, Search, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CategoryIcon } from '../components/IconResolver';
import { ProductMedia } from '../components/ProductMedia';
import { ProductCard } from '../components/ProductCard';
import { DynamicOrderForm } from '../components/DynamicOrderForm';

export function CategoryPage({ slug }: { slug: string }) {
  const { categories, subcategories, products, forms, navigate } = useStore();
  const category = categories.find((c) => c.slug === slug);

  const [selectedSubId, setSelectedSubId] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'latest' | 'price_asc' | 'price_desc'>('featured');
  const [maxPrice, setMaxPrice] = useState<number | ''>('');

  const catSubs = useMemo(
    () => (category ? subcategories.filter((s) => s.category_id === category.id) : []),
    [category, subcategories],
  );

  const catForm = useMemo(() => {
    if (!category) return undefined;
    return (
      forms.find((f) => f.id === category.form_id) ||
      forms.find((f) => f.category_id === category.id)
    );
  }, [category, forms]);

  const filteredProducts = useMemo(() => {
    if (!category) return [];
    let list = products.filter((p) => p.category_id === category.id && p.is_enabled === 1);
    if (selectedSubId !== 'all') {
      list = list.filter((p) => p.subcategory_id === selectedSubId);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) => p.name.toLowerCase().includes(q) || p.short_desc.toLowerCase().includes(q),
      );
    }
    if (maxPrice !== '' && Number(maxPrice) > 0) {
      list = list.filter((p) => (p.discount_price || p.regular_price) <= Number(maxPrice));
    }

    const sorted = [...list];
    if (sortBy === 'featured') sorted.sort((a, b) => b.is_featured - a.is_featured);
    else if (sortBy === 'latest') sorted.sort((a, b) => b.id - a.id);
    else if (sortBy === 'price_asc')
      sorted.sort((a, b) => (a.discount_price || a.regular_price) - (b.discount_price || b.regular_price));
    else if (sortBy === 'price_desc')
      sorted.sort((a, b) => (b.discount_price || b.regular_price) - (a.discount_price || a.regular_price));
    return sorted;
  }, [category, products, selectedSubId, search, maxPrice, sortBy]);

  if (!category) {
    return (
      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-16 text-center">
        <div className="glass-panel p-10 max-w-md mx-auto space-y-4">
          <h1 className="font-display text-2xl font-bold">Category Not Found</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            This category may have been renamed or disabled.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white"
          >
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  const pageSettings = category.page_settings || {};
  const cols = pageSettings.cardColumns === 4 ? 'lg:grid-cols-4' : pageSettings.cardColumns === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3';

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-8">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-cyan-300"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Marketplace</span>
      </button>

      {/* Category Banner */}
      {pageSettings.showBanner !== false && (
        <section className="relative overflow-hidden glass-panel min-h-[220px] sm:min-h-[270px] flex items-end">
          {category.banner_url && (
            <div className="absolute inset-0">
              <ProductMedia
                src={category.banner_url}
                alt={category.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/20" />
            </div>
          )}
          <div className="relative z-10 p-6 sm:p-10 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-cyan-300 shrink-0">
                <CategoryIcon iconName={category.icon_name} iconUrl={category.icon_url} className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-white">
                  {category.name}
                </h1>
                <p className="mt-1.5 text-sm text-slate-200 max-w-2xl">{category.description}</p>
              </div>
            </div>
            <div className="text-xs font-mono tabular-nums text-cyan-300 shrink-0">
              {filteredProducts.length} items available
            </div>
          </div>
        </section>
      )}

      {/* Search, Subcategory Tabs & Sorting Bar */}
      <section className="glass-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedSubId('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              selectedSubId === 'all'
                ? 'bg-blue-600 text-white'
                : 'glass-subtle text-slate-700 dark:text-slate-300'
            }`}
          >
            All Items
          </button>
          {catSubs.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedSubId(sub.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                selectedSubId === sub.id
                  ? 'bg-blue-600 text-white'
                  : 'glass-subtle text-slate-700 dark:text-slate-300'
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${category.name}...`}
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="number"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value ? Number(e.target.value) : '')}
              placeholder="Max price"
              className="w-24 px-2.5 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
          >
            <option value="featured">Featured First</option>
            <option value="latest">Latest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </section>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="glass-panel p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No items match your current filter criteria in {category.name}.
        </div>
      ) : (
        <section className={`grid grid-cols-1 sm:grid-cols-2 ${cols} gap-5`}>
          {filteredProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </section>
      )}

      {/* Embedded Independent Category Order Form */}
      {pageSettings.showOrderForm !== false && catForm && (
        <section className="glass-panel p-6 sm:p-8">
          <div className="max-w-3xl mx-auto">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {catForm.name}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {catForm.description}
              </p>
            </div>
            <DynamicOrderForm form={catForm} categorySlug={category.slug} />
          </div>
        </section>
      )}
    </main>
  );
}
