import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { DemoSwitcher } from './components/common/DemoSwitcher';
import { SubmitPlaceModal } from './components/common/SubmitPlaceModal';
import { HomeView } from './components/home/HomeView';
import { ExploreView } from './components/places/ExploreView';
import { CategoryDetailPage } from './components/places/CategoryDetailPage';
import { NeighborhoodDetailPage } from './components/places/NeighborhoodDetailPage';
import { BookmarksPage } from './components/places/BookmarksPage';
import { PlaceDetailPage } from './components/places/PlaceDetailPage';
import { MapView } from './components/places/MapView';
import { EventsView } from './components/events/EventsView';
import { EventDetailPage } from './components/events/EventDetailPage';
import { ArticlesView } from './components/articles/ArticlesView';
import { ArticleDetailPage } from './components/articles/ArticleDetailPage';
import { GlobalSearchPage } from './components/pages/GlobalSearchPage';
import { AboutPage, ContactPage, TermsPage, GuidePage, NotFoundPage } from './components/pages/StaticPages';
import { OffersPage, AdvertisingPage, UserAccountPage, BrandProfilePage } from './components/pages/PublicExtraPages';
import { BusinessPortalPage } from './components/pages/BusinessPortalPage';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { WordPressPackageView } from './components/admin/WordPressPackageView';

const AppContent: React.FC = () => {
  const { currentView } = useApp();
  const [submitModalOpen, setSubmitModalOpen] = useState(false);

  if (currentView === 'admin') {
    return (
      <>
        <AdminDashboard />
        <DemoSwitcher />
      </>
    );
  }

  if (currentView === 'wp-package') {
    return (
      <>
        <WordPressPackageView />
        <DemoSwitcher />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 selection:bg-teal-600 selection:text-white">
      <Header onOpenSubmitModal={() => setSubmitModalOpen(true)} />

      <main className="flex-1">
        {currentView === 'home' && <HomeView onOpenSubmitModal={() => setSubmitModalOpen(true)} />}
        {currentView === 'explore' && <ExploreView />}
        {currentView === 'category-detail' && <CategoryDetailPage />}
        {currentView === 'neighborhood-detail' && <NeighborhoodDetailPage />}
        {currentView === 'events' && <EventsView />}
        {currentView === 'event-detail' && <EventDetailPage />}
        {currentView === 'bookmarks' && <BookmarksPage />}
        {currentView === 'place-detail' && <PlaceDetailPage />}
        {currentView === 'map' && <MapView />}
        {currentView === 'articles' && <ArticlesView />}
        {currentView === 'article-detail' && <ArticleDetailPage />}
        {currentView === 'search' && <GlobalSearchPage />}
        {currentView === 'offers' && <OffersPage />}
        {currentView === 'advertising' && <AdvertisingPage onOpenSubmitModal={() => setSubmitModalOpen(true)} />}
        {currentView === 'guide' && <GuidePage />}
        {currentView === 'account' && <UserAccountPage />}
        {currentView === 'brand-profile' && <BrandProfilePage />}
        {currentView === 'about' && <AboutPage />}
        {currentView === 'contact' && <ContactPage />}
        {currentView === 'terms' && <TermsPage />}
        {currentView === 'business-portal' && <BusinessPortalPage />}
        {currentView === '404' && <NotFoundPage />}
      </main>

      <Footer />

      <SubmitPlaceModal isOpen={submitModalOpen} onClose={() => setSubmitModalOpen(false)} />
      <DemoSwitcher />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
