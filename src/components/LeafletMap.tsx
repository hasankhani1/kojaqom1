import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L: any;
  }
}

export interface MapMarkerItem {
  id: number;
  slug: string;
  title: string;
  category_name?: string;
  neighborhood_name?: string;
  address?: string;
  lat: number;
  lng: number;
  rating?: number;
  is_open_now?: boolean;
}

interface LeafletMapProps {
  markers?: MapMarkerItem[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  pickerMode?: boolean;
  onPick?: (lat: number, lng: number) => void;
}

export function LeafletMap({
  markers = [],
  center = [34.6416, 50.8789],
  zoom = 13,
  heightClass = 'h-[480px]',
  pickerMode = false,
  onPick,
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layerRef = useRef<any>(null);
  const navigate = useNavigate();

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

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap',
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
      const marker = L.marker([m.lat, m.lng]);
      const wrapper = document.createElement('div');
      wrapper.style.direction = 'rtl';
      wrapper.style.textAlign = 'right';
      wrapper.style.minWidth = '180px';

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
      btn.textContent = 'مشاهده صفحه مکان';
      btn.style.background = '#0f766e';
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
