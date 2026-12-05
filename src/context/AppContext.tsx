import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  AuthUser,
  Category,
  EntitlementTier,
  FieldRegistryKind,
  Neighborhood,
  setAccessToken,
  silentRefresh,
} from '../lib/api';

export interface SiteSettings {
  site_title: string;
  site_tagline: string;
  site_description: string;
  hero_heading: string;
  hero_subtitle: string;
  hero_image: string;
  contact_phone: string;
  contact_email: string;
  office_address: string;
  working_hours: string;
  instagram: string;
  telegram: string;
  eitaa: string;
  enable_submissions: boolean;
  about_body: string;
  guide_body: string;
  terms_body: string;
  primary_color: string;
  copyright_text: string;
  homepage_section_order?: string[];
}

export interface BootstrapData {
  settings: SiteSettings;
  map_config?: {
    tile_url: string;
    attribution: string;
  };
  captcha?: {
    provider: 'internal' | 'hcaptcha';
    fallback_policy: 'fallback_to_internal' | 'fail_closed' | 'fail_open';
    hcaptcha_site_key: string | null;
    hcaptcha_ready: boolean;
    effective_mode: 'hcaptcha' | 'internal';
  };
  entitlements: Record<string, EntitlementTier>;
  categories: Category[];
  neighborhoods: Neighborhood[];
  kinds: FieldRegistryKind[];
  stats: {
    physical_count: number;
    online_count: number;
    knowledge_count?: number;
    events_count?: number;
    active_offers_count: number;
    reviews_count: number;
  };
  adminSetupRequired: boolean;
}

interface AppContextValue {
  loading: boolean;
  bootstrap: BootstrapData | null;
  user: AuthUser | null;
  bookmarkIds: number[];
  refreshBootstrap: () => Promise<void>;
  setSession: (token: string, user: AuthUser) => void;
  logout: () => Promise<void>;
  toggleBookmark: (placeId: number) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);
const GUEST_BM_KEY = 'kq_guest_bookmarks';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bookmarkIds, setBookmarkIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(GUEST_BM_KEY);
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });

  const loadUserBookmarks = useCallback(async () => {
    try {
      const data = await apiFetch<{ items: Array<{ id: number }> }>('/api/user/bookmarks');
      setBookmarkIds(data.items.map((i) => i.id));
    } catch {
      // ignore
    }
  }, []);

  const refreshBootstrap = useCallback(async () => {
    const data = await apiFetch<BootstrapData & { user: AuthUser | null }>('/api/bootstrap');
    setBootstrap({
      settings: data.settings,
      map_config: data.map_config,
      captcha: data.captcha,
      entitlements: data.entitlements,
      categories: data.categories,
      neighborhoods: data.neighborhoods,
      kinds: data.kinds || [],
      stats: data.stats,
      adminSetupRequired: data.adminSetupRequired,
    });
    if (data.user) {
      setUser(data.user);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        // Attempt silent JWT session restoration from HttpOnly refresh cookie
        const restored = await silentRefresh();
        if (active && restored) {
          setUser(restored.user);
        }
        await refreshBootstrap();
        if (active && restored) {
          await loadUserBookmarks();
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshBootstrap, loadUserBookmarks]);

  const setSession = useCallback(
    (token: string, nextUser: AuthUser) => {
      setAccessToken(token);
      setUser(nextUser);
      void loadUserBookmarks();
      void refreshBootstrap();
    },
    [loadUserBookmarks, refreshBootstrap]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
    try {
      const raw = localStorage.getItem(GUEST_BM_KEY);
      setBookmarkIds(raw ? (JSON.parse(raw) as number[]) : []);
    } catch {
      setBookmarkIds([]);
    }
  }, []);

  const toggleBookmark = useCallback(
    async (placeId: number): Promise<boolean> => {
      if (user) {
        const res = await apiFetch<{ bookmarked: boolean }>(`/api/user/bookmarks/${placeId}`, {
          method: 'POST',
        });
        setBookmarkIds((prev) =>
          res.bookmarked ? Array.from(new Set([...prev, placeId])) : prev.filter((id) => id !== placeId)
        );
        return res.bookmarked;
      }

      let added = false;
      setBookmarkIds((prev) => {
        const exists = prev.includes(placeId);
        added = !exists;
        const next = exists ? prev.filter((id) => id !== placeId) : [...prev, placeId];
        try {
          localStorage.setItem(GUEST_BM_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      return added;
    },
    [user]
  );

  return (
    <AppContext.Provider
      value={{ loading, bootstrap, user, bookmarkIds, refreshBootstrap, setSession, logout, toggleBookmark }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
