import "dotenv/config";
import mongoose from "mongoose";
import { ensureReviewIndexes } from "../infrastructure/databases/reviewIndexes.ts";

async function run() {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
        throw new Error("MONGO_URI is required to ensure review indexes");
    }

    await mongoose.connect(mongoUri);
    try {
        const result = await ensureReviewIndexes();
        console.log("Mechanic review indexes ensured:", result);
        if (
            !result.uniqueServiceReviewIndexExists ||
            !result.uniqueMechanicSummaryIndexExists ||
            !result.uniqueReportPerReporterIndexExists
        ) {
            throw new Error(
                "Failed to verify required unique review indexes after creation"
            );
        }
    } finally {
        await mongoose.disconnect();
    }
}

run().catch((error) => {
    console.error("ensureReviewIndexes failed:", error);
    process.exit(1);
});

