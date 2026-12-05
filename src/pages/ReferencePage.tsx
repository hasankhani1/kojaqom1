import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Building2, ExternalLink, HelpCircle, MapPin, Phone, Search, Users } from 'lucide-react';
import { useLocale } from '../i18n';
import { apiFetch } from '../lib/api';
import { useSeoMeta } from '../lib/seo';

interface PersonRow {
  id: number;
  slug: string;
  full_name_fa: string;
  full_name_ar?: string;
  full_name_en?: string;
  title_fa?: string;
  era?: string;
  birth_year?: string;
  death_year?: string;
  biography_fa?: string;
  biography_ar?: string;
  biography_en?: string;
}

interface OrganizationRow {
  id: number;
  slug: string;
  name_fa: string;
  name_ar?: string;
  name_en?: string;
  org_type: string;
  official_phone?: string;
  website?: string;
  address?: string;
  description_fa?: string;
}

interface GlossaryRow {
  id: number;
  slug: string;
  term_fa: string;
  term_ar?: string;
  term_en?: string;
  definition_fa: string;
  definition_ar?: string;
  definition_en?: string;
  category: string;
  is_faq: number;
}

const ORG_TYPE_LABELS: Record<string, string> = {
  religious: 'نهاد دینی و آستانه',
  cultural: 'نهاد فرهنگی و موزه',
  historic: 'میراث تاریخی',
  education: 'مرکز علمی و حوزه',
  municipal: 'نهاد شهری و مدیریت',
  ngo: 'تشکل مردمی',
};

export function ReferencePage() {
  const { locale } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as 'persons' | 'organizations' | 'glossary') || 'persons';

  const [persons, setPersons] = useState<PersonRow[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationRow[]>([]);
  const [glossary, setGlossary] = useState<GlossaryRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedPerson, setSelectedPerson] = useState<{
    person: PersonRow;
    places: Array<{ id: number; slug: string; title: string; relation_role: string; note_fa?: string }>;
  } | null>(null);

  const [selectedOrg, setSelectedOrg] = useState<{
    organization: OrganizationRow;
    places: Array<{ id: number; slug: string; title: string; kind_title_fa?: string }>;
  } | null>(null);

  useSeoMeta({
    title: 'دانشنامه شهر قم: شخصیت‌ها، نهادها و واژه‌نامه آداب زیارت | کجاقم',
    description:
      'مرجع تحریریه شخصیت‌های علمی و تاریخی قم، نهادها و متولیان رسمی، واژه‌نامه معماری و پرسش‌های متداول آداب زیارت.',
    canonicalPath: '/reference',
  });

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      apiFetch<{ items: PersonRow[] }>('/api/knowledge/persons'),
      apiFetch<{ items: OrganizationRow[] }>('/api/knowledge/organizations'),
      apiFetch<{ items: GlossaryRow[] }>('/api/knowledge/glossary'),
    ])
      .then(([p, o, g]) => {
        if (!alive) return;
        setPersons(p.items || []);
        setOrganizations(o.items || []);
        setGlossary(g.items || []);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const pickLoc = (fa?: string, ar?: string, en?: string) => {
    if (locale === 'ar' && ar?.trim()) return ar;
    if (locale === 'en' && en?.trim()) return en;
    return fa || '';
  };

  const qLower = query.trim().toLowerCase();
  const filteredPersons = persons.filter(
    (p) =>
      !qLower ||
      p.full_name_fa.toLowerCase().includes(qLower) ||
      (p.title_fa || '').toLowerCase().includes(qLower) ||
      (p.era || '').toLowerCase().includes(qLower)
  );
  const filteredOrgs = organizations.filter(
    (o) =>
      !qLower ||
      o.name_fa.toLowerCase().includes(qLower) ||
      (o.description_fa || '').toLowerCase().includes(qLower)
  );
  const filteredGlossary = glossary.filter(
    (g) =>
      !qLower ||
      g.term_fa.toLowerCase().includes(qLower) ||
      g.definition_fa.toLowerCase().includes(qLower)
  );

  const openPersonDetail = async (slug: string) => {
    try {
      const data = await apiFetch<{
        person: PersonRow;
        places: Array<{ id: number; slug: string; title: string; relation_role: string; note_fa?: string }>;
      }>(`/api/knowledge/persons/${encodeURIComponent(slug)}`);
      setSelectedPerson(data);
    } catch {
      // ignore
    }
  };

  const openOrgDetail = async (slug: string) => {
    try {
      const data = await apiFetch<{
        organization: OrganizationRow;
        places: Array<{ id: number; slug: string; title: string; kind_title_fa?: string }>;
      }>(`/api/knowledge/organizations/${encodeURIComponent(slug)}`);
      setSelectedOrg(data);
    } catch {
      // ignore
    }
  };

  return (
    <div className="bg-[#FBF9F5] min-h-screen py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <header className="border-b border-stone-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-teal-800">لایه دانش تحریریه کجاقم</p>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
              دانشنامه شهر قم
            </h1>
            <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
              شخصیت‌های علمی و تاریخی، نهادها و متولیان رسمی، و واژه‌نامهٔ آداب سفر، معماری و زیارت در قم.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجو در دانشنامه..."
              className="w-full bg-white border border-stone-300 rounded-lg pr-9 pl-3 py-2 text-sm focus:outline-none focus:border-teal-700"
            />
          </div>
        </header>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-4">
          <button
            type="button"
            onClick={() => {
              setSelectedPerson(null);
              setSelectedOrg(null);
              setSearchParams({ tab: 'persons' });
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition ${
              activeTab === 'persons' ? 'bg-teal-800 text-white' : 'bg-white border border-stone-200 text-slate-700 hover:border-teal-700'
            }`}
          >
            <Users className="w-4 h-4" />
            شخصیت‌ها و علما ({persons.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedPerson(null);
              setSelectedOrg(null);
              setSearchParams({ tab: 'organizations' });
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition ${
              activeTab === 'organizations' ? 'bg-teal-800 text-white' : 'bg-white border border-stone-200 text-slate-700 hover:border-teal-700'
            }`}
          >
            <Building2 className="w-4 h-4" />
            نهادها و متولیان ({organizations.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedPerson(null);
              setSelectedOrg(null);
              setSearchParams({ tab: 'glossary' });
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition ${
              activeTab === 'glossary' ? 'bg-teal-800 text-white' : 'bg-white border border-stone-200 text-slate-700 hover:border-teal-700'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            واژه‌نامه و پرسش‌های متداول ({glossary.length})
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-500">در حال بارگذاری مرجع دانش...</div>
        ) : activeTab === 'persons' ? (
          selectedPerson ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
              <button
                type="button"
                onClick={() => setSelectedPerson(null)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline"
              >
                <ArrowRight className="w-4 h-4" />
                بازگشت به فهرست شخصیت‌ها
              </button>
              <div className="space-y-2">
                {selectedPerson.person.era && (
                  <p className="text-xs font-semibold text-teal-800">{selectedPerson.person.era}</p>
                )}
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {pickLoc(
                    selectedPerson.person.full_name_fa,
                    selectedPerson.person.full_name_ar,
                    selectedPerson.person.full_name_en
                  )}
                </h2>
                {selectedPerson.person.title_fa && (
                  <p className="text-sm font-medium text-slate-600">{selectedPerson.person.title_fa}</p>
                )}
              </div>
              <p className="text-sm sm:text-base text-slate-700 leading-8">
                {pickLoc(
                  selectedPerson.person.biography_fa,
                  selectedPerson.person.biography_ar,
                  selectedPerson.person.biography_en
                )}
              </p>
              {selectedPerson.places.length > 0 && (
                <div className="pt-4 border-t border-stone-200 space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-900">مکان‌های مرتبط در قم</h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {selectedPerson.places.map((pl) => (
                      <Link
                        key={pl.id}
                        to={`/place/${pl.slug}`}
                        className="border border-stone-200 rounded-xl p-4 hover:border-teal-700 transition block"
                      >
                        <p className="font-bold text-slate-900 text-sm">{pl.title}</p>
                        {pl.note_fa && <p className="text-xs text-slate-500 mt-1">{pl.note_fa}</p>}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredPersons.map((p) => (
                <article
                  key={p.id}
                  className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-col justify-between space-y-4 hover:border-teal-700 transition"
                >
                  <div className="space-y-2">
                    {p.era && <p className="text-xs font-semibold text-teal-800">{p.era}</p>}
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {pickLoc(p.full_name_fa, p.full_name_ar, p.full_name_en)}
                    </h2>
                    {p.title_fa && <p className="text-xs font-medium text-slate-500">{p.title_fa}</p>}
                    <p className="text-sm text-slate-600 line-clamp-3 leading-7">
                      {pickLoc(p.biography_fa, p.biography_ar, p.biography_en)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPersonDetail(p.slug)}
                    className="text-xs font-bold text-teal-800 hover:underline self-start"
                  >
                    مطالعه زندگی‌نامه و مکان‌های مرتبط ←
                  </button>
                </article>
              ))}
            </div>
          )
        ) : activeTab === 'organizations' ? (
          selectedOrg ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
              <button
                type="button"
                onClick={() => setSelectedOrg(null)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline"
              >
                <ArrowRight className="w-4 h-4" />
                بازگشت به فهرست نهادها
              </button>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-teal-800">
                  {ORG_TYPE_LABELS[selectedOrg.organization.org_type] || selectedOrg.organization.org_type}
                </p>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {pickLoc(
                    selectedOrg.organization.name_fa,
                    selectedOrg.organization.name_ar,
                    selectedOrg.organization.name_en
                  )}
                </h2>
              </div>
              {selectedOrg.organization.description_fa && (
                <p className="text-sm sm:text-base text-slate-700 leading-8">
                  {selectedOrg.organization.description_fa}
                </p>
              )}
              <div className="flex flex-wrap gap-4 text-xs text-slate-600 pt-2">
                {selectedOrg.organization.official_phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-teal-700" />
                    <span dir="ltr">{selectedOrg.organization.official_phone}</span>
                  </span>
                )}
                {selectedOrg.organization.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-teal-700" />
                    {selectedOrg.organization.address}
                  </span>
                )}
                {selectedOrg.organization.website && (
                  <a
                    href={selectedOrg.organization.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-teal-800 font-semibold hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    وب‌سایت رسمی
                  </a>
                )}
              </div>
              {selectedOrg.places.length > 0 && (
                <div className="pt-4 border-t border-stone-200 space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-900">مکان‌های زیرمجموعه</h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {selectedOrg.places.map((pl) => (
                      <Link
                        key={pl.id}
                        to={`/place/${pl.slug}`}
                        className="border border-stone-200 rounded-xl p-4 hover:border-teal-700 transition block"
                      >
                        <p className="font-bold text-slate-900 text-sm">{pl.title}</p>
                        {pl.kind_title_fa && <p className="text-xs text-slate-500 mt-0.5">{pl.kind_title_fa}</p>}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredOrgs.map((o) => (
                <article
                  key={o.id}
                  className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-col justify-between space-y-4 hover:border-teal-700 transition"
                >
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-teal-800">
                      {ORG_TYPE_LABELS[o.org_type] || o.org_type}
                    </p>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {pickLoc(o.name_fa, o.name_ar, o.name_en)}
                    </h2>
                    {o.description_fa && (
                      <p className="text-sm text-slate-600 line-clamp-3 leading-7">{o.description_fa}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openOrgDetail(o.slug)}
                    className="text-xs font-bold text-teal-800 hover:underline self-start"
                  >
                    اطلاعات رسمی و مکان‌های زیرمجموعه ←
                  </button>
                </article>
              ))}
            </div>
          )
        ) : (
          <div className="grid md:grid-cols-2 gap-5">
            {filteredGlossary.map((g) => (
              <article key={g.id} className="bg-white border border-stone-200 rounded-2xl p-6 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800">
                    {g.is_faq ? <HelpCircle className="w-3.5 h-3.5" /> : <BookOpen className="w-3.5 h-3.5" />}
                    {g.is_faq ? 'پرسش متداول زیارت و سفر' : 'واژه‌نامه فرهنگی'}
                  </span>
                </div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {pickLoc(g.term_fa, g.term_ar, g.term_en)}
                </h2>
                <p className="text-sm text-slate-600 leading-7">
                  {pickLoc(g.definition_fa, g.definition_ar, g.definition_en)}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Curated Collection Detail Page (/collections/:slug)
// ============================================================================

interface CollectionDetailItem {
  sort_order: number;
  editorial_note_fa: string;
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  address: string;
  cover_image: string;
  rating: number;
  kind_title_fa?: string;
  neighborhood_name?: string;
}

export function CollectionDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<{
    collection: { title: string; subtitle: string; description: string; cover_image: string };
    items: CollectionDetailItem[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useSeoMeta({
    title: data ? `${data.collection.title} | مجموعه‌های منتخب کجاقم` : 'مجموعه منتخب | کجاقم',
    description: data?.collection.description || 'فهرست منتخب تحریریه کجاقم از مکان‌های برگزیده شهر قم.',
    canonicalPath: slug ? `/collections/${slug}` : '/places',
  });

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    setLoading(true);
    apiFetch<{
      collection: { title: string; subtitle: string; description: string; cover_image: string };
      items: CollectionDetailItem[];
    }>(`/api/collections/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (alive) setData(res);
      })
      .catch(() => {
        if (alive) setData(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  if (loading) {
    return <div className="py-16 text-center text-slate-500">در حال بارگذاری مجموعه...</div>;
  }
  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-slate-600">مجموعه مورد نظر یافت نشد.</p>
        <Link to="/" className="text-teal-800 font-bold underline">
          بازگشت به صفحه اصلی
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-[#FBF9F5] min-h-screen py-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-8">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline">
          <ArrowRight className="w-4 h-4" />
          بازگشت به صفحه اصلی
        </Link>

        <header className="bg-white border border-stone-200 rounded-2xl overflow-hidden grid md:grid-cols-12">
          <div className="md:col-span-5 h-56 md:h-auto">
            <img
              src={data.collection.cover_image}
              alt={data.collection.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-7 p-6 sm:p-8 space-y-3">
            <p className="text-xs font-semibold text-teal-800">فهرست منتخب تحریریه کجاقم</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{data.collection.title}</h1>
            {data.collection.subtitle && <p className="text-sm font-semibold text-slate-600">{data.collection.subtitle}</p>}
            <p className="text-sm text-slate-600 leading-7">{data.collection.description}</p>
          </div>
        </header>

        <ol className="space-y-4">
          {data.items.map((item) => (
            <li
              key={item.id}
              className="bg-white border border-stone-200 rounded-2xl overflow-hidden grid sm:grid-cols-12 hover:border-teal-700 transition"
            >
              <div className="sm:col-span-4 h-44 sm:h-auto">
                <img src={item.cover_image} alt={item.title} className="w-full h-full object-cover" loading="lazy" />
              </div>
              <div className="sm:col-span-8 p-5 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-bold text-teal-800">
                      #{item.sort_order} · {item.kind_title_fa || 'منتخب قم'}
                    </span>
                    {item.neighborhood_name && <span>{item.neighborhood_name}</span>}
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    <Link to={`/place/${item.slug}`} className="hover:text-teal-800">
                      {item.title}
                    </Link>
                  </h2>
                  <p className="text-sm text-slate-600 leading-7">{item.excerpt}</p>
                  {item.editorial_note_fa && (
                    <p className="text-xs text-teal-900 bg-teal-50/70 border border-teal-100 rounded-lg p-3 leading-6">
                      یادداشت تحریریه: {item.editorial_note_fa}
                    </p>
                  )}
                </div>
                <Link
                  to={`/place/${item.slug}`}
                  className="text-xs font-bold text-teal-800 hover:underline self-start"
                >
                  مشاهده صفحه کامل ←
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
