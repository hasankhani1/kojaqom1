/**
 * KojaQom Frontend Interactivity (v2.8.0):
 * Mobile menu, Bookmarks manager, Lead Click Tracking, Nearby Places, Share button,
 * Public Place Submission, Contact Us, Error Reports, Gallery Lightbox, SMS OTP Login,
 * Portal Media Upload, Checkout Plan Protection, and Business Portal REST Forms.
 */
(function () {
  'use strict';

  const cfg = window.kojaqomData || { restUrl: '/wp-json/kojaqom/v1/', nonce: '' };
  const BM_STORAGE_KEY = 'kojaqom_bookmarks_v1';

  async function apiPost(endpoint, payload, extraHeaders) {
    const headers = Object.assign(
      {
        'Content-Type': 'application/json',
        'X-WP-Nonce': cfg.nonce || '',
      },
      extraHeaders || {}
    );
    const res = await fetch(cfg.restUrl + endpoint.replace(/^\//, ''), {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(function () {
      return {};
    });
    if (!res.ok) {
      throw new Error(data.error || 'خطا در ارتباط با سرور');
    }
    return data;
  }

  function toFaDigits(num) {
    return String(num).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[Number(d)]; });
  }

  function setStatus(el, message, state) {
    if (!el) return;
    if (!el.getAttribute('role')) el.setAttribute('role', 'status');
    if (!el.getAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
    el.classList.remove('is-loading', 'is-success', 'is-error');
    const text = String(message || '').trim();
    if (!text) {
      el.textContent = '';
      return;
    }
    if (state === 'error') {
      el.classList.add('is-error');
      el.textContent = text.startsWith('⚠') ? text : ('⚠ ' + text);
    } else if (state === 'success') {
      el.classList.add('is-success');
      el.textContent = text.startsWith('✓') ? text : ('✓ ' + text);
    } else if (state === 'loading') {
      el.classList.add('is-loading');
      el.textContent = text;
    } else {
      el.textContent = text;
    }
  }

  function openAccessibleModal(modalEl, triggerEl) {
    if (!modalEl) return;
    modalEl._kqPrevFocus = triggerEl || document.activeElement;
    modalEl.hidden = false;
    const focusTarget = modalEl.querySelector(
      'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href]'
    );
    if (focusTarget && typeof focusTarget.focus === 'function') {
      setTimeout(function () {
        if (!modalEl.hidden) focusTarget.focus();
      }, 20);
    }
  }

  function closeAccessibleModal(modalEl) {
    if (!modalEl || modalEl.hidden) return;
    modalEl.hidden = true;
    const prev = modalEl._kqPrevFocus;
    modalEl._kqPrevFocus = null;
    if (prev && prev.isConnected && typeof prev.focus === 'function') {
      prev.focus();
    }
  }

  function createCommentBadge(count) {
    const label = toFaDigits(count);
    const wrap = document.createElement('span');
    wrap.className = 'kq-card-comments';
    wrap.title = label + ' دیدگاه ثبت‌شده';
    wrap.setAttribute('aria-label', label + ' دیدگاه');

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z');
    svg.appendChild(path);

    const numSpan = document.createElement('span');
    numSpan.textContent = label;

    wrap.appendChild(svg);
    wrap.appendChild(numSpan);
    return wrap;
  }

  window.kojaqomUtils = {
    toFaDigits: toFaDigits,
    setStatus: setStatus,
    createCommentBadge: createCommentBadge,
  };

  function normalizeIds(arr) {
    if (!Array.isArray(arr)) return [];
    const seen = Object.create(null);
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const n = Number(arr[i]);
      if (n > 0 && Number.isInteger(n) && !seen[n]) {
        seen[n] = true;
        out.push(n);
      }
    }
    return out;
  }

  function getBookmarks() {
    try {
      const raw = localStorage.getItem(BM_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return normalizeIds(arr);
    } catch (e) {
      return [];
    }
  }

  function pushBookmarksToServer(ids) {
    if (!cfg.isLoggedIn) return;
    apiPost('bookmarks', { ids: ids }).catch(function () {});
  }

  function saveBookmarks(ids, syncServer) {
    const cleanIds = normalizeIds(ids);
    try {
      localStorage.setItem(BM_STORAGE_KEY, JSON.stringify(cleanIds));
    } catch (e) {}
    syncBookmarkUI();
    if (syncServer !== false) {
      pushBookmarksToServer(cleanIds);
    }
  }

  function syncBookmarkUI() {
    const ids = getBookmarks();
    document.querySelectorAll('[data-kq-bm-count]').forEach(function (el) {
      el.textContent = String(ids.length);
      el.hidden = ids.length === 0;
    });
    document.querySelectorAll('[data-kq-bookmark-btn]').forEach(function (btn) {
      const pid = Number(btn.getAttribute('data-kq-bookmark-btn'));
      const active = ids.indexOf(pid) !== -1;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (btn.classList.contains('kq-bm-btn')) {
        btn.textContent = active ? '♥' : '♡';
      } else {
        const addLabel = btn.getAttribute('data-label-add') || cfg.bookmarkAddLabel || 'نشان کردن';
        const savedLabel = btn.getAttribute('data-label-saved') || cfg.bookmarkSavedLabel || 'نشان‌شده';
        btn.textContent = active ? ('♥ ' + savedLabel) : ('♡ ' + addLabel);
      }
    });
  }

  // 1. Mobile drawer toggle (with ARIA sync, outside-click & Escape close).
  const menuBtn = document.getElementById('kq-mobile-menu-btn');
  const drawer = document.getElementById('kq-mobile-drawer');
  function setDrawerOpen(isOpen, restoreFocus) {
    if (!menuBtn || !drawer) return;
    drawer.hidden = !isOpen;
    menuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', isOpen ? 'بستن منو' : 'باز کردن منو');
    menuBtn.textContent = isOpen ? '✕' : '☰';
    if (!isOpen && restoreFocus && typeof menuBtn.focus === 'function') {
      menuBtn.focus();
    }
  }
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', function () {
      setDrawerOpen(drawer.hidden, false);
    });
    drawer.addEventListener('click', function (e) {
      if (e.target.closest('a')) setDrawerOpen(false, false);
    });
    document.addEventListener('click', function (e) {
      if (!drawer.hidden && !drawer.contains(e.target) && !menuBtn.contains(e.target)) {
        setDrawerOpen(false, false);
      }
    });
  }

  // 2. Bookmark button delegation & logged-in server sync.
  document.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-kq-bookmark-btn]');
    if (!btn) return;
    e.preventDefault();
    const pid = Number(btn.getAttribute('data-kq-bookmark-btn'));
    if (!pid) return;
    const ids = getBookmarks();
    const idx = ids.indexOf(pid);
    if (idx === -1) {
      ids.push(pid);
      apiPost('places/' + encodeURIComponent(String(pid)) + '/track', { metric: 'bookmark' }).catch(function () {});
    } else {
      ids.splice(idx, 1);
    }
    saveBookmarks(ids, true);
  });
  syncBookmarkUI();

  // 3. Bookmarks Page Loader ([kojaqom_bookmarks]).
  const bmGrid = document.getElementById('kq-bookmarks-grid');
  const clearBmBtn = document.getElementById('kq-clear-bookmarks');

  function renderBookmarkSkeletons(count) {
    if (!bmGrid) return;
    bmGrid.setAttribute('aria-busy', 'true');
    bmGrid.textContent = '';
    const total = Math.min(Math.max(1, count), 3);
    for (let i = 0; i < total; i++) {
      const sk = document.createElement('div');
      sk.className = 'kq-skeleton-card';
      sk.setAttribute('aria-hidden', 'true');
      const thumb = document.createElement('div');
      thumb.className = 'kq-skeleton kq-skeleton-thumb';
      const l1 = document.createElement('div');
      l1.className = 'kq-skeleton kq-skeleton-line';
      l1.style.width = '75%';
      const l2 = document.createElement('div');
      l2.className = 'kq-skeleton kq-skeleton-line';
      l2.style.width = '48%';
      sk.appendChild(thumb);
      sk.appendChild(l1);
      sk.appendChild(l2);
      bmGrid.appendChild(sk);
    }
  }

  function renderBookmarksPage() {
    if (!bmGrid) return;
    const ids = getBookmarks();
    bmGrid.textContent = '';
    if (!ids.length) {
      bmGrid.removeAttribute('aria-busy');
      const empty = document.createElement('div');
      empty.className = 'kq-card kq-muted';
      empty.textContent = bmGrid.getAttribute('data-empty-text') || 'هنوز مکانی را نشان نکرده‌اید. از دکمه «نشان کردن» در صفحه هر مکان استفاده کنید.';
      bmGrid.appendChild(empty);
      return;
    }
    renderBookmarkSkeletons(ids.length);
    fetch(cfg.restUrl + 'places?ids=' + encodeURIComponent(ids.join(',')))
      .then(function (r) { return r.json(); })
      .then(function (data) {
        bmGrid.removeAttribute('aria-busy');
        bmGrid.textContent = '';
        const items = Array.isArray(data.items) ? data.items : [];
        items.forEach(function (item) {
          const card = document.createElement('article');
          card.className = 'kq-card kq-place-card';

          if (item.image) {
            const thumb = document.createElement('div');
            thumb.className = 'kq-card-thumb';
            const media = document.createElement('a');
            media.href = item.url || '#';
            media.style.display = 'block';
            media.style.width = '100%';
            media.style.height = '100%';
            const img = document.createElement('img');
            img.className = 'kq-card-img';
            img.src = item.image;
            img.alt = item.title || '';
            img.loading = 'lazy';
            media.appendChild(img);
            thumb.appendChild(media);
            card.appendChild(thumb);
          }

          const body = document.createElement('div');
          body.className = 'kq-card-body';

          const meta = document.createElement('div');
          meta.className = 'kq-card-meta';
          const hood = document.createElement('span');
          hood.textContent = item.neighborhood || 'قم';
          meta.appendChild(hood);

          const stats = document.createElement('div');
          stats.className = 'kq-card-stats';
          const commentsCount = Number(item.comments_count || 0);
          if (commentsCount > 0) {
            stats.appendChild(createCommentBadge(commentsCount));
          }
          const ratingVal = Number(item.rating || 0);
          if (ratingVal >= 1) {
            const ratingEl = document.createElement('strong');
            ratingEl.className = 'kq-rating';
            ratingEl.textContent = '★ ' + ratingVal.toFixed(1);
            stats.appendChild(ratingEl);
          }
          meta.appendChild(stats);

          const h3 = document.createElement('h3');
          const a = document.createElement('a');
          a.href = item.url || '#';
          a.textContent = item.title || '';
          h3.appendChild(a);

          const rem = document.createElement('button');
          rem.type = 'button';
          rem.className = 'kq-btn kq-btn-outline';
          rem.textContent = bmGrid.getAttribute('data-remove-label') || 'حذف از نشان‌شده‌ها';
          rem.addEventListener('click', function () {
            saveBookmarks(getBookmarks().filter(function (x) { return x !== Number(item.id); }), true);
            renderBookmarksPage();
          });

          body.appendChild(meta);
          body.appendChild(h3);
          body.appendChild(rem);
          card.appendChild(body);
          bmGrid.appendChild(card);
        });
      })
      .catch(function () {
        bmGrid.removeAttribute('aria-busy');
        bmGrid.textContent = '⚠ خطا در بارگذاری مکان‌های نشان‌شده.';
      });
  }
  if (bmGrid) renderBookmarksPage();
  if (clearBmBtn) {
    clearBmBtn.addEventListener('click', function () {
      saveBookmarks([], true);
      renderBookmarksPage();
    });
  }

  if (cfg.isLoggedIn) {
    fetch(cfg.restUrl + 'bookmarks', {
      headers: { 'X-WP-Nonce': cfg.nonce || '' },
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !Array.isArray(data.ids)) return;
        const localIds = getBookmarks();
        const serverIds = normalizeIds(data.ids);
        const merged = normalizeIds(serverIds.concat(localIds));
        const serverChanged = merged.length !== serverIds.length || merged.some(function (id, idx) { return serverIds[idx] !== id; });
        const localChanged = merged.length !== localIds.length || merged.some(function (id, idx) { return localIds[idx] !== id; });
        if (localChanged || serverChanged) {
          saveBookmarks(merged, serverChanged);
          if (bmGrid) renderBookmarksPage();
        }
      })
      .catch(function () {});
  }

  // 4. Lead click tracking + page view tracking.
  document.querySelectorAll('[data-kq-track]').forEach(function (el) {
    el.addEventListener('click', function () {
      const metric = el.getAttribute('data-kq-track');
      const placeId = el.getAttribute('data-place-id');
      if (metric && placeId) {
        apiPost('places/' + encodeURIComponent(placeId) + '/track', { metric: metric }).catch(function () {});
      }
    });
  });

  const placeArticle = document.querySelector('[data-kq-place-id]');
  if (placeArticle) {
    const pid = placeArticle.getAttribute('data-kq-place-id');
    if (pid) {
      apiPost('places/' + encodeURIComponent(pid) + '/track', { metric: 'view' }).catch(function () {});
    }
  }

  // 5. Load nearby places via REST API (safe DOM construction).
  const nearbyList = document.getElementById('kq-nearby-list');
  if (nearbyList) {
    const pid = nearbyList.getAttribute('data-nearby-for');
    if (pid) {
      fetch(cfg.restUrl + 'places/' + encodeURIComponent(pid) + '/nearby')
        .then(function (r) { return r.json(); })
        .then(function (data) {
          nearbyList.removeAttribute('aria-busy');
          nearbyList.textContent = '';
          const items = Array.isArray(data.items) ? data.items : [];
          if (!items.length) {
            const li = document.createElement('li');
            li.className = 'kq-muted';
            li.textContent = 'مکان مجاوری یافت نشد.';
            nearbyList.appendChild(li);
            return;
          }
          items.forEach(function (item) {
            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = item.url || '#';
            a.textContent = item.title || '';
            const span = document.createElement('span');
            span.className = 'kq-badge';
            span.textContent = item.distance_km != null ? item.distance_km + ' کیلومتر' : '';
            li.appendChild(a);
            li.appendChild(span);
            nearbyList.appendChild(li);
          });
        })
        .catch(function () {
          nearbyList.removeAttribute('aria-busy');
          nearbyList.textContent = '⚠ خطا در دریافت مکان‌های نزدیک.';
        });
    }
  }

  // 6. Error report & Claim ownership modal controls.
  const reportModal = document.getElementById('kq-report-modal');
  const claimModal = document.getElementById('kq-claim-modal');

  function bindModal(modalEl, openSelector, closeSelector) {
    if (!modalEl) return;
    document.querySelectorAll(openSelector).forEach(function (btn) {
      btn.addEventListener('click', function () {
        openAccessibleModal(modalEl, btn);
      });
    });
    document.querySelectorAll(closeSelector).forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeAccessibleModal(modalEl);
      });
    });
    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) closeAccessibleModal(modalEl);
    });
  }

  bindModal(reportModal, '[data-kq-open-report]', '[data-kq-close-report]');
  bindModal(claimModal, '[data-kq-open-claim]', '[data-kq-close-claim]');

  // 7. REST Form bindings (with unified anti-double-submit lock & semantic status).
  function setFormBusy(form, busy) {
    if (!form) return;
    form.dataset.kqSubmitting = busy ? '1' : '0';
    form.querySelectorAll('button[type="submit"], input[type="submit"]').forEach(function (btn) {
      btn.disabled = Boolean(busy);
    });
  }

  function bindRestForm(selector, endpointResolver, opts) {
    const options = opts || {};
    document.querySelectorAll(selector).forEach(function (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (form.dataset.kqSubmitting === '1') return;
        const statusEl = form.querySelector('[data-kq-form-status]');
        setFormBusy(form, true);
        setStatus(statusEl, 'در حال ارسال...', 'loading');
        const fd = new FormData(form);
        const payload = {};
        fd.forEach(function (val, key) { payload[key] = val; });
        if (typeof options.transformPayload === 'function') {
          options.transformPayload(payload, form);
        }
        let willReload = false;
        try {
          const endpoint = typeof endpointResolver === 'function' ? endpointResolver(form) : endpointResolver;
          const res = await apiPost(endpoint, payload);
          setStatus(statusEl, res.message || 'با موفقیت ثبت شد.', 'success');
          if (!options.keepValues) {
            form.reset();
          }
          if (options.reloadAfter) {
            willReload = true;
            setTimeout(function () { window.location.reload(); }, 700);
          }
        } catch (err) {
          setStatus(statusEl, err.message || 'خطا در ارسال اطلاعات', 'error');
        } finally {
          if (!willReload) {
            setFormBusy(form, false);
          }
        }
      });
    });
  }

  // 6b. Dynamic Online Business vs Physical Place toggle in Submission Form (with optional physical address map).
  document.querySelectorAll('[data-kq-place-type-toggle]').forEach(function (selectEl) {
    const form = selectEl.closest('form');
    if (!form) return;
    const onlineBox = form.querySelector('[data-kq-online-fields]');
    const mapBox = form.querySelector('[data-kq-physical-map-field]');
    const physToggleWrap = form.querySelector('[data-kq-online-physical-toggle-wrap]');
    const physToggle = form.querySelector('[data-kq-online-physical-toggle]');
    const addrInput = form.querySelector('#kq-sub-address');
    const addrLabel = form.querySelector('[data-kq-address-label]');
    const hoodReq = form.querySelector('[data-kq-hood-req]');

    function syncPlaceTypeFields() {
      const isOnline = selectEl.value === 'online_business';
      const showMap = !isOnline || Boolean(physToggle && physToggle.checked);
      if (onlineBox) onlineBox.hidden = !isOnline;
      if (physToggleWrap) physToggleWrap.hidden = !isOnline;
      if (mapBox) mapBox.hidden = !showMap;
      if (addrInput) {
        addrInput.required = !isOnline;
        addrInput.placeholder = isOnline
          ? 'اختیاری — در صورت داشتن دفتر، کارگاه یا محل تحویل حضوری وارد کنید'
          : 'قم، محله، خیابان، پلاک';
      }
      if (addrLabel) {
        addrLabel.textContent = isOnline
          ? 'آدرس حضوری / محل تحویل حضوری (اختیاری)'
          : 'نشانی دقیق *';
      }
      if (hoodReq) {
        hoodReq.textContent = isOnline ? '(اختیاری)' : '*';
      }
      if (showMap && mapBox) {
        window.dispatchEvent(new Event('kq:map-resize'));
        window.dispatchEvent(new Event('resize'));
      }
    }

    selectEl.addEventListener('change', syncPlaceTypeFields);
    if (physToggle) {
      physToggle.addEventListener('change', syncPlaceTypeFields);
    }
    form.addEventListener('reset', function () { setTimeout(syncPlaceTypeFields, 0); });
    syncPlaceTypeFields();
  });

  // 6c. Optional physical address map toggle inside Business Portal online business edit forms.
  document.querySelectorAll('[data-kq-portal-map-toggle]').forEach(function (toggleEl) {
    const form = toggleEl.closest('form');
    const mapWrap = form ? form.querySelector('[data-kq-portal-map-wrap]') : null;
    if (!mapWrap) return;
    function syncPortalMap() {
      mapWrap.hidden = !toggleEl.checked;
      if (toggleEl.checked) {
        window.dispatchEvent(new Event('kq:map-resize'));
        window.dispatchEvent(new Event('resize'));
      }
    }
    toggleEl.addEventListener('change', syncPortalMap);
  });

  // 6d. Business Portal Ticket: show blog URLs input when `blog_link_request` is selected + quick shortcut buttons.
  document.querySelectorAll('[data-kq-ticket-category]').forEach(function (catEl) {
    const form = catEl.closest('form');
    const wrap = form ? form.querySelector('[data-kq-ticket-blog-urls-wrap]') : null;
    if (!wrap) return;
    function syncBlogUrlsWrap() {
      const isBlogReq = catEl.value === 'blog_link_request';
      wrap.hidden = !isBlogReq;
      const ta = wrap.querySelector('textarea[name="blog_urls"]');
      if (ta) ta.required = isBlogReq;
    }
    catEl.addEventListener('change', syncBlogUrlsWrap);
    form.addEventListener('reset', function () { setTimeout(syncBlogUrlsWrap, 0); });
    syncBlogUrlsWrap();
  });

  document.querySelectorAll('[data-kq-request-blog-link]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const placeId = btn.getAttribute('data-kq-request-blog-link') || '0';
      const placeTitle = btn.getAttribute('data-place-title') || '';
      const ticketBox = document.getElementById('kq-portal-ticket-box');
      const form = ticketBox ? ticketBox.querySelector('form[data-kq-portal-ticket]') : null;
      if (!form) return;
      const catEl = form.querySelector('[data-kq-ticket-category]');
      const placeSel = form.querySelector('select[name="place_id"]');
      const subjEl = form.querySelector('input[name="subject"]');
      const urlsEl = form.querySelector('textarea[name="blog_urls"]');
      if (catEl) {
        catEl.value = 'blog_link_request';
        catEl.dispatchEvent(new Event('change'));
      }
      if (placeSel && placeId) placeSel.value = placeId;
      if (subjEl && !subjEl.value.trim()) {
        subjEl.value = 'درخواست اتصال مطالب وبلاگ به صفحه ' + placeTitle;
      }
      ticketBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (urlsEl) setTimeout(function () { urlsEl.focus(); }, 300);
    });
  });

  // 6e. Regular User Ticket Form: toggle business/violation fields when switching between violation_report & user_support.
  document.querySelectorAll('[data-kq-user-ticket-category]').forEach(function (catEl) {
    const form = catEl.closest('form');
    const wrap = form ? form.querySelector('[data-kq-user-ticket-violation-fields]') : null;
    const placeSel = form ? form.querySelector('[data-kq-user-ticket-place]') : null;
    if (!wrap) return;
    function syncUserTicketFields() {
      const isViol = catEl.value === 'violation_report';
      wrap.hidden = !isViol;
      if (placeSel) placeSel.required = isViol;
    }
    catEl.addEventListener('change', syncUserTicketFields);
    form.addEventListener('reset', function () { setTimeout(syncUserTicketFields, 0); });
    syncUserTicketFields();
  });

  bindRestForm('[data-kq-submit-place]', 'submissions');
  bindRestForm('[data-kq-report-form]', 'reports');
  bindRestForm('[data-kq-claim-form]', 'claims');
  bindRestForm('[data-kq-contact-form]', 'contact');
  bindRestForm('[data-kq-user-ticket]', 'user/tickets', { reloadAfter: true });
  bindRestForm('[data-kq-user-ticket-reply]', function (form) {
    return 'user/tickets/' + encodeURIComponent(form.getAttribute('data-kq-user-ticket-reply')) + '/reply';
  }, { reloadAfter: true });
  bindRestForm('[data-kq-portal-branch]', 'portal/branches', { reloadAfter: true });
  bindRestForm('[data-kq-portal-offer]', 'portal/offers', { reloadAfter: true });
  bindRestForm('[data-kq-edit-offer-form]', function (form) {
    return 'portal/offers/' + encodeURIComponent(form.getAttribute('data-kq-edit-offer-form')) + '/update';
  }, { keepValues: true, reloadAfter: true });
  bindRestForm('[data-kq-account-profile-form]', 'account/profile', { keepValues: true });
  bindRestForm('[data-kq-edit-branch-form]', function (form) {
    return 'portal/branches/' + encodeURIComponent(form.getAttribute('data-kq-edit-branch-form')) + '/update';
  }, { keepValues: true, reloadAfter: true });
  bindRestForm('[data-kq-portal-ticket]', 'portal/tickets', { reloadAfter: true });
  bindRestForm('[data-kq-portal-ticket-reply]', function (form) {
    return 'portal/tickets/' + encodeURIComponent(form.getAttribute('data-kq-portal-ticket-reply')) + '/reply';
  }, { reloadAfter: true });
  bindRestForm('[data-kq-reply-review]', function (form) {
    return 'portal/reviews/' + encodeURIComponent(form.getAttribute('data-kq-reply-review')) + '/reply';
  }, { keepValues: true });
  bindRestForm('[data-kq-portal-edit-place]', function (form) {
    return 'portal/places/' + encodeURIComponent(form.getAttribute('data-kq-portal-edit-place'));
  }, {
    keepValues: true,
    transformPayload: function (payload, form) {
      const mapToggle = form.querySelector('[data-kq-portal-map-toggle]');
      if (mapToggle) {
        payload.has_physical_address = mapToggle.checked ? '1' : '0';
      }
      const hourRows = form.querySelectorAll('[data-kq-hour-day]');
      if (hourRows.length > 0) {
        const hours = {};
        hourRows.forEach(function (row) {
          const day = row.getAttribute('data-kq-hour-day');
          if (!day) return;
          const openInput = row.querySelector('[data-kq-hour-open]');
          const closeInput = row.querySelector('[data-kq-hour-close]');
          const closedInput = row.querySelector('[data-kq-hour-closed]');
          hours[day] = {
            open: openInput && openInput.value ? openInput.value : '09:00',
            close: closeInput && closeInput.value ? closeInput.value : '22:00',
            closed: Boolean(closedInput && closedInput.checked),
          };
        });
        payload.working_hours = hours;
      }
    },
  });

  // 8. Business Portal Online Plan Upgrade Checkout (ZarinPal v4 & Zibal v1).
  const checkoutBox = document.querySelector('[data-kq-checkout-box]');
  if (checkoutBox) {
    const placeSel = document.getElementById('kq-checkout-place-id');
    const gwSel = document.getElementById('kq-checkout-gateway');
    const statusEl = checkoutBox.querySelector('[data-kq-checkout-status]');
    const titleEl = checkoutBox.querySelector('[data-kq-upgrade-title]');
    const subEl = checkoutBox.querySelector('[data-kq-upgrade-sub]');
    const featBtn = checkoutBox.querySelector('[data-kq-checkout-plan="featured"]');
    const vipBtn = checkoutBox.querySelector('[data-kq-checkout-plan="vip"]');
    const gwLabel = checkoutBox.getAttribute('data-gw-label') || 'زرین‌پال / زیبال';

    const planInfoEl = checkoutBox.querySelector('[data-kq-checkout-plan-info]');

    function syncCheckoutLabels() {
      if (!placeSel || !placeSel.options || placeSel.selectedIndex < 0) return;
      const opt = placeSel.options[placeSel.selectedIndex];
      const isOnline = opt.getAttribute('data-place-type') === 'online_business';
      const featLbl = opt.getAttribute('data-feat-label');
      const vipLbl = opt.getAttribute('data-vip-label');
      const activePlan = opt.getAttribute('data-active-plan') || 'free';
      const planExp = opt.getAttribute('data-plan-exp') || '';
      const daysLeft = Number(opt.getAttribute('data-days-left') || '0');
      if (featBtn && featLbl) featBtn.textContent = featLbl;
      if (vipBtn && vipLbl) vipBtn.textContent = vipLbl;
      if (titleEl) {
        titleEl.textContent = isOnline
          ? 'ارتقای پکیج تبلیغاتی کسب‌وکارهای آنلاین قم'
          : 'ارتقای آنلاین پکیج تبلیغاتی و پین طلایی نقشه قم';
      }
      if (subEl) {
        subEl.textContent = isOnline
          ? 'کسب‌وکار آنلاین مورد نظر را انتخاب کرده و پکیج ویژه بخش آنلاین را از طریق (' + gwLabel + ') فعال کنید.'
          : 'مکان مورد نظر را انتخاب کرده و پکیج تبلیغاتی را به صورت آنلاین (' + gwLabel + ') فعال کنید.';
      }

      const featBlocked = activePlan === 'vip' || (activePlan === 'featured' && daysLeft > 7);
      const vipBlocked = activePlan === 'vip' && daysLeft > 7;
      if (featBtn) {
        featBtn.disabled = featBlocked;
        featBtn.title = activePlan === 'vip'
          ? 'پکیج VIP این کسب‌وکار هم‌اکنون فعال است'
          : (featBlocked ? 'پکیج برگزیده بیش از ۷ روز اعتبار دارد' : '');
      }
      if (vipBtn) {
        vipBtn.disabled = vipBlocked;
        vipBtn.title = vipBlocked ? 'پکیج VIP بیش از ۷ روز اعتبار دارد و از ۷ روز مانده به انقضا قابل تمدید است' : '';
      }
      if (planInfoEl) {
        if (activePlan === 'vip' && planExp) {
          planInfoEl.hidden = false;
          planInfoEl.textContent = daysLeft > 7
            ? 'پکیج فعلی این کسب‌وکار: ★ VIP (فعال تا ' + planExp + ' — تمدید از ۷ روز مانده به انقضا فعال می‌شود).'
            : 'پکیج فعلی این کسب‌وکار: ★ VIP (فعال تا ' + planExp + ' — آماده تمدید).';
        } else if (activePlan === 'featured' && planExp) {
          planInfoEl.hidden = false;
          planInfoEl.textContent = daysLeft > 7
            ? 'پکیج فعلی این کسب‌وکار: برگزیده (فعال تا ' + planExp + '). در صورت تمایل می‌توانید به VIP ارتقا دهید.'
            : 'پکیج فعلی این کسب‌وکار: برگزیده (فعال تا ' + planExp + ' — آماده تمدید یا ارتقا به VIP).';
        } else {
          planInfoEl.hidden = true;
          planInfoEl.textContent = '';
        }
      }
    }

    if (placeSel) {
      placeSel.addEventListener('change', syncCheckoutLabels);
      syncCheckoutLabels();
    }

    const checkoutBtns = checkoutBox.querySelectorAll('[data-kq-checkout-plan]');
    let checkoutBusy = false;
    checkoutBtns.forEach(function (btn) {
      btn.addEventListener('click', async function () {
        if (checkoutBusy || btn.disabled) return;
        checkoutBusy = true;
        checkoutBtns.forEach(function (b) { b.disabled = true; });
        const planType = btn.getAttribute('data-kq-checkout-plan');
        const placeId = placeSel ? Number(placeSel.value) : 0;
        const gateway = gwSel ? String(gwSel.value || '') : '';
        const idemKey = 'chk-' + placeId + '-' + planType + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
        setStatus(statusEl, 'در حال اتصال به درگاه پرداخت...', 'loading');
        try {
          const res = await apiPost(
            'portal/checkout',
            { place_id: placeId, plan_type: planType, gateway: gateway },
            { 'Idempotency-Key': idemKey }
          );
          if (res && res.payment_url) {
            window.location.href = res.payment_url;
            return;
          } else {
            setStatus(statusEl, (res && res.error) || 'پاسخ نامعتبر از درگاه پرداخت.', 'error');
          }
        } catch (err) {
          setStatus(statusEl, err.message || 'خطا در شروع فرآیند پرداخت.', 'error');
        }
        checkoutBusy = false;
        syncCheckoutLabels();
      });
    });
  }

  // 8b. Business Portal Place Image & Gallery Upload.
  document.querySelectorAll('[data-kq-portal-media-upload]').forEach(function (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (form.dataset.kqSubmitting === '1') return;
      const placeId = form.getAttribute('data-kq-portal-media-upload');
      const statusEl = form.querySelector('[data-kq-form-status]');
      const fileInput = form.querySelector('input[type="file"]');
      if (!placeId || !fileInput || !fileInput.files || !fileInput.files.length) {
        setStatus(statusEl, 'لطفاً یک تصویر معتبر انتخاب کنید.', 'error');
        return;
      }
      setFormBusy(form, true);
      setStatus(statusEl, 'در حال بارگذاری تصویر...', 'loading');
      let willReload = false;
      try {
        const fd = new FormData(form);
        const res = await fetch(cfg.restUrl + 'portal/places/' + encodeURIComponent(placeId) + '/media', {
          method: 'POST',
          headers: { 'X-WP-Nonce': cfg.nonce || '' },
          body: fd,
        });
        const data = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          throw new Error(data.error || 'خطا در بارگذاری تصویر.');
        }
        setStatus(statusEl, data.message || 'تصویر با موفقیت بارگذاری شد.', 'success');
        form.reset();
        willReload = true;
        setTimeout(function () { window.location.reload(); }, 700);
      } catch (err) {
        setStatus(statusEl, err.message || 'خطا در بارگذاری تصویر.', 'error');
      } finally {
        if (!willReload) {
          setFormBusy(form, false);
        }
      }
    });
  });

  // 8b2. Business Portal Gallery Delete & Branch Delete actions.
  document.addEventListener('click', async function (e) {
    const delFeatBtn = e.target.closest('[data-kq-delete-featured-media]');
    if (delFeatBtn) {
      e.preventDefault();
      const placeId = delFeatBtn.getAttribute('data-kq-delete-featured-media');
      if (!placeId) return;
      if (!delFeatBtn.hasAttribute('data-kq-confirmed')) {
        delFeatBtn.setAttribute('data-kq-confirmed', '1');
        delFeatBtn.textContent = 'تایید حذف شاخص؟';
        setTimeout(function () {
          if (delFeatBtn.isConnected) {
            delFeatBtn.removeAttribute('data-kq-confirmed');
            delFeatBtn.textContent = 'حذف تصویر شاخص';
          }
        }, 4000);
        return;
      }
      delFeatBtn.disabled = true;
      try {
        await apiPost('portal/places/' + encodeURIComponent(placeId) + '/media/delete', { target: 'featured' });
        const wrap = delFeatBtn.closest('[data-kq-featured-wrap]');
        if (wrap) wrap.remove();
      } catch (err) {
        delFeatBtn.disabled = false;
        delFeatBtn.removeAttribute('data-kq-confirmed');
        delFeatBtn.textContent = 'حذف تصویر شاخص';
      }
      return;
    }

    const delMediaBtn = e.target.closest('[data-kq-delete-media]');
    if (delMediaBtn) {
      e.preventDefault();
      const placeId = delMediaBtn.getAttribute('data-place-id');
      const attId = Number(delMediaBtn.getAttribute('data-att-id'));
      if (!placeId || !attId) return;
      delMediaBtn.disabled = true;
      try {
        await apiPost('portal/places/' + encodeURIComponent(placeId) + '/media/delete', { attachment_id: attId });
        const thumb = delMediaBtn.closest('[data-kq-gallery-item]');
        if (thumb) thumb.remove();
      } catch (err) {
        delMediaBtn.disabled = false;
      }
      return;
    }

    const delBranchBtn = e.target.closest('[data-kq-delete-branch]');
    if (delBranchBtn) {
      e.preventDefault();
      const branchId = delBranchBtn.getAttribute('data-kq-delete-branch');
      if (!branchId) return;
      if (!delBranchBtn.hasAttribute('data-kq-confirmed')) {
        delBranchBtn.setAttribute('data-kq-confirmed', '1');
        delBranchBtn.textContent = 'تایید حذف نهایی؟';
        setTimeout(function () {
          if (delBranchBtn.isConnected) {
            delBranchBtn.removeAttribute('data-kq-confirmed');
            delBranchBtn.textContent = 'حذف شعبه';
          }
        }, 4000);
        return;
      }
      delBranchBtn.disabled = true;
      try {
        await apiPost('portal/branches/' + encodeURIComponent(branchId) + '/delete', {});
        const item = delBranchBtn.closest('[data-kq-branch-item]');
        if (item) item.remove();
      } catch (err) {
        delBranchBtn.disabled = false;
        delBranchBtn.removeAttribute('data-kq-confirmed');
        delBranchBtn.textContent = 'حذف شعبه';
      }
      return;
    }

    const delOfferBtn = e.target.closest('[data-kq-delete-offer]');
    if (delOfferBtn) {
      e.preventDefault();
      const offerId = delOfferBtn.getAttribute('data-kq-delete-offer');
      if (!offerId) return;
      if (!delOfferBtn.hasAttribute('data-kq-confirmed')) {
        delOfferBtn.setAttribute('data-kq-confirmed', '1');
        delOfferBtn.textContent = 'تایید حذف؟';
        setTimeout(function () {
          if (delOfferBtn.isConnected) {
            delOfferBtn.removeAttribute('data-kq-confirmed');
            delOfferBtn.textContent = 'حذف تخفیف';
          }
        }, 4000);
        return;
      }
      delOfferBtn.disabled = true;
      try {
        await apiPost('portal/offers/' + encodeURIComponent(offerId) + '/delete', {});
        const item = delOfferBtn.closest('[data-kq-offer-item]');
        if (item) item.remove();
      } catch (err) {
        delOfferBtn.disabled = false;
        delOfferBtn.removeAttribute('data-kq-confirmed');
        delOfferBtn.textContent = 'حذف تخفیف';
      }
      return;
    }

    const copyBtn = e.target.closest('[data-kq-copy-coupon]');
    if (copyBtn) {
      e.preventDefault();
      const code = copyBtn.getAttribute('data-kq-copy-coupon') || '';
      const offerId = copyBtn.getAttribute('data-offer-id') || '';
      if (!code) return;
      const origText = copyBtn.getAttribute('data-orig-text') || copyBtn.textContent;
      copyBtn.setAttribute('data-orig-text', origText);
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(code);
        } else {
          const ta = document.createElement('textarea');
          ta.value = code;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        copyBtn.textContent = '✓ کپی شد!';
        setTimeout(function () {
          if (copyBtn.isConnected) copyBtn.textContent = origText;
        }, 2400);
        if (offerId) {
          apiPost('offers/' + encodeURIComponent(offerId) + '/copy', {}).catch(function () {});
        }
      } catch (err) {
        copyBtn.textContent = code;
      }
    }
  });

  // 8b3. Business Portal Printable Payment Receipt Modal.
  const receiptModal = document.getElementById('kq-receipt-modal');
  if (receiptModal) {
    document.querySelectorAll('[data-kq-print-receipt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const fields = ['id', 'owner', 'place', 'plan', 'gateway', 'amount', 'ref', 'date'];
        fields.forEach(function (f) {
          const target = receiptModal.querySelector('[data-kq-rcp="' + f + '"]');
          if (target) {
            const val = btn.getAttribute('data-receipt-' + f) || '—';
            target.textContent = f === 'id' ? ('#' + val) : val;
          }
        });
        openAccessibleModal(receiptModal, btn);
      });
    });
    receiptModal.querySelectorAll('[data-kq-close-receipt]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeAccessibleModal(receiptModal); });
    });
    receiptModal.querySelectorAll('[data-kq-trigger-print]').forEach(function (btn) {
      btn.addEventListener('click', function () { window.print(); });
    });
    receiptModal.addEventListener('click', function (e) {
      if (e.target === receiptModal) closeAccessibleModal(receiptModal);
    });
  }

  // 8c. SMS OTP Login (Portal & My Account - Melipayamak / Kavenegar).
  document.querySelectorAll('[data-kq-otp-login]').forEach(function (box) {
    const reqForm = box.querySelector('[data-kq-otp-request-form]');
    const verForm = box.querySelector('[data-kq-otp-verify-form]');
    const statusEl = box.querySelector('[data-kq-otp-status]');
    const otpContext = box.getAttribute('data-otp-context') || 'portal';
    if (!reqForm || !verForm) return;

    reqForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (reqForm.dataset.kqSubmitting === '1') return;
      const phoneInput = reqForm.querySelector('input[name="phone"]');
      const hpInput = reqForm.querySelector('input[name="_kq_hp"]');
      const tsInput = reqForm.querySelector('input[name="cf-turnstile-response"]');
      const phone = phoneInput ? phoneInput.value.trim() : '';
      if (!phone) return;
      setFormBusy(reqForm, true);
      setStatus(statusEl, 'در حال ارسال کد تایید...', 'loading');
      try {
        const res = await apiPost('auth/otp-request', {
          phone: phone,
          context: otpContext,
          _kq_hp: hpInput ? hpInput.value : '',
          'cf-turnstile-response': tsInput ? tsInput.value : '',
        });
        setStatus(statusEl, res.message || 'کد تایید ارسال شد.', 'success');
        const verPhone = verForm.querySelector('input[name="phone"]');
        if (verPhone) verPhone.value = phone;
        verForm.hidden = false;
        const codeInput = verForm.querySelector('input[name="code"]');
        if (codeInput) codeInput.focus();
      } catch (err) {
        setStatus(statusEl, err.message || 'خطا در ارسال کد تایید.', 'error');
      } finally {
        setFormBusy(reqForm, false);
      }
    });

    verForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (verForm.dataset.kqSubmitting === '1') return;
      const verPhone = verForm.querySelector('input[name="phone"]');
      const codeInput = verForm.querySelector('input[name="code"]');
      const phone = verPhone ? verPhone.value.trim() : '';
      const code = codeInput ? codeInput.value.trim() : '';
      if (!phone || !code) return;
      setFormBusy(verForm, true);
      setStatus(statusEl, 'در حال بررسی کد...', 'loading');
      let redirected = false;
      try {
        const otpRedirect = box.getAttribute('data-otp-redirect') || '';
        const res = await apiPost('auth/otp-verify', { phone: phone, code: code, redirect_to: otpRedirect });
        setStatus(statusEl, res.message || 'ورود موفق! در حال انتقال...', 'success');
        redirected = true;
        window.location.href = (res && res.redirect) ? res.redirect : window.location.href;
      } catch (err) {
        setStatus(statusEl, err.message || 'کد واردشده نامعتبر است.', 'error');
      } finally {
        if (!redirected) setFormBusy(verForm, false);
      }
    });
  });

  // 8c2. Citizen Auth Tabs (Login <-> Native Registration) + Native Registration Form + Verified Mobile Box.
  document.querySelectorAll('[data-kq-auth-tabs]').forEach(function (wrap) {
    const tabs = wrap.querySelectorAll('[data-kq-auth-tab]');
    const panels = wrap.querySelectorAll('[data-kq-auth-panel]');
    tabs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const target = btn.getAttribute('data-kq-auth-tab');
        tabs.forEach(function (t) {
          const active = t.getAttribute('data-kq-auth-tab') === target;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        panels.forEach(function (p) {
          p.hidden = p.getAttribute('data-kq-auth-panel') !== target;
        });
      });
    });
  });

  document.querySelectorAll('[data-kq-register-form]').forEach(function (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (form.dataset.kqSubmitting === '1') return;
      const statusEl = form.querySelector('[data-kq-form-status]');
      const fd = new FormData(form);
      const payload = {};
      fd.forEach(function (val, key) { payload[key] = val; });
      setFormBusy(form, true);
      setStatus(statusEl, 'در حال ایجاد حساب کاربری...', 'loading');
      let redirected = false;
      try {
        const res = await apiPost('auth/register', payload);
        setStatus(statusEl, res.message || 'حساب کاربری ایجاد شد.', 'success');
        redirected = true;
        window.location.href = (res && res.redirect) ? res.redirect : window.location.href;
      } catch (err) {
        setStatus(statusEl, err.message || 'خطا در ثبت‌نام. لطفاً اطلاعات را بررسی کنید.', 'error');
      } finally {
        if (!redirected) setFormBusy(form, false);
      }
    });
  });

  document.querySelectorAll('[data-kq-account-mobile-box]').forEach(function (box) {
    const sendForm = box.querySelector('[data-kq-mobile-send-form]');
    const confirmForm = box.querySelector('[data-kq-mobile-confirm-form]');
    const statusEl = box.querySelector('[data-kq-mobile-status]');
    const smsReady = box.getAttribute('data-sms-ready') === '1';
    if (!sendForm) return;

    sendForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (sendForm.dataset.kqSubmitting === '1') return;
      const phoneInput = sendForm.querySelector('input[name="phone"]');
      const phone = phoneInput ? phoneInput.value.trim() : '';
      if (!phone) return;
      setFormBusy(sendForm, true);
      setStatus(statusEl, smsReady ? 'در حال ارسال کد تایید...' : 'در حال ذخیره شماره...', 'loading');
      try {
        const res = await apiPost('account/mobile-verify', { action: smsReady ? 'send' : 'save', phone: phone });
        setStatus(statusEl, res.message || 'انجام شد.', 'success');
        if (res && res.needs_otp && confirmForm) {
          const cfPhone = confirmForm.querySelector('input[name="phone"]');
          if (cfPhone) cfPhone.value = phone;
          confirmForm.hidden = false;
          const codeEl = confirmForm.querySelector('input[name="code"]');
          if (codeEl) codeEl.focus();
        }
      } catch (err) {
        setStatus(statusEl, err.message || 'خطا در ثبت شماره موبایل.', 'error');
      } finally {
        setFormBusy(sendForm, false);
      }
    });

    if (confirmForm) {
      confirmForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (confirmForm.dataset.kqSubmitting === '1') return;
        const cfPhone = confirmForm.querySelector('input[name="phone"]');
        const codeEl = confirmForm.querySelector('input[name="code"]');
        const phone = cfPhone ? cfPhone.value.trim() : '';
        const code = codeEl ? codeEl.value.trim() : '';
        if (!phone || !code) return;
        setFormBusy(confirmForm, true);
        setStatus(statusEl, 'در حال بررسی کد تایید...', 'loading');
        try {
          const res = await apiPost('account/mobile-verify', { action: 'confirm', phone: phone, code: code });
          setStatus(statusEl, res.message || 'شماره موبایل تایید و ثبت شد.', 'success');
          confirmForm.hidden = true;
          confirmForm.reset();
        } catch (err) {
          setStatus(statusEl, err.message || 'کد تایید نامعتبر است.', 'error');
        } finally {
          setFormBusy(confirmForm, false);
        }
      });
    }
  });

  // 9. Place Gallery Lightbox Modal & Escape Key Handler.
  const lbModal = document.getElementById('kq-lightbox-modal');
  const lbImg = document.getElementById('kq-lightbox-img');
  if (lbModal && lbImg) {
    document.querySelectorAll('[data-kq-lightbox]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const src = btn.getAttribute('data-kq-lightbox');
        if (src) {
          lbImg.src = src;
          openAccessibleModal(lbModal, btn);
        }
      });
    });
    document.querySelectorAll('[data-kq-close-lightbox]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeAccessibleModal(lbModal);
      });
    });
    lbModal.addEventListener('click', function (e) {
      if (e.target === lbModal) closeAccessibleModal(lbModal);
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (drawer && !drawer.hidden) setDrawerOpen(false, true);
    if (reportModal && !reportModal.hidden) closeAccessibleModal(reportModal);
    if (claimModal && !claimModal.hidden) closeAccessibleModal(claimModal);
    if (lbModal && !lbModal.hidden) closeAccessibleModal(lbModal);
    if (receiptModal && !receiptModal.hidden) closeAccessibleModal(receiptModal);
  });

  // 10. Share / Copy Link Button on Single Place Page.
  document.querySelectorAll('[data-kq-share-btn]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      const title = btn.getAttribute('data-share-title') || document.title;
      const url = btn.getAttribute('data-share-url') || window.location.href;
      try {
        if (navigator.share) {
          await navigator.share({ title: title, url: url });
          return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
          const orig = btn.textContent;
          btn.textContent = 'لینک کپی شد ✓';
          setTimeout(function () { btn.textContent = orig; }, 2000);
        }
      } catch (e) {}
    });
  });

  // 11. Advertising Page Plan Tabs Switcher (Physical vs Online Qom Businesses).
  document.querySelectorAll('[data-kq-plan-tabs]').forEach(function (tabBar) {
    const tabs = tabBar.querySelectorAll('[data-kq-plan-tab]');
    const panels = document.querySelectorAll('[data-kq-plan-panel]');
    tabs.forEach(function (tabBtn) {
      tabBtn.addEventListener('click', function () {
        const target = tabBtn.getAttribute('data-kq-plan-tab');
        tabs.forEach(function (t) {
          const active = t.getAttribute('data-kq-plan-tab') === target;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        panels.forEach(function (p) {
          p.hidden = p.getAttribute('data-kq-plan-panel') !== target;
        });
        if (window.history && window.history.replaceState) {
          try {
            const u = new URL(window.location.href);
            if (target === 'online') {
              u.searchParams.set('tab', 'online');
            } else {
              u.searchParams.delete('tab');
            }
            window.history.replaceState({}, '', u.toString());
          } catch (e) {}
        }
      });
    });
  });
})();
