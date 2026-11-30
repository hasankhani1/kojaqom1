import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Article, Category, CrmRole, EventItem, Place } from '../../types';
import { CrmDashboardView } from './CrmDashboardView';
import { CrmLeadsView } from './CrmLeadsView';
import { CrmPipelineView } from './CrmPipelineView';
import { CrmOwnersView } from './CrmOwnersView';
import { CrmTasksView } from './CrmTasksView';
import { CrmCommsView } from './CrmCommsView';
import { CrmTicketsView } from './CrmTicketsView';
import { CrmSubscriptionsView } from './CrmSubscriptionsView';
import { CrmCampaignsView } from './CrmCampaignsView';
import { CrmReportsView } from './CrmReportsView';
import { CrmUsersRbacView } from './CrmUsersRbacView';
import { PlaceFormModal } from './PlaceFormModal';
import { ImagePickerControl } from './ImagePickerControl';
import {
  CRM_ROLE_META,
  getPlaceTypeMeta,
  normalizePersian,
} from '../../utils/geoAndSearch';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Code2,
  CreditCard,
  Edit,
  ExternalLink,
  Kanban,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  Megaphone,
  MessageSquare,
  MessageSquareText,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  Eye,
  X,
} from 'lucide-react';

type AdminTab =
  | 'crm_dashboard'
  | 'crm_leads'
  | 'crm_pipeline'
  | 'crm_owners'
  | 'crm_tasks'
  | 'crm_comms'
  | 'crm_tickets'
  | 'crm_subscriptions'
  | 'crm_campaigns'
  | 'crm_reports'
  | 'crm_users'
  | 'places'
  | 'categories'
  | 'events'
  | 'articles'
  | 'reviews'
  | 'homepage'
  | 'search_settings'
  | 'settings';

export const AdminDashboard: React.FC = () => {
  const {
    places,
    deletePlace,
    owners,
    categories,
    addCategory,
    updateCategory,
    deleteCategory,
    getCategoryPlaceCount,
    neighborhoods,
    events,
    addEvent,
    updateEvent,
    deleteEvent,
    articles,
    addArticle,
    updateArticle,
    deleteArticle,
    reviews,
    updateReviewStatus,
    replyToReview,
    deleteReview,
    homepageSections,
    updateHomepageSection,
    searchSettings,
    updateSearchSettings,
    siteSettings,
    updateSiteSettings,
    submissions,
    crmTasks,
    tickets,
    contactMessages,
    activeCrmRole,
    setActiveCrmRole,
    canAccess,
    navigateToView,
    navigateToPlace,
  } = useApp();

  const [workspaceMode, setWorkspaceMode] = useState<'crm' | 'system'>(() =>
    canAccess('crmDashboard') ? 'crm' : 'system'
  );
  const [activeTab, setActiveTab] = useState<AdminTab>(() =>
    canAccess('crmDashboard') ? 'crm_dashboard' : 'places'
  );

  // Sync default workspace & tab when activeCrmRole changes
  useEffect(() => {
    const hasAnyCrm =
      canAccess('crmDashboard') ||
      canAccess('crmLeads') ||
      canAccess('crmTickets');
    const hasSystem = canAccess('manageContent') || canAccess('manageSystem');

    if (workspaceMode === 'crm' && !hasAnyCrm && hasSystem) {
      setWorkspaceMode('system');
      setActiveTab('places');
    } else if (workspaceMode === 'system' && !hasSystem && hasAnyCrm) {
      setWorkspaceMode('crm');
      setActiveTab(canAccess('crmDashboard') ? 'crm_dashboard' : 'crm_tickets');
    }
  }, [activeCrmRole]);

  // Place Modal State
  const [placeModalOpen, setPlaceModalOpen] = useState(false);
  const [editingPlace, setEditingPlace] = useState<Place | null>(null);
  const [placeSearchFilter, setPlaceSearchFilter] = useState('');

  // Category Form State
  const [newCatTitle, setNewCatTitle] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatTitle, setEditCatTitle] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');

  // Event Form State
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState('۲۵ آذر ۱۴۰۵');
  const [evTime, setEvTime] = useState('۱۷:۰۰ تا ۲۱:۰۰');
  const [evLocation, setEvLocation] = useState('');
  const [evNeighborhoodId, setEvNeighborhoodId] = useState(neighborhoods[0]?.id || 'salariyeh');
  const [evPlaceId, setEvPlaceId] = useState('');
  const [evCategory, setEvCategory] = useState('فرهنگی و هنری');
  const [evPrice, setEvPrice] = useState('ورود آزاد و رایگان');
  const [evExcerpt, setEvExcerpt] = useState('');
  const [evCoverImage, setEvCoverImage] = useState(
    '/src/assets/images/event_cultural_festival_1795948309558.jpg'
  );

  // Article Form State
  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [artTitle, setArtTitle] = useState('');
  const [artCategory, setArtCategory] = useState('راهنمای گردشگری');
  const [artExcerpt, setArtExcerpt] = useState('');
  const [artBody, setArtBody] = useState('');
  const [artAuthor, setArtAuthor] = useState('تحریریه کجاقم');
  const [artRelatedPlaceId, setArtRelatedPlaceId] = useState('');
  const [artCoverImage, setArtCoverImage] = useState(
    '/src/assets/images/hero_qom_skyline_1794248980296.jpg'
  );

  // Review Reply State
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  // Site Settings State
  const [settingsSiteTitle, setSettingsSiteTitle] = useState(siteSettings.siteTitle);
  const [settingsLogoText, setSettingsLogoText] = useState(siteSettings.logoText);
  const [settingsTagline, setSettingsTagline] = useState(siteSettings.siteTagline);
  const [settingsPhone, setSettingsPhone] = useState(siteSettings.contactPhone);
  const [settingsEmail, setSettingsEmail] = useState(siteSettings.contactEmail);
  const [settingsPrimaryColor, setSettingsPrimaryColor] = useState(siteSettings.primaryColor);
  const [settingsCopyright, setSettingsCopyright] = useState(siteSettings.copyrightText);
  const [settingsSeoKeywords, setSettingsSeoKeywords] = useState(siteSettings.seoKeywords || '');
  const [settingsEnableSubs, setSettingsEnableSubs] = useState(siteSettings.enableSubmissions);
  const [settingsSavedBadge, setSettingsSavedBadge] = useState(false);

  useEffect(() => {
    setSettingsSiteTitle(siteSettings.siteTitle);
    setSettingsLogoText(siteSettings.logoText);
    setSettingsTagline(siteSettings.siteTagline);
    setSettingsPhone(siteSettings.contactPhone);
    setSettingsEmail(siteSettings.contactEmail);
    setSettingsPrimaryColor(siteSettings.primaryColor);
    setSettingsCopyright(siteSettings.copyrightText);
    setSettingsSeoKeywords(siteSettings.seoKeywords || '');
    setSettingsEnableSubs(siteSettings.enableSubmissions);
  }, [siteSettings]);

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatTitle.trim()) return;
    addCategory({
      title: newCatTitle.trim(),
      slug: newCatTitle.trim().toLowerCase().replace(/\s+/g, '-'),
      iconName: 'Compass',
      description: newCatDesc.trim() || `فهرست برترین موارد در دسته ${newCatTitle.trim()}`,
      color: '#0f766e',
      subcategories: [],
    });
    setNewCatTitle('');
    setNewCatDesc('');
  };

  const startEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setEditCatTitle(cat.title);
    setEditCatDesc(cat.description);
  };

  const handleSaveCategory = (id: string) => {
    updateCategory(id, { title: editCatTitle, description: editCatDesc });
    setEditingCatId(null);
  };

  const openNewEventModal = () => {
    setEditingEvent(null);
    setEvTitle('');
    setEvDate('۲۵ آذر ۱۴۰۵');
    setEvTime('۱۷:۰۰ تا ۲۱:۰۰');
    setEvLocation('');
    setEvNeighborhoodId(neighborhoods[0]?.id || 'salariyeh');
    setEvPlaceId('');
    setEvCategory('فرهنگی و هنری');
    setEvPrice('ورود آزاد و رایگان');
    setEvExcerpt('');
    setEvCoverImage('/src/assets/images/event_cultural_festival_1795948309558.jpg');
    setEventModalOpen(true);
  };

  const openEditEventModal = (ev: EventItem) => {
    setEditingEvent(ev);
    setEvTitle(ev.title);
    setEvDate(ev.dateLabel);
    setEvTime(ev.timeLabel);
    setEvLocation(ev.locationName);
    setEvNeighborhoodId(ev.neighborhoodId);
    setEvPlaceId(ev.placeId || '');
    setEvCategory(ev.category);
    setEvPrice(ev.priceLabel);
    setEvExcerpt(ev.excerpt);
    setEvCoverImage(ev.coverImage);
    setEventModalOpen(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const nObj = neighborhoods.find((n) => n.id === evNeighborhoodId) || neighborhoods[0];
    const pObj = places.find((p) => p.id === evPlaceId);
    const payload = {
      title: evTitle.trim(),
      slug: evTitle.trim().toLowerCase().replace(/\s+/g, '-'),
      excerpt: evExcerpt.trim() || evTitle.trim(),
      description: evExcerpt.trim() || evTitle.trim(),
      dateLabel: evDate,
      timeLabel: evTime,
      locationName: evLocation.trim() || pObj?.title || `محدوده ${nObj.name}`,
      neighborhoodId: nObj.id,
      neighborhood: nObj.name,
      placeId: pObj?.id,
      ownerId: pObj?.ownerId,
      category: evCategory,
      organizer: editingEvent?.organizer || 'برگزارکننده محلی قم',
      priceLabel: evPrice,
      coverImage: evCoverImage || '/src/assets/images/event_cultural_festival_1795948309558.jpg',
      lat: pObj?.lat || nObj.lat,
      lng: pObj?.lng || nObj.lng,
      status: editingEvent?.status || ('upcoming' as const),
      isFeatured: editingEvent ? editingEvent.isFeatured : true,
    };

    if (editingEvent) {
      updateEvent(editingEvent.id, payload);
    } else {
      addEvent(payload);
    }
    setEventModalOpen(false);
    setEditingEvent(null);
  };

  const openNewArticleModal = () => {
    setEditingArticle(null);
    setArtTitle('');
    setArtCategory('راهنمای گردشگری');
    setArtAuthor('تحریریه کجاقم');
    setArtRelatedPlaceId('');
    setArtExcerpt('');
    setArtBody('');
    setArtCoverImage('/src/assets/images/hero_qom_skyline_1794248980296.jpg');
    setArticleModalOpen(true);
  };

  const openEditArticleModal = (art: Article) => {
    setEditingArticle(art);
    setArtTitle(art.title);
    setArtCategory(art.category);
    setArtAuthor(art.author.name);
    setArtRelatedPlaceId(art.relatedPlaceIds?.[0] || '');
    setArtExcerpt(art.excerpt);
    setArtBody(art.content.join('\n\n'));
    setArtCoverImage(art.coverImage);
    setArticleModalOpen(true);
  };

  const handleSaveArticle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!artTitle.trim()) return;
    const contentParagraphs = artBody
      .split('\n')
      .map((p) => p.trim())
      .filter(Boolean);
    const payload = {
      title: artTitle.trim(),
      slug: artTitle.trim().toLowerCase().replace(/\s+/g, '-'),
      excerpt: artExcerpt.trim() || artTitle.trim(),
      content: contentParagraphs.length > 0 ? contentParagraphs : [artExcerpt.trim() || artTitle.trim()],
      coverImage: artCoverImage || '/src/assets/images/hero_qom_skyline_1794248980296.jpg',
      author: { name: artAuthor, role: 'تحریریه کجاقم' },
      readTimeMinutes: editingArticle?.readTimeMinutes || 5,
      publishedDate: editingArticle?.publishedDate || 'امروز',
      category: artCategory,
      tags: ['راهنمای قم', artCategory],
      relatedPlaceIds: artRelatedPlaceId ? [artRelatedPlaceId] : undefined,
    };

    if (editingArticle) {
      updateArticle(editingArticle.id, payload);
    } else {
      addArticle(payload);
    }
    setArticleModalOpen(false);
    setEditingArticle(null);
  };

  const handleMoveHomepageSection = (index: number, direction: 'up' | 'down') => {
    const sorted = [...homepageSections].sort((a, b) => a.order - b.order);
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const current = sorted[index];
    const target = sorted[targetIdx];
    updateHomepageSection(current.id, { order: target.order });
    updateHomepageSection(target.id, { order: current.order });
  };

  const handleSaveSiteSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings({
      siteTitle: settingsSiteTitle,
      logoText: settingsLogoText,
      siteTagline: settingsTagline,
      contactPhone: settingsPhone,
      contactEmail: settingsEmail,
      primaryColor: settingsPrimaryColor,
      copyrightText: settingsCopyright,
      seoKeywords: settingsSeoKeywords,
      enableSubmissions: settingsEnableSubs,
    });
    setSettingsSavedBadge(true);
    setTimeout(() => setSettingsSavedBadge(false), 3000);
  };

  const newLeadsCount = submissions.filter((s) => s.crmStage === 'new_lead').length;
  const openTasksCount = crmTasks.filter((t) => !t.completed && t.status !== 'cancelled').length;
  const openTicketsCount = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
  const unreadMessagesCount = contactMessages.filter((m) => !m.read).length;

  const normPlaceFilter = normalizePersian(placeSearchFilter);
  const filteredAdminPlaces = places.filter((p) => {
    if (!normPlaceFilter) return true;
    return normalizePersian(`${p.title} ${p.neighborhood} ${p.brandName || ''} ${p.address}`).includes(
      normPlaceFilter
    );
  });

  const crmNavItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
    badge?: number;
  }> = [
    {
      id: 'crm_dashboard',
      label: '۱. داشبورد CRM',
      icon: <LayoutDashboard className="w-4 h-4" />,
      visible: canAccess('crmDashboard'),
    },
    {
      id: 'crm_leads',
      label: '۲. مدیریت سرنخ‌ها',
      icon: <UserPlus className="w-4 h-4" />,
      visible: canAccess('crmLeads'),
      badge: newLeadsCount,
    },
    {
      id: 'crm_pipeline',
      label: '۳. پایپ‌لاین فروش (Kanban)',
      icon: <Kanban className="w-4 h-4" />,
      visible: canAccess('crmPipeline'),
    },
    {
      id: 'crm_owners',
      label: '۴. پرونده ۳۶۰° مشتریان',
      icon: <Users className="w-4 h-4" />,
      visible: canAccess('crmCustomers'),
    },
    {
      id: 'crm_tasks',
      label: '۵. وظایف و یادآورها',
      icon: <ClipboardList className="w-4 h-4" />,
      visible: canAccess('crmTasks'),
      badge: openTasksCount,
    },
    {
      id: 'crm_comms',
      label: '۶. ارتباطات و صندوق پیام',
      icon: <MessageSquareText className="w-4 h-4" />,
      visible: canAccess('crmComms'),
      badge: unreadMessagesCount,
    },
    {
      id: 'crm_tickets',
      label: '۷. تیکت‌ها و پشتیبانی',
      icon: <LifeBuoy className="w-4 h-4" />,
      visible: canAccess('crmTickets'),
      badge: openTicketsCount,
    },
    {
      id: 'crm_subscriptions',
      label: '۸. اشتراک‌ها و فاکتورها',
      icon: <CreditCard className="w-4 h-4" />,
      visible: canAccess('crmSubscriptions'),
    },
    {
      id: 'crm_campaigns',
      label: '۹. کمپین‌ها و تبلیغات',
      icon: <Megaphone className="w-4 h-4" />,
      visible: canAccess('crmCampaigns'),
    },
    {
      id: 'crm_reports',
      label: '۱۰. گزارش عملکرد تیم',
      icon: <BarChart3 className="w-4 h-4" />,
      visible: canAccess('crmReports'),
    },
    {
      id: 'crm_users',
      label: '۱۱. کاربران و نقش‌ها (RBAC)',
      icon: <ShieldCheck className="w-4 h-4" />,
      visible: canAccess('crmUsers'),
    },
  ];

  const systemNavItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
  }> = [
    { id: 'places', label: 'مکان‌ها، جاذبه‌ها و نقشه', icon: <MapPin className="w-4 h-4" />, visible: canAccess('manageContent') },
    { id: 'categories', label: 'دسته‌بندی‌ها', icon: <Layers className="w-4 h-4" />, visible: canAccess('manageContent') },
    { id: 'events', label: 'رویدادهای شهری', icon: <Calendar className="w-4 h-4" />, visible: canAccess('manageContent') },
    { id: 'articles', label: 'مقالات و راهنماها', icon: <BookOpen className="w-4 h-4" />, visible: canAccess('manageContent') },
    { id: 'reviews', label: 'نظرات و پاسخگویی', icon: <MessageSquare className="w-4 h-4" />, visible: canAccess('manageContent') },
    { id: 'homepage', label: 'چیدمان صفحه اصلی', icon: <Sliders className="w-4 h-4" />, visible: canAccess('manageContent') || canAccess('manageSystem') },
    { id: 'search_settings', label: 'تنظیمات جستجو', icon: <Search className="w-4 h-4" />, visible: canAccess('manageSystem') },
    { id: 'settings', label: 'تنظیمات کل سیستم', icon: <Settings className="w-4 h-4" />, visible: canAccess('manageSystem') },
  ];

  const hasCrmAccess = crmNavItems.some((i) => i.visible);
  const hasSystemAccess = systemNavItems.some((i) => i.visible);

  const pageTitles: Record<AdminTab, string> = {
    crm_dashboard: 'داشبورد CRM داخلی کجاقم',
    crm_leads: 'مدیریت سرنخ‌ها و دریافت اصناف (Leads)',
    crm_pipeline: 'پایپ‌لاین ۷ مرحله‌ای جذب و فروش (Kanban)',
    crm_owners: 'پرونده ۳۶۰ درجه مشتریان، برندها و پنل اصناف',
    crm_tasks: 'کارتابل وظایف، تقویم و اتوماسیون یادآورها',
    crm_comms: 'دفتر ارتباطات، تماس‌ها و صندوق پیام وب‌سایت',
    crm_tickets: 'مرکز تیکت‌های پشتیبانی و درخواست اصلاح متن',
    crm_subscriptions: 'مدیریت اشتراک‌ها، پکیج‌ها و فاکتورها',
    crm_campaigns: 'مدیریت کمپین‌ها و جایگاه‌های تبلیغاتی',
    crm_reports: 'گزارش جامع عملکرد تیم CRM و نرخ تبدیل',
    crm_users: 'مدیریت کاربران و ماتریس مجوزها (۸ نقش RBAC)',
    places: 'مدیریت کل سیستم: مکان‌ها، جاذبه‌ها و نقشه',
    categories: 'مدیریت کل سیستم: دسته‌بندی‌ها',
    events: 'مدیریت کل سیستم: رویدادهای شهر قم',
    articles: 'مدیریت کل سیستم: مقالات و راهنماهای شهری',
    reviews: 'مدیریت کل سیستم: تایید نظرات و پاسخ رسمی',
    homepage: 'مدیریت کل سیستم: چیدمان زنده صفحه اصلی',
    search_settings: 'مدیریت کل سیستم: تنظیمات جستجو و فیلترها',
    settings: 'مدیریت کل سیستم: تنظیمات عمومی و سئو',
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row text-right" dir="rtl">
      {/* Sidebar */}
      <aside className="w-full md:w-72 bg-[#1d2327] text-slate-300 shrink-0 flex flex-col justify-between border-l border-slate-800">
        <div>
          <div className="p-4 border-b border-slate-700/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-600 text-white font-black flex items-center justify-center text-sm">
                  ک
                </div>
                <div>
                  <div className="text-xs font-bold text-white">کجاقم | پیشخوان داخلی</div>
                  <div className="text-[10px] text-teal-300">
                    {workspaceMode === 'crm' ? 'فضای ۲: CRM داخلی (۱۱ ماژول)' : 'فضای ۴: مدیریت کل سیستم'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateToView('home')}
                className="p-1.5 text-slate-400 hover:text-white rounded-md bg-slate-800"
                title="مشاهده وب‌سایت عمومی"
              >
                <ExternalLink className="w-4 h-4" />
              </button>
            </div>

            {/* Separated Workspace Switcher (Space 2 vs Space 4) */}
            {hasCrmAccess && hasSystemAccess && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 rounded-xl border border-slate-700 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceMode('crm');
                    if (!activeTab.startsWith('crm_')) {
                      setActiveTab(canAccess('crmDashboard') ? 'crm_dashboard' : 'crm_tickets');
                    }
                  }}
                  className={`py-1.5 rounded-lg font-bold transition-colors ${
                    workspaceMode === 'crm' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  CRM داخلی
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceMode('system');
                    if (activeTab.startsWith('crm_')) {
                      setActiveTab('places');
                    }
                  }}
                  className={`py-1.5 rounded-lg font-bold transition-colors ${
                    workspaceMode === 'system' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  مدیریت سیستم
                </button>
              </div>
            )}

            {/* 8-Role RBAC Simulator */}
            <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] text-amber-400 font-semibold">
                <Shield className="w-3 h-3" />
                <span>شبیه‌ساز نقش دسترسی (پیش‌نمایش RBAC):</span>
              </div>
              <select
                value={activeCrmRole}
                onChange={(e) => {
                  const nextRole = e.target.value as CrmRole;
                  setActiveCrmRole(nextRole);
                }}
                className="w-full bg-[#1d2327] border border-slate-600 rounded-lg px-2 py-1.5 text-[11px] text-white"
              >
                {(Object.keys(CRM_ROLE_META) as CrmRole[]).map((roleKey) => (
                  <option key={roleKey} value={roleKey}>
                    {CRM_ROLE_META[roleKey].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            <div className="px-3 mb-1.5 text-[10px] font-bold text-slate-500">
              {workspaceMode === 'crm' ? 'ماژول‌های ۱۱گانه CRM داخلی' : 'ابزارهای مدیریت کل سیستم و محتوا'}
            </div>

            {(workspaceMode === 'crm' ? crmNavItems : systemNavItems)
              .filter((item) => item.visible)
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    activeTab === item.id
                      ? workspaceMode === 'crm'
                        ? 'bg-teal-700 text-white font-semibold'
                        : 'bg-indigo-700 text-white font-semibold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {'badge' in item && typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] bg-amber-500 text-slate-900 font-bold rounded-full tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-700/80 space-y-2 pb-16">
          {canAccess('manageSystem') && (
            <button
              type="button"
              onClick={() => navigateToView('wp-package')}
              className="w-full py-2 px-3 bg-indigo-950/60 hover:bg-indigo-900/60 border border-indigo-700/60 rounded-lg text-xs text-indigo-200 font-medium flex items-center justify-center gap-1.5"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>معماری وردپرس و افزونه CRM</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateToView('home')}
            className="w-full py-2 px-3 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs text-white font-medium flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>بازگشت به وب‌سایت عمومی</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 overflow-y-auto">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">{pageTitles[activeTab]}</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              کاربر فعال: {CRM_ROLE_META[activeCrmRole].agentName} · {CRM_ROLE_META[activeCrmRole].description}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'places' && canAccess('manageContent') && (
              <button
                type="button"
                onClick={() => {
                  setEditingPlace(null);
                  setPlaceModalOpen(true);
                }}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن مکان با انتخابگر نقشه</span>
              </button>
            )}
            {activeTab === 'events' && canAccess('manageContent') && (
              <button
                type="button"
                onClick={openNewEventModal}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن رویداد جدید</span>
              </button>
            )}
            {activeTab === 'articles' && canAccess('manageContent') && (
              <button
                type="button"
                onClick={openNewArticleModal}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>نگارش راهنمای جدید</span>
              </button>
            )}
          </div>
        </div>

        {/* SPACE 2: 11 INTERNAL CRM MODULES */}
        {activeTab === 'crm_dashboard' && (
          <CrmDashboardView onNavigateTab={(tab) => setActiveTab(tab as AdminTab)} />
        )}
        {activeTab === 'crm_leads' && <CrmLeadsView />}
        {activeTab === 'crm_pipeline' && <CrmPipelineView />}
        {activeTab === 'crm_owners' && <CrmOwnersView />}
        {activeTab === 'crm_tasks' && <CrmTasksView />}
        {activeTab === 'crm_comms' && <CrmCommsView />}
        {activeTab === 'crm_tickets' && (
          <CrmTicketsView
            onEditPlace={(place) => {
              setEditingPlace(place);
              setPlaceModalOpen(true);
            }}
          />
        )}
        {activeTab === 'crm_subscriptions' && <CrmSubscriptionsView />}
        {activeTab === 'crm_campaigns' && <CrmCampaignsView />}
        {activeTab === 'crm_reports' && <CrmReportsView />}
        {activeTab === 'crm_users' && <CrmUsersRbacView />}

        {/* SPACE 4: SYSTEM & CONTENT MANAGEMENT */}
        {activeTab === 'places' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center gap-3">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="جستجو در فهرست مکان‌ها (با نرمال‌سازی حروف فارسی و عربی)..."
                value={placeSearchFilter}
                onChange={(e) => setPlaceSearchFilter(e.target.value)}
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-900"
              />
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">نام مکان</th>
                    <th className="p-3.5">نوع / دسته</th>
                    <th className="p-3.5">محله / مالک</th>
                    <th className="p-3.5">سرنخ (تماس/نقشه)</th>
                    <th className="p-3.5">وضعیت</th>
                    <th className="p-3.5 text-center">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAdminPlaces.map((place) => {
                    const cat = categories.find((c) => c.id === place.categoryId);
                    const owner = owners.find((o) => o.id === place.ownerId);
                    return (
                      <tr key={place.id} className="hover:bg-slate-50/80">
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            <img
                              src={place.featuredImage}
                              alt={place.title}
                              className="w-11 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                            <div>
                              <div className="font-bold text-slate-900">{place.title}</div>
                              <div className="text-[11px] text-slate-400 tabular-nums">
                                {(place.gallery?.length || 1)} تصویر ·{' '}
                                <span dir="ltr">
                                  {place.lat}, {place.lng}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className={`font-semibold ${getPlaceTypeMeta(place.placeType).textColor}`}>
                            {getPlaceTypeMeta(place.placeType).shortLabel}
                          </div>
                          <div className="text-slate-500 text-[11px]">{cat?.title}</div>
                        </td>
                        <td className="p-3.5 text-slate-600">
                          <div>{place.neighborhood}</div>
                          {owner && <div className="text-[11px] text-teal-700">{owner.brandName || owner.name}</div>}
                        </td>
                        <td className="p-3.5 tabular-nums text-slate-700">
                          {place.leadStats?.phoneClicks || 0} / {place.leadStats?.mapClicks || 0}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded font-medium ${
                              place.status === 'published'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {place.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => navigateToPlace(place.id)}
                              className="p-1.5 text-slate-500 hover:text-teal-700 bg-slate-100 rounded-md"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPlace(place);
                                setPlaceModalOpen(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-sky-700 bg-slate-100 rounded-md"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePlace(place.id)}
                              className="p-1.5 text-slate-500 hover:text-rose-700 bg-slate-100 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleAddCategory}
              className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs"
            >
              <h3 className="text-sm font-bold text-slate-900">افزودن دسته‌بندی جدید</h3>
              <input
                type="text"
                required
                placeholder="عنوان دسته‌بندی..."
                value={newCatTitle}
                onChange={(e) => setNewCatTitle(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <textarea
                rows={3}
                placeholder="توضیحات..."
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg"
              >
                ثبت دسته‌بندی
              </button>
            </form>

            <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
              {categories.map((cat) => (
                <div key={cat.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {editingCatId === cat.id ? (
                    <div className="flex-1 space-y-2 text-xs">
                      <input
                        type="text"
                        value={editCatTitle}
                        onChange={(e) => setEditCatTitle(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                      />
                      <input
                        type="text"
                        value={editCatDesc}
                        onChange={(e) => setEditCatDesc(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveCategory(cat.id)}
                          className="px-3 py-1 bg-teal-700 text-white rounded font-semibold"
                        >
                          ذخیره
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          className="px-3 py-1 bg-slate-100 text-slate-700 rounded"
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {cat.title} ({getCategoryPlaceCount(cat.id)} مکان فعال)
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{cat.description}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditCategory(cat)}
                          className="p-1.5 bg-slate-100 text-slate-600 hover:text-sky-700 rounded-md"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCategory(cat.id)}
                          className="p-1.5 bg-slate-100 text-slate-600 hover:text-rose-700 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'events' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {events.map((ev) => (
              <div key={ev.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
                <div className="h-32 bg-slate-100 relative">
                  <img src={ev.coverImage} alt={ev.title} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-teal-700">{ev.category}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditEventModal(ev)}
                        className="p-1.5 bg-slate-100 text-slate-600 hover:text-sky-700 rounded-md"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEvent(ev.id)}
                        className="p-1.5 bg-slate-100 text-slate-500 hover:text-rose-600 rounded-md"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{ev.title}</div>
                  <div className="text-slate-500">
                    {ev.dateLabel} · {ev.neighborhood}
                  </div>
                  <div className="text-slate-600">{ev.locationName}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'articles' && (
          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {articles.map((art) => (
              <div key={art.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={art.coverImage}
                    alt={art.title}
                    className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{art.title}</div>
                    <div className="text-slate-500 mt-0.5">
                      {art.category} · {art.author.name} · {art.publishedDate}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditArticleModal(art)}
                    className="p-1.5 bg-slate-100 text-slate-600 hover:text-sky-700 rounded-md"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteArticle(art.id)}
                    className="p-1.5 bg-slate-100 text-slate-500 hover:text-rose-600 rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="space-y-3">
            {reviews.map((rev) => {
              const place = places.find((p) => p.id === rev.placeId);
              return (
                <div key={rev.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900">{rev.authorName}</span>
                      <span className="text-slate-400 mx-1.5">درباره</span>
                      <span className="font-bold text-teal-700">{place?.title || 'مکان'}</span>
                      <span className="mr-2 text-amber-600 font-bold tabular-nums">({rev.rating} ستاره)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateReviewStatus(rev.id, rev.status === 'approved' ? 'pending' : 'approved')
                        }
                        className={`px-2.5 py-1 rounded font-semibold ${
                          rev.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {rev.status === 'approved' ? 'تایید شده' : 'در انتظار تایید'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingReviewId(rev.id);
                          setReplyText(rev.ownerReply || '');
                        }}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-medium"
                      >
                        پاسخ
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteReview(rev.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{rev.comment}</p>
                  {rev.ownerReply && (
                    <div className="p-2.5 rounded-lg bg-teal-50 text-teal-900 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-bold">
                          {rev.ownerReplyBy === 'admin'
                            ? 'پاسخ توسط مدیریت کجاقم'
                            : 'پاسخ توسط مالک کسب و کار'}
                        </span>
                        {rev.ownerReplyAuthor && (
                          <span className="font-bold text-teal-900">{rev.ownerReplyAuthor}</span>
                        )}
                      </div>
                      <p>{rev.ownerReply}</p>
                    </div>
                  )}
                  {replyingReviewId === rev.id && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="پاسخ رسمی مجموعه را بنویسید..."
                        className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          replyToReview(rev.id, replyText, {
                            by: 'admin',
                            author: CRM_ROLE_META[activeCrmRole].agentName,
                          });
                          setReplyingReviewId(null);
                        }}
                        className="px-3 py-1.5 bg-teal-700 text-white rounded-lg font-semibold"
                      >
                        ثبت پاسخ
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'homepage' && (
          <div className="space-y-3 max-w-4xl">
            {[...homepageSections]
              .sort((a, b) => a.order - b.order)
              .map((sec, idx, arr) => (
                <div key={sec.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveHomepageSection(idx, 'up')}
                          className="p-1 bg-slate-100 rounded disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === arr.length - 1}
                          onClick={() => handleMoveHomepageSection(idx, 'down')}
                          className="p-1 bg-slate-100 rounded disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-1 rounded">
                        {sec.sectionKey}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <label className="flex items-center gap-1.5">
                        <span className="text-slate-500">تعداد آیتم:</span>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={sec.itemLimit}
                          onChange={(e) =>
                            updateHomepageSection(sec.id, { itemLimit: Number(e.target.value) || 1 })
                          }
                          className="w-14 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-center tabular-nums"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => updateHomepageSection(sec.id, { isEnabled: !sec.isEnabled })}
                        className={`px-3 py-1.5 rounded-lg font-bold ${
                          sec.isEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {sec.isEnabled ? 'فعال' : 'غیرفعال'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-500 mb-1">عنوان بخش:</label>
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) => updateHomepageSection(sec.id, { title: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">توضیح کوتاه:</label>
                      <input
                        type="text"
                        value={sec.subtitle}
                        onChange={(e) => updateHomepageSection(sec.id, { subtitle: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              ))}
          </div>
        )}

        {activeTab === 'search_settings' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl space-y-4 text-xs">
            {[
              { key: 'enableCategoryFilter', label: 'فیلتر دسته‌بندی موضوعی در صفحه جستجو' },
              { key: 'enableSubcategoryFilter', label: 'فیلتر زیردسته‌ها هنگام انتخاب دسته' },
              { key: 'enableNeighborhoodFilter', label: 'فیلتر محله‌های شهر قم' },
              { key: 'enableOpenNowFilter', label: 'دکمه «فقط مکان‌های باز الان»' },
              { key: 'enablePriceFilter', label: 'فیلتر سطح قیمت' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer"
              >
                <span className="font-semibold text-slate-800">{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(searchSettings[item.key as keyof typeof searchSettings])}
                  onChange={(e) => updateSearchSettings({ [item.key]: e.target.checked })}
                  className="w-4 h-4 accent-teal-700"
                />
              </label>
            ))}

            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-800">تعداد نتایج در هر صفحه (Pagination):</span>
              <input
                type="number"
                min={3}
                max={24}
                value={searchSettings.resultsPerPage}
                onChange={(e) => updateSearchSettings({ resultsPerPage: Number(e.target.value) || 6 })}
                className="w-20 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-center tabular-nums font-bold"
              />
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <form
            onSubmit={handleSaveSiteSettings}
            className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl space-y-4 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">عنوان پلتفرم:</label>
                <input
                  type="text"
                  value={settingsSiteTitle}
                  onChange={(e) => setSettingsSiteTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">نام لوگوی هدر:</label>
                <input
                  type="text"
                  value={settingsLogoText}
                  onChange={(e) => setSettingsLogoText(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">شعار پلتفرم:</label>
              <input
                type="text"
                value={settingsTagline}
                onChange={(e) => setSettingsTagline(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">کلیدواژه‌های سئو (Meta Keywords):</label>
              <input
                type="text"
                value={settingsSeoKeywords}
                onChange={(e) => setSettingsSeoKeywords(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">تلفن پشتیبانی:</label>
                <input
                  type="text"
                  value={settingsPhone}
                  onChange={(e) => setSettingsPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ایمیل:</label>
                <input
                  type="email"
                  value={settingsEmail}
                  onChange={(e) => setSettingsEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">رنگ اصلی پوسته (CSS Var):</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsPrimaryColor}
                    onChange={(e) => setSettingsPrimaryColor(e.target.value)}
                    className="w-10 h-9 rounded border border-slate-200 cursor-pointer"
                  />
                  <span dir="ltr" className="text-slate-600">{settingsPrimaryColor}</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">متن کپی‌رایت فوتر:</label>
              <input
                type="text"
                value={settingsCopyright}
                onChange={(e) => setSettingsCopyright(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsEnableSubs}
                onChange={(e) => setSettingsEnableSubs(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
              <span className="font-semibold text-slate-800">فعال‌سازی فرم ثبت مکان عمومی</span>
            </label>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="submit"
                className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg"
              >
                ذخیره تنظیمات
              </button>
              {settingsSavedBadge && (
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>ذخیره شد!</span>
                </span>
              )}
            </div>
          </form>
        )}
      </main>

      <PlaceFormModal
        isOpen={placeModalOpen}
        editingPlace={editingPlace}
        onClose={() => setPlaceModalOpen(false)}
      />

      {eventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingEvent ? 'ویرایش رویداد و تصویر' : 'افزودن رویداد جدید'}
              </h3>
              <button type="button" onClick={() => setEventModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveEvent} className="space-y-3">
              <input
                type="text"
                required
                placeholder="عنوان رویداد..."
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <ImagePickerControl label="تصویر کاور رویداد:" value={evCoverImage} onChange={setEvCoverImage} />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={evNeighborhoodId}
                  onChange={(e) => setEvNeighborhoodId(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {neighborhoods.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
                <select
                  value={evPlaceId}
                  onChange={(e) => setEvPlaceId(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="">اتصال به مکان میزبان (اختیاری)</option>
                  {places.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="نام محل دقیق برگزاری..."
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  value={evPrice}
                  onChange={(e) => setEvPrice(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <textarea
                rows={3}
                placeholder="توضیحات رویداد..."
                value={evExcerpt}
                onChange={(e) => setEvExcerpt(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEventModalOpen(false)} className="px-4 py-2 bg-slate-100 rounded-lg">
                  انصراف
                </button>
                <button type="submit" className="px-5 py-2 bg-teal-700 text-white font-bold rounded-lg">
                  {editingEvent ? 'ذخیره تغییرات رویداد' : 'انتشار رویداد'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {articleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingArticle ? 'ویرایش مقاله و تغییر تصویر' : 'نگارش مقاله / راهنمای جدید'}
              </h3>
              <button type="button" onClick={() => setArticleModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveArticle} className="space-y-3">
              <input
                type="text"
                required
                placeholder="عنوان مقاله..."
                value={artTitle}
                onChange={(e) => setArtTitle(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <ImagePickerControl label="تصویر شاخص مقاله:" value={artCoverImage} onChange={setArtCoverImage} />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={artCategory}
                  onChange={(e) => setArtCategory(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  value={artAuthor}
                  onChange={(e) => setArtAuthor(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <select
                value={artRelatedPlaceId}
                onChange={(e) => setArtRelatedPlaceId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="">اتصال مقاله به یک مکان مرتبط (اختیاری)</option>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="چکیده کوتاه..."
                value={artExcerpt}
                onChange={(e) => setArtExcerpt(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <textarea
                rows={4}
                placeholder="متن مقاله..."
                value={artBody}
                onChange={(e) => setArtBody(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setArticleModalOpen(false)} className="px-4 py-2 bg-slate-100 rounded-lg">
                  انصراف
                </button>
                <button type="submit" className="px-5 py-2 bg-teal-700 text-white font-bold rounded-lg">
                  {editingArticle ? 'ذخیره تغییرات مقاله' : 'انتشار مقاله'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
