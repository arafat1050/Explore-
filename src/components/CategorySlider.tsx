import { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Category, CategorySliderConfig } from '../types/store';
import { CategoryIcon } from './IconResolver';
import { ProductCard } from './ProductCard';

export function CategorySlider({
  category,
  config,
}: {
  category: Category;
  config: CategorySliderConfig;
}) {
  const { products, navigate, openOrderModal } = useStore();
  const trackRef = useRef<HTMLDivElement | null>(null);

  const items = useMemo(() => {
    const filtered = products.filter((p) => p.category_id === category.id && p.is_enabled === 1);
    const list = [...filtered];
    if (config.ordering_mode === 'featured') {
      list.sort((a, b) => b.is_featured - a.is_featured || a.sort_order - b.sort_order);
    } else if (config.ordering_mode === 'best_selling') {
      list.sort((a, b) => b.sales_count - a.sales_count);
    } else if (config.ordering_mode === 'latest') {
      list.sort((a, b) => b.id - a.id);
    } else if (config.ordering_mode === 'random') {
      list.sort(() => 0.5 - Math.random());
    } else {
      list.sort((a, b) => a.sort_order - b.sort_order);
    }
    return list.slice(0, config.products_per_slider || 8);
  }, [products, category.id, config.ordering_mode, config.products_per_slider]);

  useEffect(() => {
    if (!config.autoplay || items.length <= 1) return;
    const interval = window.setInterval(() => {
      const el = trackRef.current;
      if (!el) return;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 20;
      el.scrollTo({
        left: atEnd ? 0 : el.scrollLeft + 310,
        behavior: 'smooth',
      });
    }, Math.max(2200, config.speed_ms || 4500));
    return () => window.clearInterval(interval);
  }, [config.autoplay, config.speed_ms, items.length]);

  if (!config.is_enabled || items.length === 0) return null;

  const scrollBy = (offset: number) => {
    trackRef.current?.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <section
      className="py-6 sm:py-8"
      style={{
        backgroundColor: config.section_bg && config.section_bg !== 'transparent' ? config.section_bg : undefined,
      }}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6">
        {/* Category Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl glass-subtle flex items-center justify-center text-blue-600 dark:text-cyan-300 shrink-0">
              <CategoryIcon iconName={category.icon_name} iconUrl={category.icon_url} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                {config.title || category.name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 truncate max-w-xl">
                {category.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(config.nav_style === 'arrows' || config.nav_style === 'both') && (
              <div className="hidden sm:flex items-center gap-1.5 mr-1">
                <button
                  type="button"
                  aria-label="Scroll left"
                  onClick={() => scrollBy(-320)}
                  className="p-2 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-blue-500/15 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Scroll right"
                  onClick={() => scrollBy(320)}
                  className="p-2 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-blue-500/15 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => openOrderModal(category.slug)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold glass-subtle text-blue-600 dark:text-cyan-300 hover:bg-blue-500/15 transition-colors whitespace-nowrap"
            >
              Direct Order Form
            </button>

            <button
              type="button"
              onClick={() => navigate(`/category/${category.slug}`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-white glass-subtle hover:bg-slate-900/10 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Horizontal Carousel */}
        <div
          ref={trackRef}
          className="flex gap-4 sm:gap-5 overflow-x-auto hide-scrollbar snap-x snap-mandatory pb-2"
        >
          {items.map((product) => (
            <div
              key={product.id}
              className="snap-start shrink-0 w-[265px] sm:w-[290px] lg:w-[300px]"
            >
              <ProductCard product={product} compact={config.card_design === 'compact'} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
