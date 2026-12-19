import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IUserSubscriptionPaymentRepository } from "../../../domain/repositories/IUserSubscriptionPaymentRepository.js";
import type { IUserSubscriptionRepository } from "../../../domain/repositories/IUserSubscriptionRepository.js";
import type {
    UserSubscriptionPaymentStatus,
    UserSubscriptionPurchaseType,
} from "../../../domain/userSubscription/UserSubscriptionPayment.js";
import type {
    SuperAdminUserSubscribersResponseDTO,
    SuperAdminUserSubscriptionPaymentsResponseDTO,
} from "../../dtos/userSubscription/UserSubscriptionDtos.js";
import type {
    IGetSuperAdminUserSubscribersUseCase,
    IGetSuperAdminUserSubscriptionPaymentsUseCase,
} from "../../interfaces/userSubscription/IUserSubscriptionUseCases.js";
import { UserSubscriptionMapper } from "../../mappers/UserSubscriptionMapper.js";

export class GetSuperAdminUserSubscribersUseCase
    implements IGetSuperAdminUserSubscribersUseCase
{
    constructor(
        private readonly subscriptionRepository: IUserSubscriptionRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(query: {
        page?: number | undefined;
        limit?: number | undefined;
        status?: "all" | "active" | "expired" | undefined;
        search?: string | undefined;
    }): Promise<SuperAdminUserSubscribersResponseDTO> {
        const page = Math.max(1, Math.floor(query.page ?? 1));
        const limit = Math.min(50, Math.max(1, Math.floor(query.limit ?? 10)));
        const searchTerm = query.search?.trim();

        let searchUserIds: string[] | undefined;
        if (searchTerm) {
            searchUserIds =
                await this.userRepository.findIdsByNameSearch(searchTerm);
        }

        if (
            !this.subscriptionRepository.findPaginatedForSuperAdmin ||
            !this.subscriptionRepository.findLatestPaymentsBySubscriptionIds
        ) {
            return { items: [], total: 0, page, limit, totalPages: 1 };
        }

        const result =
            await this.subscriptionRepository.findPaginatedForSuperAdmin({
                page,
                limit,
                status: query.status ?? "all",
                ...(searchUserIds !== undefined ? { searchUserIds } : {}),
            });

        const userIds = Array.from(
            new Set(result.items.map((sub) => sub.userId))
        );
        const paymentIds = Array.from(
            new Set(
                result.items
                    .map((sub) => sub.latestPaymentId)
                    .filter((id): id is string => Boolean(id))
            )
        );

        const [users, latestPaymentsMap] = await Promise.all([
            userIds.length > 0
                ? this.userRepository.findByIds(userIds)
                : Promise.resolve([]),
            this.subscriptionRepository.findLatestPaymentsBySubscriptionIds(
                paymentIds
            ),
        ]);

        const usersById = new Map(
            users
                .filter((u) => Boolean(u.userId))
                .map((u) => [u.userId!, u])
        );

        const now = new Date();
        const items = result.items.map((sub) => {
            const user = usersById.get(sub.userId);
            const latestPayment = sub.latestPaymentId
                ? latestPaymentsMap.get(sub.latestPaymentId)
                : undefined;

            return {
                subscription: UserSubscriptionMapper.toSubscriptionDTO(sub, now),
                subscriber: {
                    userId: sub.userId,
                    fullName: user?.fullName ?? "Unknown User",
                    email: user?.email ?? "",
                },
                latestPayment: latestPayment
                    ? UserSubscriptionMapper.toPaymentDTO(latestPayment)
                    : null,
            };
        });

        return {
            items,
            total: result.total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(result.total / limit)),
        };
    }
}

export class GetSuperAdminUserSubscriptionPaymentsUseCase
    implements IGetSuperAdminUserSubscriptionPaymentsUseCase
{
    constructor(
        private readonly paymentRepository: IUserSubscriptionPaymentRepository,
        private readonly userRepository: IUserRepository
    ) {}

    async execute(query: {
        page?: number | undefined;
        limit?: number | undefined;
        status?: UserSubscriptionPaymentStatus | undefined;
        purchaseType?: UserSubscriptionPurchaseType | undefined;
        planId?: string | undefined;
        search?: string | undefined;
    }): Promise<SuperAdminUserSubscriptionPaymentsResponseDTO> {
        const page = Math.max(1, Math.floor(query.page ?? 1));
        const limit = Math.min(50, Math.max(1, Math.floor(query.limit ?? 10)));
        const searchTerm = query.search?.trim();

        let userIdsFilter: string[] | undefined;
        if (searchTerm) {
            userIdsFilter =
                await this.userRepository.findIdsByNameSearch(searchTerm);
        }

        if (!this.paymentRepository.findPaginatedForSuperAdmin) {
            return { items: [], total: 0, page, limit, totalPages: 1 };
        }

        const result =
            await this.paymentRepository.findPaginatedForSuperAdmin({
                page,
                limit,
                status: query.status,
                purchaseType: query.purchaseType,
                planId: query.planId,
                ...(userIdsFilter !== undefined ? { userIds: userIdsFilter } : {}),
            });

        const uniqueUserIds = Array.from(
            new Set(result.items.map((p) => p.userId))
        );
        const users =
            uniqueUserIds.length > 0
                ? await this.userRepository.findByIds(uniqueUserIds)
                : [];
        const usersById = new Map(
            users
                .filter((u) => Boolean(u.userId))
                .map((u) => [u.userId!, u])
        );

        return {
            items: result.items.map((payment) => {
                const user = usersById.get(payment.userId);
                return {
                    ...UserSubscriptionMapper.toPaymentDTO(payment),
                    ...(user
                        ? {
                              subscriber: {
                                  userId: payment.userId,
                                  fullName: user.fullName,
                                  email: user.email,
                              },
                          }
                        : {}),
                };
            }),
            total: result.total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(result.total / limit)),
        };
    }
}

