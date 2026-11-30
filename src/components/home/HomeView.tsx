import React from 'react';
import { useApp } from '../../context/AppContext';
import { HomepageSectionConfig } from '../../types';
import { HeroSection } from './HeroSection';
import { CategoryGrid } from './CategoryGrid';
import { FeaturedPlaces } from './FeaturedPlaces';
import { RecentPlacesSection } from './RecentPlacesSection';
import { SpecialOffersSection } from './SpecialOffersSection';
import { EventsHighlight } from './EventsHighlight';
import { PromotionalBanner } from './PromotionalBanner';
import { MapTeaserSection } from './MapTeaserSection';
import { RecentArticles } from './RecentArticles';

interface HomeViewProps {
  onOpenSubmitModal: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({ onOpenSubmitModal }) => {
  const { homepageSections } = useApp();

  const activeSections = [...homepageSections]
    .filter((sec) => sec.isEnabled)
    .sort((a, b) => a.order - b.order);

  const renderSection = (sec: HomepageSectionConfig) => {
    switch (sec.sectionKey) {
      case 'hero':
        return <HeroSection key={sec.id} title={sec.title} subtitle={sec.subtitle} />;
      case 'categories':
        return <CategoryGrid key={sec.id} title={sec.title} subtitle={sec.subtitle} itemLimit={sec.itemLimit} />;
      case 'featured_places':
        return <FeaturedPlaces key={sec.id} title={sec.title} subtitle={sec.subtitle} itemLimit={sec.itemLimit} />;
      case 'recent_places':
        return <RecentPlacesSection key={sec.id} title={sec.title} subtitle={sec.subtitle} itemLimit={sec.itemLimit} />;
      case 'special_offers':
        return <SpecialOffersSection key={sec.id} title={sec.title} subtitle={sec.subtitle} itemLimit={sec.itemLimit} />;
      case 'events':
        return <EventsHighlight key={sec.id} title={sec.title} subtitle={sec.subtitle} itemLimit={sec.itemLimit} />;
      case 'banner':
        return (
          <PromotionalBanner
            key={sec.id}
            title={sec.title}
            subtitle={sec.subtitle}
            onOpenSubmitModal={onOpenSubmitModal}
          />
        );
      case 'map_teaser':
        return <MapTeaserSection key={sec.id} title={sec.title} subtitle={sec.subtitle} itemLimit={sec.itemLimit} />;
      case 'articles':
        return <RecentArticles key={sec.id} title={sec.title} subtitle={sec.subtitle} itemLimit={sec.itemLimit} />;
      default:
        return null;
    }
  };

  return <div className="space-y-0">{activeSections.map((sec) => renderSection(sec))}</div>;
};
