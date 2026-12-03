import React, { useEffect, useMemo, useState } from 'react';
import { LocateFixed, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, faNum } from '../lib/api';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';

export function MapExplorerPage() {
  const { bootstrap } = useApp();
  const [markers, setMarkers] = useState<MapMarkerItem[]>([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [openNow, setOpenNow] = useState(false);
  const [center, setCenter] = useState<[number, number]>([34.6416, 50.8789]);
  const [geoMsg, setGeoMsg] = useState('');

  useEffect(() => {
    void apiFetch<{ items: MapMarkerItem[] }>('/api/places/map').then((d) => setMarkers(d.items));
  }, []);

  const filtered = useMemo(() => {
    return markers.filter((m) => {
      if (q.trim() && !m.title.includes(q.trim()) && !(m.address || '').includes(q.trim())) return false;
      if (category && m.category_name !== category) return false;
      if (neighborhood && m.neighborhood_name !== neighborhood) return false;
      if (openNow && !m.is_open_now) return false;
      return true;
    });
  }, [markers, q, category, neighborhood, openNow]);

  const handleLocate = () => {
    if (!navigator.geolocation) {
      setGeoMsg('مرورگر شما از موقعیت‌یابی پشتیبانی نمی‌کند.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter([pos.coords.latitude, pos.coords.longitude]);
        setGeoMsg('موقعیت شما شناسایی شد.');
      },
      () => setGeoMsg('دسترسی به موقعیت مکانی داده نشد.')
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">نقشه هوشمند مکان‌ها و اصناف شهر قم</h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            نمایش {faNum(filtered.length)} مکان فعال روی نقشه
          </p>
        </div>
        {geoMsg && <span className="text-xs text-teal-800 font-medium">{geoMsg}</span>}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو روی نقشه..."
            className="w-full pr-9 pl-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
          <option value="">همه دسته‌ها</option>
          {bootstrap?.categories.map((c) => (
            <option key={c.id} value={c.name}>{c.name}</option>
          ))}
        </select>

        <select value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
          <option value="">همه محله‌ها</option>
          {bootstrap?.neighborhoods.map((n) => (
            <option key={n.id} value={n.name}>{n.name}</option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer px-2">
          <input type="checkbox" checked={openNow} onChange={(e) => setOpenNow(e.target.checked)} className="accent-teal-700" />
          <span>فقط اکنون باز</span>
        </label>

        <button
          type="button"
          onClick={handleLocate}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
        >
          <LocateFixed className="w-4 h-4" />
          مکان من
        </button>
      </div>

      <LeafletMap markers={filtered} center={center} zoom={13} heightClass="h-[560px]" />
    </div>
  );
}
