import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, KeyRound, Lock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { firebaseGoogleSignIn, firebaseSignOut, isFirebaseConfigured } from '../lib/firebase';

export function AdminAuthPage() {
  const { navigate, notify } = useStore();
  const [statusLoading, setStatusLoading] = useState(true);
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [hasFallbackPasskey, setHasFallbackPasskey] = useState(false);
  const [callbackUrl, setCallbackUrl] = useState('');
  const [passkey, setPasskey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const checkAdminStatus = async () => {
    try {
      const res = await fetch('/api/admin-auth/status', { credentials: 'include' });
      const data = await res.json();
      if (data.authenticated) {
        navigate('/admin');
        return;
      }
      setGoogleConfigured(Boolean(data.googleConfigured));
      setHasFallbackPasskey(Boolean(data.hasFallbackPasskey));
      setCallbackUrl(data.callbackUrl || `${window.location.origin}/auth/callback`);
    } catch {
      setError('Unable to verify administrator authentication state.');
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    checkAdminStatus();
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.mode !== 'admin') return;

      stopPolling();
      popupRef.current = null;
      setConnecting(false);

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        notify('Administrator verified', 'success');
        navigate('/admin');
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        setError(event.data.error || 'Unauthorized Google account.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopPolling();
    };
  }, [navigate, notify]);

  const handleGoogleAdminLogin = async () => {
    setError(null);
    setConnecting(true);
    if (isFirebaseConfigured) {
      try {
        const { idToken } = await firebaseGoogleSignIn();
        const res = await fetch('/api/admin-auth/firebase', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ idToken }),
        });
        const data = await res.json();
        if (!res.ok) {
          await firebaseSignOut().catch(() => undefined);
          throw new Error(data.error || 'Unauthorized Google account.');
        }
        notify('Administrator verified', 'success');
        navigate('/admin');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Google Sign-In error.');
      } finally {
        setConnecting(false);
      }
      return;
    }

    try {
      const res = await fetch('/api/auth/google/url?mode=admin', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google OAuth is not configured yet.');
      const popup = window.open(data.url, 'explore_admin_oauth', 'width=560,height=680');
      if (!popup) {
        setConnecting(false);
        setError('Please allow pop-ups to complete Google authentication.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        await checkAdminStatus();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Google Sign-In error.');
    }
  };

  const handlePreviewPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConnecting(true);
    try {
      const endpoint = hasFallbackPasskey
        ? '/api/admin-auth/verify-preview'
        : '/api/admin-auth/claim-preview';
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passkey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed.');
      notify('Administrator access granted', 'success');
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid passkey.');
    } finally {
      setConnecting(false);
    }
  };

  return (
    <main className="min-h-[75vh] flex items-center justify-center px-3 sm:px-6 py-12">
      <div className="glass-panel w-full max-w-md p-6 sm:p-8 space-y-6">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-300"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Storefront</span>
        </button>

        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-500/15 border border-cyan-400/25 flex items-center justify-center text-cyan-300">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Administrator Access
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Restricted console. Sign in with the authorized Google account verified on the server.
          </p>
        </div>

        {statusLoading ? (
          <p className="text-center text-xs text-slate-400 py-4">Checking session...</p>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogleAdminLogin}
              disabled={connecting}
              className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white text-slate-800 font-semibold text-sm border border-slate-300 hover:bg-slate-50 transition-colors shadow-sm disabled:opacity-60"
            >
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{connecting ? 'Verifying...' : 'Sign in with Google'}</span>
            </button>

            {!googleConfigured && (
              <div className="glass-subtle rounded-2xl p-4 space-y-3 border border-amber-400/20">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>
                    {hasFallbackPasskey
                      ? 'Preview Passkey Sign-In (Google OAuth Not Yet Configured)'
                      : 'First-Run Admin Setup (Claim Preview Passkey)'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  To enable Google Sign-In, add <code className="font-mono">GOOGLE_CLIENT_ID</code> and{' '}
                  <code className="font-mono">GOOGLE_CLIENT_SECRET</code> in Settings &gt; Secrets with callback{' '}
                  <code className="font-mono break-all">{callbackUrl}</code>.
                </p>
                <form onSubmit={handlePreviewPasskey} className="space-y-2.5">
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={passkey}
                    onChange={(e) => setPasskey(e.target.value)}
                    placeholder={
                      hasFallbackPasskey
                        ? 'Enter your claimed administrator passkey'
                        : 'Set an 8+ character administrator passkey'
                    }
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-white/15"
                  />
                  <button
                    type="submit"
                    disabled={connecting}
                    className="w-full py-2.5 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500 transition-colors"
                  >
                    {hasFallbackPasskey ? 'Verify Passkey' : 'Claim & Enter Admin Dashboard'}
                  </button>
                </form>
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs text-center font-medium text-rose-400">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
