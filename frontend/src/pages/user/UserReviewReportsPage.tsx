import { Flag } from "lucide-react";
import { Breadcrumb } from "@/components/layout/user/Breadcrumb";
import { MyReviewReportsSection } from "@/components/review/MyReviewReportsSection";

export default function UserReviewReportsPage() {
    return (
        <div className="min-h-full bg-background text-foreground space-y-6">
            <Breadcrumb
                items={[
                    { label: "Bookings", href: "/user/bookings" },
                    { label: "My Review Reports" },
                ]}
            />

            <div className="space-y-1">
                <div className="flex items-center gap-2">
                    <Flag className="h-5 w-5 text-primary" />
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        My Review Reports
                    </h1>
                </div>
                <p className="text-xs text-muted-foreground">
                    Track the moderation review status of reports you have submitted.
                    Note that an Action Taken outcome reflects an administrative review
                    and does not guarantee permanent removal.
                </p>
            </div>

            <MyReviewReportsSection />
        </div>
    );
}

