import React, { useState } from "react";
import { Bike, Car, CheckCircle2, Truck, Zap } from "lucide-react";
import type { LandingPageData } from "@/types/landing";
import { VehicleCard } from "./VehicleCard";

interface VehicleSupportSectionProps {
  data: LandingPageData["vehicles"];
}

const iconRegistry = {
  Car,
  Bike,
  Zap,
  Truck,
};

export const VehicleSupportSection: React.FC<VehicleSupportSectionProps> = ({
  data,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const currentCategory = data.categories[selectedIndex] || data.categories[0];
  const CategoryIcon =
    iconRegistry[currentCategory.iconName as keyof typeof iconRegistry] || Car;

  return (
    <section id="vehicles" className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mb-12">
        <span className="text-[11px] font-mono uppercase tracking-widest text-primary font-semibold">
          Multi-Vehicle Support
        </span>
        <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground font-heading mt-2">
          {data.heading}
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground mt-3 leading-relaxed">
          {data.subheading}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Interactive Category Pickers */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {data.categories.map((cat, idx) => (
            <VehicleCard
              key={cat.id}
              item={cat}
              isActive={selectedIndex === idx}
              onSelect={() => setSelectedIndex(idx)}
            />
          ))}
        </div>

        {/* Right: Active Category Visual Panel */}
        <div className="lg:col-span-7 min-h-[340px] sm:min-h-[420px] lg:min-h-[460px] rounded-2xl overflow-hidden border border-border bg-card relative shadow-2xl flex flex-col justify-between gap-6 p-5 sm:p-6">
          <div className="absolute inset-0 z-0 pointer-events-none">
            <div className="w-full h-full bg-[radial-gradient(circle_at_70%_30%,rgba(255,59,48,0.14),transparent_60%),linear-gradient(135deg,#141214_0%,#0d0e12_100%)]" />
            <div className="absolute inset-0 opacity-15 bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:24px_24px]" />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />
          </div>

          <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center pt-4">
            <div className="h-20 w-20 rounded-2xl bg-secondary/90 border border-border flex items-center justify-center text-primary shadow-xl">
              <CategoryIcon className="h-10 w-10" />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {currentCategory.specs.map((spec) => (
                <span
                  key={spec}
                  className="inline-flex items-center gap-1.5 rounded-full bg-background/80 border border-border px-3 py-1 text-[11px] font-medium text-muted-foreground"
                >
                  <CheckCircle2 className="h-3 w-3 text-primary shrink-0" />
                  {spec}
                </span>
              ))}
            </div>
          </div>

          <div className="relative z-10 p-5 sm:p-6 rounded-xl bg-background/85 backdrop-blur-md border border-border/80 shadow-lg">
            <span className="text-[10px] font-mono uppercase tracking-wider text-primary">
              Active Category Specification
            </span>
            <h4 className="text-lg font-bold text-foreground font-heading mt-1">
              {currentCategory.name}
            </h4>
            <p className="text-xs text-muted-foreground mt-1">
              {currentCategory.description}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
