import { AlertTriangle, Car, CheckCircle2, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { Breadcrumb } from "@/components/layout/user/Breadcrumb";
import { AssistantChat } from "@/components/user/ai/AssistantChat";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useVehicleAssistant } from "@/hooks/useVehicleAssistant";
import { cn } from "@/lib/utils";

export function VehicleAssistantPage() {
  const {
    vehicles,
    loadingVehicles,
    vehiclesError,
    reloadVehicles,
    selectedVehicleId,
    selectedVehicle,
    selectVehicle,
    messages,
    conversationId,
    isConversationExpired,
    inputMessage,
    setInputMessage,
    isSending,
    requestError,
    failedPrompt,
    sendMessage,
    retryLastPrompt,
    startNewConversation,
  } = useVehicleAssistant();

  return (
    <div className="min-h-full bg-background text-foreground space-y-6">
      <Breadcrumb
        items={[
          { label: "Vehicles", href: "/user/vehicles" },
          { label: "AI Vehicle Assistant" },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            RoadAssist AI · Smart Troubleshooting
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            AI Vehicle Assistant
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Get safety guidance, possible causes, follow-up questions, and matching RoadAssist service suggestions for your selected vehicle.
          </p>
        </div>

        <Link
          to={`/user/emergency${
            selectedVehicleId
              ? `?vehicleId=${encodeURIComponent(selectedVehicleId)}`
              : ""
          }`}
        >
          <Button type="button" variant="outline" size="sm">
            <AlertTriangle className="h-3.5 w-3.5 mr-1.5 text-primary" />
            Emergency Assistance
          </Button>
        </Link>
      </div>

      <div className="rounded-xl border border-border bg-card/70 px-4 py-3 flex items-start gap-3 text-xs text-muted-foreground">
        <ShieldAlert className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <p>
          <strong className="text-foreground">Safety & Accuracy Notice:</strong> RoadAssist AI offers informational guidance only—not a confirmed mechanical diagnosis or quote. It never automatically books mechanics or charges your wallet. Only vehicle type, brand, model, year, and fuel type are shared with the AI assistant.
        </p>
      </div>

      {/* Vehicle Selection */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            1. Select Registered Vehicle
          </h2>
          <Link
            to="/user/vehicles/add"
            className="inline-flex items-center text-xs font-medium text-primary hover:underline"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add Vehicle
          </Link>
        </div>

        {loadingVehicles ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="h-20 rounded-xl border border-border bg-card animate-pulse"
              />
            ))}
          </div>
        ) : vehiclesError ? (
          <Card className="border-destructive/40 bg-card">
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-destructive">{vehiclesError}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void reloadVehicles()}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Reload Vehicles
              </Button>
            </CardContent>
          </Card>
        ) : vehicles.length === 0 ? (
          <Card className="border-border bg-card">
            <CardContent className="p-6 text-center space-y-3">
              <Car className="h-8 w-8 mx-auto text-muted-foreground" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  No registered vehicles found
                </p>
                <p className="text-xs text-muted-foreground">
                  Please add a vehicle first so the assistant can tailor troubleshooting and compatible RoadAssist services.
                </p>
              </div>
              <Link to="/user/vehicles/add">
                <Button type="button" size="sm">
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Register a Vehicle
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {vehicles.map((vehicle) => {
              const id = vehicle.id ?? "";
              const isSelected = Boolean(id && selectedVehicleId === id);
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!id}
                  onClick={() => selectVehicle(id)}
                  className={cn(
                    "rounded-xl border p-3.5 text-left transition flex items-start justify-between gap-2",
                    isSelected
                      ? "border-primary bg-primary/10"
                      : "border-border bg-card hover:border-primary/40"
                  )}
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {vehicle.brand} {vehicle.model}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {vehicle.vehicleType.toUpperCase()} · {vehicle.year} ·{" "}
                      {vehicle.fuelType}
                    </p>
                  </div>

                  {isSelected && (
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Assistant Chat */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          2. Describe Vehicle Issue
        </h2>

        <AssistantChat
          selectedVehicle={selectedVehicle}
          messages={messages}
          conversationId={conversationId}
          isConversationExpired={isConversationExpired}
          inputMessage={inputMessage}
          onInputChange={setInputMessage}
          onSend={(overrideText) => void sendMessage(overrideText)}
          onRetry={retryLastPrompt}
          onResetConversation={startNewConversation}
          isSending={isSending}
          requestError={requestError}
          failedPrompt={failedPrompt}
        />
      </section>
    </div>
  );
}

export default VehicleAssistantPage;

