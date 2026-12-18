import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, ShieldAlert } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { mirrorOrderToFirestore } from '../lib/firebase';
import type { CustomForm, OrderRecord, Product } from '../types/store';

export function DynamicOrderForm({
  form,
  categorySlug,
  preselectedProduct,
  onSuccess,
}: {
  form: CustomForm;
  categorySlug?: string;
  preselectedProduct?: Product | null;
  onSuccess?: (order: OrderRecord) => void;
}) {
  const { paymentMethods, customer, firebaseUid, settings, notify, navigate } = useStore();
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [paymentReference, setPaymentReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<OrderRecord | null>(null);

  // Initialize sensible defaults from customer profile & preselected product
  useEffect(() => {
    const initial: Record<string, string | boolean> = {};
    for (const fld of form.fields) {
      if (fld.field_key === 'customer_name' && customer?.name) {
        initial[fld.field_key] = customer.name;
      } else if ((fld.field_key === 'mobile_number' || fld.field_key === 'contact_number') && customer?.phone) {
        initial[fld.field_key] = customer.phone;
      } else if (fld.field_key === 'delivery_address' && customer?.address) {
        initial[fld.field_key] = customer.address;
      } else if (fld.field_key === 'delivery_info' && customer?.email) {
        initial[fld.field_key] = customer.email;
      } else if (
        (fld.field_key === 'product_name' || fld.field_key === 'product_selection') &&
        preselectedProduct
      ) {
        initial[fld.field_key] = preselectedProduct.name;
      } else if (fld.field_key === 'quantity') {
        initial[fld.field_key] = '1';
      } else if (fld.field_type === 'radio' && fld.options.length > 0) {
        initial[fld.field_key] = fld.options[0];
      } else if (fld.field_type === 'checkbox') {
        initial[fld.field_key] = false;
      } else {
        initial[fld.field_key] = '';
      }
    }
    setValues(initial);
    setError(null);
    setSubmittedOrder(null);
  }, [form, preselectedProduct, customer]);

  const selectedPaymentName = String(values['payment_method'] || '');
  const selectedPayment = useMemo(
    () =>
      paymentMethods.find((p) => p.name.toLowerCase() === selectedPaymentName.toLowerCase()) ||
      paymentMethods[0],
    [paymentMethods, selectedPaymentName],
  );

  const handleFieldChange = (key: string, val: string | boolean) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    for (const fld of form.fields) {
      if (fld.is_required) {
        const val = values[fld.field_key];
        if (val === undefined || val === '' || val === false) {
          setError(`Please fill in "${fld.label}".`);
          return;
        }
      }
    }

    const customerName =
      String(values['customer_name'] || values['player_id'] || customer?.name || 'Guest Customer').trim();
    const customerPhone =
      String(values['mobile_number'] || values['contact_number'] || customer?.phone || '').trim();
    const shippingAddress = String(values['delivery_address'] || '').trim();

    if (!customerPhone) {
      setError('Please provide a contact or mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/store/orders', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'custom_form',
          categorySlug,
          productId: preselectedProduct?.id || null,
          itemTitle: preselectedProduct?.name || form.name,
          customerName,
          customerEmail: customer?.email || String(values['delivery_info'] || ''),
          customerPhone,
          shippingAddress,
          paymentMethodId: selectedPayment?.id,
          paymentMethodName: selectedPayment?.name || selectedPaymentName,
          paymentReference,
          customerNote: String(values['customer_note'] || values['additional_instructions'] || ''),
          formSubmission: values,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit your order.');

      if (firebaseUid) {
        await mirrorOrderToFirestore(firebaseUid, {
          orderCode: data.order.order_code,
          customerName: data.order.customer_name || customerName,
          orderType: 'custom_form',
          totalAmount: data.order.total_amount ?? 0,
          paymentMethodName: data.order.payment_method_name || selectedPayment?.name || 'Manual',
          paymentStatus: data.order.payment_status || 'pending',
          orderStatus: data.order.order_status || 'pending',
        });
      }

      setSubmittedOrder(data.order);
      notify(`Order ${data.order.order_code} submitted`, 'success');
      if (onSuccess) onSuccess(data.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedOrder) {
    return (
      <div className="glass-subtle rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Order Received — {submittedOrder.order_code}
            </h4>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              {submittedOrder.payment_status === 'awaiting_verification'
                ? 'Your payment reference has been logged and is awaiting manual verification.'
                : submittedOrder.payment_method_name === 'Cash on Delivery'
                  ? 'Your order is confirmed for Cash on Delivery.'
                  : 'Your order is saved and awaiting payment verification.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm bg-slate-900/5 dark:bg-white/5 rounded-xl p-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Payable</p>
            <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
              {settings.website.currencySymbol}{submittedOrder.total_amount.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Payment Method</p>
            <p className="font-medium text-slate-900 dark:text-white">{submittedOrder.payment_method_name}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate(`/track?code=${encodeURIComponent(submittedOrder.order_code)}`)}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-white"
            style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
          >
            Track Order Status
          </button>
          <button
            type="button"
            onClick={() => setSubmittedOrder(null)}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold glass-subtle text-slate-800 dark:text-slate-100"
          >
            Place Another Order
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {categorySlug === 'free-fire-diamond-top-up' && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-cyan-500/10 border border-cyan-400/20 text-xs text-cyan-800 dark:text-cyan-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>We only need your numeric Player UID. Never enter passwords or OTP codes.</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {form.fields.map((fld) => {
          const isWide = fld.field_type === 'textarea' || fld.field_type === 'radio';
          return (
            <div key={fld.field_key} className={isWide ? 'sm:col-span-2' : ''}>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                {fld.label}
                {fld.is_required ? <span className="text-rose-400 ml-1">*</span> : null}
              </label>

              {fld.field_type === 'textarea' ? (
                <textarea
                  rows={3}
                  value={String(values[fld.field_key] ?? '')}
                  onChange={(e) => handleFieldChange(fld.field_key, e.target.value)}
                  placeholder={fld.placeholder}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              ) : fld.field_type === 'select' ? (
                <select
                  value={String(values[fld.field_key] ?? '')}
                  onChange={(e) => handleFieldChange(fld.field_key, e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  <option value="">Select {fld.label}</option>
                  {fld.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  {preselectedProduct &&
                    (fld.field_key === 'product_name' || fld.field_key === 'product_selection') &&
                    !fld.options.includes(preselectedProduct.name) && (
                      <option value={preselectedProduct.name}>{preselectedProduct.name}</option>
                    )}
                </select>
              ) : fld.field_type === 'radio' ? (
                <div className="flex flex-wrap gap-2">
                  {fld.options.map((opt) => {
                    const checked = values[fld.field_key] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleFieldChange(fld.field_key, opt)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                          checked
                            ? 'border-cyan-400 bg-blue-600/20 text-blue-700 dark:text-cyan-200'
                            : 'border-slate-300/70 dark:border-white/15 bg-white/50 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              ) : fld.field_type === 'checkbox' ? (
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(values[fld.field_key])}
                    onChange={(e) => handleFieldChange(fld.field_key, e.target.checked)}
                    className="rounded border-slate-400 text-blue-600 focus:ring-cyan-400"
                  />
                  <span>{fld.placeholder || fld.label}</span>
                </label>
              ) : (
                <input
                  type={fld.field_type || 'text'}
                  value={String(values[fld.field_key] ?? '')}
                  onChange={(e) => handleFieldChange(fld.field_key, e.target.value)}
                  placeholder={fld.placeholder}
                  min={fld.field_type === 'number' ? 1 : undefined}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Configurable Payment Method Instructions & Reference */}
      {selectedPayment && (
        <div className="glass-subtle rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              {selectedPayment.name} Instructions
            </span>
            {selectedPayment.account_number && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(selectedPayment.account_number);
                  notify('Payment account number copied', 'info');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-blue-600 dark:text-cyan-300"
              >
                <span>{selectedPayment.account_number}</span>
                <Copy className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {selectedPayment.instructions}
          </p>
          {!selectedPayment.is_cod && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Transaction ID / Payment Reference (if already sent)
              </label>
              <input
                type="text"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="e.g. TRX9A4K82P (optional now, verify via desk)"
                className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15 text-slate-900 dark:text-white"
              />
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-500 dark:text-rose-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3 px-5 rounded-xl text-sm font-semibold text-white shadow-lg transition-opacity hover:opacity-95 disabled:opacity-50"
        style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
      >
        {submitting ? 'Submitting Order...' : form.submit_label || 'Submit Order'}
      </button>
    </form>
  );
}
