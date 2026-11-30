import test from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";

import {
    MechanicBankAccount,
    type BankVerificationHistoryEntry,
    type BankVerificationStatus,
} from "../src/domain/User/entities/MechanicBankAccount.js";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import type {
    AdminBankSubmissionsQuery,
    IMechanicBankAccountRepository,
    PaginatedMechanicBankAccounts,
    UpdateBankReviewPersistenceData,
    UpsertMechanicBankPersistenceData,
} from "../src/domain/repositories/IMechanicBankAccountRepository.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import { AesBankEncryptionService } from "../src/infrastructure/services/AesBankEncryptionService.js";
import {
    GetMyMechanicBankDetailsUseCase,
    UpsertMechanicBankDetailsUseCase,
} from "../src/application/useCase/mechanic/MechanicBankUseCases.js";
import {
    ApproveMechanicBankDetailsUseCase,
    GetAdminBankSubmissionDetailsUseCase,
    GetAdminBankSubmissionsUseCase,
    GetMechanicBankVerificationHistoryUseCase,
    RejectMechanicBankDetailsUseCase,
    RequestMechanicBankCorrectionsUseCase,
} from "../src/application/useCase/admin/AdminBankVerificationUseCases.js";
import { MechanicBankController } from "../src/presentation/controllers/mechanic/MechanicBankController.js";
import { AdminBankController } from "../src/presentation/controllers/admin/AdminBankController.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";

const TEST_HEX_KEY =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function createInMemoryBankRepo(): IMechanicBankAccountRepository & {
    rawStore: Map<string, MechanicBankAccount>;
} {
    const rawStore = new Map<string, MechanicBankAccount>();
    let seq = 1;

    return {
        rawStore,
        async findByMechanicId(mechanicId: string) {
            return rawStore.get(mechanicId) ?? null;
        },
        async findById(bankAccountId: string) {
            for (const acc of rawStore.values()) {
                if (acc.id === bankAccountId) return acc;
            }
            return null;
        },
        async upsertByMechanicId(data: UpsertMechanicBankPersistenceData) {
            const existing = rawStore.get(data.mechanicId);
            const now = new Date();
            const history: BankVerificationHistoryEntry[] = [
                ...(existing?.verificationHistory ?? []),
                data.historyEntry,
            ];
            const saved = new MechanicBankAccount({
                id: existing?.id ?? `bank_${seq++}`,
                mechanicId: data.mechanicId,
                accountHolderName: data.accountHolderName,
                bankName: data.bankName,
                encryptedAccountNumber: data.encryptedAccountNumber,
                accountLast4: data.accountLast4,
                maskedAccountNumber: data.maskedAccountNumber,
                ifscCode: data.ifscCode,
                status: data.status,
                verificationHistory: history,
                createdAt: existing?.createdAt ?? now,
                updatedAt: now,
                ...(data.upiId !== undefined ? { upiId: data.upiId } : {}),
            });
            rawStore.set(data.mechanicId, saved);
            return saved;
        },
        async updateReviewDecision(data: UpdateBankReviewPersistenceData) {
            for (const [mechId, existing] of rawStore.entries()) {
                if (existing.id !== data.bankAccountId) continue;
                const history: BankVerificationHistoryEntry[] = [
                    ...existing.verificationHistory,
                    data.historyEntry,
                ];
                const resolvedRejectionReason = data.clearRejectionReason
                    ? undefined
                    : (data.rejectionReason ?? existing.rejectionReason);

                const updated = new MechanicBankAccount({
                    id: existing.id,
                    mechanicId: existing.mechanicId,
                    accountHolderName: existing.accountHolderName,
                    bankName: existing.bankName,
                    encryptedAccountNumber: existing.encryptedAccountNumber,
                    accountLast4: existing.accountLast4,
                    maskedAccountNumber: existing.maskedAccountNumber,
                    ifscCode: existing.ifscCode,
                    status: data.status,
                    reviewedBy: data.reviewedBy,
                    reviewedAt: data.reviewedAt,
                    verificationHistory: history,
                    ...(existing.upiId !== undefined
                        ? { upiId: existing.upiId }
                        : {}),
                    ...(resolvedRejectionReason !== undefined
                        ? { rejectionReason: resolvedRejectionReason }
                        : {}),
                    ...(existing.createdAt !== undefined
                        ? { createdAt: existing.createdAt }
                        : {}),
                    updatedAt: data.reviewedAt,
                });
                rawStore.set(mechId, updated);
                return updated;
            }
            return null;
        },
        async findAdminSubmissions(
            query: AdminBankSubmissionsQuery
        ): Promise<PaginatedMechanicBankAccounts> {
            let items = Array.from(rawStore.values());
            if (query.status) {
                items = items.filter((a) => a.status === query.status);
            }
            if (query.search) {
                const needle = query.search.toLowerCase();
                items = items.filter(
                    (a) =>
                        a.accountHolderName.toLowerCase().includes(needle) ||
                        a.bankName.toLowerCase().includes(needle) ||
                        a.ifscCode.toLowerCase().includes(needle) ||
                        a.accountLast4.includes(needle) ||
                        (query.matchedMechanicIds?.includes(a.mechanicId) ?? false)
                );
            }
            const total = items.length;
            const start = (query.page - 1) * query.limit;
            return {
                items: items.slice(start, start + query.limit),
                total,
                page: query.page,
                limit: query.limit,
            };
        },
    };
}

function createMockUserRepo(users: User[]): IUserRepository {
    return {
        async save(u) {
            return u;
        },
        async findbyemail(email) {
            return users.find((u) => u.email === email) ?? null;
        },
        async findAll() {
            return users;
        },
        async createGoogleUser() {
            throw new Error("not implemented");
        },
        async findById(userId) {
            return users.find((u) => u.userId === userId) ?? null;
        },
        async updateStatus() {
            return null;
        },
        async updatePassword() {
            return null;
        },
        async addRole() {
            return null;
        },
        async updateActiveRole() {
            return null;
        },
        async findByIds(userIds) {
            return users.filter((u) => u.userId && userIds.includes(u.userId));
        },
        async findIdsByNameSearch(searchTerm) {
            const needle = searchTerm.toLowerCase();
            return users
                .filter(
                    (u) =>
                        u.fullName.toLowerCase().includes(needle) ||
                        u.email.toLowerCase().includes(needle)
                )
                .map((u) => u.userId ?? "")
                .filter(Boolean);
        },
    };
}

function createMockRes() {
    let statusCode = 0;
    let body: unknown = null;
    const res = {
        status(code: number) {
            statusCode = code;
            return res;
        },
        json(payload: unknown) {
            body = payload;
            return res;
        },
    } as unknown as Response;
    return {
        res,
        getStatus: () => statusCode,
        getBody: () => body as { success: boolean; message: string; data: unknown },
    };
}

test("AesBankEncryptionService encrypts, decrypts, masks, and randomizes IV", () => {
    const encryption = new AesBankEncryptionService(TEST_HEX_KEY);
    const plain = "123456789012";
    const cipher1 = encryption.encrypt(plain);
    const cipher2 = encryption.encrypt(plain);

    assert.notEqual(cipher1, cipher2);
    assert.ok(!cipher1.includes(plain));
    assert.equal(encryption.decrypt(cipher1), plain);
    assert.equal(encryption.decrypt(cipher2), plain);

    const masked = encryption.maskAccountNumber(plain);
    assert.equal(masked.accountLast4, "9012");
    assert.equal(masked.maskedAccountNumber, "********9012");
});

test("AesBankEncryptionService throws when BANK_ENCRYPTION_KEY is unconfigured", () => {
    const previous = process.env.BANK_ENCRYPTION_KEY;
    delete process.env.BANK_ENCRYPTION_KEY;
    try {
        const encryption = new AesBankEncryptionService();
        assert.throws(
            () => encryption.encrypt("1234567890"),
            /BANK_ENCRYPTION_KEY/
        );
    } finally {
        if (previous !== undefined) {
            process.env.BANK_ENCRYPTION_KEY = previous;
        }
    }
});

test("Mechanic can submit and retrieve masked bank details without exposing raw or encrypted values", async () => {
    const bankRepo = createInMemoryBankRepo();
    const mechanic = new User(
        "Ravi Kumar",
        "ravi@roadassist.test",
        "9876543210",
        undefined,
        ["mechanic"],
        "mech-1",
        undefined,
        "LOCAL",
        "active",
        "mechanic"
    );
    const userRepo = createMockUserRepo([mechanic]);
    const encryption = new AesBankEncryptionService(TEST_HEX_KEY);

    const getUseCase = new GetMyMechanicBankDetailsUseCase(bankRepo, userRepo);
    const upsertUseCase = new UpsertMechanicBankDetailsUseCase(
        bankRepo,
        userRepo,
        encryption
    );
    const controller = new MechanicBankController(getUseCase, upsertUseCase);

    const emptyRes = createMockRes();
    await controller.getMyBankDetails(
        { user: { userId: "mech-1" } } as unknown as Request,
        emptyRes.res
    );
    assert.equal(emptyRes.getStatus(), 200);
    assert.equal(emptyRes.getBody().data, null);

    const submitRes = createMockRes();
    await controller.upsertMyBankDetails(
        {
            user: { userId: "mech-1" },
            body: {
                mechanicId: "other-mechanic-should-be-ignored",
                accountHolderName: "Ravi Kumar",
                bankName: "State Bank of India",
                accountNumber: "98765432101234",
                confirmAccountNumber: "98765432101234",
                ifscCode: "sbin0001234",
                upiId: "ravi@oksbi",
            },
        } as unknown as Request,
        submitRes.res
    );

    assert.equal(submitRes.getStatus(), 200);
    const dto = submitRes.getBody().data as Record<string, unknown>;
    assert.equal(dto.mechanicId, "mech-1");
    assert.equal(dto.ifscCode, "SBIN0001234");
    assert.equal(dto.maskedAccountNumber, "**********1234");
    assert.equal(dto.accountLast4, "1234");
    assert.equal(dto.status, "pending");
    assert.equal(dto.accountNumber, undefined);
    assert.equal(dto.encryptedAccountNumber, undefined);

    const persisted = bankRepo.rawStore.get("mech-1");
    assert.ok(persisted);
    assert.equal(
        encryption.decrypt(persisted.encryptedAccountNumber),
        "98765432101234"
    );
});

test("Mechanic bank submission rejects invalid account number, mismatch, IFSC, or non-mechanic roles", async () => {
    const bankRepo = createInMemoryBankRepo();
    const customer = new User(
        "Priya Nair",
        "priya@roadassist.test",
        "9998887776",
        undefined,
        ["user"],
        "cust-1"
    );
    const mechanic = new User(
        "Arjun Mehta",
        "arjun@roadassist.test",
        "9998887775",
        undefined,
        ["mechanic"],
        "mech-2"
    );
    const userRepo = createMockUserRepo([customer, mechanic]);
    const encryption = new AesBankEncryptionService(TEST_HEX_KEY);
    const upsertUseCase = new UpsertMechanicBankDetailsUseCase(
        bankRepo,
        userRepo,
        encryption
    );

    await assert.rejects(
        () =>
            upsertUseCase.execute("cust-1", {
                accountHolderName: "Priya Nair",
                bankName: "HDFC Bank",
                accountNumber: "1234567890",
                ifscCode: "HDFC0001234",
            }),
        ForbiddenError
    );

    await assert.rejects(
        () =>
            upsertUseCase.execute("mech-2", {
                accountHolderName: "Arjun Mehta",
                bankName: "HDFC Bank",
                accountNumber: "12345",
                ifscCode: "HDFC0001234",
            }),
        BadRequest
    );

    await assert.rejects(
        () =>
            upsertUseCase.execute("mech-2", {
                accountHolderName: "Arjun Mehta",
                bankName: "HDFC Bank",
                accountNumber: "1234567890",
                confirmAccountNumber: "9999999999",
                ifscCode: "HDFC0001234",
            }),
        BadRequest
    );

    await assert.rejects(
        () =>
            upsertUseCase.execute("mech-2", {
                accountHolderName: "Arjun Mehta",
                bankName: "HDFC Bank",
                accountNumber: "1234567890",
                ifscCode: "INVALIDIFSC",
            }),
        BadRequest
    );
});

test("Admin review workflow (corrections, approval, pagination/search, history) and approval invalidation on edit", async () => {
    const bankRepo = createInMemoryBankRepo();
    const mechanic = new User(
        "Karthik Rao",
        "karthik@roadassist.test",
        "9112233445",
        undefined,
        ["mechanic"],
        "mech-3"
    );
    const userRepo = createMockUserRepo([mechanic]);
    const encryption = new AesBankEncryptionService(TEST_HEX_KEY);

    const upsertUseCase = new UpsertMechanicBankDetailsUseCase(
        bankRepo,
        userRepo,
        encryption
    );
    const listUseCase = new GetAdminBankSubmissionsUseCase(bankRepo, userRepo);
    const detailsUseCase = new GetAdminBankSubmissionDetailsUseCase(
        bankRepo,
        userRepo
    );
    const approveUseCase = new ApproveMechanicBankDetailsUseCase(
        bankRepo,
        userRepo
    );
    const rejectUseCase = new RejectMechanicBankDetailsUseCase(
        bankRepo,
        userRepo
    );
    const correctionsUseCase = new RequestMechanicBankCorrectionsUseCase(
        bankRepo,
        userRepo
    );
    const historyUseCase = new GetMechanicBankVerificationHistoryUseCase(
        bankRepo
    );

    const adminController = new AdminBankController(
        listUseCase,
        detailsUseCase,
        approveUseCase,
        rejectUseCase,
        correctionsUseCase,
        historyUseCase
    );

    const created = await upsertUseCase.execute("mech-3", {
        accountHolderName: "Karthik Rao",
        bankName: "ICICI Bank",
        accountNumber: "112233445566",
        ifscCode: "icic0000123",
    });

    await assert.rejects(
        () => rejectUseCase.execute(created.id, "admin-1", ""),
        BadRequest
    );

    const correctionRes = createMockRes();
    await adminController.requestCorrections(
        {
            user: { userId: "admin-1" },
            params: { bankAccountId: created.id },
            body: { reason: "IFSC code does not match ICICI branch details" },
        } as unknown as Request,
        correctionRes.res
    );
    assert.equal(correctionRes.getStatus(), 200);
    assert.equal(
        (correctionRes.getBody().data as { status: BankVerificationStatus }).status,
        "changes_requested"
    );

    const listRes = createMockRes();
    await adminController.listSubmissions(
        {
            user: { userId: "admin-1" },
            query: { page: "1", limit: "10", search: "Karthik" },
        } as unknown as Request,
        listRes.res
    );
    const listData = listRes.getBody().data as {
        items: Array<Record<string, unknown>>;
        total: number;
    };
    assert.equal(listData.total, 1);
    assert.equal(listData.items[0]?.mechanicName, "Karthik Rao");
    assert.equal(listData.items[0]?.maskedAccountNumber, "********5566");
    assert.equal(listData.items[0]?.encryptedAccountNumber, undefined);

    const approved = await approveUseCase.execute(created.id, "admin-1");
    assert.equal(approved.status, "approved");
    assert.equal(approved.rejectionReason, undefined);
    assert.ok(approved.verificationNotice.includes("is not verified"));

    const resubmitted = await upsertUseCase.execute("mech-3", {
        accountHolderName: "Karthik Rao",
        bankName: "Axis Bank",
        accountNumber: "998877665544",
        ifscCode: "UTIB0000456",
    });
    assert.equal(resubmitted.status, "pending");
    assert.equal(resubmitted.reviewedBy, undefined);
    assert.equal(resubmitted.reviewedAt, undefined);
    assert.equal(resubmitted.maskedAccountNumber, "********5544");

    const history = await historyUseCase.execute(created.id);
    assert.equal(history.length, 4);
    assert.equal(history[0]?.newStatus, "pending");
    assert.equal(history[1]?.newStatus, "approved");
    assert.equal(history[2]?.newStatus, "changes_requested");
    assert.equal(history[3]?.previousStatus, null);
});

test("Role authorization middleware enforces admin/superadmin on admin endpoints and mechanic on mechanic endpoints", () => {
    const adminMiddleware = authorizeRoles("admin", "superadmin");
    const mechanicMiddleware = authorizeRoles("mechanic");

    const runMiddleware = (
        mw: (req: Request, res: Response, next: NextFunction) => void,
        roles: UserRole[],
        activeRole: UserRole
    ) => {
        let nextErr: unknown;
        mw(
            {
                user: { userId: "u-1", roles, activeRole },
            } as unknown as Request,
            {} as Response,
            (err?: unknown) => {
                nextErr = err;
            }
        );
        return nextErr;
    };

    assert.equal(runMiddleware(adminMiddleware, ["admin"], "admin"), undefined);
    assert.equal(
        runMiddleware(adminMiddleware, ["superadmin"], "superadmin"),
        undefined
    );
    assert.ok(
        runMiddleware(adminMiddleware, ["mechanic"], "mechanic") instanceof
            ForbiddenError
    );
    assert.ok(
        runMiddleware(adminMiddleware, ["user"], "user") instanceof ForbiddenError
    );
    assert.equal(
        runMiddleware(mechanicMiddleware, ["mechanic"], "mechanic"),
        undefined
    );
    assert.ok(
        runMiddleware(mechanicMiddleware, ["admin"], "admin") instanceof
            ForbiddenError
    );
});

