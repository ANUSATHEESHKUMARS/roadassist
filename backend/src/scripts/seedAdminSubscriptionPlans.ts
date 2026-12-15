import "dotenv/config";
import mongoose from "mongoose";
import { AdminSubscriptionPlanModel } from "../infrastructure/databases/models/AdminSubscriptionPlanModel.js";
import { ensureDefaultAdminSubscriptionPlans } from "../infrastructure/databases/seedDefaultAdminSubscriptionPlans.js";
import { MongoAdminSubscriptionPlanRepository } from "../infrastructure/repositories/MongoAdminSubscriptionPlanRepository.js";

async function run(): Promise<void> {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
        throw new Error(
            "MONGO_URI is required to initialize default Admin subscription plans"
        );
    }

    await mongoose.connect(mongoUri);
    try {
        await AdminSubscriptionPlanModel.createIndexes();
        const planRepository = new MongoAdminSubscriptionPlanRepository();
        const result = await ensureDefaultAdminSubscriptionPlans(planRepository);
        console.log("Default Admin subscription plans ensured:", result);
    } finally {
        await mongoose.disconnect();
    }
}

run().catch((error) => {
    console.error("seedAdminSubscriptionPlans failed:", error);
    process.exit(1);
});
