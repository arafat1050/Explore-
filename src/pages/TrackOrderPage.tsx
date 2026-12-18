import React, { useEffect, useState } from 'react';
import { Clock, PackageCheck, Search } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { OrderRecord } from '../types/store';

export function TrackOrderPage() {
  const { route, settings } = useStore();
  const params = new URLSearchParams(route.split('?')[1] || '');
  const initialCode = params.get('code') || '';

  const [orderCode, setOrderCode] = useState(initialCode);
  const [phoneVerify, setPhoneVerify] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ requiresVerification: boolean; order: Partial<OrderRecord> } | null>(null);

  const fetchOrder = async (codeToLookup: string, phoneToVerify = '') => {
    if (!codeToLookup.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const qs = phoneToVerify ? `?phone=${encodeURIComponent(phoneToVerify)}` : '';
      const res = await fetch(`/api/store/orders/track/${encodeURIComponent(codeToLookup.trim())}${qs}`, {
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order not found.');
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to look up order.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      fetchOrder(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchOrder(orderCode, phoneVerify);
  };

  const currency = settings.website.currencySymbol || '৳';

  return (
    <main className="max-w-3xl mx-auto px-3 sm:px-6 py-10 space-y-6">
      <div className="glass-panel p-6 sm:p-8 space-y-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Track Your Order
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Enter your unique Order ID (e.g. EXP-...) to check real-time fulfillment and payment verification status.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value)}
            placeholder="Order ID (e.g. EXP-...)"
            className="px-4 py-2.5 rounded-xl text-sm font-mono bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
          />
          <input
            type="tel"
            value={phoneVerify}
            onChange={(e) => setPhoneVerify(e.target.value)}
            placeholder="Last 6 digits of phone (optional)"
            className="px-4 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'Searching...' : 'Track Order'}</span>
          </button>
        </form>

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {error}
          </p>
        )}
      </div>

      {result && result.order && (
        <div className="glass-panel p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/60 dark:border-white/10">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Order Reference</p>
              <h2 className="font-mono text-xl font-bold text-slate-900 dark:text-white">
                {result.order.order_code}
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="px-3 py-1.5 rounded-lg glass-subtle font-semibold capitalize">
                Order: {result.order.order_status}
              </span>
              <span className="px-3 py-1.5 rounded-lg glass-subtle font-semibold capitalize">
                Payment: {String(result.order.payment_status || '').replace('_', ' ')}
              </span>
            </div>
          </div>

          {result.requiresVerification && (
            <p className="text-xs text-cyan-400">
              Enter the last 6 digits of your order phone number above to view full item and delivery details.
            </p>
          )}

          {!result.requiresVerification && result.order.items && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Items & Billing
              </h3>
              {result.order.items.map((it) => (
                <div key={it.id} className="flex justify-between text-sm glass-subtle p-3 rounded-xl">
                  <span>
                    {it.product_name} {it.variation ? `(${it.variation})` : ''} × {it.quantity}
                  </span>
                  <span className="font-mono tabular-nums font-semibold">
                    {currency}{it.line_total.toLocaleString()}
                  </span>
                </div>
              ))}
              <div className="flex justify-between text-base font-bold pt-2">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {currency}{Number(result.order.total_amount || 0).toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {/* Tracking Timeline */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Status Timeline
            </h3>
            <div className="space-y-3">
              {(result.order.tracking_history || []).map((ev, idx) => (
                <div key={idx} className="flex items-start gap-3 glass-subtle p-3.5 rounded-xl">
                  {ev.status === 'completed' ? (
                    <PackageCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{ev.note}</p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {new Date(ev.timestamp).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
