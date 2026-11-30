export type PriceLevel = 'economic' | 'moderate' | 'upscale' | 'luxury';

export type PlaceType = 'landmark' | 'business' | 'service';

export type CrmStage =
  | 'new_lead'
  | 'contacted'
  | 'awaiting_docs'
  | 'published_free'
  | 'upsell_pitched'
  | 'active_vip'
  | 'rejected';

export type CrmRole =
  | 'super_admin'
  | 'crm_manager'
  | 'sales_supervisor'
  | 'crm_agent'
  | 'support_agent'
  | 'content_editor'
  | 'ads_manager'
  | 'viewer';

export type LeadSource =
  | 'website_form'
  | 'phone_call'
  | 'social_media'
  | 'ads'
  | 'referral'
  | 'in_person'
  | 'manual';

export type TaskStatus = 'new' | 'in_progress' | 'done' | 'cancelled';

export type CommunicationType = 'call' | 'message' | 'email' | 'meeting' | 'note' | 'request';

export interface WorkingDayHours {
  open: string;
  close: string;
  closed?: boolean;
}

export interface PlaceLeadStats {
  phoneClicks: number;
  mapClicks: number;
  socialClicks: number;
  bookmarks: number;
}

export interface Place {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  description: string;
  placeType: PlaceType;
  categoryId: string;
  subcategoryId?: string;
  neighborhoodId: string;
  neighborhood: string;
  ownerId?: string;
  brandName?: string;
  address: string;
  phone?: string;
  website?: string;
  instagram?: string;
  telegram?: string;
  eitaa?: string;
  whatsapp?: string;
  featuredImage: string;
  gallery: string[];
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  priceLevel?: PriceLevel;
  workingHours: Record<string, WorkingDayHours>;
  amenities: string[];
  status: 'published' | 'pending' | 'draft';
  isFeatured: boolean;
  isPromoted?: boolean;
  promotionExpiresAt?: string;
  promotionExpiresAtIso?: string;
  viewsCount: number;
  leadStats: PlaceLeadStats;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessOwner {
  id: string;
  name: string;
  phone: string;
  email?: string;
  brandName?: string;
  verified: boolean;
  planType: 'free' | 'featured' | 'vip';
  planExpiresAt?: string;
  portalEnabled?: boolean;
  accessCode?: string;
  createdByAdmin?: boolean;
  joinedAt: string;
  notes?: string;
  attachments?: Array<{ id: string; name: string; type: string; uploadedAt: string }>;
}

export interface BusinessBranch {
  id: string;
  ownerId: string;
  placeId?: string;
  title: string;
  managerName: string;
  phone: string;
  neighborhoodId: string;
  neighborhood: string;
  address: string;
  workingHoursLabel: string;
  isPrimary?: boolean;
  status: 'active' | 'pending_review';
}

export interface CrmActivityNote {
  id: string;
  targetType: 'submission' | 'owner' | 'place';
  targetId: string;
  authorName: string;
  authorRole: CrmRole;
  type: 'call' | 'meeting' | 'note' | 'system';
  content: string;
  createdAt: string;
}

export interface CrmCommunication {
  id: string;
  type: CommunicationType;
  targetType: 'submission' | 'owner' | 'public_contact';
  targetId: string;
  targetName: string;
  contactInfo: string;
  subject: string;
  summary: string;
  agentName: string;
  direction: 'inbound' | 'outbound';
  createdAt: string;
}

export interface CrmTask {
  id: string;
  title: string;
  targetType?: 'submission' | 'owner' | 'place';
  targetId?: string;
  targetName?: string;
  assigneeName: string;
  assigneeRole: CrmRole;
  dueDate: string;
  dueTime?: string;
  priority: 'low' | 'medium' | 'high';
  status?: TaskStatus;
  reminderEnabled?: boolean;
  completed: boolean;
}

export interface Subcategory {
  id: string;
  title: string;
  slug: string;
}

export interface Category {
  id: string;
  title: string;
  slug: string;
  iconName: string;
  description: string;
  color: string;
  subcategories: Subcategory[];
}

export interface EventItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  description: string;
  dateLabel: string;
  timeLabel: string;
  locationName: string;
  neighborhoodId: string;
  neighborhood: string;
  placeId?: string;
  ownerId?: string;
  category: string;
  organizer: string;
  priceLabel: string;
  coverImage: string;
  lat: number;
  lng: number;
  status: 'upcoming' | 'ongoing' | 'ended';
  isFeatured: boolean;
}

export interface Article {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string[];
  coverImage: string;
  author: {
    name: string;
    role: string;
    avatar?: string;
  };
  readTimeMinutes: number;
  publishedDate: string;
  category: string;
  tags: string[];
  neighborhoodId?: string;
  relatedPlaceIds?: string[];
}

export interface Review {
  id: string;
  placeId: string;
  authorName: string;
  rating: number;
  comment: string;
  date: string;
  verified?: boolean;
  status: 'approved' | 'pending';
  ownerReply?: string;
  ownerReplyBy?: 'owner' | 'admin';
  ownerReplyAuthor?: string;
  ownerReplyDate?: string;
}

export interface Neighborhood {
  id: string;
  slug: string;
  name: string;
  description: string;
  highlights: string[];
  lat: number;
  lng: number;
}

export interface HomepageSectionConfig {
  id: string;
  sectionKey:
    | 'hero'
    | 'categories'
    | 'featured_places'
    | 'recent_places'
    | 'special_offers'
    | 'events'
    | 'banner'
    | 'articles'
    | 'map_teaser';
  title: string;
  subtitle: string;
  isEnabled: boolean;
  order: number;
  itemLimit: number;
  targetCategory?: string;
}

export interface SearchSettingsConfig {
  enableCategoryFilter: boolean;
  enableSubcategoryFilter: boolean;
  enableNeighborhoodFilter: boolean;
  enableOpenNowFilter: boolean;
  enablePriceFilter: boolean;
  resultsPerPage: number;
}

export interface SiteSettings {
  siteTitle: string;
  siteTagline: string;
  siteDescription: string;
  contactPhone: string;
  contactEmail: string;
  primaryColor: string;
  logoText: string;
  defaultCity: string;
  enableSubmissions: boolean;
  copyrightText: string;
  seoKeywords?: string;
  socials: {
    instagram?: string;
    telegram?: string;
    eitaa?: string;
    bale?: string;
  };
}

export interface StageHistoryEntry {
  fromStage?: CrmStage;
  toStage: CrmStage;
  changedBy: string;
  changedAt: string;
  note?: string;
}

export interface BusinessClaimSubmission {
  id: string;
  businessName: string;
  placeType: PlaceType;
  category: string;
  categoryId?: string;
  neighborhoodId: string;
  neighborhood: string;
  phone: string;
  ownerName: string;
  address: string;
  description: string;
  lat?: number;
  lng?: number;
  submissionDate: string;
  status: 'pending' | 'approved' | 'rejected';
  crmStage: CrmStage;
  source?: LeadSource;
  priorityScore?: number;
  assignedTo: string;
  estimatedValue?: number;
  nextFollowUp?: string;
  rejectionReason?: string;
  stageHistory?: StageHistoryEntry[];
  ownerId?: string;
  createdPlaceId?: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  emailOrPhone: string;
  subject: string;
  message: string;
  date: string;
  read: boolean;
  convertedLeadId?: string;
}

export type AdSlotType = 'map_pin_vip' | 'homepage_featured' | 'category_top';

export interface AdCampaign {
  id: string;
  title: string;
  ownerId: string;
  placeId: string;
  slotType: AdSlotType;
  status: 'active' | 'paused' | 'ended';
  startDate: string;
  endDate: string;
  budgetToman: number;
  impressions: number;
  clicks: number;
}

export interface BusinessOrder {
  id: string;
  ownerId: string;
  kind: 'plan' | 'ad_slot';
  title: string;
  planType?: 'free' | 'featured' | 'vip';
  slotType?: AdSlotType;
  placeId?: string;
  durationDays: number;
  amountToman: number;
  status: 'paid' | 'pending' | 'cancelled';
  createdAt: string;
  expiresAt: string;
  expiresAtIso: string;
}

export type TicketCategory = 'content_edit' | 'billing' | 'technical' | 'event_request';

export type TicketStatus = 'open' | 'in_progress' | 'answered' | 'closed';

export interface TicketMessage {
  id: string;
  senderRole: 'owner' | 'admin';
  senderName: string;
  body: string;
  createdAt: string;
  attachmentName?: string;
}

export interface SupportTicket {
  id: string;
  ownerId: string;
  placeId?: string;
  subject: string;
  category: TicketCategory;
  priority: 'normal' | 'urgent';
  status: TicketStatus;
  assignedTo?: string;
  responseTimeMinutes?: number;
  internalNotes?: string[];
  createdAt: string;
  updatedAt: string;
  messages: TicketMessage[];
}

export interface PortalNotification {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  kind: 'ticket' | 'plan' | 'review' | 'system';
  read: boolean;
  createdAt: string;
}

export interface PublicUserAccount {
  id: string;
  name: string;
  phone: string;
  email?: string;
  neighborhoodId?: string;
  joinedAt: string;
}
