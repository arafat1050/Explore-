import React, { useEffect, useRef, useState } from 'react';
import { Award, LogOut, Package, Save } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  firebaseGoogleSignIn,
  firebaseSignOut,
  isFirebaseConfigured,
  loadCustomerFirestoreOrders,
  syncUserProfileToFirestore,
} from '../lib/firebase';
import type { OrderRecord } from '../types/store';

export function AccountPage() {
  const { customer, googleConfigured, firebaseUid, firebaseAuthReady, refreshAuth, settings, notify, navigate } = useStore();
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileAddress, setProfileAddress] = useState('');

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (customer) {
      setProfileName(customer.name || '');
      setProfilePhone(customer.phone || '');
      setProfileAddress(customer.address || '');
      setLoadingOrders(true);
      fetch('/api/customer/orders', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { orders: [] }))
        .then((d) => setOrders(d.orders || []))
        .finally(() => setLoadingOrders(false));
    }
  }, [customer]);

  useEffect(() => {
    if (firebaseAuthReady && firebaseUid && customer) {
      void loadCustomerFirestoreOrders(firebaseUid);
    }
  }, [firebaseAuthReady, firebaseUid, customer]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        refreshAuth();
        notify('Signed in with Google', 'success');
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setAuthError(event.data.error || 'Google Sign-In failed');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopPolling();
    };
  }, [refreshAuth, notify]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    if (isFirebaseConfigured) {
      setSubmitting(true);
      try {
        const { user, idToken } = await firebaseGoogleSignIn();
        const res = await fetch('/api/auth/firebase', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ idToken }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Google Sign-In verification failed.');

        const syncedCustomer = data.customer as {
          name?: string;
          avatar_url?: string;
          email?: string;
          phone?: string;
          address?: string;
        };
        await syncUserProfileToFirestore(user.uid, {
          displayName: syncedCustomer?.name || user.displayName || 'Customer',
          avatarUrl: syncedCustomer?.avatar_url || user.photoURL || '',
          email: syncedCustomer?.email || user.email || '',
          phone: syncedCustomer?.phone || '',
          address: syncedCustomer?.address || '',
        });
        await refreshAuth();
        notify('Signed in with Google', 'success');
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      const res = await fetch('/api/auth/google/url?mode=customer', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google Sign-In is unavailable.');
      const popup = window.open(data.url, 'explore_google_oauth', 'width=560,height=680');
      if (!popup) {
        setAuthError('Please allow pop-ups in your browser to sign in with Google.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        await refreshAuth();
      }, 500);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const endpoint = authTab === 'login' ? '/api/auth/login' : '/api/auth/register';
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed.');
      await refreshAuth();
      notify(authTab === 'login' ? 'Welcome back!' : 'Account created!', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication error.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: profileName, phone: profilePhone, address: profileAddress }),
      });
      if (!res.ok) throw new Error('Could not save profile.');
      if (firebaseUid && customer) {
        await syncUserProfileToFirestore(firebaseUid, {
          displayName: profileName || customer.name,
          avatarUrl: customer.avatar_url,
          email: customer.email,
          phone: profilePhone,
          address: profileAddress,
        });
      }
      await refreshAuth();
      notify('Profile updated', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error updating profile', 'error');
    }
  };

  const handleLogout = async () => {
    await Promise.all([
      fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }),
      firebaseSignOut().catch(() => undefined),
    ]);
    await refreshAuth();
    setOrders([]);
    notify('Signed out', 'info');
  };

  const currency = settings.website.currencySymbol || '৳';

  if (!customer) {
    return (
      <main className="max-w-md mx-auto px-3 sm:px-6 py-12">
        <div className="glass-panel p-6 sm:p-8 space-y-6">
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Customer Account
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Sign in to manage orders, delivery addresses, and loyalty points.
            </p>
          </div>

          {/* Official-style Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl bg-white text-slate-800 font-medium text-sm border border-slate-300 hover:bg-slate-50 transition-colors shadow-sm"
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>Sign in with Google</span>
          </button>
          {!googleConfigured && (
            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
              Use email & password below, or configure Google OAuth credentials in Settings.
            </p>
          )}

          <div className="flex p-1 rounded-xl glass-subtle">
            <button
              type="button"
              onClick={() => setAuthTab('login')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                authTab === 'login' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthTab('register')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                authTab === 'register' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-3.5">
            {authTab === 'register' && (
              <>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                />
              </>
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />

            {authError && (
              <p role="alert" className="text-xs font-medium text-rose-400">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl text-sm font-semibold text-white"
              style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
            >
              {submitting ? 'Please wait...' : authTab === 'login' ? 'Sign In' : 'Register'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-3 sm:px-6 py-8 space-y-6">
      <div className="glass-panel p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {customer.avatar_url ? (
            <img
              src={customer.avatar_url}
              alt={customer.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-2xl object-cover"
            />
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-blue-600/20 text-cyan-300 flex items-center justify-center font-display text-lg font-bold">
              {customer.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {customer.name}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {customer.email} · Referral: <span className="font-mono">{customer.referral_code}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="glass-subtle px-4 py-2 rounded-xl flex items-center gap-2 text-xs">
            <Award className="w-4 h-4 text-cyan-400" />
            <span className="font-mono tabular-nums font-semibold">{customer.loyalty_points} pts</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold glass-subtle text-rose-400 hover:bg-rose-500/10"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Account Settings */}
        <form onSubmit={handleSaveProfile} className="lg:col-span-4 glass-panel p-6 space-y-4 h-fit">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Profile & Address
          </h2>
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Phone Number</label>
            <input
              type="tel"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Default Delivery Address</label>
            <textarea
              rows={3}
              value={profileAddress}
              onChange={(e) => setProfileAddress(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl text-sm bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold text-white"
            style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
          >
            <Save className="w-4 h-4" />
            <span>Save Profile</span>
          </button>
        </form>

        {/* Order History */}
        <div className="lg:col-span-8 glass-panel p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Order History
          </h2>
          {loadingOrders ? (
            <p className="text-sm text-slate-500">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <Package className="w-9 h-9 mx-auto text-slate-400 opacity-60" />
              <p className="text-sm text-slate-500 dark:text-slate-400">You haven't placed any orders yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => (
                <div key={ord.id} className="glass-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {ord.order_code}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {new Date(ord.created_at).toLocaleDateString()} · {ord.payment_method_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-semibold tabular-nums">
                      {currency}{ord.total_amount.toLocaleString()}
                    </span>
                    <span className="text-xs px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-600 dark:text-cyan-300 capitalize">
                      {ord.order_status}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/track?code=${encodeURIComponent(ord.order_code)}`)}
                      className="text-xs font-semibold text-blue-600 dark:text-cyan-300 hover:underline"
                    >
                      Track
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
