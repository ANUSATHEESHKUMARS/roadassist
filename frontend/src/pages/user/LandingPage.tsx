import { useState } from "react";

import { mockLandingData } from "@/data/landinData";
import type { LandingPageData } from "@/types/landing";
import { usePublicMedia } from "@/hooks/usePublicMedia";

import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { ServicesSection } from "@/components/landing/ServicesSection";
import { HowItWorksSection } from "@/components/landing/HowItWorksSection";
import { VehicleSupportSection } from "@/components/landing/VehicleSupportSection";
import { EmergencySection } from "@/components/landing/EmergencySection";
import { WhyRoadAssistSection } from "@/components/landing/WhyRoadAssistSection";
import { PremiumSection } from "@/components/landing/PremiumSection";
import { FinalCTASection } from "@/components/landing/FinalCtASection";
import { LandingFooter } from "@/components/landing/LandingFooter";

export default function LandingPage() {
  const [landingData] = useState<LandingPageData>(mockLandingData);

  const { getSlotMedia, handleMediaLoadError } = usePublicMedia("landing");

  const heroMedia = getSlotMedia("landing-hero-background");
  const heroPosterMedia = getSlotMedia("landing-hero-poster");
  const emergencyMedia = getSlotMedia("landing-emergency-background");
  const membershipMedia = getSlotMedia("landing-membership-feature");
  const finalCtaMedia = getSlotMedia("landing-final-cta-background");

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary selection:text-primary-foreground overflow-x-hidden">
      <LandingNavbar data={landingData.nav} />

      <main>
        <HeroSection
          data={landingData.hero}
          media={heroMedia}
          posterMedia={heroPosterMedia}
          onMediaError={() => {
            void handleMediaLoadError("landing-hero-background");
          }}
        />

        <ServicesSection
          data={landingData.services}
          getSlotMedia={getSlotMedia}
          onMediaError={(slotKey) => {
            void handleMediaLoadError(slotKey);
          }}
        />

        <HowItWorksSection
          data={landingData.howItWorks}
          getSlotMedia={getSlotMedia}
          onMediaError={(slotKey) => {
            void handleMediaLoadError(slotKey);
          }}
        />

        <VehicleSupportSection
          data={landingData.vehicles}
          getSlotMedia={getSlotMedia}
          onMediaError={(slotKey) => {
            void handleMediaLoadError(slotKey);
          }}
        />

        <EmergencySection
          data={landingData.emergency}
          media={emergencyMedia}
          onMediaError={() => {
            void handleMediaLoadError("landing-emergency-background");
          }}
        />

        <WhyRoadAssistSection data={landingData.whyRoadAssist} />

        <PremiumSection
          data={landingData.premium}
          media={membershipMedia}
          onMediaError={() => {
            void handleMediaLoadError("landing-membership-feature");
          }}
        />

        <FinalCTASection
          data={landingData.finalCta}
          media={finalCtaMedia}
          onMediaError={() => {
            void handleMediaLoadError("landing-final-cta-background");
          }}
        />
      </main>

      <LandingFooter data={landingData.footer} />
    </div>
  );
}
