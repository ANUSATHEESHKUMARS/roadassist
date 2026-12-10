import test from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";

import { GetAdminUseCase } from "../src/application/useCase/superadmin/GetAdminUseCase.js";
import { UserModel } from "../src/infrastructure/databases/models/UserModel.js";
import { MongoSuperAdminRepository } from "../src/infrastructure/repositories/MongoSuperAdminRepository.js";
import { SuperAdminController } from "../src/presentation/controllers/superadmin/SuperAdminController.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";
import { UnauthorizedError } from "../src/shared/errors/UnauthorizedError.js";

interface SeedUserDoc {
    _id: Types.ObjectId;
    fullName: string;
    email: string;
    phoneNumber?: string;
    password?: string;
    roles: string[];
    activeRole: string;
    authProvider: "LOCAL" | "GOOGLE";
    status: "active" | "blocked";
}

function matchesMongoFilter(
    doc: SeedUserDoc,
    filter: Record<string, unknown>
): boolean {
    for (const [key, condition] of Object.entries(filter)) {
        if (key === "$or" && Array.isArray(condition)) {
            const matched = condition.some((sub) =>
                matchesMongoFilter(doc, sub as Record<string, unknown>)
            );
            if (!matched) return false;
            continue;
        }
        if (key === "roles" && typeof condition === "string") {
            if (!doc.roles.includes(condition)) return false;
            continue;
        }
        if (key === "role") {
            // Mirror real UserModel schema where `role` field does not exist
            return false;
        }
        if (
            condition instanceof RegExp &&
            typeof doc[key as keyof SeedUserDoc] === "string"
        ) {
            if (!condition.test(doc[key as keyof SeedUserDoc] as string)) {
                return false;
            }
            continue;
        }
        if (doc[key as keyof SeedUserDoc] !== condition) {
            return false;
        }
    }
    return true;
}

function withMockedUserModel(
    docs: SeedUserDoc[],
    fn: (capturedFilters: Array<Record<string, unknown>>) => Promise<void>
) {
    const origFind = UserModel.find;
    const origCount = UserModel.countDocuments;
    const capturedFilters: Array<Record<string, unknown>> = [];

    (UserModel as unknown as Record<string, unknown>).find = (
        filter: Record<string, unknown>
    ) => {
        capturedFilters.push(filter);
        let list = docs.filter((d) => matchesMongoFilter(d, filter));
        let skipCount = 0;
        let limitCount = list.length;

        const chain = {
            select() {
                return chain;
            },
            sort() {
                list = [...list].sort((a, b) =>
                    b._id.toString().localeCompare(a._id.toString())
                );
                return chain;
            },
            skip(n: number) {
                skipCount = n;
                return chain;
            },
            limit(n: number) {
                limitCount = n;
                return chain;
            },
            lean: async () => list.slice(skipCount, skipCount + limitCount),
        };
        return chain;
    };

    (UserModel as unknown as Record<string, unknown>).countDocuments = async (
        filter: Record<string, unknown>
    ) => {
        capturedFilters.push(filter);
        return docs.filter((d) => matchesMongoFilter(d, filter)).length;
    };

    return fn(capturedFilters).finally(() => {
        (UserModel as unknown as Record<string, unknown>).find = origFind;
        (UserModel as unknown as Record<string, unknown>).countDocuments =
            origCount;
    });
}

function createSeedUsers(): SeedUserDoc[] {
    return [
        {
            _id: new Types.ObjectId("67c100000000000000000001"),
            fullName: "Alice Admin",
            email: "alice.admin@roadassist.in",
            phoneNumber: "9000000001",
            password: "hashed_secret_should_not_appear",
            roles: ["admin"],
            activeRole: "admin",
            authProvider: "LOCAL",
            status: "active",
        },
        {
            _id: new Types.ObjectId("67c100000000000000000002"),
            fullName: "Bob Admin",
            email: "bob.blocked@roadassist.in",
            phoneNumber: "9000000002",
            roles: ["admin"],
            activeRole: "admin",
            authProvider: "GOOGLE",
            status: "blocked",
        },
        {
            _id: new Types.ObjectId("67c100000000000000000003"),
            fullName: "Cara MultiRole+Vip[1]",
            email: "cara.ops@roadassist.in",
            roles: ["user", "admin"],
            activeRole: "user",
            authProvider: "LOCAL",
            status: "active",
        },
        {
            _id: new Types.ObjectId("67c100000000000000000004"),
            fullName: "Raju Mechanic",
            email: "raju@roadassist.in",
            roles: ["mechanic"],
            activeRole: "mechanic",
            authProvider: "LOCAL",
            status: "active",
        },
        {
            _id: new Types.ObjectId("67c100000000000000000005"),
            fullName: "Customer Account",
            email: "cust@roadassist.in",
            roles: ["user"],
            activeRole: "user",
            authProvider: "LOCAL",
            status: "active",
        },
        {
            _id: new Types.ObjectId("67c100000000000000000006"),
            fullName: "Super Boss",
            email: "super@roadassist.in",
            roles: ["superadmin"],
            activeRole: "superadmin",
            authProvider: "LOCAL",
            status: "active",
        },
    ];
}

test("MongoSuperAdminRepository queries roles: 'admin', returns active & blocked admins, excludes non-admins, paginates with skip+limit, and reports global stats", async () => {
    const repo = new MongoSuperAdminRepository();
    const useCase = new GetAdminUseCase(repo);
    const seed = createSeedUsers();

    await withMockedUserModel(seed, async (capturedFilters) => {
        const page1 = await useCase.execute(undefined, 1, 2);

        assert.equal(capturedFilters[0]?.roles, "admin");
        assert.equal("role" in (capturedFilters[0] ?? {}), false);

        assert.equal(page1.admins.length, 2);
        assert.equal(page1.pagination.currentPage, 1);
        assert.equal(page1.pagination.pageSize, 2);
        assert.equal(page1.pagination.totalRecords, 3);
        assert.equal(page1.pagination.totalPage, 2);
        // Global stats reflect all 3 matching admins across pages, not only page 1's 2 items
        assert.deepEqual(page1.stats, {
            totalAdmins: 3,
            activeAdmins: 2,
            blockedAdmins: 1,
        });
        assert.ok(page1.admins.every((a) => a.roles.includes("admin")));
        assert.equal(
            page1.admins.some((a) => a.email === "raju@roadassist.in"),
            false
        );

        const page2 = await useCase.execute(undefined, 2, 2);
        assert.equal(page2.admins.length, 1);
        assert.equal(page2.admins[0]!.userId, "67c100000000000000000001");
        assert.deepEqual(page2.stats, {
            totalAdmins: 3,
            activeAdmins: 2,
            blockedAdmins: 1,
        });
    });
});

test("Search filters fullName & email, escapes regex metacharacters safely, and returns valid empty response when unmatched", async () => {
    const repo = new MongoSuperAdminRepository();
    const useCase = new GetAdminUseCase(repo);
    const seed = createSeedUsers();

    await withMockedUserModel(seed, async () => {
        const bySpecialChars = await useCase.execute("+Vip[1]", 1, 10);
        assert.equal(bySpecialChars.admins.length, 1);
        assert.equal(bySpecialChars.admins[0]!.email, "cara.ops@roadassist.in");
        assert.deepEqual(bySpecialChars.stats, {
            totalAdmins: 1,
            activeAdmins: 1,
            blockedAdmins: 0,
        });

        const byEmail = await useCase.execute("bob.blocked@", 1, 10);
        assert.equal(byEmail.admins.length, 1);
        assert.equal(byEmail.admins[0]!.status, "blocked");

        const unmatched = await useCase.execute("nonexistent-xyz", 1, 10);
        assert.equal(unmatched.admins.length, 0);
        assert.deepEqual(unmatched.pagination, {
            currentPage: 1,
            totalPage: 0,
            totalRecords: 0,
            pageSize: 10,
        });
        assert.deepEqual(unmatched.stats, {
            totalAdmins: 0,
            activeAdmins: 0,
            blockedAdmins: 0,
        });
    });
});

test("SuperAdminController safely normalizes invalid/NaN/excessive pagination values and enforces auth & superadmin role", async () => {
    const repo = new MongoSuperAdminRepository();
    const useCase = new GetAdminUseCase(repo);
    const controller = new SuperAdminController(useCase);
    const seed = createSeedUsers();

    await withMockedUserModel(seed, async () => {
        let statusCode = 0;
        let jsonBody: Record<string, unknown> | undefined;

        const res = {
            status(code: number) {
                statusCode = code;
                return res;
            },
            json(body: Record<string, unknown>) {
                jsonBody = body;
                return res;
            },
        };

        await controller.getAdmins(
            {
                user: {
                    userId: "67c100000000000000000006",
                    roles: ["superadmin"],
                    activeRole: "superadmin",
                },
                query: { page: "not-a-number", limit: "999", search: "   " },
            } as never,
            res as never
        );

        assert.equal(statusCode, 200);
        assert.equal(jsonBody?.success, true);
        assert.deepEqual(jsonBody?.pagination, {
            currentPage: 1,
            totalPage: 1,
            totalRecords: 3,
            pageSize: 50,
        });
        assert.deepEqual(jsonBody?.stats, {
            totalAdmins: 3,
            activeAdmins: 2,
            blockedAdmins: 1,
        });

        await assert.rejects(
            () =>
                controller.getAdmins(
                    { query: {} } as never,
                    res as never
                ),
            UnauthorizedError
        );
    });

    const checkSuperAdminMw = (
        roles: string[],
        activeRole: string
    ): Promise<unknown> =>
        new Promise((resolve) => {
            authorizeRoles("superadmin")(
                { user: { userId: "u1", roles, activeRole } } as never,
                {} as never,
                (err?: unknown) => resolve(err ?? null)
            );
        });

    assert.equal(await checkSuperAdminMw(["superadmin"], "superadmin"), null);
    assert.ok(
        (await checkSuperAdminMw(["admin"], "superadmin")) instanceof
            ForbiddenError
    );
    assert.ok(
        (await checkSuperAdminMw(["admin"], "admin")) instanceof ForbiddenError
    );
    assert.ok(
        (await checkSuperAdminMw(["mechanic"], "mechanic")) instanceof
            ForbiddenError
    );
});

