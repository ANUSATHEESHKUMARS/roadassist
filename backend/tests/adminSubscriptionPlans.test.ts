import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";

import { DEFAULT_ADMIN_SUBSCRIPTION_PLANS } from "../src/application/constants/adminSubscriptionPlans.js";
import { HttpStatusCode } from "../src/application/enum/httpCodes.js";
import { CreateAdminSubscriptionPlanUseCase } from "../src/application/useCase/adminSubscription/CreateAdminSubscriptionPlanUseCase.js";
import { GetActiveAdminSubscriptionPlansUseCase } from "../src/application/useCase/adminSubscription/GetActiveAdminSubscriptionPlansUseCase.js";
import { GetAdminSubscriptionPlanByIdUseCase } from "../src/application/useCase/adminSubscription/GetAdminSubscriptionPlanByIdUseCase.js";
import { GetAdminSubscriptionPlansUseCase } from "../src/application/useCase/adminSubscription/GetAdminSubscriptionPlansUseCase.js";
import { UpdateAdminSubscriptionPlanStatusUseCase } from "../src/application/useCase/adminSubscription/UpdateAdminSubscriptionPlanStatusUseCase.js";
import { UpdateAdminSubscriptionPlanUseCase } from "../src/application/useCase/adminSubscription/UpdateAdminSubscriptionPlanUseCase.js";
import { AdminSubscriptionPlan } from "../src/domain/adminSubscription/AdminSubscriptionPlan.js";
import { DomainError } from "../src/domain/errors/DomainError.js";
import type {
    AdminSubscriptionPlanDetailsUpdate,
    DefaultPlanUpsertResult,
    IAdminSubscriptionPlanRepository,
} from "../src/domain/repositories/IAdminSubscriptionPlanRepository.js";
import type { ITokenService } from "../src/application/contracts/ITokenService.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import { AdminSubscriptionPlanModel } from "../src/infrastructure/databases/models/AdminSubscriptionPlanModel.js";
import { ensureDefaultAdminSubscriptionPlans } from "../src/infrastructure/databases/seedDefaultAdminSubscriptionPlans.js";
import { MongoAdminSubscriptionPlanRepository } from "../src/infrastructure/repositories/MongoAdminSubscriptionPlanRepository.js";
import { AdminSubscriptionPlanController } from "../src/presentation/controllers/superadmin/AdminSubscriptionPlanController.js";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { AppError } from "../src/shared/errors/AppError.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";
import { NotfoundError } from "../src/shared/errors/NotFoundError.js";
import { UnauthorizedError } from "../src/shared/errors/UnauthorizedError.js";

class InMemoryAdminSubscriptionPlanRepository
    implements IAdminSubscriptionPlanRepository
{
    private readonly plans = new Map<string, AdminSubscriptionPlan>();
    private seq = 1;
    public simulateCreateDuplicateKeyRace = false;

    constructor(seedPlans: AdminSubscriptionPlan[] = []) {
        for (const plan of seedPlans) {
            const id = plan.id ?? new Types.ObjectId().toString();
            const hydrated = new AdminSubscriptionPlan({
                id,
                code: plan.code,
                name: plan.name,
                ...(plan.description !== undefined
                    ? { description: plan.description }
                    : {}),
                pricePaise: plan.pricePaise,
                currency: plan.currency,
                durationDays: plan.durationDays,
                isActive: plan.isActive,
                createdBy: plan.createdBy,
                createdAt: plan.createdAt ?? new Date(1_700_000_000_000),
                updatedAt: plan.updatedAt ?? new Date(1_700_000_000_000),
            });
            this.plans.set(id, hydrated);
        }
    }

    async create(plan: AdminSubscriptionPlan): Promise<AdminSubscriptionPlan> {
        if (this.simulateCreateDuplicateKeyRace) {
            throw new AppError(
                `Subscription plan code '${plan.code}' already exists`,
                HttpStatusCode.CONFILCT,
                "PLAN_CODE_ALREADY_EXISTS"
            );
        }

        const existing = await this.findByCode(plan.code);
        if (existing) {
            throw new AppError(
                `Subscription plan code '${plan.code}' already exists`,
                HttpStatusCode.CONFILCT,
                "PLAN_CODE_ALREADY_EXISTS"
            );
        }

        const id = new Types.ObjectId().toString();
        const now = new Date(1_700_000_000_000 + this.seq++ * 1000);
        const persisted = new AdminSubscriptionPlan({
            id,
            code: plan.code,
            name: plan.name,
            ...(plan.description !== undefined
                ? { description: plan.description }
                : {}),
            pricePaise: plan.pricePaise,
            currency: plan.currency,
            durationDays: plan.durationDays,
            isActive: plan.isActive,
            createdBy: plan.createdBy,
            createdAt: now,
            updatedAt: now,
        });

        this.plans.set(id, persisted);
        return persisted;
    }

    async findById(id: string): Promise<AdminSubscriptionPlan | null> {
        return this.plans.get(id) ?? null;
    }

    async findByCode(code: string): Promise<AdminSubscriptionPlan | null> {
        const normalized = code.trim().toLowerCase();
        for (const plan of this.plans.values()) {
            if (plan.code === normalized) {
                return plan;
            }
        }
        return null;
    }

    async findAll(): Promise<AdminSubscriptionPlan[]> {
        return Array.from(this.plans.values());
    }

    async findActive(): Promise<AdminSubscriptionPlan[]> {
        return Array.from(this.plans.values()).filter((p) => p.isActive);
    }

    async updateDetails(
        id: string,
        details: AdminSubscriptionPlanDetailsUpdate
    ): Promise<AdminSubscriptionPlan | null> {
        const current = this.plans.get(id);
        if (!current) {
            return null;
        }

        const next = current.updateDetails(details);
        const stored = new AdminSubscriptionPlan({
            id,
            code: next.code,
            name: next.name,
            ...(next.description !== undefined
                ? { description: next.description }
                : {}),
            pricePaise: next.pricePaise,
            currency: next.currency,
            durationDays: next.durationDays,
            isActive: current.isActive,
            createdBy: current.createdBy,
            createdAt: current.createdAt ?? new Date(),
            updatedAt: new Date(Date.now() + this.seq++),
        });
        this.plans.set(id, stored);
        return stored;
    }

    async updateStatus(
        id: string,
        isActive: boolean
    ): Promise<AdminSubscriptionPlan | null> {
        const current = this.plans.get(id);
        if (!current) {
            return null;
        }

        const next = current.setActiveStatus(isActive);
        const stored = new AdminSubscriptionPlan({
            id,
            code: next.code,
            name: next.name,
            ...(next.description !== undefined
                ? { description: next.description }
                : {}),
            pricePaise: next.pricePaise,
            currency: next.currency,
            durationDays: next.durationDays,
            isActive: next.isActive,
            createdBy: next.createdBy,
            createdAt: current.createdAt ?? new Date(),
            updatedAt: new Date(Date.now() + this.seq++),
        });
        this.plans.set(id, stored);
        return stored;
    }

    async upsertDefaultPlanIfAbsent(
        plan: AdminSubscriptionPlan
    ): Promise<DefaultPlanUpsertResult> {
        const existing = await this.findByCode(plan.code);
        if (existing) {
            return { created: false, plan: existing };
        }

        const created = await this.create(plan);
        return { created: true, plan: created };
    }
}

function makeObjectId(suffix: string): string {
    return suffix.padStart(24, "a");
}

function createControllerSuite(seed: AdminSubscriptionPlan[] = []) {
    const repo = new InMemoryAdminSubscriptionPlanRepository(seed);
    const controller = new AdminSubscriptionPlanController(
        new CreateAdminSubscriptionPlanUseCase(repo),
        new UpdateAdminSubscriptionPlanUseCase(repo),
        new UpdateAdminSubscriptionPlanStatusUseCase(repo),
        new GetAdminSubscriptionPlansUseCase(repo),
        new GetAdminSubscriptionPlanByIdUseCase(repo),
        new GetActiveAdminSubscriptionPlansUseCase(repo)
    );
    return { repo, controller };
}

function createMockRes() {
    let statusCode = 200;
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
        getBody: () => body as Record<string, unknown>,
    };
}

function runMiddleware(
    mw: (req: Request, res: Response, next: NextFunction) => unknown,
    req: Request,
    res: Response
): Promise<unknown> {
    return new Promise((resolve) => {
        const next: NextFunction = (err?: unknown) => resolve(err);
        Promise.resolve(mw(req, res, next)).catch(resolve);
    });
}

// =========================================================================
// 29.1 Domain Entity Tests
// =========================================================================

test("29.1 Domain: validates monthly, yearly, and custom plans and rejects invalid invariants", () => {
    const monthly = new AdminSubscriptionPlan({
        code: "  MONTHLY ",
        name: " Monthly Plan ",
        description: " 30 days of Admin access ",
        pricePaise: 99900,
        currency: "INR",
        durationDays: 30,
        isActive: true,
        createdBy: null,
    });
    assert.equal(monthly.code, "monthly");
    assert.equal(monthly.name, "Monthly Plan");
    assert.equal(monthly.description, "30 days of Admin access");
    assert.equal(monthly.pricePaise, 99900);
    assert.equal(monthly.durationDays, 30);

    const yearly = new AdminSubscriptionPlan({
        code: "yearly",
        name: "Yearly Plan",
        pricePaise: 999900,
        currency: "INR",
        durationDays: 365,
        isActive: true,
        createdBy: null,
    });
    assert.equal(yearly.pricePaise, 999900);

    const custom = new AdminSubscriptionPlan({
        code: "Six-Month-Pro",
        name: "Six Month Plan",
        pricePaise: 499900,
        currency: "INR",
        durationDays: 180,
        isActive: false,
        createdBy: makeObjectId("1"),
    });
    assert.equal(custom.code, "six-month-pro");
    assert.equal(custom.isActive, false);

    // Invalid codes
    for (const badCode of ["", "   ", "a", "bad code", "bad_code", "-bad"]) {
        assert.throws(
            () =>
                new AdminSubscriptionPlan({
                    code: badCode,
                    name: "Valid",
                    pricePaise: 100,
                    currency: "INR",
                    durationDays: 30,
                    isActive: true,
                    createdBy: null,
                }),
            DomainError
        );
    }

    // Invalid names
    for (const badName of ["", "   ", "A"]) {
        assert.throws(
            () =>
                new AdminSubscriptionPlan({
                    code: "quarterly",
                    name: badName,
                    pricePaise: 100,
                    currency: "INR",
                    durationDays: 90,
                    isActive: true,
                    createdBy: null,
                }),
            DomainError
        );
    }

    // Invalid prices (0, negative, fractional, NaN, Infinity, unsafe int)
    for (const badPrice of [
        0,
        -100,
        999.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.MAX_SAFE_INTEGER + 1,
    ]) {
        assert.throws(
            () =>
                new AdminSubscriptionPlan({
                    code: "quarterly",
                    name: "Quarterly",
                    pricePaise: badPrice,
                    currency: "INR",
                    durationDays: 90,
                    isActive: true,
                    createdBy: null,
                }),
            DomainError
        );
    }

    // Invalid durations (0, negative, fractional, NaN, > 36500)
    for (const badDuration of [
        0,
        -30,
        30.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        36501,
    ]) {
        assert.throws(
            () =>
                new AdminSubscriptionPlan({
                    code: "quarterly",
                    name: "Quarterly",
                    pricePaise: 10000,
                    currency: "INR",
                    durationDays: badDuration,
                    isActive: true,
                    createdBy: null,
                }),
            DomainError
        );
    }

    // Invalid currency & isActive
    assert.throws(
        () =>
            new AdminSubscriptionPlan({
                code: "quarterly",
                name: "Quarterly",
                pricePaise: 10000,
                currency: "USD" as "INR",
                durationDays: 90,
                isActive: true,
                createdBy: null,
            }),
        DomainError
    );

    assert.throws(
        () =>
            new AdminSubscriptionPlan({
                code: "quarterly",
                name: "Quarterly",
                pricePaise: 10000,
                currency: "INR",
                durationDays: 90,
                isActive: "false" as unknown as boolean,
                createdBy: null,
            }),
        DomainError
    );

    // State mutations preserve code, currency, createdBy
    const updated = monthly.updateDetails({
        name: "Monthly Plus",
        pricePaise: 129900,
        clearDescription: true,
    });
    assert.equal(updated.code, "monthly");
    assert.equal(updated.currency, "INR");
    assert.equal(updated.name, "Monthly Plus");
    assert.equal(updated.pricePaise, 129900);
    assert.equal(updated.description, undefined);

    const deactivated = updated.deactivate();
    assert.equal(deactivated.isActive, false);
    assert.equal(deactivated.activate().isActive, true);
});

// =========================================================================
// 29.2 Create Plan Use Case Tests
// =========================================================================

test("29.2 CreateAdminSubscriptionPlanUseCase handles success, defaults, duplicates, validation, and races", async () => {
    const repo = new InMemoryAdminSubscriptionPlanRepository();
    const useCase = new CreateAdminSubscriptionPlanUseCase(repo);
    const superAdminId = makeObjectId("99");

    const created = await useCase.execute(
        {
            code: " Quarterly ",
            name: " Quarterly Plan ",
            description: " 90 days access ",
            pricePaise: 249900,
            durationDays: 90,
        },
        superAdminId
    );

    assert.equal(created.code, "quarterly");
    assert.equal(created.name, "Quarterly Plan");
    assert.equal(created.description, "90 days access");
    assert.equal(created.pricePaise, 249900);
    assert.equal(created.currency, "INR");
    assert.equal(created.durationDays, 90);
    assert.equal(created.isActive, true);
    assert.equal(created.createdBy, superAdminId);

    // Duplicate code -> 409 AppError
    await assert.rejects(
        () =>
            useCase.execute(
                {
                    code: "quarterly",
                    name: "Another Name",
                    pricePaise: 300000,
                    durationDays: 90,
                },
                superAdminId
            ),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === HttpStatusCode.CONFILCT
    );

    // Invalid price/string conversion rejection
    await assert.rejects(
        () =>
            useCase.execute(
                {
                    code: "weekly",
                    name: "Weekly",
                    pricePaise: "49900",
                    durationDays: 7,
                },
                superAdminId
            ),
        BadRequest
    );

    // Concurrent duplicate-key race
    repo.simulateCreateDuplicateKeyRace = true;
    await assert.rejects(
        () =>
            useCase.execute(
                {
                    code: "weekly",
                    name: "Weekly",
                    pricePaise: 49900,
                    durationDays: 7,
                },
                superAdminId
            ),
        (err: unknown) =>
            err instanceof AppError &&
            err.statusCode === HttpStatusCode.CONFILCT
    );
});

// =========================================================================
// 29.3 & 29.4 Update & Status Use Cases Tests
// =========================================================================

test("29.3 & 29.4 UpdateAdminSubscriptionPlan & Status handle allowed updates, immutability, empty/missing/repeated statuses", async () => {
    const planId = makeObjectId("10");
    const repo = new InMemoryAdminSubscriptionPlanRepository([
        new AdminSubscriptionPlan({
            id: planId,
            code: "monthly",
            name: "Monthly Plan",
            description: "Initial desc",
            pricePaise: 99900,
            currency: "INR",
            durationDays: 30,
            isActive: true,
            createdBy: null,
        }),
    ]);

    const updateUseCase = new UpdateAdminSubscriptionPlanUseCase(repo);
    const statusUseCase = new UpdateAdminSubscriptionPlanStatusUseCase(repo);

    // Individual & multi-field updates + clearing description
    const renamed = await updateUseCase.execute(planId, {
        name: "Pro Monthly",
        pricePaise: 129900,
        durationDays: 31,
        description: "Updated",
    });
    assert.equal(renamed.name, "Pro Monthly");
    assert.equal(renamed.pricePaise, 129900);
    assert.equal(renamed.durationDays, 31);
    assert.equal(renamed.description, "Updated");

    const clearedDesc = await updateUseCase.execute(planId, {
        description: "   ",
    });
    assert.equal(clearedDesc.description, undefined);

    // Missing plan -> 404
    await assert.rejects(
        () => updateUseCase.execute(makeObjectId("999"), { name: "Missing" }),
        NotfoundError
    );

    // Invalid ID, invalid price, empty update, immutable fields
    await assert.rejects(
        () => updateUseCase.execute("not-an-object-id", { name: "Test" }),
        BadRequest
    );
    await assert.rejects(
        () => updateUseCase.execute(planId, {}),
        BadRequest
    );
    await assert.rejects(
        () => updateUseCase.execute(planId, { pricePaise: 0 }),
        BadRequest
    );
    await assert.rejects(
        () => updateUseCase.execute(planId, { code: "hacked" }),
        BadRequest
    );
    await assert.rejects(
        () => updateUseCase.execute(planId, { currency: "USD" }),
        BadRequest
    );

    // Deactivate & repeat deactivate
    const deactivated = await statusUseCase.execute(planId, {
        isActive: false,
    });
    assert.equal(deactivated.isActive, false);

    const repeatedDeactivate = await statusUseCase.execute(planId, {
        isActive: false,
    });
    assert.equal(repeatedDeactivate.isActive, false);

    // Activate & repeat activate
    const activated = await statusUseCase.execute(planId, { isActive: true });
    assert.equal(activated.isActive, true);
    const repeatedActivate = await statusUseCase.execute(planId, {
        isActive: true,
    });
    assert.equal(repeatedActivate.isActive, true);

    // Missing plan & non-boolean status
    await assert.rejects(
        () => statusUseCase.execute(makeObjectId("888"), { isActive: false }),
        NotfoundError
    );
    await assert.rejects(
        () => statusUseCase.execute(planId, { isActive: "false" }),
        BadRequest
    );
});

// =========================================================================
// 29.5 Retrieval Use Cases Tests
// =========================================================================

test("29.5 Retrieval use cases return deterministic ordering, filter active plans, and strip internal metadata", async () => {
    const emptyRepo = new InMemoryAdminSubscriptionPlanRepository();
    assert.deepEqual(
        await new GetActiveAdminSubscriptionPlansUseCase(emptyRepo).execute(),
        []
    );

    const idYearly = makeObjectId("2");
    const idMonthly = makeObjectId("1");
    const idCustomInactive = makeObjectId("3");

    const repo = new InMemoryAdminSubscriptionPlanRepository([
        new AdminSubscriptionPlan({
            id: idYearly,
            code: "yearly",
            name: "Yearly Plan",
            pricePaise: 999900,
            currency: "INR",
            durationDays: 365,
            isActive: true,
            createdBy: makeObjectId("7"),
        }),
        new AdminSubscriptionPlan({
            id: idCustomInactive,
            code: "quarterly",
            name: "Quarterly Plan",
            pricePaise: 249900,
            currency: "INR",
            durationDays: 90,
            isActive: false,
            createdBy: makeObjectId("7"),
        }),
        new AdminSubscriptionPlan({
            id: idMonthly,
            code: "monthly",
            name: "Monthly Plan",
            pricePaise: 99900,
            currency: "INR",
            durationDays: 30,
            isActive: true,
            createdBy: null,
        }),
    ]);

    const allPlans = await new GetAdminSubscriptionPlansUseCase(repo).execute();
    assert.deepEqual(
        allPlans.map((p) => p.code),
        ["monthly", "quarterly", "yearly"]
    );

    const one = await new GetAdminSubscriptionPlanByIdUseCase(repo).execute(
        idYearly
    );
    assert.equal(one.code, "yearly");

    await assert.rejects(
        () =>
            new GetAdminSubscriptionPlanByIdUseCase(repo).execute(
                makeObjectId("404")
            ),
        NotfoundError
    );

    const activePlans = await new GetActiveAdminSubscriptionPlansUseCase(
        repo
    ).execute();
    assert.deepEqual(
        activePlans.map((p) => p.code),
        ["monthly", "yearly"]
    );
    for (const activePlan of activePlans) {
        assert.equal("createdBy" in activePlan, false);
        assert.equal("isActive" in activePlan, false);
    }
});

// =========================================================================
// 29.6 Authorization & Route Guard Tests
// =========================================================================

test("29.6 Authorization enforces Super Admin on management routes and authenticated User on active plan listing", async () => {
    const users = new Map<string, User>([
        [
            makeObjectId("1"),
            new User(
                "Super Admin",
                "sa@test.com",
                "9000000001",
                "hash",
                ["superadmin"],
                makeObjectId("1"),
                undefined,
                "LOCAL",
                "active",
                "superadmin"
            ),
        ],
        [
            makeObjectId("2"),
            new User(
                "Normal User",
                "u@test.com",
                "9000000002",
                "hash",
                ["user"],
                makeObjectId("2"),
                undefined,
                "LOCAL",
                "active",
                "user"
            ),
        ],
        [
            makeObjectId("3"),
            new User(
                "Mechanic",
                "m@test.com",
                "9000000003",
                "hash",
                ["user", "mechanic"],
                makeObjectId("3"),
                undefined,
                "LOCAL",
                "active",
                "mechanic"
            ),
        ],
        [
            makeObjectId("4"),
            new User(
                "Admin",
                "a@test.com",
                "9000000004",
                "hash",
                ["user", "admin"],
                makeObjectId("4"),
                undefined,
                "LOCAL",
                "active",
                "admin"
            ),
        ],
        [
            makeObjectId("5"),
            new User(
                "Dormant SA",
                "dsa@test.com",
                "9000000005",
                "hash",
                ["user", "superadmin"],
                makeObjectId("5"),
                undefined,
                "LOCAL",
                "active",
                "user"
            ),
        ],
        [
            makeObjectId("6"),
            new User(
                "Blocked SA",
                "bsa@test.com",
                "9000000006",
                "hash",
                ["superadmin"],
                makeObjectId("6"),
                undefined,
                "LOCAL",
                "blocked",
                "superadmin"
            ),
        ],
    ]);

    const userRepo = {
        async findById(id: string) {
            return users.get(id) ?? null;
        },
    } as unknown as IUserRepository;

    const tokenService = {
        verifyAccessToken(token: string) {
            return {
                userId: token,
                email: "",
                roles: [],
                activeRole: "user" as UserRole,
            };
        },
    } as unknown as ITokenService;

    const authMw = authMiddleware(tokenService, userRepo);
    const superAdminMw = authorizeRoles("superadmin");

    // Verify route registration & middleware wiring without triggering container env side-effects
    const testDir = path.dirname(fileURLToPath(import.meta.url));
    const srcRoot = path.resolve(testDir, "../src");
    const superAdminRoutesSrc = fs.readFileSync(
        path.join(srcRoot, "presentation/routes/superAdminRoutes.ts"),
        "utf8"
    );
    const planRoutesSrc = fs.readFileSync(
        path.join(
            srcRoot,
            "presentation/routes/adminSubscriptionPlanRoutes.ts"
        ),
        "utf8"
    );
    const appSrc = fs.readFileSync(path.join(srcRoot, "app.ts"), "utf8");

    assert.match(appSrc, /app\.use\(['"]\/api\/superadmin['"],\s*superadminRouter\)/);
    assert.match(
        appSrc,
        /app\.use\(['"]\/api\/admin-subscriptions['"],\s*adminSubscriptionPlanRouter\)/
    );
    assert.doesNotMatch(superAdminRoutesSrc, /\.delete\s*\(/);
    assert.match(
        superAdminRoutesSrc,
        /superadminRouter\.post\(\s*["']\/subscription-plans["'],\s*auth,\s*authorizeRoles\(["']superadmin["']\)/
    );
    assert.match(
        superAdminRoutesSrc,
        /superadminRouter\.get\(\s*["']\/subscription-plans["'],\s*auth,\s*authorizeRoles\(["']superadmin["']\)/
    );
    assert.match(
        superAdminRoutesSrc,
        /superadminRouter\.get\(\s*["']\/subscription-plans\/:id["'],\s*auth,\s*authorizeRoles\(["']superadmin["']\)/
    );
    assert.match(
        superAdminRoutesSrc,
        /superadminRouter\.patch\(\s*["']\/subscription-plans\/:id["'],\s*auth,\s*authorizeRoles\(["']superadmin["']\)/
    );
    assert.match(
        superAdminRoutesSrc,
        /superadminRouter\.patch\(\s*["']\/subscription-plans\/:id\/status["'],\s*auth,\s*authorizeRoles\(["']superadmin["']\)/
    );
    assert.match(
        planRoutesSrc,
        /adminSubscriptionPlanRouter\.get\(\s*["']\/plans["'],\s*auth,/
    );
    assert.doesNotMatch(planRoutesSrc, /authorizeRoles\(["']admin["']\)/);

    // Unauthenticated
    const unauthErr = await runMiddleware(
        authMw,
        { cookies: {}, headers: {} } as unknown as Request,
        createMockRes().res
    );
    assert.ok(unauthErr instanceof UnauthorizedError);

    // Blocked superadmin rejected by authMiddleware
    const blockedErr = await runMiddleware(
        authMw,
        {
            cookies: { accessToken: makeObjectId("6") },
            headers: {},
        } as unknown as Request,
        createMockRes().res
    );
    assert.ok(blockedErr instanceof ForbiddenError);

    // User, Mechanic, Admin, and activeRole="user" dormant SuperAdmin rejected by authorizeRoles("superadmin")
    for (const id of [
        makeObjectId("2"),
        makeObjectId("3"),
        makeObjectId("4"),
        makeObjectId("5"),
    ]) {
        const req = {
            cookies: { accessToken: id },
            headers: {},
        } as unknown as Request;
        const authErr = await runMiddleware(authMw, req, createMockRes().res);
        assert.equal(authErr, undefined);
        const roleErr = await runMiddleware(
            superAdminMw,
            req,
            createMockRes().res
        );
        assert.ok(roleErr instanceof ForbiddenError);
    }

    // Active Super Admin passes both middlewares and creates plan via controller
    const saReq = {
        cookies: { accessToken: makeObjectId("1") },
        headers: {},
        body: {
            code: "quarterly",
            name: "Quarterly Plan",
            pricePaise: 249900,
            durationDays: 90,
        },
        params: {},
    } as unknown as Request;

    assert.equal(await runMiddleware(authMw, saReq, createMockRes().res), undefined);
    assert.equal(
        await runMiddleware(superAdminMw, saReq, createMockRes().res),
        undefined
    );

    const { controller } = createControllerSuite();
    const createRes = createMockRes();
    await controller.createPlan(saReq, createRes.res);
    assert.equal(createRes.getStatus(), HttpStatusCode.CREATED);
    assert.equal(createRes.getBody().success, true);

    // Normal User passes authMw and fetches active plans
    const userReq = {
        cookies: { accessToken: makeObjectId("2") },
        headers: {},
    } as unknown as Request;
    assert.equal(
        await runMiddleware(authMw, userReq, createMockRes().res),
        undefined
    );
    const activeRes = createMockRes();
    await controller.getActivePlans(userReq, activeRes.res);
    assert.equal(activeRes.getStatus(), HttpStatusCode.OK);
    const listData = activeRes.getBody().data as Array<Record<string, unknown>>;
    assert.equal(listData.length, 1);
});

// =========================================================================
// 29.7 Security, Mass-Assignment & Mongo Repository / Schema Tests
// =========================================================================

test("29.7 Security & Mongo repo enforce mass-assignment protection, schema constraints, and atomic updates", async () => {
    // Verify schema unique index & immutable definitions without touching live DB
    const indexes = AdminSubscriptionPlanModel.schema.indexes();
    assert.ok(
        indexes.some(([fields, opts]) => fields.code === 1 && opts?.unique === true)
    );
    assert.equal(AdminSubscriptionPlanModel.schema.path("code").options.immutable, true);
    assert.equal(
        AdminSubscriptionPlanModel.schema.path("currency").options.immutable,
        true
    );
    assert.equal(
        AdminSubscriptionPlanModel.schema.path("createdBy").options.immutable,
        true
    );

    const { controller } = createControllerSuite();

    // Client attempts to inject createdBy / currency / extra fields
    for (const maliciousPayload of [
        {
            code: "monthly",
            name: "Monthly",
            pricePaise: 99900,
            durationDays: 30,
            createdBy: makeObjectId("777"),
        },
        {
            code: "monthly",
            name: "Monthly",
            pricePaise: 99900,
            durationDays: 30,
            currency: "USD",
        },
        {
            code: "monthly",
            name: "Monthly",
            pricePaise: 99900,
            durationDays: 30,
            arbitraryField: "injected",
        },
    ]) {
        const req = {
            user: { userId: makeObjectId("1") },
            body: maliciousPayload,
        } as unknown as Request;

        await assert.rejects(
            () => controller.createPlan(req, createMockRes().res),
            BadRequest
        );
    }

    // Mongo repository E11000 handling & atomic $set verification with mocked Model
    const mongoRepo = new MongoAdminSubscriptionPlanRepository();
    const origCreate = AdminSubscriptionPlanModel.create;
    const origFindByIdAndUpdate = AdminSubscriptionPlanModel.findByIdAndUpdate;
    const capturedUpdates: Array<Record<string, unknown>> = [];

    (AdminSubscriptionPlanModel as unknown as Record<string, unknown>).create =
        async () => {
            throw {
                code: 11000,
                message: "E11000 duplicate key error collection: secret_db.plans",
            };
        };

    (
        AdminSubscriptionPlanModel as unknown as Record<string, unknown>
    ).findByIdAndUpdate = (
        _id: string,
        update: Record<string, unknown>
    ) => {
        capturedUpdates.push(update);
        return {
            lean: () => ({
                exec: async () => ({
                    _id: new Types.ObjectId(makeObjectId("5")),
                    code: "monthly",
                    name: "New Name",
                    pricePaise: 129900,
                    currency: "INR",
                    durationDays: 30,
                    isActive: true,
                    createdBy: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                }),
            }),
        };
    };

    try {
        await assert.rejects(
            () =>
                mongoRepo.create(
                    new AdminSubscriptionPlan({
                        code: "monthly",
                        name: "Monthly Plan",
                        pricePaise: 99900,
                        currency: "INR",
                        durationDays: 30,
                        isActive: true,
                        createdBy: null,
                    })
                ),
            (err: unknown) =>
                err instanceof AppError &&
                err.statusCode === HttpStatusCode.CONFILCT &&
                !err.message.includes("secret_db")
        );

        await mongoRepo.updateDetails(makeObjectId("5"), {
            name: "New Name",
            pricePaise: 129900,
        });
        assert.deepEqual(capturedUpdates[0], {
            $set: { name: "New Name", pricePaise: 129900 },
        });

        await mongoRepo.updateStatus(makeObjectId("5"), false);
        assert.deepEqual(capturedUpdates[1], {
            $set: { isActive: false },
        });
    } finally {
        (AdminSubscriptionPlanModel as unknown as Record<string, unknown>).create =
            origCreate;
        (
            AdminSubscriptionPlanModel as unknown as Record<string, unknown>
        ).findByIdAndUpdate = origFindByIdAndUpdate;
    }
});

// =========================================================================
// 29.8 Default Plan Initialization Tests
// =========================================================================

test("29.8 Default initializer creates monthly and yearly once and preserves modified/deactivated/custom plans", async () => {
    const repo = new InMemoryAdminSubscriptionPlanRepository();

    // First run creates monthly (99900/30d) & yearly (999900/365d)
    const firstRun = await ensureDefaultAdminSubscriptionPlans(repo);
    assert.deepEqual(firstRun.createdCodes, ["monthly", "yearly"]);
    assert.deepEqual(firstRun.existingCodes, []);

    const monthly = await repo.findByCode("monthly");
    const yearly = await repo.findByCode("yearly");
    assert.ok(monthly?.id);
    assert.ok(yearly?.id);
    assert.equal(monthly.pricePaise, DEFAULT_ADMIN_SUBSCRIPTION_PLANS[0]?.pricePaise);
    assert.equal(monthly.durationDays, 30);
    assert.equal(monthly.createdBy, null);
    assert.equal(yearly.pricePaise, DEFAULT_ADMIN_SUBSCRIPTION_PLANS[1]?.pricePaise);
    assert.equal(yearly.durationDays, 365);

    // Super Admin modifies monthly price & name, deactivates yearly, and adds custom plan
    await repo.updateDetails(monthly.id, {
        name: "Custom Monthly",
        pricePaise: 129900,
    });
    await repo.updateStatus(yearly.id, false);
    await repo.create(
        new AdminSubscriptionPlan({
            code: "quarterly",
            name: "Quarterly Plan",
            pricePaise: 249900,
            currency: "INR",
            durationDays: 90,
            isActive: true,
            createdBy: makeObjectId("1"),
        })
    );

    // Re-running initializer preserves all edits and deactivated status
    const secondRun = await ensureDefaultAdminSubscriptionPlans(repo);
    assert.deepEqual(secondRun.createdCodes, []);
    assert.deepEqual(secondRun.existingCodes, ["monthly", "yearly"]);

    const monthlyAfter = await repo.findByCode("monthly");
    const yearlyAfter = await repo.findByCode("yearly");
    const quarterlyAfter = await repo.findByCode("quarterly");
    assert.equal(monthlyAfter?.pricePaise, 129900);
    assert.equal(monthlyAfter?.name, "Custom Monthly");
    assert.equal(yearlyAfter?.isActive, false);
    assert.equal(quarterlyAfter?.code, "quarterly");
    assert.equal((await repo.findAll()).length, 3);
});

test("29.8 MongoAdminSubscriptionPlanRepository.upsertDefaultPlanIfAbsent survives concurrent E11000 race safely", async () => {
    const mongoRepo = new MongoAdminSubscriptionPlanRepository();
    const origUpdateOne = AdminSubscriptionPlanModel.updateOne;
    const origFindOne = AdminSubscriptionPlanModel.findOne;

    (AdminSubscriptionPlanModel as unknown as Record<string, unknown>).updateOne =
        () => ({
            exec: async () => {
                throw { code: 11000 };
            },
        });
    (AdminSubscriptionPlanModel as unknown as Record<string, unknown>).findOne =
        () => ({
            lean: () => ({
                exec: async () => ({
                    _id: new Types.ObjectId(makeObjectId("1")),
                    code: "monthly",
                    name: "Existing Edited Monthly",
                    pricePaise: 129900,
                    currency: "INR",
                    durationDays: 30,
                    isActive: true,
                    createdBy: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                }),
            }),
        });

    try {
        const result = await mongoRepo.upsertDefaultPlanIfAbsent(
            new AdminSubscriptionPlan({
                code: "monthly",
                name: "Monthly Plan",
                pricePaise: 99900,
                currency: "INR",
                durationDays: 30,
                isActive: true,
                createdBy: null,
            })
        );
        assert.equal(result.created, false);
        assert.equal(result.plan.pricePaise, 129900);
        assert.equal(result.plan.name, "Existing Edited Monthly");
    } finally {
        (
            AdminSubscriptionPlanModel as unknown as Record<string, unknown>
        ).updateOne = origUpdateOne;
        (AdminSubscriptionPlanModel as unknown as Record<string, unknown>).findOne =
            origFindOne;
    }
});
