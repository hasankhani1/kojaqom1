import { useEffect } from 'react';
import { PlaceSummary } from './api';

export interface SeoMetaOptions {
  title: string;
  description?: string;
  canonicalPath?: string;
  noindex?: boolean;
  ogType?: 'website' | 'article' | 'place';
  ogImage?: string;
  jsonLd?: Record<string, unknown> | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(data: Record<string, unknown> | null | undefined): void {
  if (typeof document === 'undefined') return;
  const id = 'kojaqom-jsonld';
  const existing = document.getElementById(id);
  if (!data) {
    existing?.remove();
    return;
  }
  const script = existing || document.createElement('script');
  script.id = id;
  script.setAttribute('type', 'application/ld+json');
  // Escape closing script sequence safely and assign via textContent (never innerHTML)
  script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
  if (!existing) {
    document.head.appendChild(script);
  }
}

export function buildPlaceSchemaJsonLd(place: PlaceSummary, pageUrl: string): Record<string, unknown> {
  const kindCode = place.kind_code || '';
  let schemaType = 'LocalBusiness';
  if (kindCode === 'religious') schemaType = 'PlaceOfWorship';
  else if (kindCode === 'historic') schemaType = 'LandmarksOrHistoricalBuildings';
  else if (kindCode === 'cultural') schemaType = 'CivicStructure';
  else if (kindCode === 'nature') schemaType = 'Park';
  else if (kindCode === 'education') schemaType = 'EducationalOrganization';
  else if (place.content_layer === 'knowledge') schemaType = 'Place';

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    name: place.title,
    description: place.excerpt || place.description || '',
    url: pageUrl,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'قم',
      addressRegion: 'قم',
      addressCountry: 'IR',
      streetAddress: place.address || '',
    },
  };

  if (place.cover_image) {
    schema.image = place.cover_image.startsWith('http')
      ? place.cover_image
      : `${typeof window !== 'undefined' ? window.location.origin : ''}${place.cover_image}`;
  }

  if (place.phone) {
    schema.telephone = place.phone;
  }

  if (Number.isFinite(place.lat) && Number.isFinite(place.lng) && place.place_type !== 'online_business') {
    schema.geo = {
      '@type': 'GeoCoordinates',
      latitude: place.lat,
      longitude: place.lng,
    };
  }

  if (place.rating > 0 && place.reviews_count > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(place.rating.toFixed(1)),
      reviewCount: place.reviews_count,
    };
  }

  return schema;
}

export function useSeoMeta(opts: SeoMetaOptions): void {
  const jsonLdKey = opts.jsonLd ? JSON.stringify(opts.jsonLd) : '';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = opts.title;

    if (opts.description) {
      upsertMeta('name', 'description', opts.description);
      upsertMeta('property', 'og:description', opts.description);
    }
    upsertMeta('property', 'og:title', opts.title);
    upsertMeta('property', 'og:type', opts.ogType || 'website');
    if (opts.ogImage) {
      upsertMeta('property', 'og:image', opts.ogImage);
    }

    upsertMeta('name', 'robots', opts.noindex ? 'noindex, nofollow' : 'index, follow');

    if (opts.canonicalPath && typeof window !== 'undefined') {
      const origin = window.location.origin;
      upsertCanonical(`${origin}${opts.canonicalPath}`);
    }

    upsertJsonLd(opts.jsonLd);

    return () => {
      // Restore default indexability on navigation away from noindex pages
      if (opts.noindex) {
        upsertMeta('name', 'robots', 'index, follow');
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.title, opts.description, opts.canonicalPath, opts.noindex, opts.ogType, opts.ogImage, jsonLdKey]);
}
