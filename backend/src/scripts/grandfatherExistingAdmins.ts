import "dotenv/config";
import mongoose from "mongoose";
import { AdminSubscriptionModel } from "../infrastructure/databases/models/AdminSubscriptionModel.ts";
import { UserModel } from "../infrastructure/databases/models/UserModel.ts";

/**
 * Controlled one-time backfill script to mark pre-existing Admin accounts
 * (that have `roles: "admin"` and no paid `AdminSubscription` record) as
 * explicitly grandfathered (`isGrandfatheredAdmin: true`).
 *
 * Usage (explicit developer action only):
 *   npx tsx src/scripts/grandfatherExistingAdmins.ts
 */
export async function grandfatherExistingAdmins(
    now: Date = new Date()
): Promise<{ modifiedCount: number }> {
    const subscribedUserIds = await AdminSubscriptionModel.distinct("userId");

    const result = await UserModel.updateMany(
        {
            roles: "admin",
            isGrandfatheredAdmin: { $ne: true },
            _id: { $nin: subscribedUserIds },
        },
        {
            $set: {
                isGrandfatheredAdmin: true,
                adminGrandfatheredAt: now,
            },
        }
    );

    return { modifiedCount: result.modifiedCount };
}

async function run(): Promise<void> {
    const mongoUri = process.env.MONGO_URI?.trim();
    if (!mongoUri) {
        throw new Error("MONGO_URI is required to run grandfatherExistingAdmins");
    }

    await mongoose.connect(mongoUri);
    try {
        const result = await grandfatherExistingAdmins();
        console.log(
            `[grandfatherExistingAdmins] Marked ${result.modifiedCount} existing admin account(s) as grandfathered.`
        );
    } finally {
        await mongoose.disconnect();
    }
}

const isDirectExecution =
    typeof process.argv[1] === "string" &&
    process.argv[1].endsWith("grandfatherExistingAdmins.ts");

if (isDirectExecution) {
    run().catch((error: unknown) => {
        console.error("[grandfatherExistingAdmins] Failed:", error);
        process.exit(1);
    });
}

