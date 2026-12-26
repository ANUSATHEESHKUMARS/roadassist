import React from "react";
import { Link } from "react-router-dom";
import { UserRound } from "lucide-react";

import { MechanicBankDetailsSection } from "@/components/mechanic/MechanicBankDetailsSection";
import { Button } from "@/components/ui/button";

export const MechanicBankDetailsPage: React.FC = () => {
    return (
        <div className="mx-auto max-w-5xl space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Bank Details
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Manage your settlement bank account, verification status,
                        and Admin review feedback.
                    </p>
                </div>

                <Link to="/mechanic/profile">
                    <Button type="button" variant="outline" size="sm">
                        <UserRound className="mr-1.5 h-3.5 w-3.5" />
                        Account Identity
                    </Button>
                </Link>
            </div>

            <MechanicBankDetailsSection />
        </div>
    );
};

export default MechanicBankDetailsPage;

