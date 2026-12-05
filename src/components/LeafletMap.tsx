import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L: any;
  }
}

export interface MapMarkerItem {
  id: number;
  uuid?: string;
  slug: string;
  title: string;
  content_layer?: string;
  kind_code?: string;
  kind_title_fa?: string;
  kind_color?: string;
  category_name?: string;
  neighborhood_name?: string;
  address?: string;
  lat: number;
  lng: number;
  rating?: number;
  is_open_now?: boolean;
  distance_km?: number;
}

interface LeafletMapProps {
  markers?: MapMarkerItem[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  pickerMode?: boolean;
  onPick?: (lat: number, lng: number) => void;
}

const DEFAULT_TILE_URL = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const DEFAULT_ATTRIBUTION = '© CARTO · نقشه شهری قم';

function safeHexColor(color?: string): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) return color;
  return '#0F766E';
}

export function LeafletMap({
  markers = [],
  center = [34.6416, 50.8789],
  zoom = 13,
  heightClass = 'h-[480px]',
  pickerMode = false,
  onPick,
}: LeafletMapProps) {
  const { bootstrap } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layerRef = useRef<any>(null);
  const navigate = useNavigate();

  const tileUrl = bootstrap?.map_config?.tile_url || DEFAULT_TILE_URL;
  const tileAttribution = bootstrap?.map_config?.attribution || DEFAULT_ATTRIBUTION;

  useEffect(() => {
    const L = window.L;
    if (!L || !containerRef.current) return;

    if (!mapRef.current) {
      L.Icon.Default.imagePath = '/assets/vendor/leaflet/images/';
      const map = L.map(containerRef.current, {
        center,
        zoom,
        scrollWheelZoom: true,
      });

      L.tileLayer(tileUrl, {
        maxZoom: 19,
        attribution: tileAttribution,
      }).addTo(map);

      mapRef.current = map;

      if (pickerMode) {
        const pin = L.marker(center, { draggable: true }).addTo(map);
        pin.on('dragend', () => {
          const pos = pin.getLatLng();
          onPick?.(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
        });
        map.on('click', (e: { latlng: { lat: number; lng: number } }) => {
          pin.setLatLng(e.latlng);
          onPick?.(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
        });
        layerRef.current = pin;
      }
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    if (!L || !map || pickerMode) return;

    if (layerRef.current) {
      map.removeLayer(layerRef.current);
    }

    const group = typeof L.markerClusterGroup === 'function' ? L.markerClusterGroup() : L.layerGroup();

    markers.forEach((m) => {
      if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) return;

      const pinColor = safeHexColor(m.kind_color);
      const isKnowledge = m.content_layer === 'knowledge';
      const dot = document.createElement('span');
      dot.style.display = 'block';
      dot.style.width = isKnowledge ? '18px' : '15px';
      dot.style.height = isKnowledge ? '18px' : '15px';
      dot.style.borderRadius = '9999px';
      dot.style.backgroundColor = pinColor;
      dot.style.border = '2.5px solid #ffffff';
      dot.style.boxShadow = '0 2px 6px rgba(15, 23, 42, 0.35)';

      const icon = L.divIcon({
        className: 'kojaqom-map-pin',
        html: dot.outerHTML,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const marker = L.marker([m.lat, m.lng], { icon });
      const wrapper = document.createElement('div');
      wrapper.style.direction = 'rtl';
      wrapper.style.textAlign = 'right';
      wrapper.style.minWidth = '190px';

      if (m.kind_title_fa) {
        const kindTag = document.createElement('div');
        kindTag.textContent = m.kind_title_fa;
        kindTag.style.fontSize = '10px';
        kindTag.style.fontWeight = '700';
        kindTag.style.color = pinColor;
        kindTag.style.marginBottom = '2px';
        wrapper.appendChild(kindTag);
      }

      const titleEl = document.createElement('strong');
      titleEl.textContent = m.title;
      titleEl.style.display = 'block';
      titleEl.style.marginBottom = '4px';
      titleEl.style.fontSize = '13px';
      wrapper.appendChild(titleEl);

      const metaEl = document.createElement('div');
      metaEl.textContent = [m.neighborhood_name, m.category_name].filter(Boolean).join(' · ');
      metaEl.style.fontSize = '11px';
      metaEl.style.color = '#64748b';
      metaEl.style.marginBottom = '8px';
      wrapper.appendChild(metaEl);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = isKnowledge ? 'مطالعه پرونده مکان' : 'مشاهده صفحه مکان';
      btn.style.background = pinColor;
      btn.style.color = '#ffffff';
      btn.style.border = 'none';
      btn.style.borderRadius = '6px';
      btn.style.padding = '5px 10px';
      btn.style.fontSize = '11px';
      btn.style.cursor = 'pointer';
      btn.onclick = () => navigate(`/place/${m.slug}`);
      wrapper.appendChild(btn);

      marker.bindPopup(wrapper);
      group.addLayer(marker);
    });

    group.addTo(map);
    layerRef.current = group;

    if (markers.length === 1) {
      map.setView([markers[0].lat, markers[0].lng], 15);
    }
  }, [markers, navigate, pickerMode]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl border border-slate-200 overflow-hidden bg-slate-100`}
    />
  );
}
