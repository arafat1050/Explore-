import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Minus, Plus, ShoppingBag, Zap } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductMedia } from '../components/ProductMedia';
import { ProductCard } from '../components/ProductCard';

export function ProductDetailPage({ slug }: { slug: string }) {
  const { products, settings, addToCart, openOrderModal, navigate } = useStore();
  const product = products.find((p) => p.slug === slug || String(p.id) === slug);

  const [selectedImgIdx, setSelectedImgIdx] = useState(0);
  const [selectedVar, setSelectedVar] = useState('');
  const [quantity, setQuantity] = useState(1);

  const related = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => p.category_id === product.category_id && p.id !== product.id)
      .slice(0, 4);
  }, [product, products]);

  if (!product) {
    return (
      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-16 text-center">
        <div className="glass-panel p-10 max-w-md mx-auto space-y-4">
          <h1 className="font-display text-2xl font-bold">Product Not Found</h1>
          <button
            type="button"
            onClick={() => navigate('/search')}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white"
          >
            Browse Catalog
          </button>
        </div>
      </main>
    );
  }

  const currency = settings.website.currencySymbol || '৳';
  const hasDiscount =
    product.discount_price !== null &&
    product.discount_price > 0 &&
    product.discount_price < product.regular_price;
  const activePrice = hasDiscount ? product.discount_price! : product.regular_price;
  const images = product.images?.length ? product.images : [{ image_url: '', alt_text: product.name, is_primary: 1, sort_order: 1 }];
  const activeVar = selectedVar || product.variations?.[0]?.options?.[0] || '';

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-12">
      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
        <button
          type="button"
          onClick={() => navigate(product.category_slug ? `/category/${product.category_slug}` : '/')}
          className="inline-flex items-center gap-1.5 font-semibold hover:text-blue-600 dark:hover:text-cyan-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{product.category_name || 'Catalog'}</span>
        </button>
        <span>/</span>
        <span className="truncate opacity-80">{product.name}</span>
      </div>

      {/* Contiguous Product Gallery + Purchase Module */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-3">
          <div className="glass-panel overflow-hidden aspect-[4/3]">
            <ProductMedia
              src={images[selectedImgIdx]?.image_url}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
          {images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {images.map((im, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImgIdx(idx)}
                  className={`w-20 h-16 rounded-xl overflow-hidden border-2 transition-all shrink-0 ${
                    selectedImgIdx === idx ? 'border-cyan-400' : 'border-transparent opacity-70'
                  }`}
                >
                  <ProductMedia src={im.image_url} alt={im.alt_text || product.name} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 glass-panel p-6 sm:p-8 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{product.category_name}</span>
              {product.subcategory_name && (
                <>
                  <span>·</span>
                  <span>{product.subcategory_name}</span>
                </>
              )}
              <span>·</span>
              <span className="text-cyan-500 dark:text-cyan-300 font-medium">
                {product.product_type === 'digital' ? 'Instant Digital' : `Stock: ${product.stock_qty}`}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
              {product.name}
            </h1>

            <div className="mt-4 flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {currency}{activePrice.toLocaleString()}
              </span>
              {hasDiscount && (
                <span className="font-mono text-base tabular-nums line-through text-slate-400">
                  {currency}{product.regular_price.toLocaleString()}
                </span>
              )}
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {product.description || product.short_desc}
          </p>

          {/* Variations */}
          {product.variations && product.variations.length > 0 && (
            <div className="space-y-3">
              {product.variations.map((v) => (
                <div key={v.name}>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    {v.name}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {v.options.map((opt) => {
                      const active = activeVar === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setSelectedVar(opt)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                            active
                              ? 'border-cyan-400 bg-blue-600/20 text-blue-700 dark:text-cyan-200'
                              : 'border-slate-300/70 dark:border-white/15'
                          }`}
                        >
                          {active && <Check className="w-3.5 h-3.5" />}
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <div className="flex items-center gap-2 glass-subtle rounded-xl px-3 py-2">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-mono text-sm tabular-nums w-7 text-center">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                className="p-1 rounded-lg hover:bg-white/10"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => addToCart(product, quantity, activeVar)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold glass-subtle hover:bg-blue-500/15 transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Add to Bag</span>
            </button>

            <button
              type="button"
              onClick={() => openOrderModal(product.category_slug, product)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white whitespace-nowrap shadow-lg"
              style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
            >
              <Zap className="w-4 h-4" />
              <span>Express Order</span>
            </button>
          </div>

          {/* Specifications */}
          {product.specs && product.specs.length > 0 && (
            <div className="pt-4 border-t border-slate-200/60 dark:border-white/10">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Specifications
              </h2>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                {product.specs.map((sp, i) => (
                  <div key={i} className="glass-subtle rounded-xl p-3">
                    <dt className="text-slate-500 dark:text-slate-400">{sp.label}</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">{sp.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            More in {product.category_name}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
