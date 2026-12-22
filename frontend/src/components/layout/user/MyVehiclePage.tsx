import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getApiErrorMessage } from "@/api/apiError";
import { Breadcrumb } from "@/components/layout/user/Breadcrumb";
import { VehicleCard } from "@/components/vehicle/VehicleCard";
import { AddVehicleCard } from "@/components/vehicle/AddVehicleCard";

import { getVehicles } from "@/services/VehicleService";
import type { Vehicle } from "@/types/user/vehicle";

export default function MyVehiclesPage() {

  const navigate = useNavigate()
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const handleViewDetails = (id: string): void => {
    console.log('cliked the handle navigation')
    navigate(`/user/vehicles/${id}`)
  };

  useEffect(() => {
    let cancelled = false;

    const loadVehicles = async () => {
      try {
        const response = await getVehicles();

        console.log("Vehicles response:", response);

        if (!cancelled) {
          setError("");
          setVehicles(response.vehicles);
          console.log("FIRST VEHICLE:", response.vehicles[0]);
        }
      } catch (error: unknown) {
        if (!cancelled) {
          setError(getApiErrorMessage(error) || "Failed to fetch vehicles.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void loadVehicles();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-full bg-background text-foreground space-y-6">

      <Breadcrumb
        items={[
          {
            label: "My Vehicles",
          },
        ]}
      />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          My Vehicles
        </h1>

        <p className="text-xs text-muted-foreground mt-1">
          Review your enrolled vehicles and manage your vehicle details.
        </p>
      </div>

      {isLoading && (
        <div className="text-sm text-muted-foreground">
          Loading vehicles...
        </div>
      )}

      {!isLoading && error && (
        <div className="text-sm text-primary">
          {error}
        </div>
      )}

      {!isLoading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

          {vehicles.map((vehicle) => (
            <VehicleCard
              key={vehicle.id}
              vehicle={vehicle}
              onViewDetails={handleViewDetails}
            />
          ))}

          <AddVehicleCard to="/user/vehicles/add" />

        </div>
      )}

    </div>
  );
}


