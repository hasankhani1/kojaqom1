import React, { useState, useRef } from 'react';
import { Place, EventItem } from '../../types';
import { getPlaceTypeMeta } from '../../utils/geoAndSearch';
import {
  MapPin,
  Landmark,
  Store,
  Briefcase,
  Calendar,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Compass,
} from 'lucide-react';

interface InteractiveQomMapProps {
  places: Place[];
  events?: EventItem[];
  routePlaces?: Place[];
  activePlaceId?: string | null;
  highlightedPlaceId?: string | null;
  centerCoords?: { lat: number; lng: number; label?: string } | null;
  radiusKm?: number;
  onSelectPlace?: (placeId: string) => void;
  onSelectEvent?: (event: EventItem) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  heightClass?: string;
}

const MIN_LAT = 34.565;
const MAX_LAT = 34.685;
const MIN_LNG = 50.795;
const MAX_LNG = 50.925;

export const InteractiveQomMap: React.FC<InteractiveQomMapProps> = ({
  places,
  events = [],
  routePlaces = [],
  activePlaceId,
  highlightedPlaceId,
  centerCoords,
  radiusKm,
  onSelectPlace,
  onSelectEvent,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
  heightClass = 'min-h-[420px]',
}) => {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const coordsToPercent = (lat: number, lng: number) => {
    const clampedLat = Math.min(Math.max(lat, MIN_LAT), MAX_LAT);
    const clampedLng = Math.min(Math.max(lng, MIN_LNG), MAX_LNG);
    const x = ((clampedLng - MIN_LNG) / (MAX_LNG - MIN_LNG)) * 100;
    const y = (1 - (clampedLat - MIN_LAT) / (MAX_LAT - MIN_LAT)) * 100;
    return {
      x: Math.max(5, Math.min(95, x)),
      y: Math.max(5, Math.min(95, y)),
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (pickerMode) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || pickerMode) return;
    setPanOffset({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pickerMode || !onPickCoords || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const lng = Number((MIN_LNG + relX * (MAX_LNG - MIN_LNG)).toFixed(4));
    const lat = Number((MAX_LAT - relY * (MAX_LAT - MIN_LAT)).toFixed(4));
    onPickCoords(lat, lng);
  };

  const renderPinIcon = (placeType: Place['placeType']) => {
    if (placeType === 'landmark') return <Landmark className="w-3.5 h-3.5" />;
    if (placeType === 'service') return <Briefcase className="w-3.5 h-3.5" />;
    return <Store className="w-3.5 h-3.5" />;
  };

  const centerPos = centerCoords ? coordsToPercent(centerCoords.lat, centerCoords.lng) : null;
  // Approximate radius scale on viewport (~13km horizontal span)
  const radiusPercent = radiusKm ? Math.min(45, (radiusKm / 12) * 100) : 0;

  // Spatial Marker Clustering when zoomed out (zoomLevel < 1.25) and more than 5 pins
  const { singles, clusters } = React.useMemo(() => {
    if (pickerMode || zoomLevel >= 1.25 || places.length <= 5) {
      return { singles: places, clusters: [] as Array<{ id: string; x: number; y: number; items: Place[] }> };
    }
    const threshold = 9; // percentage distance in map coordinate space
    const visited = new Set<string>();
    const outSingles: Place[] = [];
    const outClusters: Array<{ id: string; x: number; y: number; items: Place[] }> = [];

    places.forEach((p) => {
      if (visited.has(p.id)) return;
      if (p.id === activePlaceId || p.id === highlightedPlaceId) {
        visited.add(p.id);
        outSingles.push(p);
        return;
      }
      const pPos = coordsToPercent(p.lat, p.lng);
      const group = places.filter((other) => {
        if (visited.has(other.id)) return false;
        if (other.id === activePlaceId || other.id === highlightedPlaceId) return false;
        const oPos = coordsToPercent(other.lat, other.lng);
        return Math.hypot(pPos.x - oPos.x, pPos.y - oPos.y) <= threshold;
      });
      if (group.length >= 2) {
        group.forEach((g) => visited.add(g.id));
        const avgX = group.reduce((sum, g) => sum + coordsToPercent(g.lat, g.lng).x, 0) / group.length;
        const avgY = group.reduce((sum, g) => sum + coordsToPercent(g.lat, g.lng).y, 0) / group.length;
        outClusters.push({ id: `cluster-${p.id}`, x: avgX, y: avgY, items: group });
      } else {
        visited.add(p.id);
        outSingles.push(p);
      }
    });
    return { singles: outSingles, clusters: outClusters };
  }, [places, pickerMode, zoomLevel, activePlaceId, highlightedPlaceId]);

  return (
    <div
      ref={containerRef}
      onClick={handleMapClick}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      className={`relative w-full ${heightClass} bg-[#eef2f5] overflow-hidden select-none rounded-xl border border-slate-200 ${
        pickerMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <div
        style={{
          transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
          transformOrigin: 'center center',
        }}
        className="w-full h-full min-h-[inherit] relative transition-transform duration-150 ease-out"
      >
        {/* Qom City Vector Layer */}
        <svg className="w-full h-full absolute inset-0 opacity-90" viewBox="0 0 1000 700" preserveAspectRatio="none">
          <rect width="1000" height="700" fill="#f1f5f9" />
          <g stroke="#e2e8f0" strokeWidth="1">
            <line x1="200" y1="0" x2="200" y2="700" />
            <line x1="400" y1="0" x2="400" y2="700" />
            <line x1="600" y1="0" x2="600" y2="700" />
            <line x1="800" y1="0" x2="800" y2="700" />
            <line x1="0" y1="175" x2="1000" y2="175" />
            <line x1="0" y1="350" x2="1000" y2="350" />
            <line x1="0" y1="525" x2="1000" y2="525" />
          </g>

          {/* Qom Rood River */}
          <path
            d="M 120,0 C 260,180 340,320 480,450 C 580,540 680,620 780,700"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="22"
            strokeLinecap="round"
          />
          <path
            d="M 120,0 C 260,180 340,320 480,450 C 580,540 680,620 780,700"
            fill="none"
            stroke="#93c5fd"
            strokeWidth="9"
            strokeLinecap="round"
          />

          {/* Main Highways & Ring Road */}
          <circle cx="520" cy="330" r="235" fill="none" stroke="#cbd5e1" strokeWidth="5" strokeDasharray="6 4" />
          <path d="M 0,220 L 1000,480" stroke="#e2e8f0" strokeWidth="8" />
          <path d="M 300,0 L 700,700" stroke="#e2e8f0" strokeWidth="8" />
          <path d="M 850,0 L 250,700" stroke="#e2e8f0" strokeWidth="6" />

          {/* Neighborhood Labels */}
          <text x="640" y="255" fill="#0f766e" fontSize="14" fontWeight="bold" textAnchor="middle">
            حرم مطهر و بافت کهن
          </text>
          <text x="415" y="425" fill="#64748b" fontSize="13" fontWeight="600" textAnchor="middle">
            سالاریه
          </text>
          <text x="495" y="370" fill="#64748b" fontSize="13" fontWeight="600" textAnchor="middle">
            زنبیل‌آباد
          </text>
          <text x="510" y="330" fill="#64748b" fontSize="13" fontWeight="600" textAnchor="middle">
            بلوار امین
          </text>
          <text x="745" y="210" fill="#64748b" fontSize="13" fontWeight="600" textAnchor="middle">
            باجک
          </text>
          <text x="120" y="610" fill="#64748b" fontSize="13" fontWeight="600" textAnchor="middle">
            پردیسان
          </text>

          {/* Editorial / Tour Itinerary Route Polyline */}
          {!pickerMode && routePlaces.length > 1 && (
            <polyline
              fill="none"
              stroke="#0f766e"
              strokeWidth="4"
              strokeDasharray="8 6"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={routePlaces
                .map((rp) => {
                  const pt = coordsToPercent(rp.lat, rp.lng);
                  return `${(pt.x / 100) * 1000},${(pt.y / 100) * 700}`;
                })
                .join(' ')}
            />
          )}
        </svg>

        {/* Proximity Radius Circle */}
        {centerPos && radiusPercent > 0 && (
          <div
            style={{
              left: `${centerPos.x}%`,
              top: `${centerPos.y}%`,
              width: `${radiusPercent * 2}%`,
              height: `${radiusPercent * 2.4}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-teal-500/70 bg-teal-500/10 pointer-events-none"
          />
        )}

        {/* Center Marker (if custom center without a placeId, e.g. Neighborhood or User Location) */}
        {centerPos && centerCoords?.label && !pickerMode && (
          <div
            style={{ left: `${centerPos.x}%`, top: `${centerPos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
          >
            <div className="px-2 py-0.5 rounded bg-teal-900/90 text-white text-[10px] font-bold shadow">
              {centerCoords.label}
            </div>
          </div>
        )}

        {/* Clustered Markers */}
        {!pickerMode &&
          clusters.map((cluster) => (
            <button
              key={cluster.id}
              type="button"
              style={{ left: `${cluster.x}%`, top: `${cluster.y}%` }}
              onClick={(e) => {
                e.stopPropagation();
                setZoomLevel(1.5);
              }}
              title={`${cluster.items.length} مکان در این محدوده (کلیک برای باز کردن)`}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-teal-800 hover:bg-teal-900 text-white border-2 border-white shadow-lg flex flex-col items-center justify-center transition-transform hover:scale-110"
            >
              <span className="text-xs font-black tabular-nums leading-none">
                {cluster.items.length.toLocaleString('fa-IR')}
              </span>
              <span className="text-[8px] text-teal-100 leading-none mt-0.5">مکان</span>
            </button>
          ))}

        {/* Single Place Pins */}
        {!pickerMode &&
          singles.map((p) => {
            const pos = coordsToPercent(p.lat, p.lng);
            const isSelected = p.id === activePlaceId;
            const isHovered = p.id === highlightedPlaceId;
            const meta = getPlaceTypeMeta(p.placeType);
            const routeIdx = routePlaces.findIndex((rp) => rp.id === p.id);

            return (
              <div
                key={p.id}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPlace?.(p.id);
                }}
                className={`absolute -translate-x-1/2 -translate-y-full cursor-pointer transition-transform duration-200 ${
                  isSelected || isHovered ? 'scale-115 z-30' : 'hover:scale-110 z-10'
                }`}
              >
                <div className="relative flex flex-col items-center">
                  <div
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold shadow-md whitespace-nowrap mb-1 transition-all ${
                      isSelected || isHovered
                        ? 'bg-slate-900 text-white ring-2 ring-teal-400'
                        : p.isPromoted
                        ? 'bg-amber-50 text-amber-900 border border-amber-300'
                        : 'bg-white/95 text-slate-800 border border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {routeIdx >= 0 ? `${routeIdx + 1}. ` : ''}
                    {p.title}
                  </div>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shadow-lg text-white ${
                      isSelected
                        ? 'bg-slate-900 ring-2 ring-teal-400'
                        : p.isPromoted
                        ? `${meta.pinBg} ring-2 ring-amber-400`
                        : meta.pinBg
                    }`}
                  >
                    {routeIdx >= 0 ? (
                      <span className="text-[11px] font-black tabular-nums">{routeIdx + 1}</span>
                    ) : (
                      renderPinIcon(p.placeType)
                    )}
                  </div>
                </div>
              </div>
            );
          })}

        {/* Event Pins */}
        {!pickerMode &&
          events.map((ev) => {
            const pos = coordsToPercent(ev.lat, ev.lng);
            return (
              <div
                key={ev.id}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEvent?.(ev);
                }}
                className="absolute -translate-x-1/2 -translate-y-full cursor-pointer hover:scale-110 transition-transform z-20"
                title={ev.title}
              >
                <div className="flex flex-col items-center">
                  <div className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-700 text-white shadow mb-1 whitespace-nowrap">
                    رویداد: {ev.title.slice(0, 20)}...
                  </div>
                  <div className="w-7 h-7 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg border-2 border-white">
                    <Calendar className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            );
          })}

        {/* Picker Pin */}
        {pickerMode && pickedCoords && (
          <div
            style={{
              left: `${coordsToPercent(pickedCoords.lat, pickedCoords.lng).x}%`,
              top: `${coordsToPercent(pickedCoords.lat, pickedCoords.lng).y}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-full z-30 pointer-events-none"
          >
            <div className="flex flex-col items-center">
              <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold mb-1">
                موقعیت انتخابی
              </span>
              <div className="w-8 h-8 rounded-full bg-teal-700 text-white flex items-center justify-center shadow-xl border-2 border-white">
                <MapPin className="w-4 h-4" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      {!pickerMode && (
        <div className="absolute top-3 right-3 flex flex-col gap-1 z-30">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomLevel((z) => Math.min(2.2, Number((z + 0.2).toFixed(1))));
            }}
            className="p-1.5 bg-white/95 hover:bg-white rounded-lg border border-slate-200 text-slate-700 shadow-sm"
            aria-label="بزرگ‌نمایی"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomLevel((z) => Math.max(0.8, Number((z - 0.2).toFixed(1))));
            }}
            className="p-1.5 bg-white/95 hover:bg-white rounded-lg border border-slate-200 text-slate-700 shadow-sm"
            aria-label="کوچک‌نمایی"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomLevel(1);
              setPanOffset({ x: 0, y: 0 });
            }}
            className="p-1.5 bg-white/95 hover:bg-white rounded-lg border border-slate-200 text-slate-700 shadow-sm"
            aria-label="بازنشانی نقشه"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Legend / Mode Indicator */}
      <div className="absolute bottom-3 right-3 px-2.5 py-1.5 bg-white/95 backdrop-blur-md rounded-lg border border-slate-200 shadow-xs flex flex-wrap items-center gap-3 text-[10px] text-slate-700 z-30">
        {pickerMode ? (
          <span className="font-semibold text-teal-800 flex items-center gap-1">
            <Compass className="w-3.5 h-3.5" />
            <span>برای ثبت مختصات دقیق روی نقشه قم کلیک کنید</span>
          </span>
        ) : (
          <>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
              <span>جاذبه دیدنی</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-700" />
              <span>کسب‌وکار</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
              <span>خدمت شهری</span>
            </span>
            {events.length > 0 && (
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                <span>رویداد</span>
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};
