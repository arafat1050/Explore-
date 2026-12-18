import { ShoppingBag, Zap } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types/store';
import { ProductMedia } from './ProductMedia';

export function ProductCard({
  product,
  compact = false,
}: {
  product: Product;
  compact?: boolean;
}) {
  const { settings, navigate, addToCart, openOrderModal } = useStore();
  const currency = settings.website.currencySymbol || '৳';
  const hasDiscount =
    product.discount_price !== null &&
    product.discount_price > 0 &&
    product.discount_price < product.regular_price;
  const activePrice = hasDiscount ? product.discount_price! : product.regular_price;
  const discountPct = hasDiscount
    ? Math.round(((product.regular_price - product.discount_price!) / product.regular_price) * 100)
    : 0;

  const primaryImage =
    product.images?.find((i) => i.is_primary)?.image_url || product.images?.[0]?.image_url;

  return (
    <article className="glass-panel exp-card-hover overflow-hidden flex flex-col h-full group">
      {/* Image area (65%+ card focus) */}
      <div
        onClick={() => navigate(`/product/${product.slug}`)}
        className={`relative overflow-hidden cursor-pointer bg-slate-900/50 ${
          compact ? 'aspect-[4/3]' : 'aspect-[4/3]'
        }`}
      >
        <ProductMedia
          src={primaryImage}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {discountPct > 0 && (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums bg-slate-950/75 text-cyan-300 backdrop-blur-md border border-white/15">
            -{discountPct}%
          </span>
        )}
      </div>

      {/* Content */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{product.category_name || 'Catalog'}</span>
            {product.stock_status === 'out_of_stock' ? (
              <span className="text-rose-500 dark:text-rose-400 font-medium shrink-0">Out of stock</span>
            ) : product.product_type === 'digital' ? (
              <span className="text-cyan-600 dark:text-cyan-300 font-medium shrink-0">Instant Digital</span>
            ) : null}
          </div>

          <h3
            onClick={() => navigate(`/product/${product.slug}`)}
            className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-white line-clamp-1 cursor-pointer hover:text-blue-600 dark:hover:text-cyan-300 transition-colors"
          >
            {product.name}
          </h3>

          {!compact && (
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
              {product.short_desc}
            </p>
          )}
        </div>

        <div className="pt-2 border-t border-slate-200/60 dark:border-white/10">
          <div className="flex items-baseline gap-2 mb-3">
            <span className="font-mono text-base sm:text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {currency}{activePrice.toLocaleString()}
            </span>
            {hasDiscount && (
              <span className="font-mono text-xs tabular-nums line-through text-slate-400 dark:text-slate-500">
                {currency}{product.regular_price.toLocaleString()}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={product.stock_status === 'out_of_stock'}
              onClick={() => addToCart(product, 1)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300/70 dark:border-white/15 text-slate-800 dark:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
            <button
              type="button"
              disabled={product.stock_status === 'out_of_stock'}
              onClick={() => openOrderModal(product.category_slug, product)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 whitespace-nowrap"
              style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Order Now</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
