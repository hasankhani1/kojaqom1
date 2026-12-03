import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { PlaceDetailPage } from './pages/PlaceDetailPage';
import { MapExplorerPage } from './pages/MapExplorerPage';
import { OffersPage } from './pages/OffersPage';
import {
  AboutPage,
  AdvertisingPage,
  ContactPage,
  MagazineEventsPage,
  SubmitPlacePage,
} from './pages/ContentPages';
import { AccountPage } from './pages/AccountPage';
import { UserTicketsPage } from './pages/UserTicketsPage';
import { BusinessPortalPage } from './pages/BusinessPortalPage';
import { AdminCrmPage } from './pages/AdminCrmPage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/places" element={<ExplorePage mode="physical" />} />
            <Route path="/online" element={<ExplorePage mode="online" />} />
            <Route path="/place/:slug" element={<PlaceDetailPage />} />
            <Route path="/map" element={<MapExplorerPage />} />
            <Route path="/offers" element={<OffersPage />} />
            <Route path="/magazine" element={<MagazineEventsPage />} />
            <Route path="/advertising" element={<AdvertisingPage />} />
            <Route path="/submit" element={<SubmitPlacePage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/tickets" element={<UserTicketsPage />} />
            <Route path="/portal" element={<BusinessPortalPage />} />
            <Route path="/admin" element={<AdminCrmPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
