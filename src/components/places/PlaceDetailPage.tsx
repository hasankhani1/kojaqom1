import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from './PlaceCard';
import { InteractiveQomMap } from '../common/InteractiveQomMap';
import { Modal } from '../ui/Primitives';
import { formatDistancePersian, getPlaceTypeMeta } from '../../utils/geoAndSearch';
import {
  Star,
  MapPin,
  Phone,
  Globe,
  Instagram,
  Clock,
  Share2,
  Bookmark,
  CheckCircle2,
  Navigation,
  Send,
  MessageCircle,
  Compass,
  Store,
  BookOpen,
  Calendar,
  ChevronLeft,
  BadgeCheck,
  Edit,
  Flag,
} from 'lucide-react';

export const PlaceDetailPage: React.FC = () => {
  const {
    selectedPlaceId,
    places,
    owners,
    branches,
    articles,
    categories,
    reviews,
    addReview,
    replyToReview,
    addContactMessage,
    authenticatedOwnerId,
    isPlaceOpenNow,
    getNearbyPlaces,
    getNearbyEvents,
    trackPlaceInteraction,
    navigateToPlace,
    navigateToArticle,
    navigateToEvent,
    navigateToBrandProfile,
    navigateToView,
    navigateToCategory,
    navigateToNeighborhood,
    bookmarkedPlaceIds,
    toggleBookmark,
    getShareUrl,
  } = useApp();

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [nearbyTab, setNearbyTab] = useState<'all' | 'landmark' | 'business' | 'events'>('all');
  const [hoveredNearbyId, setHoveredNearbyId] = useState<string | null>(null);

  const [reviewerName, setReviewerName] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [ownerReplyDrafts, setOwnerReplyDrafts] = useState<Record<string, string>>({});
  const [editingOwnerReplyId, setEditingOwnerReplyId] = useState<string | null>(null);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');
  const [correctionContact, setCorrectionContact] = useState('');
  const [correctionSent, setCorrectionSent] = useState(false);

  const place = places.find((p) => p.id === selectedPlaceId) || places[0];
  const category = categories.find((c) => c.id === place.categoryId);
  const owner = place.ownerId ? owners.find((o) => o.id === place.ownerId) : undefined;
  const loggedInOwner = authenticatedOwnerId
    ? owners.find((o) => o.id === authenticatedOwnerId)
    : undefined;
  const isLoggedInOwnerOfPlace = Boolean(
    authenticatedOwnerId && place.ownerId === authenticatedOwnerId
  );
  const placeReviews = reviews.filter((r) => r.placeId === place.id && r.status === 'approved');
  const openStatus = isPlaceOpenNow(place);
  const isBookmarked = bookmarkedPlaceIds.includes(place.id);
  const typeMeta = getPlaceTypeMeta(place.placeType);

  // Proximity Graph: places within 3.5 km around this place
  const allNearby = getNearbyPlaces(place.lat, place.lng, place.id, 3.5);
  const nearbyLandmarks = allNearby.filter((x) => x.place.placeType === 'landmark');
  const nearbyBusinesses = allNearby.filter(
    (x) => x.place.placeType === 'business' || x.place.placeType === 'service'
  );
  const nearbyEvents = getNearbyEvents(place.neighborhoodId, place.id);

  const displayedNearby =
    nearbyTab === 'landmark'
      ? nearbyLandmarks
      : nearbyTab === 'business'
      ? nearbyBusinesses
      : allNearby;

  // Owner's other branches / places
  const ownerOtherPlaces = owner
    ? places.filter((p) => p.status === 'published' && p.ownerId === owner.id && p.id !== place.id)
    : [];
  const ownerBranches = owner ? branches.filter((b) => b.ownerId === owner.id) : [];

  // Linked editorial guides
  const linkedArticles = articles.filter(
    (a) =>
      a.relatedPlaceIds?.includes(place.id) || a.neighborhoodId === place.neighborhoodId
  );

  const relatedPlaces = places
    .filter((p) => p.status === 'published' && p.categoryId === place.categoryId && p.id !== place.id)
    .slice(0, 3);

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(place.address);
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  const handleShare = async () => {
    const shareUrl = getShareUrl('place-detail', place.id);
    const shareText = `${place.title} در کجاقم\n${place.address}\n${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: place.title, text: place.excerpt, url: shareUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    navigator.clipboard.writeText(shareText);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2500);
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewerName.trim() || !reviewComment.trim()) return;
    addReview(place.id, reviewerName.trim(), reviewRating, reviewComment.trim());
    setReviewSubmitted(true);
    setReviewerName('');
    setReviewComment('');
    setTimeout(() => setReviewSubmitted(false), 3000);
  };

  const daysInPersian: Record<string, string> = {
    saturday: 'شنبه',
    sunday: 'یکشنبه',
    monday: 'دوشنبه',
    tuesday: 'سه‌شنبه',
    wednesday: 'چهارشنبه',
    thursday: 'پنج‌شنبه',
    friday: 'جمعه',
  };

  const allImages = place.gallery && place.gallery.length > 0 ? place.gallery : [place.featuredImage];

  return (
    <div className="min-h-screen bg-slate-50 py-8 text-right">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb Navigation */}
        <nav className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <button onClick={() => navigateToView('home')} className="hover:text-teal-700">
            صفحه نخست
          </button>
          <span aria-hidden="true">/</span>
          <button
            onClick={() => (category ? navigateToCategory(category.id) : navigateToView('explore'))}
            className="hover:text-teal-700"
          >
            {category?.title || 'مکان‌ها'}
          </button>
          <span aria-hidden="true">/</span>
          <button
            onClick={() => navigateToNeighborhood(place.neighborhoodId)}
            className="hover:text-teal-700"
          >
            {place.neighborhood}
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-slate-800 font-medium truncate max-w-xs">{place.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Main Content Column (8 cols) */}
          <div className="lg:col-span-8 space-y-8">
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden">
                <img
                  src={allImages[activeImageIndex] || place.featuredImage}
                  alt={place.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />

                <div className="absolute top-4 right-4 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/80 backdrop-blur-md text-white text-xs">
                  <span className={`w-2 h-2 rounded-full ${openStatus.isOpen ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                  <span>{openStatus.label}</span>
                </div>

                <div className="absolute top-4 left-4 flex items-center gap-2">
                  <button
                    onClick={handleShare}
                    className="p-2.5 rounded-xl bg-white/90 text-slate-700 hover:bg-white backdrop-blur-md transition-colors"
                    title="اشتراک‌گذاری مکان"
                    aria-label="اشتراک‌گذاری"
                  >
                    <Share2 className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => toggleBookmark(place.id)}
                    className={`p-2.5 rounded-xl backdrop-blur-md transition-colors ${
                      isBookmarked ? 'bg-amber-500 text-white' : 'bg-white/90 text-slate-700 hover:bg-white'
                    }`}
                    aria-label="نشان کردن"
                  >
                    <Bookmark className={`w-5 h-5 ${isBookmarked ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {copiedShare && (
                  <div className="absolute bottom-4 left-4 px-3 py-1.5 bg-slate-900/90 text-emerald-300 text-xs rounded-lg">
                    مشخصات و لینک مکان کپی شد!
                  </div>
                )}
              </div>

              {allImages.length > 1 && (
                <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center gap-3 overflow-x-auto">
                  {allImages.map((img, idx) => (
                    <button
                      key={idx}
                      onClick={() => setActiveImageIndex(idx)}
                      className={`relative w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                        activeImageIndex === idx
                          ? 'border-teal-600 scale-102'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              <div className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                  <span className={`font-bold ${typeMeta.textColor}`}>{typeMeta.label}</span>
                  <span aria-hidden="true">·</span>
                  <button
                    onClick={() => category && navigateToCategory(category.id)}
                    className="font-semibold text-slate-700 hover:text-teal-700 hover:underline"
                  >
                    {category?.title}
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    onClick={() => navigateToNeighborhood(place.neighborhoodId)}
                    className="hover:text-teal-700 hover:underline"
                  >
                    {place.neighborhood}
                  </button>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1 text-amber-600 font-semibold">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <span className="tabular-nums">{place.rating.toFixed(1)}</span>
                    <span className="text-slate-400 font-normal">({placeReviews.length} نظر)</span>
                  </span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-4">
                  {place.title}
                </h1>

                <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">
                  {place.excerpt}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900 mb-3">درباره این مکان و پیشینه</h2>
                <p className="text-sm text-slate-700 leading-loose text-justify">{place.description}</p>
              </div>

              {place.amenities && place.amenities.length > 0 && (
                <div className="pt-6 border-t border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">امکانات و ویژگی‌ها</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {place.amenities.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* PROXIMITY & CROSS-LINKED GRAPH SECTION (Cards + Map) */}
            <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
                    <Compass className="w-4 h-4" />
                    <span>شبکه کشف محلی اطراف این نقطه</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">
                    در اطراف {place.title} چه خبر است؟
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {[
                    { id: 'all', label: `همه (${allNearby.length})` },
                    { id: 'landmark', label: `جاذبه‌های دیدنی (${nearbyLandmarks.length})` },
                    { id: 'business', label: `کسب‌وکارها (${nearbyBusinesses.length})` },
                    { id: 'events', label: `رویدادها (${nearbyEvents.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setNearbyTab(tab.id as 'all' | 'landmark' | 'business' | 'events')}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                        nearbyTab === tab.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Nearby Cards Column */}
                <div className="lg:col-span-6 space-y-2.5 max-h-[340px] overflow-y-auto pl-1">
                  {nearbyTab === 'events' ? (
                    nearbyEvents.length > 0 ? (
                      nearbyEvents.map((ev) => (
                        <div
                          key={ev.id}
                          onClick={() => navigateToEvent(ev.id)}
                          className="p-3.5 rounded-xl border border-slate-200 hover:border-teal-600 bg-slate-50 cursor-pointer flex items-start gap-3"
                        >
                          <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                            <Calendar className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 line-clamp-1">{ev.title}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {ev.dateLabel} · {ev.locationName}
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-500 py-8 text-center">
                        رویداد فعالی در این محدوده ثبت نشده است.
                      </p>
                    )
                  ) : displayedNearby.length > 0 ? (
                    displayedNearby.slice(0, 6).map(({ place: np, distanceKm }) => (
                      <div
                        key={np.id}
                        onMouseEnter={() => setHoveredNearbyId(np.id)}
                        onMouseLeave={() => setHoveredNearbyId(null)}
                        onClick={() => navigateToPlace(np.id)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-3 ${
                          hoveredNearbyId === np.id
                            ? 'border-teal-600 bg-teal-50/50'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <img
                          src={np.featuredImage}
                          alt={np.title}
                          className="w-14 h-14 rounded-lg object-cover shrink-0 bg-slate-100"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-[10px] font-bold ${getPlaceTypeMeta(np.placeType).textColor}`}>
                              {getPlaceTypeMeta(np.placeType).shortLabel}
                            </span>
                            <span className="text-[11px] font-bold text-teal-700 tabular-nums">
                              {formatDistancePersian(distanceKm)}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 truncate mt-0.5">{np.title}</div>
                          <div className="text-[11px] text-slate-500 truncate">{np.address}</div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500 py-8 text-center">
                      موردی در شعاع ۳.۵ کیلومتری یافت نشد.
                    </p>
                  )}
                </div>

                {/* Live Proximity Map */}
                <div className="lg:col-span-6">
                  <InteractiveQomMap
                    places={[place, ...allNearby.map((x) => x.place)]}
                    events={nearbyEvents}
                    activePlaceId={place.id}
                    highlightedPlaceId={hoveredNearbyId}
                    centerCoords={{ lat: place.lat, lng: place.lng }}
                    radiusKm={2.2}
                    onSelectPlace={(id) => {
                      if (id !== place.id) navigateToPlace(id);
                    }}
                    onSelectEvent={(ev) => navigateToEvent(ev.id)}
                    heightClass="h-[320px]"
                  />
                </div>
              </div>
            </section>

            {/* User Reviews Section */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">تجربه‌ها و نظرات کاربران</h2>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {placeReviews.length} تجربه تایید شده برای {place.title}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-amber-500 font-bold text-lg tabular-nums">
                  <Star className="w-5 h-5 fill-current" />
                  <span>{place.rating.toFixed(1)} / ۵.۰</span>
                </div>
              </div>

              <form onSubmit={handleReviewSubmit} className="bg-slate-50 rounded-xl p-4 sm:p-5 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-800">نظر یا تجربه خود را بنویسید:</div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">نام و نام خانوادگی:</label>
                    <input
                      type="text"
                      required
                      placeholder="مثال: رضا محمدی"
                      value={reviewerName}
                      onChange={(e) => setReviewerName(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">امتیاز شما:</label>
                    <div className="flex items-center gap-1.5 py-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          className="p-1 hover:scale-110 transition-transform"
                        >
                          <Star
                            className={`w-5 h-5 ${
                              star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="text-xs text-slate-600 mr-2 tabular-nums">({reviewRating} ستاره)</span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">متن نظر یا توصیه برای دیگران:</label>
                  <textarea
                    rows={3}
                    required
                    placeholder="نکات مثبت، کیفیت خدمات، ساعات خلوتی و تجربه شما..."
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  {reviewSubmitted ? (
                    <span className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>نظر شما با موفقیت ثبت شد و در امتیاز لحاظ گردید.</span>
                    </span>
                  ) : (
                    <span />
                  )}

                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>ارسال نظر</span>
                  </button>
                </div>
              </form>

              <div className="space-y-4 pt-2">
                {placeReviews.length > 0 ? (
                  placeReviews.map((rev) => (
                    <div key={rev.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-800 font-bold text-xs flex items-center justify-center">
                            {rev.authorName.charAt(0)}
                          </div>
                          <span className="text-xs font-bold text-slate-800">{rev.authorName}</span>
                          {rev.verified && (
                            <span className="text-[10px] text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">تایید شده</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 text-amber-500 text-xs">
                          {Array.from({ length: rev.rating }).map((_, i) => (
                            <Star key={i} className="w-3 h-3 fill-current" />
                          ))}
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">{rev.comment}</p>

                      {rev.ownerReply && (
                        <div className="mt-2.5 p-3.5 rounded-xl bg-teal-50/90 border border-teal-200 text-xs text-slate-700 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-700 text-white text-[10px] font-bold">
                                <BadgeCheck className="w-3 h-3" />
                                <span>
                                  {rev.ownerReplyBy === 'admin'
                                    ? 'پاسخ توسط مدیریت کجاقم'
                                    : 'پاسخ توسط مالک کسب و کار'}
                                </span>
                              </span>
                              {(rev.ownerReplyAuthor || owner?.brandName || owner?.name) &&
                                rev.ownerReplyBy !== 'admin' && (
                                  <span className="font-bold text-teal-900">
                                    {rev.ownerReplyAuthor || owner?.brandName || owner?.name}
                                  </span>
                                )}
                              {rev.ownerReplyBy === 'admin' && rev.ownerReplyAuthor && (
                                <span className="font-bold text-teal-900">
                                  {rev.ownerReplyAuthor}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {rev.ownerReplyDate && (
                                <span className="text-[10px] text-teal-700/80">
                                  {rev.ownerReplyDate}
                                </span>
                              )}
                              {isLoggedInOwnerOfPlace && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingOwnerReplyId(
                                      editingOwnerReplyId === rev.id ? null : rev.id
                                    );
                                    setOwnerReplyDrafts((prev) => ({
                                      ...prev,
                                      [rev.id]: rev.ownerReply || '',
                                    }));
                                  }}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800 hover:text-teal-950"
                                >
                                  <Edit className="w-3 h-3" />
                                  <span>ویرایش پاسخ</span>
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="leading-relaxed text-slate-700">{rev.ownerReply}</p>
                        </div>
                      )}

                      {isLoggedInOwnerOfPlace &&
                        (!rev.ownerReply || editingOwnerReplyId === rev.id) && (
                          <div className="pt-2 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              placeholder="پاسخ خود را به عنوان مالک کسب‌وکار بنویسید..."
                              value={ownerReplyDrafts[rev.id] || ''}
                              onChange={(e) =>
                                setOwnerReplyDrafts((prev) => ({
                                  ...prev,
                                  [rev.id]: e.target.value,
                                }))
                              }
                              className="flex-1 px-3 py-2 text-xs bg-white border border-teal-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const txt = (ownerReplyDrafts[rev.id] || '').trim();
                                if (!txt) return;
                                replyToReview(rev.id, txt, {
                                  by: 'owner',
                                  author:
                                    loggedInOwner?.brandName ||
                                    loggedInOwner?.name ||
                                    owner?.brandName ||
                                    'مالک کسب‌وکار',
                                });
                                setEditingOwnerReplyId(null);
                              }}
                              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-lg shrink-0"
                            >
                              {rev.ownerReply ? 'به‌روزرسانی پاسخ' : 'ثبت پاسخ مالک'}
                            </button>
                          </div>
                        )}

                      <div className="text-[10px] text-slate-400">{rev.date}</div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 text-center py-4">
                    هنوز نظری برای این مکان ثبت نشده است. اولین نفر باشید!
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Sidebar Column (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
              <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                اطلاعات تماس و دسترسی
              </h3>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-teal-600" />
                  <span>آدرس در شهر قم:</span>
                </div>
                <p className="text-xs text-slate-800 leading-relaxed font-medium">{place.address}</p>
                <button
                  onClick={handleCopyAddress}
                  className="text-[11px] text-teal-700 hover:text-teal-900 font-medium pt-1"
                >
                  {copiedAddress ? 'کپی شد!' : 'کپی آدرس کامل'}
                </button>
              </div>

              {place.phone && (
                <div className="space-y-1 pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                    <Phone className="w-4 h-4 text-teal-600" />
                    <span>شماره تماس مستقیم:</span>
                  </div>
                  <a
                    href={`tel:${place.phone}`}
                    onClick={() => trackPlaceInteraction(place.id, 'phone')}
                    className="text-sm font-bold text-teal-800 hover:text-teal-900 block tabular-nums text-left"
                    dir="ltr"
                  >
                    {place.phone}
                  </a>
                </div>
              )}

              {(place.instagram || place.website || place.eitaa || place.telegram || place.whatsapp) && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-semibold text-slate-500">شبکه‌های اجتماعی و پیام‌رسان‌ها:</div>
                  <div className="flex flex-col gap-2">
                    {place.instagram && (
                      <a
                        href={`https://instagram.com/${place.instagram}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => trackPlaceInteraction(place.id, 'social')}
                        className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs text-slate-700 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Instagram className="w-4 h-4 text-pink-600" />
                          <span>اینستاگرام</span>
                        </span>
                        <span className="text-[11px] text-slate-500" dir="ltr">@{place.instagram}</span>
                      </a>
                    )}
                    {place.eitaa && (
                      <a
                        href={`https://eitaa.com/${place.eitaa}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => trackPlaceInteraction(place.id, 'social')}
                        className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs text-slate-700 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <MessageCircle className="w-4 h-4 text-amber-600" />
                          <span>کانال ایتا</span>
                        </span>
                        <span className="text-[11px] text-slate-500" dir="ltr">@{place.eitaa}</span>
                      </a>
                    )}
                    {place.telegram && (
                      <a
                        href={`https://t.me/${place.telegram}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => trackPlaceInteraction(place.id, 'social')}
                        className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs text-slate-700 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Send className="w-4 h-4 text-sky-600" />
                          <span>تلگرام</span>
                        </span>
                        <span className="text-[11px] text-slate-500" dir="ltr">@{place.telegram}</span>
                      </a>
                    )}
                    {place.whatsapp && (
                      <a
                        href={`https://wa.me/${place.whatsapp}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => trackPlaceInteraction(place.id, 'social')}
                        className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs text-slate-700 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-emerald-600" />
                          <span>واتساپ</span>
                        </span>
                        <span className="text-[11px] text-slate-500">گفتگوی مستقیم</span>
                      </a>
                    )}
                    {place.website && (
                      <a
                        href={place.website}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => trackPlaceInteraction(place.id, 'social')}
                        className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs text-slate-700 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-sky-600" />
                          <span>وب‌سایت رسمی</span>
                        </span>
                        <span className="text-[11px] text-slate-500">بازدید</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-teal-600" />
                  <span>برنامه ساعات کاری در هفته:</span>
                </div>
                <div className="space-y-1.5 text-xs">
                  {Object.entries(daysInPersian).map(([dayKey, dayLabel]) => {
                    const hours = place.workingHours?.[dayKey];
                    return (
                      <div
                        key={dayKey}
                        className="flex items-center justify-between py-1 border-b border-slate-50 text-slate-600"
                      >
                        <span className="font-medium text-slate-700">{dayLabel}</span>
                        <span className="tabular-nums">
                          {hours?.closed ? 'تعطیل' : `${hours?.open || '۰۸:۰۰'} تا ${hours?.close || '۲۳:۰۰'}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 grid grid-cols-2 gap-2">
                <a
                  href={`https://neshan.org/maps/@${place.lat},${place.lng},16z`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackPlaceInteraction(place.id, 'map')}
                  className="py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>نقشه نشان</span>
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackPlaceInteraction(place.id, 'map')}
                  className="py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>گوگل مپ</span>
                </a>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCorrectionSent(false);
                  setCorrectionOpen(true);
                }}
                className="w-full py-2 border border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 text-slate-600 hover:text-amber-900 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>گزارش مغایرت یا درخواست اصلاح اطلاعات</span>
              </button>
            </div>

            {/* Owner / Brand & Other Branches */}
            {owner && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Store className="w-4 h-4 text-teal-700" />
                    <span>مجموعه و مالک تاییدشده</span>
                  </div>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                    تایید هویت شده
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToBrandProfile(owner.id)}
                  className="text-xs text-slate-800 hover:text-teal-700 font-bold text-right block"
                >
                  {owner.brandName || owner.name}
                </button>
                <div className="text-[11px] text-slate-500">مدیر مجموعه: {owner.name}</div>

                {(ownerOtherPlaces.length > 0 || ownerBranches.length > 0) && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700">شعب و مکان‌های این مجموعه:</div>
                    {ownerOtherPlaces.map((branch) => (
                      <button
                        key={branch.id}
                        onClick={() => navigateToPlace(branch.id)}
                        className="w-full p-2.5 rounded-lg bg-slate-50 hover:bg-teal-50 border border-slate-200 text-right flex items-center justify-between transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{branch.title}</div>
                          <div className="text-[10px] text-slate-500">{branch.neighborhood}</div>
                        </div>
                        <ChevronLeft className="w-4 h-4 text-teal-700 shrink-0" />
                      </button>
                    ))}
                    {ownerBranches
                      .filter((b) => b.placeId !== place.id && !ownerOtherPlaces.some((op) => op.id === b.placeId))
                      .map((br) => (
                        <div
                          key={br.id}
                          className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] space-y-0.5"
                        >
                          <div className="font-bold text-slate-900">{br.title}</div>
                          <div className="text-slate-500">
                            {br.neighborhood} · {br.phone}
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigateToBrandProfile(owner.id)}
                    className="py-2 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    صفحه برند و شعب
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToView('business-portal')}
                    className="py-2 text-[11px] font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors"
                  >
                    ورود به پنل مالک
                  </button>
                </div>
              </div>
            )}

            {/* Linked Editorial Guides */}
            {linkedArticles.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
                  <BookOpen className="w-4 h-4 text-teal-700" />
                  <span>راهنماها و مقالات مرتبط</span>
                </div>
                <div className="space-y-2.5">
                  {linkedArticles.slice(0, 2).map((art) => (
                    <button
                      key={art.id}
                      onClick={() => navigateToArticle(art.id)}
                      className="w-full text-right p-2.5 rounded-xl border border-slate-100 hover:border-teal-600 bg-slate-50 transition-colors block"
                    >
                      <div className="text-[10px] text-teal-700 font-semibold mb-0.5">{art.category}</div>
                      <div className="text-xs font-bold text-slate-900 line-clamp-2">{art.title}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {relatedPlaces.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
                  مکان‌های مشابه در همین دسته
                </h3>
                <div className="space-y-3">
                  {relatedPlaces.map((rel) => (
                    <PlaceCard key={rel.id} place={rel} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Correction Request Modal */}
      <Modal
        open={correctionOpen}
        onClose={() => setCorrectionOpen(false)}
        title={`درخواست اصلاح اطلاعات «${place.title}»`}
        subtitle="گزارش شما مستقیم به کارتابل سردبیر محتوا و CRM کجاقم ارسال می‌شود"
      >
        {correctionSent ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-slate-900">گزارش اصلاح با موفقیت ثبت شد</p>
            <p className="text-xs text-slate-500">تیم تحریریه کجاقم پس از بررسی، اطلاعات صفحه را به‌روزرسانی می‌کند.</p>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!correctionNote.trim()) return;
              addContactMessage({
                name: correctionContact.trim() || 'کاربر گزارش‌دهنده',
                emailOrPhone: correctionContact.trim() || 'نامشخص',
                subject: `درخواست اصلاح اطلاعات: ${place.title}`,
                message: correctionNote.trim(),
              });
              setCorrectionSent(true);
              setCorrectionNote('');
              setCorrectionContact('');
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="block font-bold text-slate-700 mb-1">شماره تماس یا نام (اختیاری)</label>
              <input
                type="text"
                value={correctionContact}
                onChange={(e) => setCorrectionContact(e.target.value)}
                placeholder="مثال: ۰۹۱۲۰۰۰۰۰۰۰"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">چه موردی نیاز به اصلاح دارد؟ *</label>
              <textarea
                rows={4}
                required
                value={correctionNote}
                onChange={(e) => setCorrectionNote(e.target.value)}
                placeholder="تغییر شماره تماس، ساعات کاری، جابجایی آدرس یا تعطیلی مجموعه..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCorrectionOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold"
              >
                بستن
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold"
              >
                ارسال به تحریریه
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
