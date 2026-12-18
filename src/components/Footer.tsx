import { Mail, MapPin, Phone } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function Footer() {
  const { settings, categories, navigate } = useStore();
  const { website, footer } = settings;

  return (
    <footer className="mt-16 px-3 sm:px-6 pb-8">
      <div className="max-w-7xl mx-auto glass-panel p-6 sm:p-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Brand Column */}
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              {website.logoUrl && (
                <img
                  src={website.logoUrl}
                  alt={website.siteName}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 object-contain rounded"
                />
              )}
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {website.siteName || 'EXPLORE'}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {footer.brandDescription}
            </p>
            {footer.socialLinks && footer.socialLinks.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-4">
                {footer.socialLinks.map((soc, idx) => (
                  <a
                    key={idx}
                    href={soc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-cyan-300 transition-colors"
                  >
                    {soc.platform}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Categories Column */}
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Marketplace Categories
            </h3>
            <ul className="space-y-2 text-sm">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/category/${cat.slug}`)}
                    className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-cyan-300 transition-colors text-left"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links Column */}
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Quick Links
            </h3>
            <ul className="space-y-2 text-sm">
              {footer.quickLinks.map((link, idx) => (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => navigate(link.target)}
                    className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-cyan-300 transition-colors text-left"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact Column */}
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Contact Information
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {website.contactEmail && (
                <li className="flex items-center gap-2">
                  <Mail className="w-4 h-4 shrink-0 opacity-70" />
                  <span className="truncate">{website.contactEmail}</span>
                </li>
              )}
              {website.contactPhone && (
                <li className="flex items-center gap-2">
                  <Phone className="w-4 h-4 shrink-0 opacity-70" />
                  <span className="tabular-nums">{website.contactPhone}</span>
                </li>
              )}
              {website.contactAddress && (
                <li className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 shrink-0 mt-0.5 opacity-70" />
                  <span>{website.contactAddress}</span>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Discreet Credit Text (Requirement 13) */}
        <div className="mt-8 pt-6 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p>{footer.copyrightText}</p>
          <p>
            <span
              onClick={() => navigate('/admin-access')}
              className="cursor-pointer select-none hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
            >
              {footer.creditText || 'Arafat Hossain'}
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
