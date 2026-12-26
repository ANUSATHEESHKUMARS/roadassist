export type MechanicRevenueGranularity = "day" | "month";

export interface MechanicSlotDistributionSummary {
    morning: number;
    afternoon: number;
    fullDay: number;
}

export interface MechanicRevenueBucketRecord {
    bucketKey: string;
    scheduledEarningsPaise: number;
    emergencyEarningsPaise: number;
}

export interface MechanicReleasedRevenueSummary {
    totalReleasedEarningsPaise: number;
    currentMonthEarningsPaise: number;
    buckets: MechanicRevenueBucketRecord[];
}

export interface MechanicRevenueQueryCriteria {
    walletId: string;
    startDate: Date;
    endExclusiveDate: Date;
    granularity: MechanicRevenueGranularity;
    currentMonthStartDate: Date;
    currentMonthEndExclusiveDate: Date;
}

export interface IMechanicDashboardRepository {
    getUpcomingSlotDistribution(
        mechanicId: string,
        now?: Date
    ): Promise<MechanicSlotDistributionSummary>;

    getCompletedEmergencyCount(mechanicId: string): Promise<number>;

    getBookingMechanicSharesPaise(
        bookingIds: string[]
    ): Promise<ReadonlyMap<string, number>>;

    getReleasedRevenueSummary(
        criteria: MechanicRevenueQueryCriteria
    ): Promise<MechanicReleasedRevenueSummary>;
}

