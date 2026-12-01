/**
 * KojaQom Interactive Leaflet + MarkerCluster Map v2.3.0:
 * - Distinct Golden VIP Pins (`kq-pin-vip`) vs Teal Pins (`kq-pin-std`)
 * - Full clustered Qom Map with Viewport Bounding-Box queries, Single Place/Event Map, Homepage Mini-Map
 * - Interactive Pin Picker (`[data-kq-pin-picker]`) for Public Submit Place form
 */
(function () {
  'use strict';

  if (typeof window.L === 'undefined') {
    return;
  }

  const cfg = window.kojaqomData || { restUrl: '/wp-json/kojaqom/v1/', defaultLat: 34.6416, defaultLng: 50.8789 };

  function makePinIcon(isPromoted) {
    return L.divIcon({
      className: isPromoted ? 'kq-pin-vip' : 'kq-pin-std',
      html: isPromoted ? '<span>★</span>' : '<span>●</span>',
      iconSize: isPromoted ? [34, 34] : [26, 26],
      iconAnchor: isPromoted ? [17, 34] : [13, 26],
      popupAnchor: [0, -28],
    });
  }

  function buildPopupNode(item) {
    const wrap = document.createElement('div');
    wrap.style.direction = 'rtl';
    wrap.style.textAlign = 'right';
    wrap.style.minWidth = '190px';

    if (item.is_promoted) {
      const badge = document.createElement('span');
      badge.className = 'kq-badge kq-badge-amber';
      badge.textContent = '★ جایگاه ویژه VIP';
      badge.style.marginBottom = '4px';
      wrap.appendChild(badge);
      wrap.appendChild(document.createElement('br'));
    }

    const title = document.createElement('strong');
    title.textContent = item.title || '';
    wrap.appendChild(title);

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

  function addTileLayer(map) {
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
  }

  // 1. Single Place / Event Map.
  const singleEl = document.getElementById('kojaqom-single-map');
  if (singleEl) {
    const lat = parseFloat(singleEl.getAttribute('data-lat') || cfg.defaultLat);
    const lng = parseFloat(singleEl.getAttribute('data-lng') || cfg.defaultLng);
    const title = singleEl.getAttribute('data-title') || 'قم';
    const map = L.map(singleEl).setView([lat, lng], 15);
    addTileLayer(map);
    const marker = L.marker([lat, lng], { icon: makePinIcon(false) }).addTo(map);
    marker.bindPopup(buildPopupNode({ title: title })).openPopup();
  }

  // 2. Full Interactive Clustered Map ([kojaqom_map]).
  const mainMapEl = document.getElementById('kojaqom-interactive-map');
  if (mainMapEl) {
    const map = L.map(mainMapEl).setView([cfg.defaultLat, cfg.defaultLng], 13);
    addTileLayer(map);
    const cluster = typeof L.markerClusterGroup === 'function' ? L.markerClusterGroup() : L.layerGroup();
    map.addLayer(cluster);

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

        cluster.clearLayers();
        items.forEach(function (item) {
          const isVip = Boolean(item.is_promoted);
          const m = L.marker([item.lat, item.lng], {
            icon: makePinIcon(isVip),
            zIndexOffset: isVip ? 500 : 0,
          });
          m.bindPopup(buildPopupNode(item));
          cluster.addLayer(m);
        });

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
        map.setView([cfg.defaultLat, cfg.defaultLng], 13);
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
    const map = L.map(homeMapEl, { scrollWheelZoom: false }).setView([cfg.defaultLat, cfg.defaultLng], 12);
    addTileLayer(map);
    const renderMiniMarkers = function (items) {
      items.forEach(function (item) {
        const isVip = Boolean(item.is_promoted);
        L.marker([item.lat, item.lng], {
          icon: makePinIcon(isVip),
          zIndexOffset: isVip ? 500 : 0,
        }).addTo(map).bindPopup(buildPopupNode(item));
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

  // 4. Interactive Pin Picker for Public Place Submission Form.
  document.querySelectorAll('[data-kq-pin-picker]').forEach(function (pickerEl) {
    const latInput = document.getElementById(pickerEl.getAttribute('data-lat-input') || '');
    const lngInput = document.getElementById(pickerEl.getAttribute('data-lng-input') || '');
    const initLat = latInput && parseFloat(latInput.value) ? parseFloat(latInput.value) : cfg.defaultLat;
    const initLng = lngInput && parseFloat(lngInput.value) ? parseFloat(lngInput.value) : cfg.defaultLng;

    const map = L.map(pickerEl).setView([initLat, initLng], 13);
    addTileLayer(map);
    const marker = L.marker([initLat, initLng], { draggable: true, icon: makePinIcon(false) }).addTo(map);

    function sync(ll) {
      if (latInput) latInput.value = ll.lat.toFixed(6);
      if (lngInput) lngInput.value = ll.lng.toFixed(6);
    }

    marker.on('dragend', function () { sync(marker.getLatLng()); });
    map.on('click', function (e) {
      marker.setLatLng(e.latlng);
      sync(e.latlng);
    });
  });
})();
