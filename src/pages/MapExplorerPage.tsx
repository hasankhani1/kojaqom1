import React, { useEffect, useMemo, useState } from 'react';
import { Layers, LocateFixed, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, faNum } from '../lib/api';
import { useSeoMeta } from '../lib/seo';
import { KindIconBadge } from '../components/KindIconBadge';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';

export function MapExplorerPage() {
  const { bootstrap } = useApp();
  const [markers, setMarkers] = useState<MapMarkerItem[]>([]);
  const [layer, setLayer] = useState<'' | 'knowledge' | 'commercial'>('');
  const [selectedKinds, setSelectedKinds] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [openNow, setOpenNow] = useState(false);
  const [center, setCenter] = useState<[number, number]>([34.6416, 50.8789]);
  const [geoMsg, setGeoMsg] = useState('');

  useSeoMeta({
    title: 'نقشه لایه‌ای شهر قم | کجاقم',
    description: 'نقشه هوشمند شهر قم با تفکیک لایه‌های اماکن مذهبی، بناهای تاریخی، مراکز فرهنگی، بوستان‌ها، اقامت و خدمات.',
    canonicalPath: '/map',
  });

  useEffect(() => {
    const params = new URLSearchParams();
    if (layer) params.set('layer', layer);
    if (selectedKinds.length > 0) params.set('kind', selectedKinds.join(','));
    if (openNow) params.set('open_now', '1');
    const qs = params.toString();
    void apiFetch<{ items: MapMarkerItem[] }>(`/api/places/map${qs ? `?${qs}` : ''}`).then((d) => setMarkers(d.items));
  }, [layer, selectedKinds, openNow]);

  const physicalKinds = useMemo(
    () => (bootstrap?.kinds || []).filter((k) => k.code !== 'online_business'),
    [bootstrap?.kinds]
  );

  const toggleKind = (code: string) => {
    setSelectedKinds((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const filtered = useMemo(() => {
    return markers.filter((m) => {
      if (q.trim() && !m.title.includes(q.trim()) && !(m.address || '').includes(q.trim())) return false;
      if (neighborhood && m.neighborhood_name !== neighborhood) return false;
      return true;
    });
  }, [markers, q, neighborhood]);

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
          <h1 className="text-2xl font-extrabold text-slate-900">نقشه لایه‌ای شهر قم</h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            نمایش {faNum(filtered.length)} نقطه فعال روی نقشه قم (تفکیک لایهٔ دانش شهر و خدمات شهری)
          </p>
        </div>
        <div className="flex items-center gap-3">
          {geoMsg && <span className="text-xs text-teal-800 font-medium">{geoMsg}</span>}
          <a
            href={`/api/places/geojson${selectedKinds.length ? `?kind=${encodeURIComponent(selectedKinds.join(','))}` : ''}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-slate-600 hover:text-teal-800 underline"
          >
            خروجی استاندارد GeoJSON
          </a>
        </div>
      </div>

      {/* Multi-layer Kind Toggles */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
            <Layers className="w-4 h-4 text-teal-700" />
            <span>لایه‌های نقشه:</span>
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
              {(
                [
                  { id: '', label: 'همه' },
                  { id: 'knowledge', label: 'مرجع دانش' },
                  { id: 'commercial', label: 'خدمات و کسب‌وکار' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLayer(t.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    layer === t.id ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {selectedKinds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedKinds([])}
              className="text-xs font-semibold text-rose-700 hover:underline"
            >
              نمایش همه انواع
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {physicalKinds.map((k) => {
            const active = selectedKinds.includes(k.code);
            return (
              <button
                key={k.id}
                type="button"
                onClick={() => toggleKind(k.code)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                }`}
              >
                <KindIconBadge icon={k.icon} color={active ? '#99f6e4' : k.color} className="w-3.5 h-3.5" />
                <span>{k.title_fa}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 items-center">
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

          <select
            value={neighborhood}
            onChange={(e) => setNeighborhood(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">همه محله‌ها</option>
            {bootstrap?.neighborhoods.map((n) => (
              <option key={n.id} value={n.name}>
                {n.name}
              </option>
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
      </div>

      <LeafletMap markers={filtered} center={center} zoom={13} heightClass="h-[560px]" />
    </div>
  );
}
