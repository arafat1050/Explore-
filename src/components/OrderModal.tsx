import { X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DynamicOrderForm } from './DynamicOrderForm';

export function OrderModal() {
  const { orderModalState, closeOrderModal, categories, forms } = useStore();
  if (!orderModalState.open) return null;

  const category = categories.find((c) => c.slug === orderModalState.categorySlug) || categories[0];
  const form =
    forms.find((f) => f.id === orderModalState.product?.form_id) ||
    forms.find((f) => f.id === category?.form_id) ||
    forms.find((f) => f.category_id === category?.id) ||
    forms[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-200/60 dark:border-white/10">
          <div>
            <p className="text-xs font-medium text-blue-600 dark:text-cyan-300">
              {category?.name || 'Direct Order'}
            </p>
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {orderModalState.product?.name || form?.name || 'Express Order Form'}
            </h3>
            {form?.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{form.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={closeOrderModal}
            aria-label="Close order form"
            className="p-2 rounded-xl glass-subtle text-slate-600 dark:text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {form ? (
          <DynamicOrderForm
            form={form}
            categorySlug={category?.slug}
            preselectedProduct={orderModalState.product}
          />
        ) : (
          <p className="text-sm text-slate-500">No order form configured for this category yet.</p>
        )}
      </div>
    </div>
  );
}
