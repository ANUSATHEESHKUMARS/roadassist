import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Calendar, Car, Fuel, Plus } from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DashboardVehiclePreview } from "@/types/user/dashboard";

const CompactVehicleTile: React.FC<{ vehicle: DashboardVehiclePreview }> = ({
  vehicle,
}) => {
  const [imageError, setImageError] = useState(false);
  const showImage = Boolean(vehicle.vehicleImageUrl && !imageError);

  return (
    <Link
      to={`/user/vehicles/${encodeURIComponent(vehicle.vehicleId)}`}
      className="group flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-muted/25 transition-colors hover:border-primary/40 hover:bg-muted/40"
    >
      <div className="relative h-28 w-full overflow-hidden bg-muted">
        {showImage ? (
          <img
            src={vehicle.vehicleImageUrl}
            alt={`${vehicle.brand} ${vehicle.model}`}
            onError={() => setImageError(true)}
            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <Car className="h-9 w-9 stroke-[1.4]" />
          </div>
        )}
        <span className="absolute right-2.5 top-2.5 rounded-full border border-border bg-card/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-foreground">
          {vehicle.vehicleType}
        </span>
      </div>

      <div className="space-y-2 p-3.5">
        <p className="truncate text-sm font-semibold text-foreground">
          {vehicle.brand} {vehicle.model}
        </p>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 capitalize">
            <Fuel className="h-3.5 w-3.5 shrink-0" />
            {vehicle.fuelType}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            {vehicle.year}
          </span>
        </div>

        <div className="flex items-center justify-end gap-1 pt-1 text-[11px] font-semibold text-primary">
          <span>Vehicle Details</span>
          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
};

interface CompactVehiclesSectionProps {
  vehicles: DashboardVehiclePreview[];
  totalVehicles: number;
}

export const CompactVehiclesSection: React.FC<CompactVehiclesSectionProps> = ({
  vehicles,
  totalVehicles,
}) => {
  return (
    <Card aria-label="Registered vehicle overview" className="border-border bg-card">
      <CardHeader className="border-b border-border/60">
        <div>
          <CardTitle>Registered Vehicles</CardTitle>
          <CardDescription>
            {totalVehicles === 0
              ? "No vehicles registered yet"
              : `Showing ${vehicles.length} of ${totalVehicles} registered vehicle${
                  totalVehicles === 1 ? "" : "s"
                }`}
          </CardDescription>
        </div>
        <CardAction>
          <Link
            to="/user/vehicles"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <span>View All Vehicles</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardAction>
      </CardHeader>

      <CardContent className="pt-4">
        {vehicles.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 text-center">
            <Car className="h-8 w-8 text-muted-foreground" />
            <p className="mt-2.5 text-sm font-semibold text-foreground">
              No vehicles registered yet
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Register your vehicle to request emergency roadside help, book
              scheduled maintenance, and chat with the AI assistant.
            </p>
            <Link
              to="/user/vehicles/add"
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Vehicle</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {vehicles.slice(0, 4).map((vehicle) => (
              <CompactVehicleTile key={vehicle.vehicleId} vehicle={vehicle} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

