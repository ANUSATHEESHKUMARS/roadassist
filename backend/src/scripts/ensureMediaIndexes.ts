import "dotenv/config";
import mongoose from "mongoose";
import { ensureMediaIndexes } from "../infrastructure/databases/mediaIndexes.js";

async function run() {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
        throw new Error("MONGO_URI is required to ensure media indexes");
    }

    await mongoose.connect(mongoUri);
    try {
        const result = await ensureMediaIndexes();
        console.log("Media indexes verified/ensured:", result);
        if (
            !result.uniqueActiveSlotIndexExists ||
            !result.publicQueryIndexExists ||
            !result.fileKeyIndexExists
        ) {
            throw new Error("Failed to verify required media indexes");
        }
    } finally {
        await mongoose.disconnect();
    }
}

run().catch((error) => {
    console.error("ensureMediaIndexes failed:", error);
    process.exit(1);
});

