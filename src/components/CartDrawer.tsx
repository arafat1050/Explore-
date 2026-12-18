import React, { useMemo, useState } from 'react';
import { CheckCircle2, Copy, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { mirrorOrderToFirestore } from '../lib/firebase';
import type { OrderRecord } from '../types/store';
import { ProductMedia } from './ProductMedia';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    clearCart,
    cartSubtotal,
    settings,
    paymentMethods,
    customer,
    firebaseUid,
    notify,
    navigate,
  } = useStore();

  const [step, setStep] = useState<'cart' | 'checkout' | 'receipt'>('cart');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number } | null>(null);

  const [customerName, setCustomerName] = useState(customer?.name || '');
  const [customerEmail, setCustomerEmail] = useState(customer?.email || '');
  const [customerPhone, setCustomerPhone] = useState(customer?.phone || '');
  const [shippingAddress, setShippingAddress] = useState(customer?.address || '');
  const [customerNote, setCustomerNote] = useState('');
  const [selectedPaymentId, setSelectedPaymentId] = useState<number>(paymentMethods[0]?.id || 0);
  const [paymentReference, setPaymentReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<OrderRecord | null>(null);

  const currency = settings.website.currencySymbol || '৳';
  const hasPhysical = useMemo(() => cart.some((it) => it.product.product_type === 'physical'), [cart]);
  const discount = appliedCoupon?.discountAmount || 0;
  const deliveryCharge =
    hasPhysical && cartSubtotal - discount < settings.website.freeDeliveryThreshold
      ? settings.website.deliveryFee
      : 0;
  const total = Math.max(0, cartSubtotal - discount + deliveryCharge);

  const activePayment =
    paymentMethods.find((p) => p.id === selectedPaymentId) || paymentMethods[0];

  if (!cartOpen) return null;

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    try {
      const res = await fetch('/api/store/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput.trim(), subtotal: cartSubtotal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid coupon');
      setAppliedCoupon({ code: data.code, discountAmount: data.discountAmount });
      notify(`Coupon ${data.code} applied`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Coupon failed', 'error');
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (!customerName.trim() || !customerPhone.trim()) {
      setCheckoutError('Please enter your name and contact phone number.');
      return;
    }
    if (hasPhysical && !shippingAddress.trim()) {
      setCheckoutError('Delivery address is required for physical items.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/store/orders', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'cart',
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress,
          customerNote,
          paymentMethodId: activePayment?.id,
          paymentMethodName: activePayment?.name,
          paymentReference,
          couponCode: appliedCoupon?.code || '',
          items: cart.map((it) => ({
            productId: it.product.id,
            quantity: it.quantity,
            variation: it.variation,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Checkout failed.');
      if (firebaseUid) {
        await mirrorOrderToFirestore(firebaseUid, {
          orderCode: data.order.order_code,
          customerName: data.order.customer_name || customerName,
          orderType: 'cart',
          totalAmount: data.order.total_amount ?? total,
          paymentMethodName: data.order.payment_method_name || activePayment?.name || 'Manual',
          paymentStatus: data.order.payment_status || 'pending',
          orderStatus: data.order.order_status || 'pending',
        });
      }
      setReceipt(data.order);
      clearCart();
      setAppliedCoupon(null);
      setStep('receipt');
      notify(`Order ${data.order.order_code} placed`, 'success');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-sm">
      <div className="w-full max-w-md h-full glass-panel rounded-none sm:rounded-l-2xl flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-blue-600 dark:text-cyan-300" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {step === 'cart' ? 'Shopping Bag' : step === 'checkout' ? 'Checkout' : 'Order Receipt'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setCartOpen(false);
              setStep('cart');
            }}
            aria-label="Close bag"
            className="p-2 rounded-xl glass-subtle text-slate-600 dark:text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {step === 'receipt' && receipt ? (
            <div className="space-y-4">
              <div className="glass-subtle rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {receipt.order_code}
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {receipt.payment_status === 'awaiting_verification'
                    ? 'Order submitted with your payment reference. Verification is pending.'
                    : 'Order confirmed and saved to your order log.'}
                </p>
                <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {currency}{receipt.total_amount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment</span>
                    <span>{receipt.payment_method_name}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  setStep('cart');
                  navigate(`/track?code=${encodeURIComponent(receipt.order_code)}`);
                }}
                className="w-full py-3 rounded-xl text-sm font-semibold text-white"
                style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
              >
                Track This Order
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <ShoppingBag className="w-10 h-10 mx-auto text-slate-400 opacity-60" />
              <p className="text-sm text-slate-500 dark:text-slate-400">Your shopping bag is empty.</p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/search');
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
                style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
              >
                Browse Products
              </button>
            </div>
          ) : step === 'cart' ? (
            <>
              <div className="space-y-3">
                {cart.map((item) => {
                  const unitPrice =
                    item.product.discount_price && item.product.discount_price > 0
                      ? item.product.discount_price
                      : item.product.regular_price;
                  const img = item.product.images?.[0]?.image_url;
                  return (
                    <div key={item.key} className="glass-subtle rounded-2xl p-3 flex gap-3">
                      <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-slate-900">
                        <ProductMedia src={img} alt={item.product.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.product.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.variation || (item.product.product_type === 'digital' ? 'Digital Delivery' : 'Standard')}
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                            {currency}{(unitPrice * item.quantity).toLocaleString()}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.key, item.quantity - 1)}
                              className="p-1 rounded-lg bg-slate-900/10 dark:bg-white/10"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-mono tabular-nums w-5 text-center">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.key, item.quantity + 1)}
                              className="p-1 rounded-lg bg-slate-900/10 dark:bg-white/10"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.key)}
                              className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/10 ml-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Coupon Box */}
              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Promo code (e.g. EXPLORE10)"
                  className="flex-1 px-3 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold glass-subtle"
                >
                  Apply
                </button>
              </div>
            </>
          ) : (
            <form id="cart-checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Email (for digital receipt)</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                  />
                </div>
              </div>

              {hasPhysical && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Delivery Address *</label>
                  <textarea
                    rows={2}
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="House, road, area, city"
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Note / Delivery Info</label>
                <input
                  type="text"
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Optional instructions"
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Payment Method *</label>
                <div className="grid grid-cols-2 gap-2">
                  {paymentMethods
                    .filter((pm) => (hasPhysical ? true : !pm.is_cod))
                    .map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setSelectedPaymentId(pm.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-medium text-left border transition-colors ${
                          activePayment?.id === pm.id
                            ? 'border-cyan-400 bg-blue-600/20 text-blue-700 dark:text-cyan-200'
                            : 'border-slate-300/70 dark:border-white/15'
                        }`}
                      >
                        {pm.name}
                      </button>
                    ))}
                </div>
              </div>

              {activePayment && (
                <div className="glass-subtle rounded-xl p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{activePayment.name}</span>
                    {activePayment.account_number && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(activePayment.account_number);
                          notify('Account number copied', 'info');
                        }}
                        className="inline-flex items-center gap-1 font-mono text-cyan-400"
                      >
                        <span>{activePayment.account_number}</span>
                        <Copy className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{activePayment.instructions}</p>
                  {!activePayment.is_cod && (
                    <input
                      type="text"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="Transaction ID / Reference"
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                    />
                  )}
                </div>
              )}

              {checkoutError && (
                <p role="alert" className="text-xs text-rose-400 font-medium">
                  {checkoutError}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Footer Summary */}
        {cart.length > 0 && step !== 'receipt' && (
          <div className="p-5 border-t border-slate-200/60 dark:border-white/10 space-y-3 bg-slate-900/5 dark:bg-slate-950/40">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{currency}{cartSubtotal.toLocaleString()}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">-{currency}{discount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Delivery</span>
                <span className="font-mono tabular-nums">
                  {deliveryCharge === 0 ? 'Free' : `${currency}${deliveryCharge.toLocaleString()}`}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white pt-1.5 border-t border-slate-200/60 dark:border-white/10">
                <span>Total</span>
                <span className="font-mono tabular-nums">{currency}{total.toLocaleString()}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3 rounded-xl text-sm font-semibold text-white"
                style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
              >
                Proceed to Checkout
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="py-3 rounded-xl text-xs font-semibold glass-subtle"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="cart-checkout-form"
                  disabled={submitting}
                  className="col-span-2 py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
                >
                  {submitting ? 'Placing Order...' : 'Complete Order'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
