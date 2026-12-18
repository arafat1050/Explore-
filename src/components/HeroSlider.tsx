import { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductMedia } from './ProductMedia';

export function HeroSlider() {
  const { mainSlides, navigate, settings } = useStore();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (mainSlides.length <= 1) return;
    const duration = mainSlides[activeIndex]?.duration_ms || 5500;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % mainSlides.length);
    }, duration);
    return () => window.clearInterval(timer);
  }, [mainSlides, activeIndex]);

  if (mainSlides.length === 0) return null;

  const current = mainSlides[activeIndex % mainSlides.length];
  const imgSrc = isMobile && current.mobile_image_url ? current.mobile_image_url : current.desktop_image_url;

  return (
    <section className="max-w-7xl mx-auto px-3 sm:px-6 pt-5">
      <div className="relative overflow-hidden glass-panel min-h-[380px] sm:min-h-[460px] lg:min-h-[520px] flex items-end sm:items-center">
        {/* Background Slide Image */}
        <div
          className="absolute inset-0 cursor-pointer"
          onClick={() => current.cta_link && navigate(current.cta_link)}
        >
          <ProductMedia
            src={imgSrc}
            alt={current.title || 'EXPLORE Feature'}
            className="w-full h-full object-cover transition-transform duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-slate-950/15" />
        </div>

        {/* Glass Content Overlay */}
        <div className="relative z-10 w-full p-6 sm:p-10 lg:p-14">
          <div className="max-w-xl backdrop-blur-md bg-slate-950/45 border border-white/15 rounded-2xl p-6 sm:p-8 shadow-2xl">
            {current.title && (
              <h1
                className="font-display text-2xl sm:text-4xl lg:text-[2.75rem] font-bold text-white leading-[1.12] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                {current.title}
              </h1>
            )}
            {current.subtitle && (
              <p className="mt-3 sm:mt-4 text-sm sm:text-base text-slate-200 leading-relaxed max-w-lg">
                {current.subtitle}
              </p>
            )}
            {current.cta_label && (
              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(current.cta_link || '/search')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap"
                  style={{ backgroundColor: settings.theme.buttonBg || '#2563eb' }}
                >
                  <span>{current.cta_label}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Arrows & Pagination Dots */}
        {mainSlides.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => setActiveIndex((prev) => (prev - 1 + mainSlides.length) % mainSlides.length)}
              className="hidden sm:flex absolute right-16 bottom-6 z-20 w-10 h-10 items-center justify-center rounded-xl bg-slate-950/60 hover:bg-slate-950/85 border border-white/20 text-white backdrop-blur-md transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setActiveIndex((prev) => (prev + 1) % mainSlides.length)}
              className="hidden sm:flex absolute right-4 bottom-6 z-20 w-10 h-10 items-center justify-center rounded-xl bg-slate-950/60 hover:bg-slate-950/85 border border-white/20 text-white backdrop-blur-md transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <div className="absolute left-6 sm:left-14 bottom-5 z-20 flex items-center gap-2">
              {mainSlides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === activeIndex ? 'w-7 bg-cyan-400' : 'w-2 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
