import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Place, PlaceType } from '../../types';
import { InteractiveQomMap } from '../common/InteractiveQomMap';
import { ImagePickerControl, GalleryManagerControl } from './ImagePickerControl';
import { X } from 'lucide-react';

interface PlaceFormModalProps {
  isOpen: boolean;
  editingPlace: Place | null;
  onClose: () => void;
}

export const PlaceFormModal: React.FC<PlaceFormModalProps> = ({
  isOpen,
  editingPlace,
  onClose,
}) => {
  const { categories, neighborhoods, owners, addPlace, updatePlace } = useApp();

  const [formTitle, setFormTitle] = useState('');
  const [formPlaceType, setFormPlaceType] = useState<PlaceType>('business');
  const [formExcerpt, setFormExcerpt] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState(categories[0]?.id || 'tourism-culture');
  const [formSubcategory, setFormSubcategory] = useState('all');
  const [formNeighborhoodId, setFormNeighborhoodId] = useState(neighborhoods[0]?.id || 'salariyeh');
  const [formOwnerId, setFormOwnerId] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEitaa, setFormEitaa] = useState('');
  const [formInstagram, setFormInstagram] = useState('');
  const [formFeaturedImage, setFormFeaturedImage] = useState(
    '/src/assets/images/place_cafe_restaurant_1794248981879.jpg'
  );
  const [formGallery, setFormGallery] = useState<string[]>([
    '/src/assets/images/place_cafe_restaurant_1794248981879.jpg',
  ]);
  const [formPriceLevel, setFormPriceLevel] = useState<'economic' | 'moderate' | 'upscale'>('moderate');
  const [formStatus, setFormStatus] = useState<'published' | 'pending' | 'draft'>('published');
  const [formIsFeatured, setFormIsFeatured] = useState(true);
  const [formIsPromoted, setFormIsPromoted] = useState(false);
  const [formPromotionExpiresAtIso, setFormPromotionExpiresAtIso] = useState('2027-03-20');
  const [formAmenities, setFormAmenities] = useState('پارکینگ، کارتخوان، اینترنت وای‌فای');
  const [formLat, setFormLat] = useState(34.62);
  const [formLng, setFormLng] = useState(50.86);

  useEffect(() => {
    if (!isOpen) return;
    if (editingPlace) {
      setFormTitle(editingPlace.title);
      setFormPlaceType(editingPlace.placeType);
      setFormExcerpt(editingPlace.excerpt);
      setFormDescription(editingPlace.description);
      setFormCategory(editingPlace.categoryId);
      setFormSubcategory(editingPlace.subcategoryId || 'all');
      setFormNeighborhoodId(editingPlace.neighborhoodId);
      setFormOwnerId(editingPlace.ownerId || '');
      setFormAddress(editingPlace.address);
      setFormPhone(editingPlace.phone || '');
      setFormEitaa(editingPlace.eitaa || '');
      setFormInstagram(editingPlace.instagram || '');
      setFormFeaturedImage(editingPlace.featuredImage);
      setFormGallery(
        editingPlace.gallery && editingPlace.gallery.length > 0
          ? editingPlace.gallery
          : [editingPlace.featuredImage]
      );
      setFormPriceLevel(
        (editingPlace.priceLevel as 'economic' | 'moderate' | 'upscale') || 'moderate'
      );
      setFormStatus(editingPlace.status);
      setFormIsFeatured(editingPlace.isFeatured);
      setFormIsPromoted(Boolean(editingPlace.isPromoted));
      setFormPromotionExpiresAtIso(editingPlace.promotionExpiresAtIso || '2027-03-20');
      setFormAmenities(editingPlace.amenities.join('، '));
      setFormLat(editingPlace.lat);
      setFormLng(editingPlace.lng);
    } else {
      const defN = neighborhoods[1] || neighborhoods[0];
      const defImg = '/src/assets/images/place_cafe_restaurant_1794248981879.jpg';
      setFormTitle('');
      setFormPlaceType('business');
      setFormExcerpt('');
      setFormDescription('');
      setFormCategory(categories[0]?.id || 'tourism-culture');
      setFormSubcategory('all');
      setFormNeighborhoodId(defN?.id || 'salariyeh');
      setFormOwnerId('');
      setFormAddress('قم، سالاریه، میدان میثم');
      setFormPhone('02532900000');
      setFormEitaa('');
      setFormInstagram('');
      setFormFeaturedImage(defImg);
      setFormGallery([defImg]);
      setFormPriceLevel('moderate');
      setFormStatus('published');
      setFormIsFeatured(true);
      setFormIsPromoted(false);
      setFormPromotionExpiresAtIso('2027-03-20');
      setFormAmenities('پارکینگ، کارتخوان، اینترنت وای‌فای');
      setFormLat(defN?.lat || 34.6152);
      setFormLng(defN?.lng || 50.8491);
    }
  }, [isOpen, editingPlace, categories, neighborhoods]);

  if (!isOpen) return null;

  const activeCategoryObj = categories.find((c) => c.id === formCategory);

  const handleSavePlace = (e: React.FormEvent) => {
    e.preventDefault();
    const amenitiesArr = formAmenities
      .split('،')
      .map((s) => s.trim())
      .filter(Boolean);
    const subcatVal = formSubcategory === 'all' ? undefined : formSubcategory;
    const nObj = neighborhoods.find((n) => n.id === formNeighborhoodId) || neighborhoods[0];
    const ownerObj = owners.find((o) => o.id === formOwnerId);

    const cleanGallery = Array.from(
      new Set([formFeaturedImage, ...formGallery].filter(Boolean))
    );

    const payload = {
      title: formTitle,
      slug: formTitle.toLowerCase().replace(/\s+/g, '-'),
      placeType: formPlaceType,
      excerpt: formExcerpt,
      description: formDescription,
      categoryId: formCategory,
      subcategoryId: subcatVal,
      neighborhoodId: nObj.id,
      neighborhood: nObj.name,
      ownerId: ownerObj?.id,
      brandName: ownerObj?.brandName,
      address: formAddress,
      phone: formPhone,
      eitaa: formEitaa || undefined,
      instagram: formInstagram || undefined,
      featuredImage: formFeaturedImage,
      gallery: cleanGallery,
      priceLevel: formPriceLevel,
      status: formStatus,
      isFeatured: formIsFeatured,
      isPromoted: formIsPromoted,
      promotionExpiresAtIso: formIsPromoted ? formPromotionExpiresAtIso : undefined,
      promotionExpiresAt: formIsPromoted ? formPromotionExpiresAtIso : undefined,
      amenities: amenitiesArr,
      lat: formLat,
      lng: formLng,
    };

    if (editingPlace) {
      updatePlace(editingPlace.id, payload);
    } else {
      addPlace({
        ...payload,
        workingHours: {
          saturday: { open: '09:00', close: '23:00' },
          sunday: { open: '09:00', close: '23:00' },
          monday: { open: '09:00', close: '23:00' },
          tuesday: { open: '09:00', close: '23:00' },
          wednesday: { open: '09:00', close: '23:00' },
          thursday: { open: '09:00', close: '23:30' },
          friday: { open: '10:00', close: '23:00' },
        },
      });
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">
            {editingPlace ? 'ویرایش اطلاعات مکان' : 'افزودن مکان جدید'}
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSavePlace} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نام مکان: *</label>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع موجودیت:</label>
              <select
                value={formPlaceType}
                onChange={(e) => setFormPlaceType(e.target.value as PlaceType)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="business">کسب‌وکار / صنف</option>
                <option value="landmark">جاذبه دیدنی و تاریخی</option>
                <option value="service">خدمات شهری / هتل</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">دسته‌بندی:</label>
              <select
                value={formCategory}
                onChange={(e) => {
                  setFormCategory(e.target.value);
                  setFormSubcategory('all');
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">محله:</label>
              <select
                value={formNeighborhoodId}
                onChange={(e) => setFormNeighborhoodId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {neighborhoods.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">مالک متصل (CRM):</label>
              <select
                value={formOwnerId}
                onChange={(e) => setFormOwnerId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="">بدون مالک / عمومی</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.brandName || o.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeCategoryObj && activeCategoryObj.subcategories.length > 0 && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">زیردسته:</label>
              <select
                value={formSubcategory}
                onChange={(e) => setFormSubcategory(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="all">بدون زیردسته</option>
                {activeCategoryObj.subcategories.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">توضیح کوتاه کارت:</label>
            <input
              type="text"
              required
              value={formExcerpt}
              onChange={(e) => setFormExcerpt(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">معرفی کامل:</label>
            <textarea
              rows={2}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">آدرس:</label>
              <input
                type="text"
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">شماره تماس:</label>
              <input
                type="text"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                dir="ltr"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">تعیین مختصات دقیق روی نقشه قم:</label>
              <span className="text-[11px] text-slate-500 tabular-nums" dir="ltr">
                {formLat}, {formLng}
              </span>
            </div>
            <InteractiveQomMap
              places={[]}
              pickerMode
              pickedCoords={{ lat: formLat, lng: formLng }}
              onPickCoords={(lat, lng) => {
                setFormLat(lat);
                setFormLng(lng);
              }}
              heightClass="h-[180px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">شناسه ایتا:</label>
              <input
                type="text"
                value={formEitaa}
                onChange={(e) => setFormEitaa(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                dir="ltr"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">اینستاگرام:</label>
              <input
                type="text"
                value={formInstagram}
                onChange={(e) => setFormInstagram(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                dir="ltr"
              />
            </div>
          </div>

          <ImagePickerControl
            label="تصویر اصلی (شاخص) مکان:"
            value={formFeaturedImage}
            onChange={(nextUrl) => {
              setFormFeaturedImage(nextUrl);
              setFormGallery((prev) => (prev.includes(nextUrl) ? prev : [nextUrl, ...prev]));
            }}
          />

          <GalleryManagerControl
            featuredImage={formFeaturedImage}
            gallery={formGallery}
            onChangeFeatured={(url) => setFormFeaturedImage(url)}
            onChangeGallery={(next) => setFormGallery(next)}
          />

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={formIsFeatured}
                onChange={(e) => setFormIsFeatured(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
              <span>نمایش در بخش ویژه صفحه اول</span>
            </label>

            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={formIsPromoted}
                onChange={(e) => setFormIsPromoted(e.target.checked)}
                className="w-4 h-4 accent-amber-600"
              />
              <span>جایگاه تبلیغاتی VIP</span>
            </label>

            {formIsPromoted && (
              <div className="flex items-center gap-2">
                <span className="text-slate-600">تاریخ انقضا (ISO):</span>
                <input
                  type="date"
                  value={formPromotionExpiresAtIso}
                  onChange={(e) => setFormPromotionExpiresAtIso(e.target.value)}
                  className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg"
                  dir="ltr"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-teal-700 text-white font-bold rounded-lg"
            >
              ذخیره مکان
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
