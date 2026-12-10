import mongoose from "mongoose";
import { EmergencyRequestModel } from "./models/EmergencyRequestModel.js";
import { MechanicAvailabilityModel } from "./models/MechanicAvailabilityModel.js";

export interface EmergencyGeoIndexVerificationResult {
    emergencyRequestsGeoIndexExists: boolean;
    mechanicAvailabilityGeoIndexExists: boolean;
}

let inFlightGeoIndexEnsure: Promise<EmergencyGeoIndexVerificationResult> | null =
    null;

function hasGeo2dsphereIndex(
    indexes: ReadonlyArray<{ key?: Record<string, unknown> }>
): boolean {
    return indexes.some((index) => index.key?.geoLocation === "2dsphere");
}

export function isMissingGeoIndexError(error: unknown): boolean {
    if (!error || typeof error !== "object") {
        return false;
    }

    const record = error as {
        code?: unknown;
        codeName?: unknown;
        message?: unknown;
        cause?: unknown;
    };

    if (
        record.code === 291 ||
        record.codeName === "NoQueryExecutionPlans" ||
        (typeof record.message === "string" &&
            record.message.includes("unable to find index for $geoNear query"))
    ) {
        return true;
    }

    return record.cause ? isMissingGeoIndexError(record.cause) : false;
}

/**
 * Coalesces concurrent 2dsphere index recovery calls into a single shared
 * in-flight MongoDB index-creation pass so concurrent queries never spam
 * repeated createIndex commands.
 */
export function ensureEmergencyGeospatialIndexesOnce(): Promise<EmergencyGeoIndexVerificationResult> {
    if (!inFlightGeoIndexEnsure) {
        inFlightGeoIndexEnsure = ensureEmergencyGeospatialIndexes().finally(
            () => {
                inFlightGeoIndexEnsure = null;
            }
        );
    }

    return inFlightGeoIndexEnsure;
}

/**
 * Idempotently creates declared schema indexes and guarantees the required
 * `geoLocation: "2dsphere"` indexes exist without dropping unrelated indexes.
 */
export async function ensureEmergencyGeospatialIndexes(): Promise<EmergencyGeoIndexVerificationResult> {
    await Promise.all([
        EmergencyRequestModel.createIndexes(),
        MechanicAvailabilityModel.createIndexes(),
    ]);

    const [emergencyIndexes, availabilityIndexes] = await Promise.all([
        EmergencyRequestModel.collection.indexes(),
        MechanicAvailabilityModel.collection.indexes(),
    ]);

    if (!hasGeo2dsphereIndex(emergencyIndexes)) {
        await EmergencyRequestModel.collection.createIndex(
            { geoLocation: "2dsphere" },
            { name: "geoLocation_2dsphere" }
        );
    }

    if (!hasGeo2dsphereIndex(availabilityIndexes)) {
        await MechanicAvailabilityModel.collection.createIndex(
            { geoLocation: "2dsphere" },
            { name: "geoLocation_2dsphere" }
        );
    }

    const [verifiedEmergencyIndexes, verifiedAvailabilityIndexes] =
        await Promise.all([
            EmergencyRequestModel.collection.indexes(),
            MechanicAvailabilityModel.collection.indexes(),
        ]);

    return {
        emergencyRequestsGeoIndexExists: hasGeo2dsphereIndex(
            verifiedEmergencyIndexes
        ),
        mechanicAvailabilityGeoIndexExists: hasGeo2dsphereIndex(
            verifiedAvailabilityIndexes
        ),
    };
}

export const connectDB = async (): Promise<void> => {
    try {
        await mongoose.connect(process.env.MONGO_URI!);

        console.log("MongoDB Atlas connected successfully");
        console.log("Database:", mongoose.connection.name);
        console.log("Host:", mongoose.connection.host);

        const indexStatus = await ensureEmergencyGeospatialIndexes();
        console.log("Emergency geospatial indexes verified:", indexStatus);
    } catch (error) {
        console.error("MongoDB connection failed:", error);
        process.exit(1);
    }
};
