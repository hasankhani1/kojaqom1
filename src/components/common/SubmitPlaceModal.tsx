import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceType } from '../../types';
import { InteractiveQomMap } from './InteractiveQomMap';
import { X, Store, CheckCircle2, Send } from 'lucide-react';

interface SubmitPlaceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SubmitPlaceModal: React.FC<SubmitPlaceModalProps> = ({ isOpen, onClose }) => {
  const { categories, neighborhoods, addSubmission } = useApp();

  const [businessName, setBusinessName] = useState('');
  const [placeType, setPlaceType] = useState<PlaceType>('business');
  const [category, setCategory] = useState(categories[0]?.title || 'کافه و رستوران‌ها');
  const [neighborhoodId, setNeighborhoodId] = useState(neighborhoods[0]?.id || 'salariyeh');
  const [phone, setPhone] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number }>({
    lat: neighborhoods[0]?.lat || 34.625,
    lng: neighborhoods[0]?.lng || 50.865,
  });
  const [isSuccess, setIsSuccess] = useState(false);

  if (!isOpen) return null;

  const handleNeighborhoodChange = (nid: string) => {
    setNeighborhoodId(nid);
    const nObj = neighborhoods.find((n) => n.id === nid);
    if (nObj) {
      setPickedCoords({ lat: nObj.lat, lng: nObj.lng });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !phone.trim()) return;

    const matchedCat = categories.find((c) => c.title === category);
    const matchedNeighborhood = neighborhoods.find((n) => n.id === neighborhoodId) || neighborhoods[0];

    addSubmission({
      businessName: businessName.trim(),
      placeType,
      category,
      categoryId: matchedCat?.id,
      neighborhoodId: matchedNeighborhood.id,
      neighborhood: matchedNeighborhood.name,
      phone: phone.trim(),
      ownerName: ownerName.trim() || 'صاحب کسب‌وکار',
      address: address.trim(),
      description: description.trim(),
      lat: pickedCoords.lat,
      lng: pickedCoords.lng,
    });

    setIsSuccess(true);
    setBusinessName('');
    setPhone('');
    setOwnerName('');
    setAddress('');
    setDescription('');
    setTimeout(() => {
      setIsSuccess(false);
      onClose();
    }, 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs text-right">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-5 left-5 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center">
            <Store className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            ثبت رایگان مکان یا کسب‌وکار در کجاقم
          </h2>
        </div>
        <p className="text-xs text-slate-500 mb-6 leading-relaxed">
          درخواست شما مستقیم وارد پایپ‌لاین CRM تیم کجاقم می‌شود و پس از تایید کارشناس، به پروفایل مالکیت کسب‌وکار شما متصل خواهد شد.
        </p>

        {isSuccess ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">اطلاعات شما با موفقیت دریافت شد!</h3>
            <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
              درخواست در بخش پایپ‌لاین CRM افزونه کجاقم ثبت شد و از طریق پورتال صاحبان کسب‌وکار با شماره تماس خود می‌توانید وضعیت آن را پیگیری کنید.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">نام مکان یا برند تجاری: *</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: رستوران سنتی نگین قم"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">نوع مجموعه:</label>
                <select
                  value={placeType}
                  onChange={(e) => setPlaceType(e.target.value as PlaceType)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 cursor-pointer"
                >
                  <option value="business">کسب‌وکار / کافه / فروشگاه</option>
                  <option value="service">خدمت شهری / هتل / درمانی</option>
                  <option value="landmark">جاذبه دیدنی / تاریخی / بوستان</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">دسته‌بندی موضوعی:</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 cursor-pointer"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.title}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">محله / محدوده در قم:</label>
                <select
                  value={neighborhoodId}
                  onChange={(e) => handleNeighborhoodChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 cursor-pointer"
                >
                  {neighborhoods.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">شماره تماس مستقیم (برای ورود به پورتال): *</label>
                <input
                  type="tel"
                  required
                  placeholder="0912..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 text-left"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">نام مدیر / ثبت‌کننده:</label>
                <input
                  type="text"
                  placeholder="نام و نام خانوادگی"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">آدرس دقیق:</label>
              <input
                type="text"
                placeholder="خیابان، میدان، پلاک..."
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700">تعیین نقطه دقیق روی نقشه قم:</label>
                <span className="text-[11px] text-slate-500 tabular-nums" dir="ltr">
                  {pickedCoords.lat}, {pickedCoords.lng}
                </span>
              </div>
              <InteractiveQomMap
                places={[]}
                pickerMode
                pickedCoords={pickedCoords}
                onPickCoords={(lat, lng) => setPickedCoords({ lat, lng })}
                heightClass="h-[190px]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">توضیحات کوتاه و خدمات شاخص:</label>
              <textarea
                rows={2}
                placeholder="ساعات کاری، غذاها یا خدمات ویژه، امکانات و تخفیف‌ها..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg font-medium"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ارسال به پایپ‌لاین CRM</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
