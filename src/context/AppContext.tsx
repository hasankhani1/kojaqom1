import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  Place,
  PlaceType,
  BusinessOwner,
  CrmActivityNote,
  CrmTask,
  CrmRole,
  Category,
  EventItem,
  Article,
  Review,
  Neighborhood,
  HomepageSectionConfig,
  SearchSettingsConfig,
  SiteSettings,
  BusinessClaimSubmission,
  ContactMessage,
  AdSlotType,
  BusinessOrder,
  TicketCategory,
  TicketStatus,
  SupportTicket,
  BusinessBranch,
  CrmCommunication,
  AdCampaign,
  PortalNotification,
  PublicUserAccount,
  TaskStatus,
  StageHistoryEntry,
} from '../types';
import {
  INITIAL_OWNERS,
  INITIAL_PLACES,
  INITIAL_CATEGORIES,
  INITIAL_NEIGHBORHOODS,
  INITIAL_EVENTS,
  INITIAL_ARTICLES,
  INITIAL_REVIEWS,
  INITIAL_HOMEPAGE_SECTIONS,
  INITIAL_SEARCH_SETTINGS,
  INITIAL_SITE_SETTINGS,
  INITIAL_SUBMISSIONS,
  INITIAL_CRM_ACTIVITIES,
  INITIAL_CRM_TASKS,
  INITIAL_CONTACT_MESSAGES,
  INITIAL_ORDERS,
  INITIAL_TICKETS,
} from '../data/initialData';
import {
  INITIAL_BRANCHES,
  INITIAL_CRM_COMMUNICATIONS,
  INITIAL_AD_CAMPAIGNS,
  INITIAL_PORTAL_NOTIFICATIONS,
  INITIAL_PUBLIC_USER,
} from '../data/crmSeedData';
import {
  AppPermissionKey,
  calcHaversineKm,
  canRoleAccess,
  CRM_ROLE_META,
  isPromotionExpired,
  normalizePhone,
} from '../utils/geoAndSearch';

export type ActiveAppView =
  | 'home'
  | 'explore'
  | 'category-detail'
  | 'neighborhood-detail'
  | 'events'
  | 'event-detail'
  | 'bookmarks'
  | 'articles'
  | 'map'
  | 'place-detail'
  | 'article-detail'
  | 'search'
  | 'offers'
  | 'advertising'
  | 'guide'
  | 'account'
  | 'brand-profile'
  | 'about'
  | 'contact'
  | 'terms'
  | 'business-portal'
  | '404'
  | 'admin'
  | 'wp-package';

export interface NearbyPlaceMatch {
  place: Place;
  distanceKm: number;
}

interface AppContextType {
  // App views
  currentView: ActiveAppView;
  setCurrentView: (view: ActiveAppView) => void;
  selectedPlaceId: string | null;
  setSelectedPlaceId: (id: string | null) => void;
  selectedArticleId: string | null;
  setSelectedArticleId: (id: string | null) => void;
  selectedNeighborhoodId: string | null;
  setSelectedNeighborhoodId: (id: string | null) => void;
  selectedEventId: string | null;
  setSelectedEventId: (id: string | null) => void;
  selectedBrandOwnerId: string | null;
  setSelectedBrandOwnerId: (id: string | null) => void;

  // Search & Filters
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCategory: string;
  setSelectedCategory: (catId: string) => void;
  selectedSubcategory: string;
  setSelectedSubcategory: (subId: string) => void;
  selectedNeighborhood: string;
  setSelectedNeighborhood: (neighborhood: string) => void;
  selectedPlaceType: 'all' | PlaceType;
  setSelectedPlaceType: (type: 'all' | PlaceType) => void;
  selectedPriceLevel: string;
  setSelectedPriceLevel: (price: string) => void;
  minRating: number;
  setMinRating: (rating: number) => void;
  filterOnlyOpen: boolean;
  setFilterOnlyOpen: (open: boolean) => void;
  sortBy: 'featured' | 'rating' | 'reviews' | 'views' | 'distance';
  setSortBy: (sort: 'featured' | 'rating' | 'reviews' | 'views' | 'distance') => void;

  // Data collections
  places: Place[];
  owners: BusinessOwner[];
  branches: BusinessBranch[];
  categories: Category[];
  neighborhoods: Neighborhood[];
  events: EventItem[];
  articles: Article[];
  reviews: Review[];
  homepageSections: HomepageSectionConfig[];
  searchSettings: SearchSettingsConfig;
  siteSettings: SiteSettings;
  submissions: BusinessClaimSubmission[];
  crmActivities: CrmActivityNote[];
  crmTasks: CrmTask[];
  crmCommunications: CrmCommunication[];
  contactMessages: ContactMessage[];
  orders: BusinessOrder[];
  adCampaigns: AdCampaign[];
  tickets: SupportTicket[];
  portalNotifications: PortalNotification[];
  bookmarkedPlaceIds: string[];
  publicUser: PublicUserAccount | null;

  // RBAC, Owner Auth & Clean Preview Mode
  activeCrmRole: CrmRole;
  setActiveCrmRole: (role: CrmRole) => void;
  canAccess: (perm: AppPermissionKey) => boolean;
  authenticatedOwnerId: string | null;
  loginOwnerByPhone: (phone: string) => BusinessOwner | null;
  loginOwnerWithCredentials: (
    phone: string,
    accessCode?: string
  ) => { owner: BusinessOwner | null; errorReason?: 'not_found' | 'disabled' | 'bad_code' };
  logoutOwner: () => void;
  loginPublicUser: (data: { name: string; phone: string; email?: string; neighborhoodId?: string }) => void;
  logoutPublicUser: () => void;
  demoBarHidden: boolean;
  setDemoBarHidden: (hidden: boolean) => void;

  // Computed Relational & Geo Helpers
  getCategoryPlaceCount: (categoryId: string) => number;
  getSubcategoryPlaceCount: (categoryId: string, subcategoryId: string) => number;
  getNeighborhoodPlaceCount: (neighborhoodId: string) => number;
  getNearbyPlaces: (
    lat: number,
    lng: number,
    excludePlaceId?: string,
    maxKm?: number,
    filterType?: 'all' | PlaceType
  ) => NearbyPlaceMatch[];
  getNearbyEvents: (neighborhoodId: string, placeId?: string) => EventItem[];
  trackPlaceInteraction: (placeId: string, type: 'phone' | 'map' | 'social') => void;
  runPromotionExpirationCheck: () => number;

  // Mutators
  addPlace: (
    placeData: Omit<
      Place,
      'id' | 'createdAt' | 'updatedAt' | 'viewsCount' | 'reviewCount' | 'rating' | 'leadStats'
    >
  ) => Place;
  updatePlace: (id: string, placeData: Partial<Place>) => void;
  deletePlace: (id: string) => void;

  addOwner: (owner: Omit<BusinessOwner, 'id' | 'joinedAt'>) => BusinessOwner;
  updateOwner: (id: string, updates: Partial<BusinessOwner>) => void;
  assignPlaceToOwner: (placeId: string, ownerId: string) => void;
  detachPlaceFromOwner: (placeId: string) => void;

  addBranch: (branch: Omit<BusinessBranch, 'id'>) => BusinessBranch;
  updateBranch: (id: string, updates: Partial<BusinessBranch>) => void;
  deleteBranch: (id: string) => void;

  purchaseOwnerPlan: (
    ownerId: string,
    planType: 'featured' | 'vip',
    durationMonths: 1 | 3 | 12,
    amountToman: number
  ) => BusinessOrder;
  purchaseAdPlacement: (
    ownerId: string,
    placeId: string,
    slotType: AdSlotType,
    durationDays: 7 | 14 | 30,
    amountToman: number
  ) => BusinessOrder;

  addAdCampaign: (campaign: Omit<AdCampaign, 'id' | 'impressions' | 'clicks'>) => AdCampaign;
  toggleAdCampaignStatus: (id: string) => void;
  renewAdCampaign: (id: string) => void;

  createSupportTicket: (data: {
    ownerId: string;
    placeId?: string;
    subject: string;
    category: TicketCategory;
    priority: 'normal' | 'urgent';
    initialMessage: string;
    attachmentName?: string;
  }) => SupportTicket;
  replyToSupportTicket: (
    ticketId: string,
    senderRole: 'owner' | 'admin',
    senderName: string,
    body: string
  ) => void;
  updateSupportTicketStatus: (ticketId: string, status: TicketStatus) => void;
  updateSupportTicketMeta: (
    ticketId: string,
    updates: Partial<Pick<SupportTicket, 'assignedTo' | 'internalNotes' | 'priority' | 'status'>>
  ) => void;

  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (ownerId: string) => void;

  addCategory: (cat: Omit<Category, 'id'>) => void;
  updateCategory: (id: string, updates: Partial<Category>) => void;
  deleteCategory: (id: string) => void;

  addEvent: (ev: Omit<EventItem, 'id'>) => void;
  updateEvent: (id: string, updates: Partial<EventItem>) => void;
  deleteEvent: (id: string) => void;

  addArticle: (art: Omit<Article, 'id'>) => void;
  updateArticle: (id: string, updates: Partial<Article>) => void;
  deleteArticle: (id: string) => void;

  addReview: (placeId: string, authorName: string, rating: number, comment: string) => void;
  updateReviewStatus: (reviewId: string, status: 'approved' | 'pending') => void;
  replyToReview: (
    reviewId: string,
    reply: string,
    meta?: { by?: 'owner' | 'admin'; author?: string }
  ) => void;
  deleteReview: (reviewId: string) => void;

  toggleBookmark: (placeId: string) => void;
  clearBookmarks: () => void;

  addSubmission: (
    submission: Omit<
      BusinessClaimSubmission,
      'id' | 'submissionDate' | 'status' | 'crmStage' | 'assignedTo'
    >
  ) => BusinessClaimSubmission;
  updateSubmissionStatus: (id: string, status: 'approved' | 'rejected') => void;
  updateSubmissionCrm: (id: string, updates: Partial<BusinessClaimSubmission>, note?: string) => void;

  addCrmActivity: (note: Omit<CrmActivityNote, 'id' | 'createdAt'>) => void;
  addCrmCommunication: (comm: Omit<CrmCommunication, 'id' | 'createdAt'>) => void;
  convertMessageToLead: (messageId: string) => BusinessClaimSubmission | null;
  addCrmTask: (task: Omit<CrmTask, 'id'>) => void;
  toggleCrmTask: (taskId: string) => void;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  deleteCrmTask: (taskId: string) => void;

  addContactMessage: (msg: Omit<ContactMessage, 'id' | 'date' | 'read'>) => void;
  markContactMessageRead: (id: string) => void;
  deleteContactMessage: (id: string) => void;

  updateHomepageSection: (id: string, updates: Partial<HomepageSectionConfig>) => void;
  updateSearchSettings: (updates: Partial<SearchSettingsConfig>) => void;
  updateSiteSettings: (settings: Partial<SiteSettings>) => void;

  // Navigation helpers
  navigateToPlace: (placeId: string) => void;
  navigateToArticle: (articleId: string) => void;
  navigateToCategory: (categoryId: string, subcategoryId?: string) => void;
  navigateToNeighborhood: (neighborhoodId: string) => void;
  navigateToEvent: (eventId: string) => void;
  navigateToBrandProfile: (ownerId: string) => void;
  navigateToView: (view: ActiveAppView) => void;
  getShareUrl: (view: ActiveAppView, id?: string) => string;
  isPlaceOpenNow: (place: Place) => { isOpen: boolean; label: string };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

const VALID_VIEWS: ActiveAppView[] = [
  'home',
  'explore',
  'category-detail',
  'neighborhood-detail',
  'events',
  'event-detail',
  'bookmarks',
  'articles',
  'map',
  'place-detail',
  'article-detail',
  'search',
  'offers',
  'advertising',
  'guide',
  'account',
  'brand-profile',
  'about',
  'contact',
  'terms',
  'business-portal',
  '404',
  'admin',
  'wp-package',
];

function parseInitialRoute(): {
  view: ActiveAppView;
  placeId: string | null;
  articleId: string | null;
  neighborhoodId: string | null;
  eventId: string | null;
  brandOwnerId: string | null;
  categoryId: string;
  subcategoryId: string;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawView = params.get('view') as ActiveAppView | null;
    const view = rawView && VALID_VIEWS.includes(rawView) ? rawView : 'home';
    const id = params.get('id');
    return {
      view,
      placeId: view === 'place-detail' && id ? id : null,
      articleId: view === 'article-detail' && id ? id : null,
      neighborhoodId: view === 'neighborhood-detail' && id ? id : null,
      eventId: view === 'event-detail' && id ? id : null,
      brandOwnerId: view === 'brand-profile' && id ? id : null,
      categoryId: view === 'category-detail' && id ? id : 'all',
      subcategoryId: params.get('sub') || 'all',
    };
  } catch {
    return {
      view: 'home',
      placeId: null,
      articleId: null,
      neighborhoodId: null,
      eventId: null,
      brandOwnerId: null,
      categoryId: 'all',
      subcategoryId: 'all',
    };
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialRoute = parseInitialRoute();

  const [currentView, setCurrentView] = useState<ActiveAppView>(initialRoute.view);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(initialRoute.placeId);
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(initialRoute.articleId);
  const [selectedNeighborhoodId, setSelectedNeighborhoodId] = useState<string | null>(
    initialRoute.neighborhoodId
  );
  const [selectedEventId, setSelectedEventId] = useState<string | null>(initialRoute.eventId);
  const [selectedBrandOwnerId, setSelectedBrandOwnerId] = useState<string | null>(
    initialRoute.brandOwnerId
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialRoute.categoryId);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(initialRoute.subcategoryId);
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string>('all');
  const [selectedPlaceType, setSelectedPlaceType] = useState<'all' | PlaceType>('all');
  const [selectedPriceLevel, setSelectedPriceLevel] = useState<string>('all');
  const [minRating, setMinRating] = useState<number>(0);
  const [filterOnlyOpen, setFilterOnlyOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'rating' | 'reviews' | 'views' | 'distance'>('featured');

  const [places, setPlaces] = useState<Place[]>(() => loadFromStorage('kojaqom_places_v5', INITIAL_PLACES));
  const [owners, setOwners] = useState<BusinessOwner[]>(() => loadFromStorage('kojaqom_owners_v5', INITIAL_OWNERS));
  const [branches, setBranches] = useState<BusinessBranch[]>(() =>
    loadFromStorage('kojaqom_branches_v6', INITIAL_BRANCHES)
  );
  const [categories, setCategories] = useState<Category[]>(() => loadFromStorage('kojaqom_categories_v5', INITIAL_CATEGORIES));
  const [neighborhoods] = useState<Neighborhood[]>(INITIAL_NEIGHBORHOODS);
  const [events, setEvents] = useState<EventItem[]>(() => loadFromStorage('kojaqom_events_v5', INITIAL_EVENTS));
  const [articles, setArticles] = useState<Article[]>(() => loadFromStorage('kojaqom_articles_v5', INITIAL_ARTICLES));
  const [reviews, setReviews] = useState<Review[]>(() => loadFromStorage('kojaqom_reviews_v6', INITIAL_REVIEWS));
  const [homepageSections, setHomepageSections] = useState<HomepageSectionConfig[]>(() =>
    loadFromStorage('kojaqom_homepage_sections_v6', INITIAL_HOMEPAGE_SECTIONS)
  );
  const [searchSettings, setSearchSettings] = useState<SearchSettingsConfig>(() =>
    loadFromStorage('kojaqom_search_settings_v5', INITIAL_SEARCH_SETTINGS)
  );
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() =>
    loadFromStorage('kojaqom_site_settings_v6', INITIAL_SITE_SETTINGS)
  );
  const [submissions, setSubmissions] = useState<BusinessClaimSubmission[]>(() =>
    loadFromStorage('kojaqom_submissions_v5', INITIAL_SUBMISSIONS)
  );
  const [crmActivities, setCrmActivities] = useState<CrmActivityNote[]>(() =>
    loadFromStorage('kojaqom_crm_activities_v5', INITIAL_CRM_ACTIVITIES)
  );
  const [crmTasks, setCrmTasks] = useState<CrmTask[]>(() =>
    loadFromStorage('kojaqom_crm_tasks_v5', INITIAL_CRM_TASKS)
  );
  const [crmCommunications, setCrmCommunications] = useState<CrmCommunication[]>(() =>
    loadFromStorage('kojaqom_crm_comms_v6', INITIAL_CRM_COMMUNICATIONS)
  );
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>(() =>
    loadFromStorage('kojaqom_contact_messages_v5', INITIAL_CONTACT_MESSAGES)
  );
  const [orders, setOrders] = useState<BusinessOrder[]>(() =>
    loadFromStorage('kojaqom_orders_v5', INITIAL_ORDERS)
  );
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>(() =>
    loadFromStorage('kojaqom_ad_campaigns_v6', INITIAL_AD_CAMPAIGNS)
  );
  const [tickets, setTickets] = useState<SupportTicket[]>(() =>
    loadFromStorage('kojaqom_tickets_v5', INITIAL_TICKETS)
  );
  const [portalNotifications, setPortalNotifications] = useState<PortalNotification[]>(() =>
    loadFromStorage('kojaqom_portal_notifs_v6', INITIAL_PORTAL_NOTIFICATIONS)
  );
  const [bookmarkedPlaceIds, setBookmarkedPlaceIds] = useState<string[]>(() =>
    loadFromStorage('kojaqom_bookmarks_v5', ['timcheh-bozorg', 'sohan-haj-hossein'])
  );
  const [publicUser, setPublicUser] = useState<PublicUserAccount | null>(() =>
    loadFromStorage('kojaqom_public_user_v6', INITIAL_PUBLIC_USER)
  );

  const [activeCrmRole, setActiveCrmRole] = useState<CrmRole>('super_admin');
  const [authenticatedOwnerId, setAuthenticatedOwnerId] = useState<string | null>(() =>
    loadFromStorage('kojaqom_auth_owner_v5', null)
  );
  const [demoBarHidden, setDemoBarHidden] = useState<boolean>(false);

  const canAccess = (perm: AppPermissionKey) => canRoleAccess(activeCrmRole, perm);

  useEffect(() => saveToStorage('kojaqom_places_v5', places), [places]);
  useEffect(() => saveToStorage('kojaqom_owners_v5', owners), [owners]);
  useEffect(() => saveToStorage('kojaqom_branches_v6', branches), [branches]);
  useEffect(() => saveToStorage('kojaqom_categories_v5', categories), [categories]);
  useEffect(() => saveToStorage('kojaqom_events_v5', events), [events]);
  useEffect(() => saveToStorage('kojaqom_articles_v5', articles), [articles]);
  useEffect(() => saveToStorage('kojaqom_reviews_v6', reviews), [reviews]);
  useEffect(() => saveToStorage('kojaqom_homepage_sections_v6', homepageSections), [homepageSections]);
  useEffect(() => saveToStorage('kojaqom_search_settings_v5', searchSettings), [searchSettings]);
  useEffect(() => saveToStorage('kojaqom_site_settings_v6', siteSettings), [siteSettings]);
  useEffect(() => saveToStorage('kojaqom_submissions_v5', submissions), [submissions]);
  useEffect(() => saveToStorage('kojaqom_crm_activities_v5', crmActivities), [crmActivities]);
  useEffect(() => saveToStorage('kojaqom_crm_tasks_v5', crmTasks), [crmTasks]);
  useEffect(() => saveToStorage('kojaqom_crm_comms_v6', crmCommunications), [crmCommunications]);
  useEffect(() => saveToStorage('kojaqom_contact_messages_v5', contactMessages), [contactMessages]);
  useEffect(() => saveToStorage('kojaqom_orders_v5', orders), [orders]);
  useEffect(() => saveToStorage('kojaqom_ad_campaigns_v6', adCampaigns), [adCampaigns]);
  useEffect(() => saveToStorage('kojaqom_tickets_v5', tickets), [tickets]);
  useEffect(() => saveToStorage('kojaqom_portal_notifs_v6', portalNotifications), [portalNotifications]);
  useEffect(() => saveToStorage('kojaqom_bookmarks_v5', bookmarkedPlaceIds), [bookmarkedPlaceIds]);
  useEffect(() => saveToStorage('kojaqom_public_user_v6', publicUser), [publicUser]);
  useEffect(() => saveToStorage('kojaqom_auth_owner_v5', authenticatedOwnerId), [authenticatedOwnerId]);

  // Listen for browser Back/Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const route = parseInitialRoute();
      setCurrentView(route.view);
      setSelectedPlaceId(route.placeId);
      setSelectedArticleId(route.articleId);
      setSelectedNeighborhoodId(route.neighborhoodId);
      setSelectedEventId(route.eventId);
      setSelectedBrandOwnerId(route.brandOwnerId);
      if (route.view === 'category-detail') {
        setSelectedCategory(route.categoryId);
        setSelectedSubcategory(route.subcategoryId);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Keyboard shortcut Ctrl+Shift+D to toggle DemoSwitcher visibility
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDemoBarHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Apply dynamic primary theme CSS custom property from SiteSettings
  useEffect(() => {
    document.documentElement.style.setProperty('--kq-primary', siteSettings.primaryColor || '#0f766e');
  }, [siteSettings.primaryColor]);

  // Dynamic relational count helpers
  const getCategoryPlaceCount = (categoryId: string) => {
    return places.filter((p) => p.status === 'published' && p.categoryId === categoryId).length;
  };

  const getSubcategoryPlaceCount = (categoryId: string, subcategoryId: string) => {
    return places.filter(
      (p) => p.status === 'published' && p.categoryId === categoryId && p.subcategoryId === subcategoryId
    ).length;
  };

  const getNeighborhoodPlaceCount = (neighborhoodId: string) => {
    return places.filter((p) => p.status === 'published' && p.neighborhoodId === neighborhoodId).length;
  };

  // Proximity / Geo-graph query
  const getNearbyPlaces = (
    lat: number,
    lng: number,
    excludePlaceId?: string,
    maxKm = 4.5,
    filterType: 'all' | PlaceType = 'all'
  ): NearbyPlaceMatch[] => {
    return places
      .filter((p) => p.status === 'published' && p.id !== excludePlaceId)
      .filter((p) => (filterType === 'all' ? true : p.placeType === filterType))
      .map((place) => ({
        place,
        distanceKm: calcHaversineKm(lat, lng, place.lat, place.lng),
      }))
      .filter((item) => item.distanceKm <= maxKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  };

  const getNearbyEvents = (neighborhoodId: string, placeId?: string) => {
    return events.filter(
      (ev) => ev.neighborhoodId === neighborhoodId || (placeId && ev.placeId === placeId)
    );
  };

  const trackPlaceInteraction = (placeId: string, type: 'phone' | 'map' | 'social') => {
    setPlaces((prev) =>
      prev.map((p) => {
        if (p.id !== placeId) return p;
        const stats = p.leadStats || { phoneClicks: 0, mapClicks: 0, socialClicks: 0, bookmarks: 0 };
        return {
          ...p,
          leadStats: {
            ...stats,
            phoneClicks: type === 'phone' ? stats.phoneClicks + 1 : stats.phoneClicks,
            mapClicks: type === 'map' ? stats.mapClicks + 1 : stats.mapClicks,
            socialClicks: type === 'social' ? stats.socialClicks + 1 : stats.socialClicks,
          },
        };
      })
    );
  };

  const runPromotionExpirationCheck = (): number => {
    const expiredPlaces = places.filter((p) => isPromotionExpired(p));
    if (expiredPlaces.length === 0) return 0;

    const expiredIds = new Set(expiredPlaces.map((p) => p.id));
    setPlaces((prev) =>
      prev.map((p) =>
        expiredIds.has(p.id)
          ? { ...p, isPromoted: false, updatedAt: new Date().toISOString() }
          : p
      )
    );

    expiredPlaces.forEach((p) => {
      addCrmActivity({
        targetType: p.ownerId ? 'owner' : 'place',
        targetId: p.ownerId || p.id,
        authorName: 'اتوماسیون اشتراک',
        authorRole: 'super_admin',
        type: 'system',
        content: `مهلت جایگاه ویژه «${p.title}» (${p.promotionExpiresAt || ''}) به پایان رسید و وظیفه تمدید ایجاد شد.`,
      });
      addCrmTask({
        title: `پیگیری تمدید جایگاه ویژه ${p.title}`,
        targetId: p.ownerId || p.id,
        targetName: p.brandName || p.title,
        assigneeName: CRM_ROLE_META.crm_agent.agentName,
        assigneeRole: 'crm_agent',
        dueDate: 'امروز',
        priority: 'high',
        completed: false,
      });
    });

    return expiredPlaces.length;
  };

  const addPlace = (
    placeData: Omit<
      Place,
      'id' | 'createdAt' | 'updatedAt' | 'viewsCount' | 'reviewCount' | 'rating' | 'leadStats'
    >
  ) => {
    const id = `place-${Date.now()}`;
    const nObj = neighborhoods.find((n) => n.id === placeData.neighborhoodId);
    const newPlace: Place = {
      ...placeData,
      neighborhood: nObj?.name || placeData.neighborhood,
      id,
      rating: 5.0,
      reviewCount: 0,
      viewsCount: 1,
      leadStats: { phoneClicks: 0, mapClicks: 0, socialClicks: 0, bookmarks: 0 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setPlaces((prev) => [newPlace, ...prev]);
    return newPlace;
  };

  const updatePlace = (id: string, updates: Partial<Place>) => {
    const nObj = updates.neighborhoodId
      ? neighborhoods.find((n) => n.id === updates.neighborhoodId)
      : undefined;
    setPlaces((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              ...updates,
              ...(nObj ? { neighborhood: nObj.name } : {}),
              updatedAt: new Date().toISOString(),
            }
          : p
      )
    );
  };

  const deletePlace = (id: string) => {
    setPlaces((prev) => prev.filter((p) => p.id !== id));
  };

  const addOwner = (ownerData: Omit<BusinessOwner, 'id' | 'joinedAt'>) => {
    const newOwner: BusinessOwner = {
      portalEnabled: true,
      accessCode: '1234',
      createdByAdmin: true,
      ...ownerData,
      id: `owner-${Date.now()}`,
      joinedAt: 'امروز',
    };
    setOwners((prev) => [newOwner, ...prev]);
    return newOwner;
  };

  const updateOwner = (id: string, updates: Partial<BusinessOwner>) => {
    setOwners((prev) => prev.map((o) => (o.id === id ? { ...o, ...updates } : o)));
    if (updates.portalEnabled === false && authenticatedOwnerId === id) {
      setAuthenticatedOwnerId(null);
    }
  };

  const assignPlaceToOwner = (placeId: string, ownerId: string) => {
    const targetOwner = owners.find((o) => o.id === ownerId);
    const targetPlace = places.find((p) => p.id === placeId);
    if (!targetOwner || !targetPlace) return;

    updatePlace(placeId, {
      ownerId,
      brandName: targetOwner.brandName || targetOwner.name,
    });
    addCrmActivity({
      targetType: 'owner',
      targetId: ownerId,
      authorName: CRM_ROLE_META[activeCrmRole].agentName,
      authorRole: activeCrmRole,
      type: 'system',
      content: `کسب‌وکار «${targetPlace.title}» توسط ادمین اصلی به پنل ${targetOwner.brandName || targetOwner.name} متصل شد.`,
    });
  };

  const detachPlaceFromOwner = (placeId: string) => {
    const targetPlace = places.find((p) => p.id === placeId);
    if (!targetPlace || !targetPlace.ownerId) return;
    const prevOwnerId = targetPlace.ownerId;
    updatePlace(placeId, { ownerId: undefined });
    addCrmActivity({
      targetType: 'owner',
      targetId: prevOwnerId,
      authorName: CRM_ROLE_META[activeCrmRole].agentName,
      authorRole: activeCrmRole,
      type: 'system',
      content: `اتصال کسب‌وکار «${targetPlace.title}» از پنل صاحب کسب‌وکار توسط ادمین اصلی قطع شد.`,
    });
  };

  const loginOwnerWithCredentials = (
    phone: string,
    accessCode?: string
  ): { owner: BusinessOwner | null; errorReason?: 'not_found' | 'disabled' | 'bad_code' } => {
    const clean = normalizePhone(phone);
    if (clean.length < 10) return { owner: null, errorReason: 'not_found' };

    let matchedOwner = owners.find((o) => normalizePhone(o.phone) === clean) || null;
    if (!matchedOwner) {
      const matchingPlace = places.find(
        (p) => p.phone && normalizePhone(p.phone) === clean && p.ownerId
      );
      if (matchingPlace?.ownerId) {
        matchedOwner = owners.find((o) => o.id === matchingPlace.ownerId) || null;
      }
    }

    if (!matchedOwner) {
      return { owner: null, errorReason: 'not_found' };
    }
    if (matchedOwner.portalEnabled === false) {
      return { owner: null, errorReason: 'disabled' };
    }
    if (accessCode !== undefined) {
      const expected = (matchedOwner.accessCode || '').trim();
      if (!expected || accessCode.trim() !== expected) {
        return { owner: null, errorReason: 'bad_code' };
      }
    }

    setAuthenticatedOwnerId(matchedOwner.id);
    return { owner: matchedOwner };
  };

  const loginOwnerByPhone = (phone: string): BusinessOwner | null => {
    return loginOwnerWithCredentials(phone).owner;
  };

  const logoutOwner = () => {
    setAuthenticatedOwnerId(null);
  };

  const loginPublicUser = (data: {
    name: string;
    phone: string;
    email?: string;
    neighborhoodId?: string;
  }) => {
    setPublicUser({
      id: `user-${Date.now()}`,
      name: data.name.trim(),
      phone: normalizePhone(data.phone) || data.phone.trim(),
      email: data.email?.trim() || undefined,
      neighborhoodId: data.neighborhoodId || 'salariyeh',
      joinedAt: 'امروز',
    });
  };

  const logoutPublicUser = () => {
    setPublicUser(null);
  };

  const addBranch = (branchData: Omit<BusinessBranch, 'id'>): BusinessBranch => {
    const nObj = neighborhoods.find((n) => n.id === branchData.neighborhoodId);
    const created: BusinessBranch = {
      ...branchData,
      neighborhood: nObj?.name || branchData.neighborhood,
      id: `br-${Date.now()}`,
    };
    setBranches((prev) => [created, ...prev]);
    return created;
  };

  const updateBranch = (id: string, updates: Partial<BusinessBranch>) => {
    const nObj = updates.neighborhoodId
      ? neighborhoods.find((n) => n.id === updates.neighborhoodId)
      : undefined;
    setBranches((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, ...updates, ...(nObj ? { neighborhood: nObj.name } : {}) } : b
      )
    );
  };

  const deleteBranch = (id: string) => {
    setBranches((prev) => prev.filter((b) => b.id !== id));
  };

  const computeFutureExpiry = (days: number): { label: string; iso: string } => {
    const futureDate = new Date(Date.now() + days * 86400000);
    const iso = futureDate.toISOString().slice(0, 10);
    const label = `${days} روز اعتبار (تا ${iso})`;
    return { label, iso };
  };

  const purchaseOwnerPlan = (
    ownerId: string,
    planType: 'featured' | 'vip',
    durationMonths: 1 | 3 | 12,
    amountToman: number
  ): BusinessOrder => {
    const durationDays = durationMonths * 30;
    const { label, iso } = computeFutureExpiry(durationDays);
    const planName = planType === 'vip' ? 'پکیج سازمانی VIP' : 'پکیج ویژه (Featured)';
    const order: BusinessOrder = {
      id: `ord-${Date.now()}`,
      ownerId,
      kind: 'plan',
      title: `خرید ${planName} (${durationMonths} ماهه)`,
      planType,
      durationDays,
      amountToman,
      status: 'paid',
      createdAt: 'امروز',
      expiresAt: label,
      expiresAtIso: iso,
    };

    setOrders((prev) => [order, ...prev]);
    updateOwner(ownerId, {
      planType,
      planExpiresAt: `${durationMonths} ماه اعتبار (تا ${iso})`,
    });

    const targetOwner = owners.find((o) => o.id === ownerId);
    addCrmActivity({
      targetType: 'owner',
      targetId: ownerId,
      authorName: targetOwner?.name || 'صاحب کسب‌وکار',
      authorRole: 'crm_agent',
      type: 'system',
      content: `خرید آنلاین ${order.title} به مبلغ ${amountToman.toLocaleString('fa-IR')} تومان ثبت و فعال شد.`,
    });

    return order;
  };

  const purchaseAdPlacement = (
    ownerId: string,
    placeId: string,
    slotType: AdSlotType,
    durationDays: 7 | 14 | 30,
    amountToman: number
  ): BusinessOrder => {
    const { label, iso } = computeFutureExpiry(durationDays);
    const slotTitles: Record<AdSlotType, string> = {
      map_pin_vip: 'پین طلایی نقشه و ردیف اول جستجو',
      homepage_featured: 'جایگاه ویژه صفحه نخست',
      category_top: 'پیشنهاد اول صفحه دسته‌بندی و محله',
    };
    const placeObj = places.find((p) => p.id === placeId);
    const order: BusinessOrder = {
      id: `ord-${Date.now()}`,
      ownerId,
      kind: 'ad_slot',
      title: `${slotTitles[slotType]} — ${placeObj?.title || 'کسب‌وکار'} (${durationDays} روزه)`,
      slotType,
      placeId,
      durationDays,
      amountToman,
      status: 'paid',
      createdAt: 'امروز',
      expiresAt: label,
      expiresAtIso: iso,
    };

    setOrders((prev) => [order, ...prev]);
    updatePlace(placeId, {
      isPromoted: true,
      isFeatured: true,
      promotionExpiresAt: `${durationDays} روزه (تا ${iso})`,
      promotionExpiresAtIso: iso,
    });

    setAdCampaigns((prev) => [
      {
        id: `camp-${Date.now()}`,
        title: `${slotTitles[slotType]} — ${placeObj?.title || 'کسب‌وکار'}`,
        ownerId,
        placeId,
        slotType,
        status: 'active',
        startDate: 'امروز',
        endDate: iso,
        budgetToman: amountToman,
        impressions: 120,
        clicks: 9,
      },
      ...prev,
    ]);

    const targetOwner = owners.find((o) => o.id === ownerId);
    addCrmActivity({
      targetType: 'owner',
      targetId: ownerId,
      authorName: targetOwner?.name || 'صاحب کسب‌وکار',
      authorRole: 'crm_agent',
      type: 'system',
      content: `خرید جایگاه تبلیغاتی «${slotTitles[slotType]}» برای «${placeObj?.title || ''}» (${amountToman.toLocaleString('fa-IR')} تومان) فعال شد.`,
    });

    return order;
  };

  const addAdCampaign = (campaign: Omit<AdCampaign, 'id' | 'impressions' | 'clicks'>): AdCampaign => {
    const created: AdCampaign = {
      ...campaign,
      id: `camp-${Date.now()}`,
      impressions: 0,
      clicks: 0,
    };
    setAdCampaigns((prev) => [created, ...prev]);
    if (created.status === 'active') {
      updatePlace(created.placeId, { isPromoted: true, isFeatured: true });
    }
    return created;
  };

  const toggleAdCampaignStatus = (id: string) => {
    setAdCampaigns((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const nextStatus = c.status === 'active' ? 'paused' : 'active';
        updatePlace(c.placeId, { isPromoted: nextStatus === 'active' });
        return { ...c, status: nextStatus };
      })
    );
  };

  const renewAdCampaign = (id: string) => {
    const { iso } = computeFutureExpiry(30);
    setAdCampaigns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: 'active', endDate: iso } : c))
    );
  };

  const markNotificationRead = (id: string) => {
    setPortalNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsRead = (ownerId: string) => {
    setPortalNotifications((prev) =>
      prev.map((n) => (n.ownerId === ownerId ? { ...n, read: true } : n))
    );
  };

  const createSupportTicket = (data: {
    ownerId: string;
    placeId?: string;
    subject: string;
    category: TicketCategory;
    priority: 'normal' | 'urgent';
    initialMessage: string;
    attachmentName?: string;
  }): SupportTicket => {
    const ownerObj = owners.find((o) => o.id === data.ownerId);
    const ticket: SupportTicket = {
      id: `tkt-${Date.now().toString().slice(-4)}`,
      ownerId: data.ownerId,
      placeId: data.placeId || undefined,
      subject: data.subject.trim(),
      category: data.category,
      priority: data.priority,
      status: 'open',
      assignedTo: CRM_ROLE_META.support_agent.agentName,
      createdAt: 'لحظاتی پیش',
      updatedAt: 'لحظاتی پیش',
      messages: [
        {
          id: `tmsg-${Date.now()}`,
          senderRole: 'owner',
          senderName: ownerObj?.name || 'صاحب کسب‌وکار',
          body: data.initialMessage.trim(),
          createdAt: 'لحظاتی پیش',
          attachmentName: data.attachmentName,
        },
      ],
    };

    setTickets((prev) => [ticket, ...prev]);
    setPortalNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        ownerId: data.ownerId,
        title: `تیکت جدید #${ticket.id} ثبت شد`,
        body: ticket.subject,
        kind: 'ticket',
        read: false,
        createdAt: 'لحظاتی پیش',
      },
      ...prev,
    ]);
    addCrmActivity({
      targetType: 'owner',
      targetId: data.ownerId,
      authorName: ownerObj?.name || 'صاحب کسب‌وکار',
      authorRole: 'crm_agent',
      type: 'note',
      content: `تیکت جدید #${ticket.id} ثبت شد: ${ticket.subject}`,
    });

    return ticket;
  };

  const replyToSupportTicket = (
    ticketId: string,
    senderRole: 'owner' | 'admin',
    senderName: string,
    body: string
  ) => {
    const clean = body.trim();
    if (!clean) return;
    let targetOwnerId: string | undefined;
    let ticketSubject = '';
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        targetOwnerId = t.ownerId;
        ticketSubject = t.subject;
        const nextStatus: TicketStatus =
          t.status === 'closed'
            ? senderRole === 'owner'
              ? 'open'
              : 'closed'
            : senderRole === 'admin'
            ? 'answered'
            : 'open';
        return {
          ...t,
          status: nextStatus,
          responseTimeMinutes: t.responseTimeMinutes || (senderRole === 'admin' ? 18 : undefined),
          updatedAt: 'لحظاتی پیش',
          messages: [
            ...t.messages,
            {
              id: `tmsg-${Date.now()}`,
              senderRole,
              senderName,
              body: clean,
              createdAt: 'لحظاتی پیش',
            },
          ],
        };
      })
    );

    if (senderRole === 'admin' && targetOwnerId) {
      setPortalNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          ownerId: targetOwnerId!,
          title: `پاسخ جدید به تیکت #${ticketId}`,
          body: `${senderName}: ${ticketSubject}`,
          kind: 'ticket',
          read: false,
          createdAt: 'لحظاتی پیش',
        },
        ...prev,
      ]);
    }
  };

  const updateSupportTicketStatus = (ticketId: string, status: TicketStatus) => {
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, status, updatedAt: 'لحظاتی پیش' } : t))
    );
  };

  const updateSupportTicketMeta = (
    ticketId: string,
    updates: Partial<Pick<SupportTicket, 'assignedTo' | 'internalNotes' | 'priority' | 'status'>>
  ) => {
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, ...updates, updatedAt: 'لحظاتی پیش' } : t))
    );
  };

  const addCategory = (cat: Omit<Category, 'id'>) => {
    const id = `cat-${Date.now()}`;
    setCategories((prev) => [...prev, { ...cat, id }]);
  };

  const updateCategory = (id: string, updates: Partial<Category>) => {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
  };

  const deleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const addEvent = (ev: Omit<EventItem, 'id'>) => {
    const id = `event-${Date.now()}`;
    setEvents((prev) => [{ ...ev, id }, ...prev]);
  };

  const updateEvent = (id: string, updates: Partial<EventItem>) => {
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
  };

  const deleteEvent = (id: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  };

  const addArticle = (art: Omit<Article, 'id'>) => {
    const id = `article-${Date.now()}`;
    setArticles((prev) => [{ ...art, id }, ...prev]);
  };

  const updateArticle = (id: string, updates: Partial<Article>) => {
    setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, ...updates } : a)));
  };

  const deleteArticle = (id: string) => {
    setArticles((prev) => prev.filter((a) => a.id !== id));
  };

  const recalculatePlaceRating = (placeId: string, updatedReviews: Review[]) => {
    const approved = updatedReviews.filter((r) => r.placeId === placeId && r.status === 'approved');
    setPlaces((prev) =>
      prev.map((place) => {
        if (place.id !== placeId) return place;
        if (approved.length === 0) return { ...place, reviewCount: 0 };
        const avg = Number((approved.reduce((sum, r) => sum + r.rating, 0) / approved.length).toFixed(1));
        return { ...place, rating: avg, reviewCount: approved.length };
      })
    );
  };

  const addReview = (placeId: string, authorName: string, rating: number, comment: string) => {
    const newRev: Review = {
      id: `rev-${Date.now()}`,
      placeId,
      authorName,
      rating,
      comment,
      date: 'لحظاتی پیش',
      verified: true,
      status: 'approved',
    };
    const nextReviews = [newRev, ...reviews];
    setReviews(nextReviews);
    recalculatePlaceRating(placeId, nextReviews);
  };

  const updateReviewStatus = (reviewId: string, status: 'approved' | 'pending') => {
    const target = reviews.find((r) => r.id === reviewId);
    const nextReviews = reviews.map((r) => (r.id === reviewId ? { ...r, status } : r));
    setReviews(nextReviews);
    if (target) recalculatePlaceRating(target.placeId, nextReviews);
  };

  const replyToReview = (
    reviewId: string,
    reply: string,
    meta?: { by?: 'owner' | 'admin'; author?: string }
  ) => {
    const clean = reply.trim();
    if (!clean) return;
    setReviews((prev) =>
      prev.map((r) =>
        r.id === reviewId
          ? {
              ...r,
              ownerReply: clean,
              ownerReplyBy: meta?.by || 'owner',
              ownerReplyAuthor: meta?.author || r.ownerReplyAuthor,
              ownerReplyDate: 'لحظاتی پیش',
            }
          : r
      )
    );
  };

  const deleteReview = (reviewId: string) => {
    const target = reviews.find((r) => r.id === reviewId);
    const nextReviews = reviews.filter((r) => r.id !== reviewId);
    setReviews(nextReviews);
    if (target) recalculatePlaceRating(target.placeId, nextReviews);
  };

  const toggleBookmark = (placeId: string) => {
    const exists = bookmarkedPlaceIds.includes(placeId);
    setBookmarkedPlaceIds((prev) =>
      exists ? prev.filter((id) => id !== placeId) : [...prev, placeId]
    );
    setPlaces((prev) =>
      prev.map((p) => {
        if (p.id !== placeId) return p;
        const stats = p.leadStats || { phoneClicks: 0, mapClicks: 0, socialClicks: 0, bookmarks: 0 };
        return {
          ...p,
          leadStats: {
            ...stats,
            bookmarks: Math.max(0, stats.bookmarks + (exists ? -1 : 1)),
          },
        };
      })
    );
  };

  const clearBookmarks = () => {
    setBookmarkedPlaceIds([]);
  };

  const addCrmActivity = (note: Omit<CrmActivityNote, 'id' | 'createdAt'>) => {
    const newNote: CrmActivityNote = {
      ...note,
      id: `act-${Date.now()}`,
      createdAt: 'لحظاتی پیش',
    };
    setCrmActivities((prev) => [newNote, ...prev]);
  };

  const addCrmCommunication = (comm: Omit<CrmCommunication, 'id' | 'createdAt'>) => {
    const created: CrmCommunication = {
      ...comm,
      id: `comm-${Date.now()}`,
      createdAt: 'لحظاتی پیش',
    };
    setCrmCommunications((prev) => [created, ...prev]);
    if (comm.targetType === 'submission' || comm.targetType === 'owner') {
      addCrmActivity({
        targetType: comm.targetType,
        targetId: comm.targetId,
        authorName: comm.agentName,
        authorRole: activeCrmRole,
        type:
          comm.type === 'call'
            ? 'call'
            : comm.type === 'meeting'
            ? 'meeting'
            : 'note',
        content: `${comm.subject}: ${comm.summary}`,
      });
    }
  };

  const convertMessageToLead = (messageId: string): BusinessClaimSubmission | null => {
    const msg = contactMessages.find((m) => m.id === messageId);
    if (!msg) return null;
    if (msg.convertedLeadId) {
      return submissions.find((s) => s.id === msg.convertedLeadId) || null;
    }
    const created = addSubmission({
      businessName: msg.subject || `درخواست ${msg.name}`,
      placeType: 'business',
      category: categories[0]?.title || 'کافه و رستوران‌ها',
      categoryId: categories[0]?.id || 'food-cafe',
      neighborhoodId: neighborhoods[0]?.id || 'haram-center',
      neighborhood: neighborhoods[0]?.name || 'حرم مطهر و بافت کهن',
      phone: msg.emailOrPhone,
      ownerName: msg.name,
      address: 'قم — ثبت‌شده از فرم تماس با ما',
      description: msg.message,
      source: 'website_form',
    });
    setContactMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, read: true, convertedLeadId: created.id } : m))
    );
    return created;
  };

  const addCrmTask = (task: Omit<CrmTask, 'id'>) => {
    setCrmTasks((prev) => [
      {
        status: task.completed ? 'done' : 'new',
        ...task,
        id: `task-${Date.now()}`,
      },
      ...prev,
    ]);
  };

  const toggleCrmTask = (taskId: string) => {
    setCrmTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              completed: !t.completed,
              status: !t.completed ? 'done' : 'in_progress',
            }
          : t
      )
    );
  };

  const updateTaskStatus = (taskId: string, status: TaskStatus) => {
    setCrmTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, status, completed: status === 'done' } : t
      )
    );
  };

  const deleteCrmTask = (taskId: string) => {
    setCrmTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const addSubmission = (
    submission: Omit<
      BusinessClaimSubmission,
      'id' | 'submissionDate' | 'status' | 'crmStage' | 'assignedTo'
    >
  ): BusinessClaimSubmission => {
    const subId = `sub-${Date.now()}`;
    const newSub: BusinessClaimSubmission = {
      source: 'website_form',
      priorityScore: 70,
      ...submission,
      id: subId,
      submissionDate: 'امروز',
      status: 'pending',
      crmStage: 'new_lead',
      assignedTo: CRM_ROLE_META.crm_agent.agentName,
      estimatedValue: submission.estimatedValue || 2500000,
      nextFollowUp: submission.nextFollowUp || 'فردا',
      stageHistory: [
        {
          toStage: 'new_lead',
          changedBy: CRM_ROLE_META[activeCrmRole].agentName,
          changedAt: 'امروز',
          note: 'ثبت اولیه سرنخ',
        },
      ],
    };
    setSubmissions((prev) => [newSub, ...prev]);
    addCrmActivity({
      targetType: 'submission',
      targetId: subId,
      authorName: 'سیستم پذیرش',
      authorRole: 'super_admin',
      type: 'system',
      content: `سرنخ جدید «${submission.businessName}» ثبت و به کارتابل CRM ارجاع شد.`,
    });
    return newSub;
  };

  const publishSubmissionAsPlaceAndOwner = (sub: BusinessClaimSubmission) => {
    // 1. Find or create BusinessOwner
    let linkedOwner = owners.find((o) => o.phone === sub.phone || o.id === sub.ownerId);
    if (!linkedOwner) {
      linkedOwner = addOwner({
        name: sub.ownerName,
        phone: sub.phone,
        brandName: sub.businessName,
        verified: true,
        planType: sub.crmStage === 'active_vip' ? 'vip' : 'free',
        portalEnabled: true,
        accessCode: '1234',
        createdByAdmin: true,
        notes: `ایجاد خودکار از درخواست ثبت ${sub.businessName}`,
      });
    }

    // 2. Create Place if not already created
    let createdPlaceId = sub.createdPlaceId;
    if (!createdPlaceId) {
      const matchedCat =
        categories.find((c) => c.id === sub.categoryId || c.title === sub.category) || categories[0];
      const matchedNeighborhood =
        neighborhoods.find((n) => n.id === sub.neighborhoodId || n.name === sub.neighborhood) ||
        neighborhoods[0];

      const newPlace = addPlace({
        title: sub.businessName,
        slug: sub.businessName.toLowerCase().replace(/\s+/g, '-'),
        excerpt: sub.description.slice(0, 110) || `معرفی ${sub.businessName} در ${matchedNeighborhood.name}`,
        description:
          sub.description ||
          `${sub.businessName} یکی از مجموعه‌های تاییدشده در محدوده ${matchedNeighborhood.name} شهر قم است.`,
        placeType: sub.placeType || 'business',
        categoryId: matchedCat.id,
        neighborhoodId: matchedNeighborhood.id,
        neighborhood: matchedNeighborhood.name,
        ownerId: linkedOwner.id,
        brandName: linkedOwner.brandName,
        address: sub.address || `قم، ${matchedNeighborhood.name}`,
        phone: sub.phone,
        featuredImage:
          sub.placeType === 'landmark'
            ? '/src/assets/images/place_timcheh_bazaar_1794248980212.jpg'
            : '/src/assets/images/place_cafe_restaurant_1794248981879.jpg',
        gallery: ['/src/assets/images/place_cafe_restaurant_1794248981879.jpg'],
        lat: sub.lat || matchedNeighborhood.lat,
        lng: sub.lng || matchedNeighborhood.lng,
        priceLevel: 'moderate',
        workingHours: {
          saturday: { open: '09:00', close: '22:30' },
          sunday: { open: '09:00', close: '22:30' },
          monday: { open: '09:00', close: '22:30' },
          tuesday: { open: '09:00', close: '22:30' },
          wednesday: { open: '09:00', close: '22:30' },
          thursday: { open: '09:00', close: '23:00' },
          friday: { open: '10:00', close: '22:00' },
        },
        amenities: ['تایید شده توسط کجاقم', 'پاسخگویی تلفنی', 'کارتخوان'],
        status: 'published',
        isFeatured: true,
        isPromoted: sub.crmStage === 'active_vip',
      });
      createdPlaceId = newPlace.id;
    }

    return { ownerId: linkedOwner.id, createdPlaceId };
  };

  const updateSubmissionStatus = (id: string, status: 'approved' | 'rejected') => {
    const sub = submissions.find((s) => s.id === id);
    if (!sub) return;

    if (status === 'approved') {
      const { ownerId, createdPlaceId } = publishSubmissionAsPlaceAndOwner(sub);
      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: 'approved',
                crmStage: item.crmStage === 'active_vip' ? 'active_vip' : 'published_free',
                ownerId,
                createdPlaceId,
              }
            : item
        )
      );
      addCrmActivity({
        targetType: 'submission',
        targetId: id,
        authorName: CRM_ROLE_META[activeCrmRole].agentName,
        authorRole: activeCrmRole,
        type: 'system',
        content: `درخواست «${sub.businessName}» تایید، صفحه مکان منتشر و پرونده صاحب کسب‌وکار ایجاد شد.`,
      });
    } else {
      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status: 'rejected', crmStage: 'rejected' } : item
        )
      );
    }
  };

  const updateSubmissionCrm = (
    id: string,
    updates: Partial<BusinessClaimSubmission>,
    note?: string
  ) => {
    const sub = submissions.find((s) => s.id === id);
    if (!sub) return;

    const nextSub: BusinessClaimSubmission = { ...sub, ...updates };
    if (updates.crmStage && updates.crmStage !== sub.crmStage) {
      const historyEntry: StageHistoryEntry = {
        fromStage: sub.crmStage,
        toStage: updates.crmStage,
        changedBy: CRM_ROLE_META[activeCrmRole].agentName,
        changedAt: 'لحظاتی پیش',
        note: note || updates.rejectionReason,
      };
      nextSub.stageHistory = [...(sub.stageHistory || []), historyEntry];
    }

    if (
      updates.crmStage === 'published_free' ||
      updates.crmStage === 'upsell_pitched' ||
      updates.crmStage === 'active_vip'
    ) {
      const { ownerId, createdPlaceId } = publishSubmissionAsPlaceAndOwner(nextSub);
      nextSub.status = 'approved';
      nextSub.ownerId = ownerId;
      nextSub.createdPlaceId = createdPlaceId;
      if (updates.crmStage === 'active_vip') {
        updatePlace(createdPlaceId, { isPromoted: true, isFeatured: true });
        updateOwner(ownerId, { planType: 'vip' });
      }
    } else if (updates.crmStage === 'rejected') {
      nextSub.status = 'rejected';
    }

    setSubmissions((prev) => prev.map((item) => (item.id === id ? nextSub : item)));
  };

  const addContactMessage = (msg: Omit<ContactMessage, 'id' | 'date' | 'read'>) => {
    const newMsg: ContactMessage = {
      ...msg,
      id: `msg-${Date.now()}`,
      date: 'لحظاتی پیش',
      read: false,
    };
    setContactMessages((prev) => [newMsg, ...prev]);
  };

  const markContactMessageRead = (id: string) => {
    setContactMessages((prev) => prev.map((m) => (m.id === id ? { ...m, read: true } : m)));
  };

  const deleteContactMessage = (id: string) => {
    setContactMessages((prev) => prev.filter((m) => m.id !== id));
  };

  const updateHomepageSection = (id: string, updates: Partial<HomepageSectionConfig>) => {
    setHomepageSections((prev) => prev.map((sec) => (sec.id === id ? { ...sec, ...updates } : sec)));
  };

  const updateSearchSettings = (updates: Partial<SearchSettingsConfig>) => {
    setSearchSettings((prev) => ({ ...prev, ...updates }));
  };

  const updateSiteSettings = (updates: Partial<SiteSettings>) => {
    setSiteSettings((prev) => ({ ...prev, ...updates }));
  };

  const buildRouteUrl = (view: ActiveAppView, id?: string, sub?: string): string => {
    const params = new URLSearchParams();
    if (view !== 'home') {
      params.set('view', view);
    }
    if (id) {
      params.set('id', id);
    }
    if (sub && sub !== 'all') {
      params.set('sub', sub);
    }
    const qs = params.toString();
    return `${window.location.pathname}${qs ? `?${qs}` : ''}`;
  };

  const getShareUrl = (view: ActiveAppView, id?: string): string => {
    return `${window.location.origin}${buildRouteUrl(view, id)}`;
  };

  const pushRoute = (view: ActiveAppView, id?: string, sub?: string) => {
    try {
      const nextUrl = buildRouteUrl(view, id, sub);
      window.history.pushState({ view, id, sub }, '', nextUrl);
    } catch {
      // ignore sandboxed history restrictions
    }
  };

  const navigateToView = (view: ActiveAppView) => {
    setCurrentView(view);
    pushRoute(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToPlace = (placeId: string) => {
    setSelectedPlaceId(placeId);
    setPlaces((prev) =>
      prev.map((p) => (p.id === placeId ? { ...p, viewsCount: (p.viewsCount || 0) + 1 } : p))
    );
    setCurrentView('place-detail');
    pushRoute('place-detail', placeId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToArticle = (articleId: string) => {
    setSelectedArticleId(articleId);
    setCurrentView('article-detail');
    pushRoute('article-detail', articleId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToCategory = (categoryId: string, subcategoryId = 'all') => {
    setSelectedCategory(categoryId);
    setSelectedSubcategory(subcategoryId);
    setCurrentView('category-detail');
    pushRoute('category-detail', categoryId, subcategoryId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToNeighborhood = (neighborhoodId: string) => {
    setSelectedNeighborhoodId(neighborhoodId);
    setCurrentView('neighborhood-detail');
    pushRoute('neighborhood-detail', neighborhoodId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setCurrentView('event-detail');
    pushRoute('event-detail', eventId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToBrandProfile = (ownerId: string) => {
    setSelectedBrandOwnerId(ownerId);
    setCurrentView('brand-profile');
    pushRoute('brand-profile', ownerId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isPlaceOpenNow = (place: Place): { isOpen: boolean; label: string } => {
    const now = new Date();
    const dayIndex = now.getDay();
    const daysMap: Record<number, string> = {
      6: 'saturday',
      0: 'sunday',
      1: 'monday',
      2: 'tuesday',
      3: 'wednesday',
      4: 'thursday',
      5: 'friday',
    };
    const dayKey = daysMap[dayIndex] || 'saturday';
    const dayHours = place.workingHours?.[dayKey];

    if (!dayHours || dayHours.closed) {
      return { isOpen: false, label: 'امروز بسته است' };
    }

    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const [openH, openM] = (dayHours.open || '09:00').split(':').map(Number);
    const [closeH, closeM] = (dayHours.close || '22:00').split(':').map(Number);
    const openTotal = openH * 60 + openM;
    let closeTotal = closeH * 60 + closeM;
    if (closeTotal < openTotal) {
      closeTotal += 24 * 60;
    }

    if (currentMinutes >= openTotal && currentMinutes <= closeTotal) {
      return { isOpen: true, label: `الان باز است (تا ${dayHours.close})` };
    } else {
      return { isOpen: false, label: `بسته است (شروع از ${dayHours.open})` };
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentView,
        setCurrentView,
        selectedPlaceId,
        setSelectedPlaceId,
        selectedArticleId,
        setSelectedArticleId,
        selectedNeighborhoodId,
        setSelectedNeighborhoodId,
        selectedEventId,
        setSelectedEventId,
        selectedBrandOwnerId,
        setSelectedBrandOwnerId,
        searchQuery,
        setSearchQuery,
        selectedCategory,
        setSelectedCategory,
        selectedSubcategory,
        setSelectedSubcategory,
        selectedNeighborhood,
        setSelectedNeighborhood,
        selectedPlaceType,
        setSelectedPlaceType,
        selectedPriceLevel,
        setSelectedPriceLevel,
        minRating,
        setMinRating,
        filterOnlyOpen,
        setFilterOnlyOpen,
        sortBy,
        setSortBy,
        places,
        owners,
        branches,
        categories,
        neighborhoods,
        events,
        articles,
        reviews,
        homepageSections,
        searchSettings,
        siteSettings,
        submissions,
        crmActivities,
        crmTasks,
        crmCommunications,
        contactMessages,
        orders,
        adCampaigns,
        tickets,
        portalNotifications,
        bookmarkedPlaceIds,
        publicUser,
        activeCrmRole,
        setActiveCrmRole,
        canAccess,
        authenticatedOwnerId,
        loginOwnerByPhone,
        loginOwnerWithCredentials,
        logoutOwner,
        loginPublicUser,
        logoutPublicUser,
        demoBarHidden,
        setDemoBarHidden,
        getCategoryPlaceCount,
        getSubcategoryPlaceCount,
        getNeighborhoodPlaceCount,
        getNearbyPlaces,
        getNearbyEvents,
        trackPlaceInteraction,
        runPromotionExpirationCheck,
        addPlace,
        updatePlace,
        deletePlace,
        addOwner,
        updateOwner,
        assignPlaceToOwner,
        detachPlaceFromOwner,
        addBranch,
        updateBranch,
        deleteBranch,
        purchaseOwnerPlan,
        purchaseAdPlacement,
        addAdCampaign,
        toggleAdCampaignStatus,
        renewAdCampaign,
        createSupportTicket,
        replyToSupportTicket,
        updateSupportTicketStatus,
        updateSupportTicketMeta,
        markNotificationRead,
        markAllNotificationsRead,
        addCategory,
        updateCategory,
        deleteCategory,
        addEvent,
        updateEvent,
        deleteEvent,
        addArticle,
        updateArticle,
        deleteArticle,
        addReview,
        updateReviewStatus,
        replyToReview,
        deleteReview,
        toggleBookmark,
        clearBookmarks,
        addSubmission,
        updateSubmissionStatus,
        updateSubmissionCrm,
        addCrmActivity,
        addCrmCommunication,
        convertMessageToLead,
        addCrmTask,
        toggleCrmTask,
        updateTaskStatus,
        deleteCrmTask,
        addContactMessage,
        markContactMessageRead,
        deleteContactMessage,
        updateHomepageSection,
        updateSearchSettings,
        updateSiteSettings,
        navigateToPlace,
        navigateToArticle,
        navigateToCategory,
        navigateToNeighborhood,
        navigateToEvent,
        navigateToBrandProfile,
        navigateToView,
        getShareUrl,
        isPlaceOpenNow,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
