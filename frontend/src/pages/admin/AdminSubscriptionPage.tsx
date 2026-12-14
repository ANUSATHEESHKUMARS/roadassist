import React from "react";
import { CreditCard } from "lucide-react";
import { AdminSubscriptionSection } from "@/components/user/adminSubscription/AdminSubscriptionSection";

export const AdminSubscriptionPage: React.FC = () => {
    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl flex items-center gap-2.5">
                    <CreditCard
                        className="h-6 w-6 text-primary shrink-0"
                        aria-hidden="true"
                    />
                    <span>Admin Subscription</span>
                </h1>
                <p className="text-sm text-muted-foreground">
                    View your current Global Admin subscription status, renew early before expiry, and track subscription payment history.
                </p>
            </div>

            <AdminSubscriptionSection />
        </div>
    );
};

export default AdminSubscriptionPage;

