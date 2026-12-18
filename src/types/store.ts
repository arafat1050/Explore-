export interface WebsiteSettings {
  siteName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  currencySymbol: string;
  currencyCode: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
}

export interface ThemeSettings {
  mode: 'dark' | 'light';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgColorDark: string;
  bgColorLight: string;
  textColorDark: string;
  textColorLight: string;
  buttonBg: string;
  buttonText: string;
  gradientStyle: string;
  backgroundImageUrl: string;
  fontDisplay: string;
  fontBody: string;
}

export interface GlassSettings {
  transparency: number; // 0.25 - 0.9
  blurIntensity: number; // 4 - 36 px
  borderOpacity: number; // 0.05 - 0.5
  shadowIntensity: number; // 0 - 0.6
  borderRadius: number; // 8 - 28 px
  cardStyle: 'frosted' | 'crystal' | 'minimal';
}

export interface AnimationSettings {
  enabled: boolean;
  speedMultiplier: number; // 0.5 - 2.0
  pageTransitions: boolean;
  hoverLift: boolean;
  floatingElements: boolean;
  scrollReveal: boolean;
}

export interface NavItem {
  id: string;
  label: string;
  target: string;
  isEnabled: boolean;
  sortOrder: number;
}

export interface FooterLink {
  label: string;
  target: string;
}

export interface SocialLink {
  platform: string;
  url: string;
}

export interface FooterSettings {
  brandDescription: string;
  quickLinks: FooterLink[];
  socialLinks: SocialLink[];
  copyrightText: string;
  creditText: string;
}

export interface SeoSettings {
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  ogImage: string;
  robotsTxt: string;
}

export interface SiteSettingsBundle {
  website: WebsiteSettings;
  theme: ThemeSettings;
  glass: GlassSettings;
  animations: AnimationSettings;
  navigation: NavItem[];
  footer: FooterSettings;
  seo: SeoSettings;
}

export interface CategoryPageSettings {
  glassTint?: string;
  blurIntensity?: number;
  cardColumns?: 2 | 3 | 4;
  showBanner?: boolean;
  showCategorySlider?: boolean;
  showOrderForm?: boolean;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon_name: string;
  icon_url: string;
  banner_url: string;
  sort_order: number;
  is_enabled: number;
  page_settings: CategoryPageSettings;
  form_id: number | null;
}

export interface Subcategory {
  id: number;
  category_id: number;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  is_enabled: number;
}

export interface ProductVariation {
  name: string;
  options: string[];
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductImage {
  id?: number;
  product_id?: number;
  image_url: string;
  alt_text: string;
  is_primary: number;
  sort_order: number;
}

export interface Product {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  subcategory_id: number | null;
  subcategory_name?: string;
  slug: string;
  name: string;
  short_desc: string;
  description: string;
  product_type: 'physical' | 'digital';
  regular_price: number;
  discount_price: number | null;
  stock_qty: number;
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock' | 'instant';
  is_featured: number;
  is_new_arrival: number;
  is_best_seller: number;
  is_enabled: number;
  sort_order: number;
  sales_count: number;
  variations: ProductVariation[];
  specs: ProductSpec[];
  images: ProductImage[];
  form_id: number | null;
  created_at: string;
}

export interface MainSlide {
  id: number;
  title: string;
  subtitle: string;
  cta_label: string;
  cta_link: string;
  desktop_image_url: string;
  mobile_image_url: string;
  sort_order: number;
  duration_ms: number;
  start_at: string | null;
  end_at: string | null;
  is_enabled: number;
}

export interface CategorySliderConfig {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  title: string;
  products_per_slider: number;
  speed_ms: number;
  autoplay: number;
  ordering_mode: 'featured' | 'latest' | 'best_selling' | 'random' | 'manual';
  card_design: 'standard' | 'compact' | 'showcase';
  section_bg: string;
  is_enabled: number;
  nav_style: 'arrows' | 'dots' | 'both';
  sort_order: number;
}

export interface HomepageSection {
  id: number;
  section_key: string;
  title: string;
  subtitle: string;
  section_type: 'hero_slider' | 'category_sliders' | 'featured_products' | 'new_arrivals' | 'best_sellers' | 'special_offers' | 'digital_services' | 'promo_banner';
  category_id: number | null;
  banner_image_url: string;
  banner_link: string;
  config: Record<string, unknown>;
  sort_order: number;
  is_enabled: number;
}

export interface FormField {
  id?: number;
  form_id?: number;
  field_key: string;
  label: string;
  field_type: 'text' | 'tel' | 'email' | 'number' | 'url' | 'select' | 'radio' | 'checkbox' | 'textarea';
  placeholder: string;
  options: string[];
  validation: { min?: number; max?: number; pattern?: string; helper?: string };
  is_required: number;
  sort_order: number;
}

export interface CustomForm {
  id: number;
  name: string;
  description: string;
  category_id: number | null;
  submit_label: string;
  is_enabled: number;
  fields: FormField[];
}

export interface PaymentMethod {
  id: number;
  code: string;
  name: string;
  instructions: string;
  account_number: string;
  account_type: string;
  is_cod: number;
  is_enabled: number;
  sort_order: number;
  api_config: Record<string, string>;
}

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  image_url: string;
  link_url: string;
  placement: string;
  is_enabled: number;
  sort_order: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  product_type: 'physical' | 'digital';
  variation: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  custom_data: Record<string, unknown>;
}

export interface OrderTrackingEvent {
  status: string;
  note: string;
  timestamp: string;
}

export interface OrderRecord {
  id: number;
  order_code: string;
  customer_id: number | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: string;
  order_type: string;
  subtotal: number;
  discount_amount: number;
  delivery_charge: number;
  total_amount: number;
  payment_method_id: number | null;
  payment_method_name: string;
  payment_status: 'pending' | 'awaiting_verification' | 'paid' | 'failed' | 'refunded';
  order_status: 'pending' | 'processing' | 'completed' | 'cancelled';
  payment_reference: string;
  customer_note: string;
  admin_notes: string;
  form_submission: Record<string, unknown>;
  tracking_history: OrderTrackingEvent[];
  items?: OrderItem[];
  created_at: string;
  updated_at: string;
}

export interface CustomerUser {
  id: number;
  email: string;
  name: string;
  phone: string;
  address: string;
  avatar_url: string;
  loyalty_points: number;
  referral_code: string;
  created_at: string;
  order_count?: number;
  total_spent?: number;
}

export interface CartItem {
  key: string;
  product: Product;
  quantity: number;
  variation: string;
}
