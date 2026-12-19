import type { IBookingRepository } from "../../../domain/repositories/IBookingRepository.js";
import type { ScheduledBookingEligibilityDTO } from "../../dtos/userSubscription/UserSubscriptionDtos.js";
import type { ICheckScheduledBookingEligibilityUseCase } from "../../interfaces/userSubscription/IUserSubscriptionUseCases.js";
import { UserSubscriptionMapper } from "../../mappers/UserSubscriptionMapper.js";
import type { ScheduledBookingEligibilityService } from "../../services/ScheduledBookingEligibilityService.js";

export class CheckScheduledBookingEligibilityUseCase
    implements ICheckScheduledBookingEligibilityUseCase
{
    constructor(
        private readonly bookingRepository: IBookingRepository,
        private readonly eligibilityService: ScheduledBookingEligibilityService
    ) {}

    async execute(userId: string): Promise<ScheduledBookingEligibilityDTO> {
        const now = new Date();
        await this.bookingRepository.expireStaleReservations(now);

        const result = await this.eligibilityService.evaluate(userId, { now });
        return UserSubscriptionMapper.toEligibilityDTO(result);
    }
}

