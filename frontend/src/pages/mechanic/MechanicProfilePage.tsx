import React from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Mail, MapPin, ShieldCheck, UserRound } from "lucide-react";

import { MechanicBankDetailsSection } from "@/components/mechanic/MechanicBankDetailsSection";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuthStore } from "@/store/authStore";

export const MechanicProfilePage: React.FC = () => {
    const user = useAuthStore((state) => state.user);

    return (
        <div className="mx-auto max-w-5xl space-y-6">
            {/* Page Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Mechanic Profile
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Manage your mechanic account identity and settlement bank
                        details for Admin verification.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Link to="/mechanic/service-location">
                        <Button type="button" variant="outline" size="sm">
                            <MapPin className="mr-1.5 h-3.5 w-3.5" />
                            Service Location
                        </Button>
                    </Link>
                    <Link to="/mechanic/schedule">
                        <Button type="button" variant="outline" size="sm">
                            <CalendarClock className="mr-1.5 h-3.5 w-3.5" />
                            Working Schedule
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Identity Overview Card */}
            <Card className="border-border bg-card">
                <CardContent className="grid gap-4 pt-6 sm:grid-cols-3">
                    <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/40 p-3.5">
                        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                            <p className="text-[11px] text-muted-foreground">
                                Mechanic Name
                            </p>
                            <p className="truncate text-sm font-medium text-foreground">
                                {user?.fullName ?? "Mechanic"}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/40 p-3.5">
                        <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                            <p className="text-[11px] text-muted-foreground">
                                Registered Email
                            </p>
                            <p className="truncate text-sm font-medium text-foreground">
                                {user?.email ?? "—"}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/40 p-3.5">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                            <p className="text-[11px] text-muted-foreground">
                                Active Role
                            </p>
                            <p className="text-sm font-medium capitalize text-foreground">
                                {user?.activeRole ?? "mechanic"}
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Bank Details & Verification Section */}
            <MechanicBankDetailsSection />
        </div>
    );
};

export default MechanicProfilePage;

