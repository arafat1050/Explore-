import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { HeroSlider } from '../components/HeroSlider';
import { CategoryIcon } from '../components/IconResolver';
import { CategorySlider } from '../components/CategorySlider';
import { ProductCard } from '../components/ProductCard';
import { ProductMedia } from '../components/ProductMedia';

export function HomePage() {
  const {
    categories,
    categorySliders,
    homepageSections,
    products,
    banners,
    navigate,
    settings,
  } = useStore();

  const sortedSections = useMemo(
    () =>
      [...homepageSections]
        .filter((s) => s.is_enabled === 1)
        .sort((a, b) => a.sort_order - b.sort_order),
    [homepageSections],
  );

  const renderProductStrip = (
    title: string,
    subtitle: string,
    list: typeof products,
    viewLink?: string,
  ) => {
    if (list.length === 0) return null;
    return (
      <section className="py-6 sm:py-8">
        <div className="max-w-7xl mx-auto px-3 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {subtitle}
                </p>
              )}
            </div>
            {viewLink && (
              <button
                type="button"
                onClick={() => navigate(viewLink)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold glass-subtle text-slate-800 dark:text-white hover:bg-blue-500/10"
              >
                <span>Explore All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {list.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      </section>
    );
  };

  return (
    <main className="pb-10">
      {/* Render Dynamic Sections in Admin-Controlled Order */}
      {sortedSections.map((sec) => {
        if (sec.section_type === 'hero_slider') {
          return (
            <div key={sec.id}>
              <HeroSlider />
              {/* Dynamic Category Quick Access Grid */}
              <section id="categories" className="max-w-7xl mx-auto px-3 sm:px-6 pt-6">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => navigate(`/category/${cat.slug}`)}
                      className="glass-panel exp-card-hover p-3.5 sm:p-4 text-left flex flex-col justify-between gap-3 group"
                    >
                      <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-600 dark:text-cyan-300 flex items-center justify-center">
                        <CategoryIcon iconName={cat.icon_name} iconUrl={cat.icon_url} className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-display text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-cyan-300 transition-colors line-clamp-1">
                          {cat.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          Explore & order
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          );
        }

        if (sec.section_type === 'category_sliders') {
          return (
            <div key={sec.id} className="mt-4">
              {categorySliders
                .filter((cs) => cs.is_enabled === 1)
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((sliderCfg) => {
                  const cat = categories.find((c) => c.id === sliderCfg.category_id);
                  if (!cat) return null;
                  return <CategorySlider key={sliderCfg.id} category={cat} config={sliderCfg} />;
                })}
            </div>
          );
        }

        const limit = Number((sec.config as { limit?: number })?.limit || 4);

        if (sec.section_type === 'featured_products') {
          const list = products.filter((p) => p.is_featured === 1).slice(0, limit);
          return (
            <div key={sec.id}>
              {renderProductStrip(sec.title, sec.subtitle, list, sec.banner_link || '/search?sort=featured')}
            </div>
          );
        }

        if (sec.section_type === 'new_arrivals') {
          const list = products.filter((p) => p.is_new_arrival === 1).slice(0, limit);
          return (
            <div key={sec.id}>
              {renderProductStrip(sec.title, sec.subtitle, list, '/search?sort=latest')}
            </div>
          );
        }

        if (sec.section_type === 'best_sellers') {
          const list = [...products].sort((a, b) => b.sales_count - a.sales_count).slice(0, limit);
          return (
            <div key={sec.id}>
              {renderProductStrip(sec.title, sec.subtitle, list, '/search?sort=best_selling')}
            </div>
          );
        }

        if (sec.section_type === 'special_offers') {
          const list = products
            .filter((p) => p.discount_price !== null && p.discount_price > 0 && p.discount_price < p.regular_price)
            .slice(0, limit);
          return (
            <div key={sec.id}>
              {renderProductStrip(sec.title, sec.subtitle, list, sec.banner_link || '/search')}
            </div>
          );
        }

        if (sec.section_type === 'digital_services') {
          const list = products.filter((p) => p.product_type === 'digital').slice(0, limit);
          return (
            <div key={sec.id}>
              {renderProductStrip(sec.title, sec.subtitle, list, '/category/digital-products')}
            </div>
          );
        }

        if (sec.section_type === 'promo_banner') {
          const activeBanner = banners.find((b) => b.is_enabled === 1);
          const img = sec.banner_image_url || activeBanner?.image_url;
          return (
            <section key={sec.id} className="max-w-7xl mx-auto px-3 sm:px-6 py-6">
              <div className="relative overflow-hidden glass-panel p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                {img && (
                  <div className="absolute inset-0 opacity-25 pointer-events-none">
                    <ProductMedia src={img} alt={sec.title} className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="relative z-10 max-w-2xl">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {sec.title}
                  </h2>
                  {sec.subtitle && (
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">
                      {sec.subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => navigate(sec.banner_link || '/track')}
                  className="relative z-10 inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white shrink-0"
                  style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
                >
                  <span>Explore Now</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>
          );
        }

        return null;
      })}
    </main>
  );
}
