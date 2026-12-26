import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ShieldAlert, Truck, Wrench, Zap } from "lucide-react";
import type { ServiceItem } from "@/types/landing";

interface ServiceCardProps {
  service: ServiceItem;
}

const iconRegistry = {
  ShieldAlert,
  Zap,
  Truck,
  Wrench,
};

export const ServiceCard: React.FC<ServiceCardProps> = ({ service }) => {
  const Icon =
    iconRegistry[service.iconName as keyof typeof iconRegistry] || Wrench;

  return (
    <div
      className={`group relative rounded-2xl overflow-hidden border bg-card shadow-sm hover:border-border/80 transition-all duration-300 flex flex-col justify-between p-6 min-h-[260px] ${
        service.isFeatured ? "border-primary/40" : "border-border"
      }`}
    >
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="w-full h-full bg-gradient-to-br from-secondary/70 via-card to-background" />
        <div className="absolute inset-0 bg-gradient-to-t from-card via-card/70 to-transparent" />
      </div>

      {/* Top Icon & Interactive Arrow */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div
          className={`h-12 w-12 rounded-xl border flex items-center justify-center text-primary shrink-0 ${
            service.isFeatured
              ? "bg-primary/15 border-primary/30"
              : "bg-secondary border-border"
          }`}
        >
          <Icon className="h-6 w-6" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 px-2.5 py-1 rounded-md">
            {service.isFeatured ? "Emergency" : "Service"}
          </span>
          <div className="h-8 w-8 rounded-full bg-secondary/80 border border-border flex items-center justify-center text-foreground group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-all duration-200 shrink-0">
            <ArrowUpRight className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Bottom Content Area */}
      <div className="relative z-10 mt-6">
        <h3 className="text-lg font-bold tracking-tight text-foreground font-heading">
          {service.title}
        </h3>
        <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
          {service.description}
        </p>

        <Link
          to={service.link}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary mt-4 hover:underline"
        >
          <span>Get started</span>
        </Link>
      </div>
    </div>
  );
};
