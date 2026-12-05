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
import { RoutesAndPlannerPage } from './pages/RoutesAndPlannerPage';
import { EventsCalendarPage } from './pages/EventsCalendarPage';
import { CollectionDetailPage, ReferencePage } from './pages/ReferencePage';
import { TrackSuggestionPage } from './pages/TrackSuggestionPage';
import { StewardPortalPage } from './pages/StewardPortalPage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/places" element={<ExplorePage mode="physical" />} />
            <Route path="/places/:slug" element={<PlaceDetailPage />} />
            <Route path="/explore/:kind" element={<ExplorePage mode="physical" />} />
            <Route path="/explore/:kind/:area" element={<ExplorePage mode="physical" />} />
            <Route path="/area/:area" element={<ExplorePage mode="physical" />} />
            <Route path="/online" element={<ExplorePage mode="online" />} />
            <Route path="/place/:slug" element={<PlaceDetailPage />} />
            <Route path="/routes" element={<RoutesAndPlannerPage initialTab="routes" />} />
            <Route path="/routes/:slug" element={<RoutesAndPlannerPage initialTab="routes" />} />
            <Route path="/planner" element={<RoutesAndPlannerPage initialTab="planner" />} />
            <Route path="/planner/:shareCode" element={<RoutesAndPlannerPage initialTab="planner" />} />
            <Route path="/events" element={<EventsCalendarPage />} />
            <Route path="/events/:slug" element={<EventsCalendarPage />} />
            <Route path="/collections/:slug" element={<CollectionDetailPage />} />
            <Route path="/reference" element={<ReferencePage />} />
            <Route path="/track" element={<TrackSuggestionPage />} />
            <Route path="/steward" element={<StewardPortalPage />} />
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
