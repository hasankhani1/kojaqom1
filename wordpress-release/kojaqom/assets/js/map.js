/**
 * KojaQom Dual-Engine Interactive Map Runtime v2.8.0:
 * - Engine 1: Bundled Leaflet + MarkerCluster (supports Online OSM, Self-Hosted Offline Local, Hybrid Fallback, Custom XYZ)
 * - Engine 2: KojaQom Native Offline Tile Engine (`native_offline` — 100% independent of Leaflet!)
 *   - Web Mercator (EPSG:3857) XYZ tiles so every saved WGS84 (lat/lng) pin remains 100% accurate across engine switches & map updates
 *   - Smooth drag/touch panning, wheel & +/- zoom, Qom province bounds clamping, Golden VIP & Teal pins, RTL popups, and Pin Picker
 */
(function () {
  'use strict';

  const cfg = window.kojaqomData || { restUrl: '/wp-json/kojaqom/v1/', defaultLat: 34.6416, defaultLng: 50.8789 };
  const mcfg = Object.assign(
    {
      engine: 'leaflet',
      source: 'leaflet_osm',
      tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      fallbackUrl: '',
      attribution: '© OpenStreetMap contributors',
      minZoom: 8,
      maxZoom: 18,
      defaultZoom: 13,
      restrictBounds: false,
      bounds: { south: 34.14, north: 35.06, west: 50.08, east: 51.56 },
    },
    cfg.mapConfig || {}
  );

  const useNative = mcfg.engine === 'native_offline' || typeof window.L === 'undefined';

  function formatTileUrl(template, z, x, y) {
    const subs = ['a', 'b', 'c'];
    const s = subs[Math.abs(x + y) % 3];
    return String(template || '')
      .replace('{s}', s)
      .replace('{z}', String(z))
      .replace('{x}', String(x))
      .replace('{y}', String(y));
  }

  function clampZoom(z) {
    const minZ = Number(mcfg.minZoom || 8);
    const maxZ = Number(mcfg.maxZoom || 18);
    return Math.max(minZ, Math.min(maxZ, Math.round(z)));
  }

  function buildPopupNode(item) {
    const wrap = document.createElement('div');
    wrap.style.direction = 'rtl';
    wrap.style.textAlign = 'right';
    wrap.style.minWidth = '190px';

    if (item.is_promoted || Number(item.active_offers_count || 0) > 0) {
      const topBadges = document.createElement('div');
      topBadges.style.display = 'flex';
      topBadges.style.flexWrap = 'wrap';
      topBadges.style.gap = '4px';
      topBadges.style.marginBottom = '4px';
      if (item.is_promoted) {
        const badge = document.createElement('span');
        badge.className = 'kq-badge kq-badge-amber';
        badge.textContent = '★ جایگاه ویژه VIP';
        topBadges.appendChild(badge);
      }
      if (Number(item.active_offers_count || 0) > 0) {
        const offBadge = document.createElement('span');
        offBadge.className = 'kq-badge kq-badge-rose';
        offBadge.textContent = '🏷 دارای تخفیف فعال';
        topBadges.appendChild(offBadge);
      }
      wrap.appendChild(topBadges);
    }

    const titleRow = document.createElement('div');
    titleRow.style.display = 'flex';
    titleRow.style.alignItems = 'center';
    titleRow.style.flexWrap = 'wrap';
    titleRow.style.gap = '4px';

    const title = document.createElement('strong');
    title.textContent = item.title || '';
    titleRow.appendChild(title);

    if (item.blue_tick) {
      const bTick = document.createElement('span');
      bTick.className = 'kq-badge kq-badge-blue';
      bTick.style.padding = '1px 6px';
      bTick.style.fontSize = '11px';
      bTick.title = 'کسب‌وکار تاییدشده کجاقم (تیک آبی)';
      bTick.textContent = '✓ تاییدشده';
      titleRow.appendChild(bTick);
    }
    if (item.gold_tick) {
      const gTick = document.createElement('span');
      gTick.className = 'kq-badge kq-badge-gold';
      gTick.style.padding = '1px 6px';
      gTick.style.fontSize = '11px';
      gTick.title = 'نشان طلایی ویژه کجاقم';
      gTick.textContent = '★ طلایی';
      titleRow.appendChild(gTick);
    }
    wrap.appendChild(titleRow);

    const commentsCount = Number(item.comments_count || 0);
    const ratingVal = Number(item.rating || 0);
    const hasRating = ratingVal >= 1;
    if (item.neighborhood || hasRating || commentsCount > 0) {
      const metaRow = document.createElement('div');
      metaRow.style.display = 'flex';
      metaRow.style.alignItems = 'center';
      metaRow.style.flexWrap = 'wrap';
      metaRow.style.gap = '8px';
      metaRow.style.marginTop = '4px';
      metaRow.style.fontSize = '12px';
      metaRow.style.color = '#64748b';

      if (item.neighborhood) {
        const hoodSpan = document.createElement('span');
        hoodSpan.textContent = item.neighborhood;
        metaRow.appendChild(hoodSpan);
      }

      if (hasRating) {
        const ratingSpan = document.createElement('strong');
        ratingSpan.className = 'kq-rating';
        ratingSpan.textContent = '★ ' + ratingVal.toFixed(1);
        metaRow.appendChild(ratingSpan);
      }

      if (commentsCount > 0) {
        const utils = window.kojaqomUtils;
        if (utils && typeof utils.createCommentBadge === 'function') {
          metaRow.appendChild(utils.createCommentBadge(commentsCount));
        } else {
          const faCount = String(commentsCount).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[Number(d)]; });
          const cSpan = document.createElement('span');
          cSpan.className = 'kq-card-comments';
          cSpan.title = faCount + ' دیدگاه ثبت‌شده';
          cSpan.textContent = faCount + ' دیدگاه';
          metaRow.appendChild(cSpan);
        }
      }

      wrap.appendChild(metaRow);
    }

    if (item.url) {
      const link = document.createElement('a');
      link.href = item.url;
      link.textContent = 'مشاهده صفحه مکان ←';
      link.style.display = 'inline-block';
      link.style.marginTop = '6px';
      link.style.color = '#0f766e';
      link.style.fontWeight = '700';
      wrap.appendChild(link);
    }

    return wrap;
  }

  // =========================================================================
  // KojaQom Native Offline Tile Map Engine (Pure Vanilla JS — Zero Leaflet!)
  // =========================================================================
  function KojaQomNativeMap(el, opts) {
    this.el = el;
    this.opts = Object.assign({ scrollWheelZoom: true }, opts || {});
    this.lat = Number(cfg.defaultLat || 34.6416);
    this.lng = Number(cfg.defaultLng || 50.8789);
    this.zoom = clampZoom(Number(mcfg.defaultZoom || 13));
    this.markers = [];
    this.listeners = { moveend: [], click: [] };
    this.activePopup = null;
    this._dragging = false;
    this._moved = false;
    this._startX = 0;
    this._startY = 0;
    this._startPx = null;

    el.textContent = '';
    el.classList.add('kq-nmap-root');
    el.setAttribute('dir', 'ltr');

    this.tileLayer = document.createElement('div');
    this.tileLayer.className = 'kq-nmap-tiles';
    this.markerLayer = document.createElement('div');
    this.markerLayer.className = 'kq-nmap-markers';
    this.popupLayer = document.createElement('div');
    this.popupLayer.className = 'kq-nmap-popup-layer';

    this.controls = document.createElement('div');
    this.controls.className = 'kq-nmap-controls';
    const zoomIn = document.createElement('button');
    zoomIn.type = 'button';
    zoomIn.className = 'kq-nmap-ctrl-btn';
    zoomIn.setAttribute('aria-label', 'بزرگ‌نمایی');
    zoomIn.textContent = '+';
    const zoomOut = document.createElement('button');
    zoomOut.type = 'button';
    zoomOut.className = 'kq-nmap-ctrl-btn';
    zoomOut.setAttribute('aria-label', 'کوچک‌نمایی');
    zoomOut.textContent = '−';
    this.controls.appendChild(zoomIn);
    this.controls.appendChild(zoomOut);

    const attr = document.createElement('div');
    attr.className = 'kq-nmap-attr';
    attr.textContent = mcfg.attribution || '© KojaQom Offline Map';

    el.appendChild(this.tileLayer);
    el.appendChild(this.markerLayer);
    el.appendChild(this.popupLayer);
    el.appendChild(this.controls);
    el.appendChild(attr);

    const self = this;
    zoomIn.addEventListener('click', function (e) {
      e.stopPropagation();
      self.setView([self.lat, self.lng], self.zoom + 1);
      self._emit('moveend');
    });
    zoomOut.addEventListener('click', function (e) {
      e.stopPropagation();
      self.setView([self.lat, self.lng], self.zoom - 1);
      self._emit('moveend');
    });

    function onDragStart(clientX, clientY, target) {
      if (target && (target.closest('.kq-nmap-controls') || target.closest('.kq-nmap-popup'))) return;
      self._dragging = true;
      self._moved = false;
      self._startX = clientX;
      self._startY = clientY;
      self._startPx = self.project(self.lat, self.lng, self.zoom);
      el.classList.add('is-dragging');
    }

    function onDragMove(clientX, clientY) {
      if (!self._dragging || !self._startPx) return;
      const dx = clientX - self._startX;
      const dy = clientY - self._startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) self._moved = true;
      const ll = self.unproject(self._startPx.x - dx, self._startPx.y - dy, self.zoom);
      self._applyCenter(ll.lat, ll.lng);
      self.render();
    }

    function onDragEnd() {
      if (!self._dragging) return;
      self._dragging = false;
      el.classList.remove('is-dragging');
      if (self._moved) {
        self._emit('moveend');
      }
    }

    el.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      onDragStart(e.clientX, e.clientY, e.target);
    });
    window.addEventListener('mousemove', function (e) {
      if (self._dragging) onDragMove(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', onDragEnd);

    el.addEventListener('touchstart', function (e) {
      if (e.touches.length === 1) {
        onDragStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
      }
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (self._dragging && e.touches.length === 1) {
        onDragMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });
    el.addEventListener('touchend', onDragEnd);

    if (this.opts.scrollWheelZoom) {
      el.addEventListener('wheel', function (e) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        const nextZ = clampZoom(self.zoom + delta);
        if (nextZ !== self.zoom) {
          self.zoom = nextZ;
          self.render();
          self._emit('moveend');
        }
      }, { passive: false });
    }

    el.addEventListener('click', function (e) {
      if (self._moved) {
        self._moved = false;
        return;
      }
      if (e.target.closest('.kq-nmap-controls') || e.target.closest('.kq-nmap-popup') || e.target.closest('.kq-nmap-pin')) {
        return;
      }
      self.closePopup();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const cPx = self.project(self.lat, self.lng, self.zoom);
      const worldX = cPx.x + (cx - rect.width / 2);
      const worldY = cPx.y + (cy - rect.height / 2);
      const ll = self.unproject(worldX, worldY, self.zoom);
      self._emit('click', { latlng: ll });
    });
  }

  KojaQomNativeMap.prototype.project = function (lat, lng, z) {
    const scale = 256 * Math.pow(2, z);
    const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
    const sinLat = Math.sin((clampedLat * Math.PI) / 180);
    const x = ((lng + 180) / 360) * scale;
    const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
    return { x: x, y: y };
  };

  KojaQomNativeMap.prototype.unproject = function (x, y, z) {
    const scale = 256 * Math.pow(2, z);
    const lng = (x / scale) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * y) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat: lat, lng: lng };
  };

  KojaQomNativeMap.prototype._applyCenter = function (lat, lng) {
    let clat = Math.max(-85, Math.min(85, Number(lat) || 34.6416));
    let clng = Math.max(-180, Math.min(180, Number(lng) || 50.8789));
    if (mcfg.restrictBounds && mcfg.bounds) {
      clat = Math.max(Number(mcfg.bounds.south), Math.min(Number(mcfg.bounds.north), clat));
      clng = Math.max(Number(mcfg.bounds.west), Math.min(Number(mcfg.bounds.east), clng));
    }
    this.lat = clat;
    this.lng = clng;
  };

  KojaQomNativeMap.prototype.setView = function (latlng, zoom) {
    this._applyCenter(latlng[0], latlng[1]);
    if (typeof zoom === 'number') {
      this.zoom = clampZoom(zoom);
    }
    this.render();
    return this;
  };

  KojaQomNativeMap.prototype.getZoom = function () {
    return this.zoom;
  };

  KojaQomNativeMap.prototype.getBounds = function () {
    const w = this.el.clientWidth || 600;
    const h = this.el.clientHeight || 400;
    const cPx = this.project(this.lat, this.lng, this.zoom);
    const nw = this.unproject(cPx.x - w / 2, cPx.y - h / 2, this.zoom);
    const se = this.unproject(cPx.x + w / 2, cPx.y + h / 2, this.zoom);
    return {
      getNorth: function () { return nw.lat; },
      getSouth: function () { return se.lat; },
      getWest: function () { return nw.lng; },
      getEast: function () { return se.lng; },
    };
  };

  KojaQomNativeMap.prototype.on = function (ev, fn) {
    if (this.listeners[ev]) this.listeners[ev].push(fn);
  };

  KojaQomNativeMap.prototype._emit = function (ev, payload) {
    (this.listeners[ev] || []).forEach(function (fn) { fn(payload); });
  };

  KojaQomNativeMap.prototype.invalidateSize = function () {
    this.render();
  };

  KojaQomNativeMap.prototype.clearMarkers = function () {
    this.markers = [];
    this.closePopup();
    this.renderMarkers();
  };

  KojaQomNativeMap.prototype.addMarker = function (lat, lng, opts) {
    const m = {
      lat: Number(lat),
      lng: Number(lng),
      isPromoted: Boolean(opts && opts.isPromoted),
      popupNode: opts && opts.popupNode ? opts.popupNode : null,
      openDefault: Boolean(opts && opts.openDefault),
    };
    this.markers.push(m);
    this.renderMarkers();
    if (m.openDefault && m.popupNode) {
      this.openPopup(m);
    }
    return m;
  };

  KojaQomNativeMap.prototype.openPopup = function (marker) {
    this.closePopup();
    if (!marker || !marker.popupNode) return;
    this.activePopup = marker;
    const box = document.createElement('div');
    box.className = 'kq-nmap-popup';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'kq-nmap-popup-close';
    closeBtn.textContent = '×';
    const self = this;
    closeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      self.closePopup();
    });
    box.appendChild(closeBtn);
    box.appendChild(marker.popupNode.cloneNode(true));
    this.popupLayer.appendChild(box);
    this.positionPopup();
  };

  KojaQomNativeMap.prototype.closePopup = function () {
    this.activePopup = null;
    this.popupLayer.textContent = '';
  };

  KojaQomNativeMap.prototype.positionPopup = function () {
    if (!this.activePopup || !this.popupLayer.firstChild) return;
    const w = this.el.clientWidth || 600;
    const h = this.el.clientHeight || 400;
    const cPx = this.project(this.lat, this.lng, this.zoom);
    const mPx = this.project(this.activePopup.lat, this.activePopup.lng, this.zoom);
    const sx = w / 2 + (mPx.x - cPx.x);
    const sy = h / 2 + (mPx.y - cPx.y);
    const pop = this.popupLayer.firstChild;
    pop.style.left = Math.round(sx) + 'px';
    pop.style.top = Math.round(sy - 36) + 'px';
  };

  KojaQomNativeMap.prototype.renderMarkers = function () {
    const w = this.el.clientWidth || 600;
    const h = this.el.clientHeight || 400;
    const cPx = this.project(this.lat, this.lng, this.zoom);
    this.markerLayer.textContent = '';
    const self = this;

    this.markers.forEach(function (m) {
      const mPx = self.project(m.lat, m.lng, self.zoom);
      const sx = w / 2 + (mPx.x - cPx.x);
      const sy = h / 2 + (mPx.y - cPx.y);
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kq-nmap-pin ' + (m.isPromoted ? 'kq-pin-vip' : 'kq-pin-std');
      btn.style.left = Math.round(sx) + 'px';
      btn.style.top = Math.round(sy) + 'px';
      btn.style.zIndex = m.isPromoted ? '20' : '10';
      const glyph = document.createElement('span');
      glyph.textContent = m.isPromoted ? '★' : '●';
      btn.appendChild(glyph);
      if (m.popupNode) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          self.openPopup(m);
        });
      }
      self.markerLayer.appendChild(btn);
    });

    this.positionPopup();
  };

  KojaQomNativeMap.prototype.render = function () {
    const w = this.el.clientWidth || 600;
    const h = this.el.clientHeight || 400;
    const z = this.zoom;
    const cPx = this.project(this.lat, this.lng, z);
    const topLeftX = cPx.x - w / 2;
    const topLeftY = cPx.y - h / 2;

    const minTX = Math.floor(topLeftX / 256);
    const maxTX = Math.floor((topLeftX + w) / 256);
    const minTY = Math.floor(topLeftY / 256);
    const maxTY = Math.floor((topLeftY + h) / 256);
    const maxIdx = Math.pow(2, z) - 1;

    this.tileLayer.textContent = '';
    for (let tx = minTX; tx <= maxTX; tx++) {
      for (let ty = minTY; ty <= maxTY; ty++) {
        if (tx < 0 || ty < 0 || tx > maxIdx || ty > maxIdx) continue;
        const img = document.createElement('img');
        img.className = 'kq-nmap-tile';
        img.alt = '';
        img.draggable = false;
        img.style.left = Math.round(tx * 256 - topLeftX) + 'px';
        img.style.top = Math.round(ty * 256 - topLeftY) + 'px';
        img.src = formatTileUrl(mcfg.tileUrl, z, tx, ty);
        if (mcfg.fallbackUrl) {
          img.onerror = (function (tz, ttx, tty) {
            return function () {
              if (this.dataset.kqFb) {
                this.style.opacity = '0.15';
                return;
              }
              this.dataset.kqFb = '1';
              this.src = formatTileUrl(mcfg.fallbackUrl, tz, ttx, tty);
            };
          })(z, tx, ty);
        } else {
          img.onerror = function () {
            this.style.opacity = '0.12';
          };
        }
        this.tileLayer.appendChild(img);
      }
    }

    this.renderMarkers();
  };

  // =========================================================================
  // Unified Map Factory (Leaflet OR Native Offline Engine)
  // =========================================================================
  function createLeafletMap(el, lat, lng, zoom, opts) {
    const mapOpts = Object.assign(
      {
        minZoom: Number(mcfg.minZoom || 8),
        maxZoom: Number(mcfg.maxZoom || 18),
      },
      opts || {}
    );
    if (mcfg.restrictBounds && mcfg.bounds) {
      mapOpts.maxBounds = [
        [Number(mcfg.bounds.south), Number(mcfg.bounds.west)],
        [Number(mcfg.bounds.north), Number(mcfg.bounds.east)],
      ];
    }
    const map = L.map(el, mapOpts).setView([lat, lng], clampZoom(zoom));
    const layer = L.tileLayer(mcfg.tileUrl || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      minZoom: mapOpts.minZoom,
      maxZoom: mapOpts.maxZoom,
      attribution: mcfg.attribution || '&copy; OpenStreetMap contributors',
    }).addTo(map);
    if (mcfg.fallbackUrl) {
      layer.on('tileerror', function (ev) {
        const tile = ev.tile;
        if (!tile || tile.dataset.kqFb) return;
        tile.dataset.kqFb = '1';
        const c = ev.coords;
        tile.src = formatTileUrl(mcfg.fallbackUrl, c.z, c.x, c.y);
      });
    }
    return map;
  }

  function makeLeafletPinIcon(isPromoted) {
    return L.divIcon({
      className: isPromoted ? 'kq-pin-vip' : 'kq-pin-std',
      html: isPromoted ? '<span>★</span>' : '<span>●</span>',
      iconSize: isPromoted ? [34, 34] : [26, 26],
      iconAnchor: isPromoted ? [17, 34] : [13, 26],
      popupAnchor: [0, -28],
    });
  }

  // 1. Single Place / Event Map.
  const singleEl = document.getElementById('kojaqom-single-map');
  if (singleEl) {
    const lat = parseFloat(singleEl.getAttribute('data-lat') || cfg.defaultLat);
    const lng = parseFloat(singleEl.getAttribute('data-lng') || cfg.defaultLng);
    const title = singleEl.getAttribute('data-title') || 'قم';
    if (useNative) {
      const map = new KojaQomNativeMap(singleEl);
      map.setView([lat, lng], clampZoom(15));
      map.addMarker(lat, lng, { isPromoted: false, popupNode: buildPopupNode({ title: title }), openDefault: true });
    } else {
      const map = createLeafletMap(singleEl, lat, lng, 15);
      const marker = L.marker([lat, lng], { icon: makeLeafletPinIcon(false) }).addTo(map);
      marker.bindPopup(buildPopupNode({ title: title })).openPopup();
    }
  }

  // 2. Full Interactive Clustered / Offline Map ([kojaqom_map]).
  const mainMapEl = document.getElementById('kojaqom-interactive-map');
  if (mainMapEl) {
    const map = useNative
      ? new KojaQomNativeMap(mainMapEl).setView([cfg.defaultLat, cfg.defaultLng], Number(mcfg.defaultZoom || 13))
      : createLeafletMap(mainMapEl, cfg.defaultLat, cfg.defaultLng, Number(mcfg.defaultZoom || 13));

    const cluster = !useNative
      ? (typeof L.markerClusterGroup === 'function' ? L.markerClusterGroup() : L.layerGroup())
      : null;
    if (cluster) map.addLayer(cluster);

    const qInput = document.getElementById('kq-map-q');
    const catSelect = document.getElementById('kq-map-cat');
    const hoodSelect = document.getElementById('kq-map-hood');
    const openNowCheck = document.getElementById('kq-map-open-now');
    const countEl = document.getElementById('kq-map-count');
    const locateBtn = document.getElementById('kq-map-locate');
    const resetBtn = document.getElementById('kq-map-reset');

    let userLat = null;
    let userLng = null;
    let activeAbort = null;
    let debounceTimer = null;

    async function loadPlaces() {
      if (activeAbort && typeof activeAbort.abort === 'function') {
        activeAbort.abort();
      }
      activeAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;

      const params = new URLSearchParams();
      params.set('per_page', '250');
      if (qInput && qInput.value.trim()) params.set('q', qInput.value.trim());
      if (catSelect && catSelect.value) params.set('category', catSelect.value);
      if (hoodSelect && hoodSelect.value) params.set('neighborhood', hoodSelect.value);
      if (openNowCheck && openNowCheck.checked) params.set('open_now', '1');
      if (userLat !== null && userLng !== null) {
        params.set('lat', String(userLat));
        params.set('lng', String(userLng));
        params.set('radius', '25');
      } else if (map.getZoom() >= 14) {
        const b = map.getBounds();
        params.set('min_lat', b.getSouth().toFixed(6));
        params.set('max_lat', b.getNorth().toFixed(6));
        params.set('min_lng', b.getWest().toFixed(6));
        params.set('max_lng', b.getEast().toFixed(6));
      }

      try {
        const res = await fetch(cfg.restUrl + 'places?' + params.toString(), activeAbort ? { signal: activeAbort.signal } : undefined);
        const data = await res.json().catch(function () { return { items: [] }; });
        const items = Array.isArray(data.items) ? data.items : [];

        if (useNative) {
          map.clearMarkers();
          items.forEach(function (item) {
            map.addMarker(item.lat, item.lng, {
              isPromoted: Boolean(item.is_promoted),
              popupNode: buildPopupNode(item),
            });
          });
        } else {
          cluster.clearLayers();
          items.forEach(function (item) {
            const isVip = Boolean(item.is_promoted);
            const m = L.marker([item.lat, item.lng], {
              icon: makeLeafletPinIcon(isVip),
              zIndexOffset: isVip ? 500 : 0,
            });
            m.bindPopup(buildPopupNode(item));
            cluster.addLayer(m);
          });
        }

        if (countEl) {
          const total = typeof data.total === 'number' && data.total > items.length ? ' (از ' + data.total + ')' : '';
          countEl.textContent = items.length + ' مکان روی نقشه' + total;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    if (qInput) {
      qInput.addEventListener('input', function () {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(loadPlaces, 300);
      });
    }
    if (catSelect) catSelect.addEventListener('change', loadPlaces);
    if (hoodSelect) hoodSelect.addEventListener('change', loadPlaces);
    if (openNowCheck) openNowCheck.addEventListener('change', loadPlaces);
    if (locateBtn && navigator.geolocation) {
      locateBtn.addEventListener('click', function () {
        navigator.geolocation.getCurrentPosition(function (pos) {
          userLat = pos.coords.latitude;
          userLng = pos.coords.longitude;
          map.setView([userLat, userLng], 14);
          loadPlaces();
        });
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (qInput) qInput.value = '';
        if (catSelect) catSelect.value = '';
        if (hoodSelect) hoodSelect.value = '';
        if (openNowCheck) openNowCheck.checked = false;
        userLat = null;
        userLng = null;
        map.setView([cfg.defaultLat, cfg.defaultLng], Number(mcfg.defaultZoom || 13));
        loadPlaces();
      });
    }

    let moveTimer = null;
    let lastWasBounded = false;
    map.on('moveend', function () {
      const isBounded = userLat === null && userLng === null && map.getZoom() >= 14;
      if (!isBounded && !lastWasBounded) return;
      lastWasBounded = isBounded;
      clearTimeout(moveTimer);
      moveTimer = setTimeout(loadPlaces, 350);
    });

    loadPlaces();
  }

  // 3. Homepage Mini Map Teaser (featured places first, capped at 24).
  const homeMapEl = document.getElementById('kojaqom-home-map');
  if (homeMapEl) {
    const map = useNative
      ? new KojaQomNativeMap(homeMapEl, { scrollWheelZoom: false }).setView([cfg.defaultLat, cfg.defaultLng], 12)
      : createLeafletMap(homeMapEl, cfg.defaultLat, cfg.defaultLng, 12, { scrollWheelZoom: false });

    const renderMiniMarkers = function (items) {
      items.forEach(function (item) {
        const isVip = Boolean(item.is_promoted);
        if (useNative) {
          map.addMarker(item.lat, item.lng, { isPromoted: isVip, popupNode: buildPopupNode(item) });
        } else {
          L.marker([item.lat, item.lng], {
            icon: makeLeafletPinIcon(isVip),
            zIndexOffset: isVip ? 500 : 0,
          }).addTo(map).bindPopup(buildPopupNode(item));
        }
      });
    };

    fetch(cfg.restUrl + 'places?per_page=24&featured=1')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        const items = Array.isArray(data.items) ? data.items : [];
        if (items.length > 0) {
          renderMiniMarkers(items);
          return null;
        }
        return fetch(cfg.restUrl + 'places?per_page=24')
          .then(function (r) { return r.json(); })
          .then(function (fallbackData) {
            renderMiniMarkers(Array.isArray(fallbackData.items) ? fallbackData.items : []);
          });
      })
      .catch(function () {});
  }

  // 4. Interactive Pin Picker for Public Place Submission Form & Business Portal Optional Address.
  document.querySelectorAll('[data-kq-pin-picker]').forEach(function (pickerEl) {
    const latInput = document.getElementById(pickerEl.getAttribute('data-lat-input') || '');
    const lngInput = document.getElementById(pickerEl.getAttribute('data-lng-input') || '');
    const initLat = latInput && parseFloat(latInput.value) ? parseFloat(latInput.value) : cfg.defaultLat;
    const initLng = lngInput && parseFloat(lngInput.value) ? parseFloat(lngInput.value) : cfg.defaultLng;

    function sync(ll) {
      if (latInput) latInput.value = Number(ll.lat).toFixed(6);
      if (lngInput) lngInput.value = Number(ll.lng).toFixed(6);
    }

    if (useNative) {
      const map = new KojaQomNativeMap(pickerEl).setView([initLat, initLng], Number(mcfg.defaultZoom || 13));
      map.addMarker(initLat, initLng, { isPromoted: false });
      map.on('click', function (e) {
        map.clearMarkers();
        map.addMarker(e.latlng.lat, e.latlng.lng, { isPromoted: false });
        sync(e.latlng);
      });
      const refreshSize = function () {
        if (pickerEl.offsetParent !== null) {
          setTimeout(function () { map.invalidateSize(); }, 80);
        }
      };
      window.addEventListener('kq:map-resize', refreshSize);
      window.addEventListener('resize', refreshSize);
      const parentDetails = pickerEl.closest('details');
      if (parentDetails) parentDetails.addEventListener('toggle', refreshSize);
    } else {
      const map = createLeafletMap(pickerEl, initLat, initLng, Number(mcfg.defaultZoom || 13));
      const marker = L.marker([initLat, initLng], { draggable: true, icon: makeLeafletPinIcon(false) }).addTo(map);
      const refreshSize = function () {
        if (pickerEl.offsetParent !== null) {
          setTimeout(function () { map.invalidateSize(); }, 80);
        }
      };
      marker.on('dragend', function () { sync(marker.getLatLng()); });
      map.on('click', function (e) {
        marker.setLatLng(e.latlng);
        sync(e.latlng);
      });
      window.addEventListener('kq:map-resize', refreshSize);
      window.addEventListener('resize', refreshSize);
      const parentDetails = pickerEl.closest('details');
      if (parentDetails) parentDetails.addEventListener('toggle', refreshSize);
    }
  });
})();
