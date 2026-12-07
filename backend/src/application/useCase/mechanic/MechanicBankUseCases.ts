import type { IUserRepository } from "../../../domain/repositories/IUserRepository.js";
import type { IMechanicBankAccountRepository } from "../../../domain/repositories/IMechanicBankAccountRepository.js";
import { ForbiddenError } from "../../../shared/errors/ForbiddenError.js";
import { NotfoundError } from "../../../shared/errors/NotFoundError.js";
import type { IBankEncryptionService } from "../../contracts/IBankEncryptionService.js";
import type {
    SafeMechanicBankAccountDto,
    UpsertMechanicBankDetailsDto,
} from "../../dtos/mechanic/MechanicBankDtos.js";
import type {
    IGetMyMechanicBankDetailsUseCase,
    IUpsertMechanicBankDetailsUseCase,
} from "../../interfaces/mechanic/IMechanicBankUseCases.js";
import { MechanicBankAccountMapper } from "../../mappers/MechanicBankAccountMapper.js";
import { validateAndNormalizeMechanicBankInput } from "../../validators/MechanicBankValidator.js";

async function assertMechanicUserExists(
    userRepository: IUserRepository,
    mechanicId: string
): Promise<void> {
    const user = await userRepository.findById(mechanicId);
    if (!user) {
        throw new NotfoundError("Mechanic account not found");
    }
    if (!user.roles.includes("mechanic")) {
        throw new ForbiddenError(
            "Only users with the mechanic role can access bank details"
        );
    }
}

export class GetMyMechanicBankDetailsUseCase
    implements IGetMyMechanicBankDetailsUseCase {
    constructor(
        private readonly bankAccountRepository: IMechanicBankAccountRepository,
        private readonly userRepository: IUserRepository
    ) { }

    async execute(
        mechanicId: string
    ): Promise<SafeMechanicBankAccountDto | null> {
        await assertMechanicUserExists(this.userRepository, mechanicId);
        const existing =
            await this.bankAccountRepository.findByMechanicId(mechanicId);
        return existing
            ? MechanicBankAccountMapper.toSafeMechanicDto(existing)
            : null;
    }
}

export class UpsertMechanicBankDetailsUseCase
    implements IUpsertMechanicBankDetailsUseCase {
    constructor(
        private readonly bankAccountRepository: IMechanicBankAccountRepository,
        private readonly userRepository: IUserRepository,
        private readonly bankEncryptionService: IBankEncryptionService
    ) { }

    async execute(
        mechanicId: string,
        input: Partial<UpsertMechanicBankDetailsDto>
    ): Promise<SafeMechanicBankAccountDto> {
        await assertMechanicUserExists(this.userRepository, mechanicId);

        const validated = validateAndNormalizeMechanicBankInput(input);
        const existing =
            await this.bankAccountRepository.findByMechanicId(mechanicId);

        const encryptedAccountNumber = this.bankEncryptionService.encrypt(
            validated.accountNumber
        );
        const { accountLast4, maskedAccountNumber } =
            this.bankEncryptionService.maskAccountNumber(
                validated.accountNumber
            );

        const submissionReason =
            existing?.status === "approved"
                ? "Bank details modified by mechanic; prior approval invalidated pending re-verification"
                : existing
                    ? "Bank details updated by mechanic for review"
                    : "Initial bank details submitted for verification";

        const saved = await this.bankAccountRepository.upsertByMechanicId({
            mechanicId,
            accountHolderName: validated.accountHolderName,
            bankName: validated.bankName,
            encryptedAccountNumber,
            accountLast4,
            maskedAccountNumber,
            ifscCode: validated.ifscCode,
            status: "pending",
            historyEntry: {
                mechanicId,
                previousStatus: existing ? existing.status : null,
                newStatus: "pending",
                reason: submissionReason,
                timestamp: new Date(),
            },
            ...(validated.upiId !== undefined
                ? { upiId: validated.upiId }
                : {}),
        });

        return MechanicBankAccountMapper.toSafeMechanicDto(saved);
    }
}

