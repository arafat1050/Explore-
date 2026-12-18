import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { subscribeFirebaseAuth } from '../lib/firebase';
import type {
  Banner,
  CartItem,
  Category,
  CategorySliderConfig,
  CustomForm,
  CustomerUser,
  HomepageSection,
  MainSlide,
  PaymentMethod,
  Product,
  SiteSettingsBundle,
  Subcategory,
} from '../types/store';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface StoreContextValue {
  loading: boolean;
  error: string | null;
  route: string;
  navigate: (to: string) => void;
  settings: SiteSettingsBundle;
  setSettingsPreview: (next: SiteSettingsBundle) => void;
  themeMode: 'dark' | 'light';
  toggleThemeMode: () => void;
  categories: Category[];
  subcategories: Subcategory[];
  mainSlides: MainSlide[];
  categorySliders: CategorySliderConfig[];
  homepageSections: HomepageSection[];
  banners: Banner[];
  paymentMethods: PaymentMethod[];
  forms: CustomForm[];
  products: Product[];
  customer: CustomerUser | null;
  googleConfigured: boolean;
  firebaseUid: string | null;
  firebaseAuthReady: boolean;
  refreshStore: () => Promise<{ categories: Category[]; products: Product[] } | null>;
  refreshAuth: () => Promise<void>;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: Product, quantity?: number, variation?: string) => void;
  updateCartQty: (key: string, quantity: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  orderModalState: { open: boolean; categorySlug?: string; product?: Product | null };
  openOrderModal: (categorySlug?: string, product?: Product | null) => void;
  closeOrderModal: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const DEFAULT_SETTINGS: SiteSettingsBundle = {
  website: {
    siteName: 'EXPLORE',
    tagline: 'Curated Physical Goods, Digital Licenses, Growth & Instant Top-Ups',
    logoUrl: '',
    faviconUrl: '',
    currencySymbol: '৳',
    currencyCode: 'BDT',
    deliveryFee: 80,
    freeDeliveryThreshold: 2500,
    contactEmail: 'support@explore-market.com',
    contactPhone: '+880 1700-000000',
    contactAddress: 'Gulshan Avenue, Dhaka 1212',
  },
  theme: {
    mode: 'dark',
    primaryColor: '#3b82f6',
    secondaryColor: '#6366f1',
    accentColor: '#22d3ee',
    bgColorDark: '#050a18',
    bgColorLight: '#f1f5f9',
    textColorDark: '#f8fafc',
    textColorLight: '#0f172a',
    buttonBg: '#2563eb',
    buttonText: '#ffffff',
    gradientStyle: 'radial-navy',
    backgroundImageUrl: '',
    fontDisplay: 'SolaimanLipi',
    fontBody: 'SolaimanLipi',
  },
  glass: {
    transparency: 0.56,
    blurIntensity: 20,
    borderOpacity: 0.14,
    shadowIntensity: 0.36,
    borderRadius: 18,
    cardStyle: 'frosted',
  },
  animations: {
    enabled: true,
    speedMultiplier: 1,
    pageTransitions: true,
    hoverLift: true,
    floatingElements: true,
    scrollReveal: true,
  },
  navigation: [],
  footer: {
    brandDescription: '',
    quickLinks: [],
    socialLinks: [],
    copyrightText: '© 2026 EXPLORE Commerce.',
    creditText: 'Arafat Hossain',
  },
  seo: {
    metaTitle: 'EXPLORE – Glassmorphism Multi-Category Marketplace',
    metaDescription: 'Shop curated physical goods, digital licenses, SMM services, mobile recharge & gaming top-ups.',
    keywords: 'EXPLORE',
    ogImage: '',
    robotsTxt: '',
  },
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);

  const [settings, setSettings] = useState<SiteSettingsBundle>(DEFAULT_SETTINGS);
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('explore_theme_mode');
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });

  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [mainSlides, setMainSlides] = useState<MainSlide[]>([]);
  const [categorySliders, setCategorySliders] = useState<CategorySliderConfig[]>([]);
  const [homepageSections, setHomepageSections] = useState<HomepageSection[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [forms, setForms] = useState<CustomForm[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem('explore_cart_v1');
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [orderModalState, setOrderModalState] = useState<{
    open: boolean;
    categorySlug?: string;
    product?: Product | null;
  }>({ open: false });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to.startsWith('#')) {
      const el = document.querySelector(to);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (to.startsWith('http://') || to.startsWith('https://')) {
      window.open(to, '_blank', 'noopener,noreferrer');
      return;
    }
    window.history.pushState({}, '', to);
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshStore = useCallback(async () => {
    try {
      const res = await fetch('/api/store/bootstrap', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load marketplace data.');
      const data = await res.json();
      if (data.settings) {
        const merged: SiteSettingsBundle = {
          website: { ...DEFAULT_SETTINGS.website, ...(data.settings.website || {}) },
          theme: { ...DEFAULT_SETTINGS.theme, ...(data.settings.theme || {}) },
          glass: { ...DEFAULT_SETTINGS.glass, ...(data.settings.glass || {}) },
          animations: { ...DEFAULT_SETTINGS.animations, ...(data.settings.animations || {}) },
          navigation: Array.isArray(data.settings.navigation) ? data.settings.navigation : [],
          footer: { ...DEFAULT_SETTINGS.footer, ...(data.settings.footer || {}) },
          seo: { ...DEFAULT_SETTINGS.seo, ...(data.settings.seo || {}) },
        };
        setSettings(merged);
        if (!localStorage.getItem('explore_theme_mode')) {
          setThemeMode(merged.theme.mode || 'dark');
        }
      }
      setCategories(data.categories || []);
      setSubcategories(data.subcategories || []);
      setMainSlides(data.mainSlides || []);
      setCategorySliders(data.categorySliders || []);
      setHomepageSections(data.homepageSections || []);
      setBanners(data.banners || []);
      setPaymentMethods(data.paymentMethods || []);
      setForms(data.forms || []);
      setProducts(data.products || []);
      setError(null);
      return {
        categories: (data.categories || []) as Category[],
        products: (data.products || []) as Product[],
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error loading EXPLORE.');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setCustomer(data.customer || null);
        setGoogleConfigured(Boolean(data.googleConfigured));
      }
    } catch {
      // Ignore silent auth check failures
    }
  }, []);

  useEffect(() => {
    refreshStore();
    refreshAuth();
    const unsubscribe = subscribeFirebaseAuth((user) => {
      setFirebaseUid(user?.uid ?? null);
      setFirebaseAuthReady(true);
    });
    return unsubscribe;
  }, [refreshStore, refreshAuth]);

  // Apply dynamic Theme, Glass, Animation & SEO settings to CSS variables and <head>
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const { theme, glass, animations, seo, website } = settings;
    root.style.setProperty('--exp-primary', theme.primaryColor || '#3b82f6');
    root.style.setProperty('--exp-secondary', theme.secondaryColor || '#6366f1');
    root.style.setProperty('--exp-accent', theme.accentColor || '#22d3ee');
    root.style.setProperty('--exp-bg', themeMode === 'dark' ? theme.bgColorDark || '#050a18' : theme.bgColorLight || '#f1f5f9');
    root.style.setProperty('--exp-surface', themeMode === 'dark' ? '#0b132b' : '#ffffff');
    root.style.setProperty('--exp-text', themeMode === 'dark' ? theme.textColorDark || '#f8fafc' : theme.textColorLight || '#0f172a');
    root.style.setProperty('--exp-glass-alpha', String(glass.transparency ?? 0.56));
    root.style.setProperty('--exp-glass-blur', `${glass.blurIntensity ?? 20}px`);
    root.style.setProperty('--exp-border-alpha', String(glass.borderOpacity ?? 0.14));
    root.style.setProperty('--exp-shadow-alpha', String(glass.shadowIntensity ?? 0.36));
    root.style.setProperty('--exp-radius', `${glass.borderRadius ?? 18}px`);
    root.style.setProperty('--exp-anim-speed', String(animations.enabled ? animations.speedMultiplier || 1 : 0));
    const displayFont =
      theme.fontDisplay && theme.fontDisplay !== 'Outfit' && theme.fontDisplay !== 'SolaimanLipi'
        ? `'${theme.fontDisplay}', 'SolaimanLipi', 'Outfit', system-ui, sans-serif`
        : `'SolaimanLipi', 'Outfit', system-ui, sans-serif`;
    const bodyFont =
      theme.fontBody && theme.fontBody !== 'Plus Jakarta Sans' && theme.fontBody !== 'SolaimanLipi'
        ? `'${theme.fontBody}', 'SolaimanLipi', 'Plus Jakarta Sans', system-ui, sans-serif`
        : `'SolaimanLipi', 'Plus Jakarta Sans', system-ui, sans-serif`;
    root.style.setProperty('--exp-font-display', displayFont);
    root.style.setProperty('--exp-font-body', bodyFont);

    if (!animations.enabled) {
      root.classList.add('no-animations');
    } else {
      root.classList.remove('no-animations');
    }

    if (seo.metaTitle) {
      document.title = seo.metaTitle;
    }
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && seo.metaDescription) {
      metaDesc.setAttribute('content', seo.metaDescription);
    }
    if (website.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = website.faviconUrl;
    }
  }, [settings, themeMode]);

  useEffect(() => {
    try {
      localStorage.setItem('explore_cart_v1', JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const toggleThemeMode = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('explore_theme_mode', next);
      return next;
    });
  }, []);

  const addToCart = useCallback(
    (product: Product, quantity = 1, variation = '') => {
      const chosenVar =
        variation || (product.variations[0]?.options?.[0] ? product.variations[0].options[0] : '');
      const key = `${product.id}::${chosenVar}`;
      setCart((prev) => {
        const existing = prev.find((it) => it.key === key);
        if (existing) {
          return prev.map((it) => (it.key === key ? { ...it, quantity: it.quantity + quantity } : it));
        }
        return [...prev, { key, product, quantity, variation: chosenVar }];
      });
      notify(`Added "${product.name}" to your bag`, 'success');
    },
    [notify],
  );

  const updateCartQty = useCallback((key: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((it) => it.key !== key));
      return;
    }
    setCart((prev) => prev.map((it) => (it.key === key ? { ...it, quantity } : it)));
  }, []);

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((it) => it.key !== key));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = useMemo(() => cart.reduce((acc, it) => acc + it.quantity, 0), [cart]);
  const cartSubtotal = useMemo(
    () =>
      cart.reduce((acc, it) => {
        const price =
          it.product.discount_price !== null && it.product.discount_price > 0
            ? it.product.discount_price
            : it.product.regular_price;
        return acc + price * it.quantity;
      }, 0),
    [cart],
  );

  const openOrderModal = useCallback((categorySlug?: string, product?: Product | null) => {
    setOrderModalState({ open: true, categorySlug, product: product || null });
  }, []);

  const closeOrderModal = useCallback(() => {
    setOrderModalState({ open: false });
  }, []);

  const setSettingsPreview = useCallback((next: SiteSettingsBundle) => {
    setSettings(next);
  }, []);

  return (
    <StoreContext.Provider
      value={{
        loading,
        error,
        route,
        navigate,
        settings,
        setSettingsPreview,
        themeMode,
        toggleThemeMode,
        categories,
        subcategories,
        mainSlides,
        categorySliders,
        homepageSections,
        banners,
        paymentMethods,
        forms,
        products,
        customer,
        googleConfigured,
        firebaseUid,
        firebaseAuthReady,
        refreshStore,
        refreshAuth,
        cart,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        cartCount,
        cartSubtotal,
        orderModalState,
        openOrderModal,
        closeOrderModal,
        searchOpen,
        setSearchOpen,
        toasts,
        notify,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
