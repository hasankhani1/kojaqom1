import React from 'react';
import {
  BriefcaseMedical,
  Building2,
  Castle,
  Coffee,
  Compass,
  Globe,
  GraduationCap,
  Landmark,
  MapPin,
  Palette,
  Pin,
  ShoppingBag,
  Star,
  Trees,
  Utensils,
} from 'lucide-react';

export const KIND_EMOJI_PRESETS: Array<{ value: string; label: string }> = [
  { value: '📍', label: 'پین مکان' },
  { value: '📌', label: 'پونز' },
  { value: '🕌', label: 'مذهبی و زیارتی' },
  { value: '🏛️', label: 'تاریخی و میراث' },
  { value: '🎭', label: 'فرهنگی و هنری' },
  { value: '🌳', label: 'طبیعت و بوستان' },
  { value: '🎓', label: 'علمی و آموزشی' },
  { value: '🍽️', label: 'رستوران و اقامت' },
  { value: '🛍️', label: 'بازار و سوغات' },
  { value: '🩺', label: 'درمان و خدمات' },
  { value: '🌐', label: 'آنلاین' },
  { value: '☕', label: 'کافه' },
  { value: '🏨', label: 'هتل' },
  { value: '⭐', label: 'ویژه' },
];

export const KIND_VECTOR_PRESETS: Array<{ value: string; label: string }> = [
  { value: 'map-pin', label: 'پین نقشه' },
  { value: 'pin', label: 'سنجاق پین' },
  { value: 'landmark', label: 'حرم / بنا' },
  { value: 'castle', label: 'بنای تاریخی' },
  { value: 'palette', label: 'فرهنگ و هنر' },
  { value: 'trees', label: 'طبیعت' },
  { value: 'graduation-cap', label: 'علمی و حوزه' },
  { value: 'utensils', label: 'غذا و پذیرایی' },
  { value: 'shopping-bag', label: 'خرید و سوغات' },
  { value: 'briefcase-medical', label: 'خدمات و درمان' },
  { value: 'globe', label: 'آنلاین' },
  { value: 'compass', label: 'گردشگری' },
  { value: 'coffee', label: 'کافه' },
  { value: 'building', label: 'ساختمان' },
  { value: 'star', label: 'منتخب' },
];

const LUCIDE_ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  'map-pin': MapPin,
  pin: Pin,
  landmark: Landmark,
  castle: Castle,
  palette: Palette,
  trees: Trees,
  'graduation-cap': GraduationCap,
  utensils: Utensils,
  'shopping-bag': ShoppingBag,
  'briefcase-medical': BriefcaseMedical,
  globe: Globe,
  compass: Compass,
  coffee: Coffee,
  building: Building2,
  star: Star,
};

/**
 * Renders a place kind's icon as configured in the CRM Field Registry:
 * - If the stored value is an emoji (e.g. 📍, 🕌, 🏛️) or custom glyph, renders it crisply.
 * - If the stored value is a named vector key (e.g. map-pin, landmark, castle), renders the Lucide icon.
 * - Defaults to a colored MapPin shape.
 */
export function KindIconBadge({
  icon,
  color,
  className = 'w-3.5 h-3.5',
}: {
  icon?: string | null;
  color?: string;
  className?: string;
}) {
  const key = (icon || '').trim();
  const LucideComp = key ? LUCIDE_ICON_MAP[key.toLowerCase()] : undefined;

  if (LucideComp) {
    return <LucideComp className={`${className} shrink-0`} style={color ? { color } : undefined} aria-hidden="true" />;
  }

  // Any emoji or non-ASCII custom symbol entered in CRM
  if (key && !/^[a-z0-9_-]+$/i.test(key)) {
    return (
      <span className="text-sm leading-none shrink-0 select-none" aria-hidden="true">
        {key}
      </span>
    );
  }

  return <MapPin className={`${className} shrink-0`} style={color ? { color } : undefined} aria-hidden="true" />;
}
