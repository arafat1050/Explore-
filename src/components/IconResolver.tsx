import {
  Cpu,
  Gem,
  Globe,
  Headphones,
  KeyRound,
  Layers,
  Package,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';

const ICON_MAP: Record<string, typeof Package> = {
  ShoppingBag,
  KeyRound,
  TrendingUp,
  Smartphone,
  Gem,
  Layers,
  Package,
  Headphones,
  Cpu,
  Globe,
  ShieldCheck,
  Zap,
  Sparkles,
};

export function CategoryIcon({
  iconName,
  iconUrl,
  className = 'w-5 h-5',
}: {
  iconName?: string;
  iconUrl?: string;
  className?: string;
}) {
  if (iconUrl) {
    return (
      <img
        src={iconUrl}
        alt=""
        referrerPolicy="no-referrer"
        className={`${className} object-contain rounded`}
      />
    );
  }
  const IconComp = (iconName && ICON_MAP[iconName]) || Package;
  return <IconComp className={className} />;
}
