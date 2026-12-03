import "dotenv/config";
import mongoose from "mongoose";
import { ensureEmergencyGeospatialIndexes } from "../infrastructure/databases/connections.js";

async function run() {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
        throw new Error("MONGO_URI is required to ensure emergency geospatial indexes");
    }

    await mongoose.connect(mongoUri);
    try {
        const result = await ensureEmergencyGeospatialIndexes();
        console.log("Emergency geospatial indexes ensured:", result);
        if (
            !result.emergencyRequestsGeoIndexExists ||
            !result.mechanicAvailabilityGeoIndexExists
        ) {
            throw new Error(
                "Failed to verify required 2dsphere indexes after creation"
            );
        }
    } finally {
        await mongoose.disconnect();
    }
}

run().catch((error) => {
    console.error("ensureEmergencyGeoIndexes failed:", error);
    process.exit(1);
});

