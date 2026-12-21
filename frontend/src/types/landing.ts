import type { MediaSlotKey } from "@/constants/mediaPlacements";

export type MediaType = "video" | "image";

export interface ButtonAction {
  label: string;
  href: string;
  isPrimary?: boolean;
}

export interface NavItem {
  label: string;
  href: string;
}

export interface HeroData {
  headlineBadge?: string;
  title: string;
  titleAccent?: string;
  description: string;
  primaryButton: ButtonAction;
  secondaryButton: ButtonAction;
}

export interface ServiceItem {
  id: string;
  slotKey: MediaSlotKey;
  title: string;
  description: string;
  iconName: string;
  link: string;
  isFeatured?: boolean;
}

export interface HowItWorksStep {
  step: string;
  slotKey: MediaSlotKey;
  title: string;
  description: string;
  iconName: string;
}

export interface VehicleCategoryItem {
  id: string;
  slotKey: MediaSlotKey;
  name: string;
  tagline: string;
  description: string;
  specs: string[];
}

export interface EmergencySectionData {
  badge: string;
  heading: string;
  description: string;
  bullets: string[];
  button: ButtonAction;
}

export interface FeatureStat {
  metric: string;
  label: string;
}

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  iconName: string;
}

export interface WhyRoadAssistData {
  badge: string;
  heading: string;
  description: string;
  stats: FeatureStat[];
  features: FeatureItem[];
}

export interface PremiumTierData {
  badge: string;
  heading: string;
  tagline: string;
  priceDescriptor: string;
  benefits: string[];
  ctaButton: ButtonAction;
}

export interface FinalCTAData {
  heading: string;
  description: string;
  primaryButton: ButtonAction;
  secondaryButton?: ButtonAction;
}

export interface FooterLinkGroup {
  title: string;
  links: { label: string; href: string }[];
}

export interface LandingPageData {
  nav: {
    brandName: string;
    links: NavItem[];
    loginButton: ButtonAction;
    ctaButton: ButtonAction;
  };
  hero: HeroData;
  services: {
    heading: string;
    subheading: string;
    items: ServiceItem[];
  };
  howItWorks: {
    heading: string;
    subheading: string;
    steps: HowItWorksStep[];
  };
  vehicles: {
    heading: string;
    subheading: string;
    categories: VehicleCategoryItem[];
  };
  emergency: EmergencySectionData;
  whyRoadAssist: WhyRoadAssistData;
  premium: PremiumTierData;
  finalCta: FinalCTAData;
  footer: {
    brandDescription: string;
    linkGroups: FooterLinkGroup[];
    legalText: string;
  };
}
