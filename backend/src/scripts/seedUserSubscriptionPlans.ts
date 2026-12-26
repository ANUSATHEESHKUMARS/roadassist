import "dotenv/config";
import mongoose from "mongoose";
import { UserSubscriptionPlanModel } from "../infrastructure/databases/models/UserSubscriptionPlanModel.ts";
import { ensureDefaultUserSubscriptionPlans } from "../infrastructure/databases/seedDefaultUserSubscriptionPlans.ts";
import { MongoUserSubscriptionPlanRepository } from "../infrastructure/repositories/MongoUserSubscriptionPlanRepository.ts";

async function run(): Promise<void> {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
        throw new Error(
            "MONGO_URI is required to initialize default User subscription plans"
        );
    }

    await mongoose.connect(mongoUri);
    try {
        await UserSubscriptionPlanModel.createIndexes();
        const planRepository = new MongoUserSubscriptionPlanRepository();
        const result = await ensureDefaultUserSubscriptionPlans(planRepository);
        console.log("Default User subscription plans ensured:", result);
    } finally {
        await mongoose.disconnect();
    }
}

run().catch((error) => {
    console.error("seedUserSubscriptionPlans failed:", error);
    process.exit(1);
});

