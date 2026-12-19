import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { BlockUserUseCase } from "../src/application/useCase/admin/BlockUserUseCase.js";
import { UnblockUserUseCase } from "../src/application/useCase/admin/UnblockUserUseCase.js";
import { UpdateMechanicCategoryStatusUseCase } from "../src/application/useCase/admin/UpdateMechanicCategoryStatusUseCase.js";
import { GoogleLoginUseCase } from "../src/application/useCase/auth/GoogleLoginUseCase.js";
import { RegisterUserUseCase } from "../src/application/useCase/auth/RegisterUserUseCase.js";
import { SwitchActiveRoleUseCase } from "../src/application/useCase/auth/SwitchActiveRoleUseCase.js";
import { VerifyOtpUseCase } from "../src/application/useCase/auth/VerifyOtpUseCase.js";
import { UploadMediaUseCase } from "../src/application/useCase/media/UploadMediaUseCase.js";
import { SaveMechanicDraftUseCase } from "../src/application/useCase/mechanic/SaveMechanicApplicaitonDraftuseCase.js";
import { DeleteVehicleUseCase } from "../src/application/useCase/vehicle/DeleteVehicleUseCase.js";
import { GetVehicleByIdUseCase } from "../src/application/useCase/vehicle/GetVehicleByIdUseCase.js";
import { UpdateVehicleUseCase } from "../src/application/useCase/vehicle/UpdatevehicleUseCase.js";
import { MechanicApplicationValidator } from "../src/application/validators/MechanicApplicationValidaor.js";
import { RegisterUserValidator } from "../src/application/validators/RegisterUserValidator.js";
import type { IFileStorageService } from "../src/application/contracts/IFileStorageService.js";
import type { IGoogleAuthService } from "../src/application/contracts/IGoogleAuthService.js";
import type { IOtpService } from "../src/application/contracts/IOtpService.js";
import type { IPasswordHasher } from "../src/application/contracts/IPasswordHasher.js";
import type { ITokenService } from "../src/application/contracts/ITokenService.js";
import type { IMechanicCategoryRepository } from "../src/domain/repositories/admin/IMechanicCategoryRepository.js";
import type { IMechanicApplicationRepository } from "../src/domain/repositories/IMechanicApplicationRepository.js";
import type { IMediaRepository } from "../src/domain/repositories/IMediaRepository.js";
import type { IOtpRepository } from "../src/domain/repositories/IOtpRepository.js";
import type { IPendingRegistrationRepository } from "../src/domain/repositories/IPendingRegistration.js";
import type { IUserRepository } from "../src/domain/repositories/IUserRepository.js";
import type { IVehicleRepository } from "../src/domain/repositories/IVehicleRepository.js";
import { MechanicCategory } from "../src/domain/User/entities/MechanicCategory.js";
import { Media } from "../src/domain/User/entities/Media.js";
import { Otp } from "../src/domain/User/entities/Otp.js";
import { PendingRegistration } from "../src/domain/User/entities/PendingRegistration.js";
import { User, type UserRole } from "../src/domain/User/entities/User.js";
import { Vehicle } from "../src/domain/vehilce/Vehilce.js";
import {
    ADMIN_MONITORING_ROOM,
    SocketAdminJobMonitorNotifier,
    buildAdminSocketRoom,
    buildUserSocketRoom,
} from "../src/infrastructure/services/SocketAdminJobMonitorNotifier.js";
import { AdminController } from "../src/presentation/controllers/admin/AdminController.js";
import { UploadMediaController } from "../src/presentation/controllers/UploadMediaController.js";
import { CreateVehicleController } from "../src/presentation/controllers/vehicleController/CreateVehicleController.js";
import { authMiddleware } from "../src/presentation/middlewares/authMiddleware.js";
import { authorizeRoles } from "../src/presentation/middlewares/authorizationMiddleware.js";
import { socketAuthMiddleware } from "../src/presentation/middlewares/SocketAuthMiddleware.js";
import { AdminTrackingSocketHandler } from "../src/presentation/socket/AdminTrackingSocketHandler.js";
import { BadRequest } from "../src/shared/errors/BadRequestError.js";
import { ConflictError } from "../src/shared/errors/ConflitError.js";
import { ForbiddenError } from "../src/shared/errors/ForbiddenError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

function createInMemoryUserRepo(seedUsers: User[] = []): IUserRepository {
    const users = new Map<string, User>();
    for (const u of seedUsers) {
        if (u.userId) users.set(u.userId, u);
    }
    let seq = seedUsers.length + 1;

    return {
        async save(user: User) {
            const id = user.userId ?? `user-${seq++}`;
            const stored = new User(
                user.fullName,
                user.email,
                user.phoneNumber,
                user.getpassword(),
                [...user.roles],
                id,
                user.googleId,
                user.authProvider,
                user.status,
                user.activeRole
            );
            users.set(id, stored);
            return stored;
        },
        async findbyemail(email: string) {
            return Array.from(users.values()).find((u) => u.email === email) ?? null;
        },
        async findAll() {
            return Array.from(users.values());
        },
        async createGoogleUser(data) {
            const id = `google-user-${seq++}`;
            const stored = new User(
                data.fullName,
                data.email,
                "",
                undefined,
                ["user"],
                id,
                data.googleId,
                "GOOGLE",
                "active",
                "user"
            );
            users.set(id, stored);
            return stored;
        },
        async findById(userId: string) {
            return users.get(userId) ?? null;
        },
        async updateStatus(userId: string, status) {
            const existing = users.get(userId);
            if (!existing) return null;
            existing.status = status;
            return existing;
        },
        async updatePassword() {
            return null;
        },
        async addRole(userId: string, role: UserRole) {
            const existing = users.get(userId);
            if (!existing) return null;
            if (!existing.roles.includes(role)) {
                existing.roles.push(role);
            }
            return existing;
        },
        async updateActiveRole(userId: string, activeRole: UserRole) {
            const existing = users.get(userId);
            if (!existing || !existing.roles.includes(activeRole)) return null;
            existing.activeRole = activeRole;
            return existing;
        },
        async findByIds(ids: string[]) {
            return ids.map((id) => users.get(id)).filter((u): u is User => Boolean(u));
        },
        async findIdsByNameSearch() {
            return [];
        },
    };
}

function runAuthChain(
    middleware: ReturnType<typeof authorizeRoles>,
    user?: { userId: string; roles: UserRole[]; activeRole: UserRole }
): Promise<unknown> {
    return new Promise((resolve) => {
        middleware(
            { ...(user ? { user } : {}) } as never,
            {} as never,
            (err?: unknown) => resolve(err ?? null)
        );
    });
}

test("Route guards enforce Admin on category status, user/mechanic on mechanic media, and user on vehicles while keeping GET categories shared", () => {
    const adminRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/adminRoutes.ts"),
        "utf8"
    );
    const mechanicRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/mechanicRoutes.ts"),
        "utf8"
    );
    const vehicleRoutesSrc = fs.readFileSync(
        path.join(backendRoot, "src/presentation/routes/vehicleRoutes.ts"),
        "utf8"
    );

    assert.match(
        adminRoutesSrc,
        /adminRouter\.patch\(\s*['"]\/mechanic-categories\/:id\/status['"]\s*,\s*auth\s*,\s*authorizeRoles\(\s*['"]admin['"]\s*\)/
    );
    assert.match(
        adminRoutesSrc,
        /adminRouter\.get\(\s*['"]\/mechanic-categories['"]\s*,\s*auth\s*,\s*asyncHandler\(mechaniccategoryController\.getAll\)/
    );
    assert.match(
        mechanicRoutesSrc,
        /mechanicRouter\.post\(\s*['"]\/media\/upload['"]\s*,\s*auth\s*,\s*authorizeRoles\(\s*['"]user['"]\s*,\s*['"]mechanic['"]\s*\)/
    );
    assert.match(
        vehicleRoutesSrc,
        /vehilceRouter\.get\(\s*['"]\/getvehicles['"]\s*,\s*auth\s*,\s*authorizeRoles\(\s*['"]user['"]\s*\)/
    );
    assert.match(
        vehicleRoutesSrc,
        /vehilceRouter\.get\(\s*['"]\/:vehicleId['"]\s*,\s*auth\s*,\s*authorizeRoles\(\s*['"]user['"]\s*\)/
    );
    assert.match(
        vehicleRoutesSrc,
        /vehilceRouter\.patch\(\s*['"]\/:vehicleId['"]\s*,\s*auth\s*,\s*authorizeRoles\(\s*['"]user['"]\s*\)/
    );
    assert.match(
        vehicleRoutesSrc,
        /vehilceRouter\.delete\(\s*['"]\/:vehicleId['"]\s*,\s*auth\s*,\s*authorizeRoles\(\s*['"]user['"]\s*\)/
    );
    assert.match(
        vehicleRoutesSrc,
        /vehilceRouter\.post\(\s*['"]\/create['"]\s*,\s*auth\s*,\s*authorizeRoles\(\s*['"]user['"]\s*\)/
    );
});

test("Issue 1: Mechanic category status update rejects user/mechanic and permits admin while preserving shared category listing", async () => {
    assert.ok(
        (await runAuthChain(authorizeRoles("admin"), {
            userId: "u1",
            roles: ["user"],
            activeRole: "user",
        })) instanceof ForbiddenError
    );
    assert.ok(
        (await runAuthChain(authorizeRoles("admin"), {
            userId: "m1",
            roles: ["user", "mechanic"],
            activeRole: "mechanic",
        })) instanceof ForbiddenError
    );
    assert.equal(
        await runAuthChain(authorizeRoles("admin"), {
            userId: "a1",
            roles: ["admin"],
            activeRole: "admin",
        }),
        null
    );

    const category = new MechanicCategory({
        id: "cat-1",
        name: "Engine",
        slug: "engine",
        subcategories: [],
        isActive: true,
    });
    const fakeRepo: Partial<IMechanicCategoryRepository> = {
        async findById(id) {
            return id === "cat-1" ? category : null;
        },
        async updateStatus(_id, isActive) {
            return new MechanicCategory({
                id: "cat-1",
                name: "Engine",
                slug: "engine",
                subcategories: [],
                isActive,
            });
        },
    };
    const uc = new UpdateMechanicCategoryStatusUseCase(
        fakeRepo as IMechanicCategoryRepository
    );
    const updated = await uc.execute("cat-1", false);
    assert.equal(updated.isActive, false);
});

test("Issue 2: Mechanic media upload enforces ownership from authenticated identity, blocks public media injection, and validates draft media keys", async () => {
    const uploadedFolders: string[] = [];
    const createdPublicMedia: Media[] = [];

    const storage: IFileStorageService = {
        async upload(_buf, folder) {
            uploadedFolders.push(folder);
            return `${folder}/12345`;
        },
        async getUrl(key) {
            return `https://signed.local/${key}`;
        },
        async delete() {},
    };
    const mediaRepo: IMediaRepository = {
        async create(media) {
            createdPublicMedia.push(media);
            return media;
        },
        async findById() {
            return null;
        },
        async findAll() {
            return createdPublicMedia;
        },
        async findActivePublic() {
            return createdPublicMedia.filter((m) => m.isActive);
        },
        async findActiveBySlot() {
            return null;
        },
        async updateWithVersion() {
            return null;
        },
        async replaceFileWithVersion() {
            return null;
        },
        async countByFileKey() {
            return 0;
        },
        async delete() {},
    };

    const useCase = new UploadMediaUseCase(mediaRepo, storage);
    const controller = new UploadMediaController(
        useCase,
        { async execute() { return []; } },
        { async execute() {} },
        storage
    );

    assert.ok(
        (await runAuthChain(authorizeRoles("user", "mechanic"), {
            userId: "admin-1",
            roles: ["admin"],
            activeRole: "admin",
        })) instanceof ForbiddenError
    );
    assert.equal(
        await runAuthChain(authorizeRoles("user", "mechanic"), {
            userId: "applicant-1",
            roles: ["user"],
            activeRole: "user",
        }),
        null
    );

    let responseStatus = 0;
    let responseBody: Record<string, unknown> | undefined;
    const res = {
        status(code: number) {
            responseStatus = code;
            return res;
        },
        json(body: Record<string, unknown>) {
            responseBody = body;
            return res;
        },
    };

    let nextErr: unknown;
    await controller.handleMechanicUpload(
        {
            user: { userId: "applicant-1", roles: ["user"], activeRole: "user" },
            file: {
                buffer: Buffer.from("pdf"),
                originalname: "license.pdf",
                mimetype: "application/pdf",
                size: 3,
            },
            body: {
                section: "mechanic_verification",
                userId: "victim-mechanic-999",
                ownerId: "victim-mechanic-999",
            },
        } as never,
        res as never,
        (err?: unknown) => {
            nextErr = err;
        }
    );

    assert.equal(nextErr, undefined);
    assert.equal(responseStatus, 201);
    assert.equal(uploadedFolders[0], "mechanics/applicant-1/mechanic_verification");
    assert.equal(createdPublicMedia.length, 0);
    assert.equal(
        (responseBody?.data as Record<string, unknown>)?.uploadedBy,
        "applicant-1"
    );

    let landingErr: unknown;
    await controller.handleMechanicUpload(
        {
            user: { userId: "applicant-1", roles: ["user"], activeRole: "user" },
            file: {
                buffer: Buffer.from("img"),
                originalname: "hero.png",
                mimetype: "image/png",
                size: 3,
            },
            body: { section: "hero" },
        } as never,
        res as never,
        (err?: unknown) => {
            landingErr = err;
        }
    );
    assert.ok(landingErr instanceof BadRequest);

    // Admin media upload continues writing landing media normally
    await controller.handle(
        {
            user: { userId: "admin-1", roles: ["admin"], activeRole: "admin" },
            file: {
                buffer: Buffer.from("img"),
                originalname: "hero.png",
                mimetype: "image/png",
                size: 3,
            },
            body: { section: "hero" },
        } as never,
        res as never,
        () => {}
    );
    assert.equal(uploadedFolders[1], "landing/hero");
    assert.equal(createdPublicMedia.length, 1);

    // Draft save prevents attaching another user's uploaded mechanic fileKey
    const fakeAppRepo: IMechanicApplicationRepository = {
        async create(app) { return app; },
        async findById() { return null; },
        async findByUserId() { return null; },
        async findByUserIds() { return []; },
        async update() { return null; },
        async updateServiceLocation() { return null; },
        async findByStatus() { return []; },
    };
    const draftUc = new SaveMechanicDraftUseCase(
        fakeAppRepo,
        new MechanicApplicationValidator(),
        { async validate() {} }
    );
    await assert.rejects(
        () =>
            draftUc.execute("attacker-1", {
                documents: [
                    {
                        documentType: "license",
                        fileKey: "mechanics/victim-2/mechanic_verification/12345",
                        originalName: "license.pdf",
                        mimeType: "application/pdf",
                        verificationStatus: "pending",
                    },
                ],
            }),
        ForbiddenError
    );

    const validSaved = await draftUc.execute("applicant-1", {
        documents: [
            {
                documentType: "license",
                fileKey: "mechanics/applicant-1/mechanic_verification/12345",
                originalName: "license.pdf",
                mimeType: "application/pdf",
                verificationStatus: "pending",
            },
        ],
    });
    assert.equal(validSaved.userId, "applicant-1");
});

test("Issue 3: Vehicle endpoints prevent cross-user reads/updates/deletes and block userId mass-assignment", async () => {
    const vehicles = new Map<string, Vehicle>([
        [
            "veh-1",
            new Vehicle(
                "owner-1",
                "KL07AB1234",
                "car",
                "Hyundai",
                "i20",
                2022,
                "petrol",
                "White",
                "roadassist/vehicles/car.png",
                undefined,
                undefined,
                "veh-1"
            ),
        ],
    ]);

    const vehicleRepo: IVehicleRepository = {
        async create(v) { return v; },
        async findByUserId(userId) {
            return Array.from(vehicles.values()).filter((v) => v.userId === userId);
        },
        async findById(id) {
            return vehicles.get(id) ?? null;
        },
        async findByIds(ids) {
            return ids.map((id) => vehicles.get(id)).filter((v): v is Vehicle => Boolean(v));
        },
        async update(id, patch) {
            const current = vehicles.get(id);
            if (!current) return null;
            const merged = Object.assign(current, patch);
            vehicles.set(id, merged);
            return merged;
        },
        async delete(id) {
            return vehicles.delete(id);
        },
    };
    const storage: IFileStorageService = {
        async upload(_b, folder) { return `${folder}/1`; },
        async getUrl(key) { return `https://signed.local/${key}`; },
        async delete() {},
    };

    const getByIdUc = new GetVehicleByIdUseCase(vehicleRepo, storage);
    const updateUc = new UpdateVehicleUseCase(vehicleRepo, storage);
    const deleteUc = new DeleteVehicleUseCase(vehicleRepo);

    const controller = new CreateVehicleController(
        { async execute(dto, userId) { return new Vehicle(userId, dto.registrationNumber, dto.vehicleType, dto.brand, dto.model, dto.year, dto.fuelType, dto.color); } },
        { async getVehicle(userId) { return vehicleRepo.findByUserId(userId); } },
        getByIdUc,
        updateUc,
        deleteUc
    );

    // Owner can read via controller
    let statusCode = 0;
    const res = {
        status(code: number) { statusCode = code; return res; },
        json() { return res; },
    };
    await controller.getVehicleusingById(
        { user: { userId: "owner-1", roles: ["user"], activeRole: "user" }, params: { vehicleId: "veh-1" } } as never,
        res as never
    );
    assert.equal(statusCode, 200);

    // Other user cannot read via controller or use case
    await assert.rejects(
        () =>
            controller.getVehicleusingById(
                { user: { userId: "attacker-2", roles: ["user"], activeRole: "user" }, params: { vehicleId: "veh-1" } } as never,
                res as never
            ),
        ForbiddenError
    );

    // Attacker cannot delete or update another user's vehicle
    await assert.rejects(() => deleteUc.deleteById("veh-1", "attacker-2"), ForbiddenError);
    await assert.rejects(
        () => updateUc.updateVehicele("veh-1", "attacker-2", { color: "Red" }, {}),
        ForbiddenError
    );

    // Even if an owner passes userId in update payload, UpdateVehicleUseCase ignores userId mass assignment
    const updated = await updateUc.updateVehicele(
        "veh-1",
        "owner-1",
        { color: "Black", userId: "hijacked-user" } as never,
        {}
    );
    assert.equal(updated?.userId, "owner-1");
    assert.equal(updated?.color, "Black");
});

test("Issue 4 & Regression: Google login rejects blocked or misconfigured accounts while OTP/Google registration always creates active normal users", async () => {
    const activeUser = new User("Active", "active@test.com", "9876543210", undefined, ["user"], "u-active", "g-1", "GOOGLE", "active", "user");
    const blockedUser = new User("Blocked", "blocked@test.com", "9876543211", undefined, ["user"], "u-blocked", "g-2", "GOOGLE", "blocked", "user");
    const badRoleUser = new User("BadRole", "badrole@test.com", "9876543212", undefined, ["user"], "u-bad", "g-3", "GOOGLE", "active", "admin");

    const userRepo = createInMemoryUserRepo([activeUser, blockedUser, badRoleUser]);
    const tokenService: ITokenService = {
        generateAccessToken: (p) => JSON.stringify(p),
        generateRefreshToken: (p) => JSON.stringify(p),
        verifyAccessToken: (t) => JSON.parse(t),
        verifyRefreshToken: (t) => JSON.parse(t),
    };
    const makeGoogleAuth = (email: string, sub: string): IGoogleAuthService => ({
        async verifyIdToken() {
            return { email, fullName: "Test User", googleId: sub, emailVerified: true };
        },
    });

    await assert.rejects(
        () => new GoogleLoginUseCase(makeGoogleAuth("blocked@test.com", "g-2"), userRepo, tokenService).execute("tok"),
        ForbiddenError
    );
    await assert.rejects(
        () => new GoogleLoginUseCase(makeGoogleAuth("badrole@test.com", "g-3"), userRepo, tokenService).execute("tok"),
        ForbiddenError
    );

    const activeTokens = await new GoogleLoginUseCase(
        makeGoogleAuth("active@test.com", "g-1"),
        userRepo,
        tokenService
    ).execute("tok");
    assert.equal(JSON.parse(activeTokens.accessToken).activeRole, "user");

    // New Google account defaults strictly to user
    const newGoogleTokens = await new GoogleLoginUseCase(
        makeGoogleAuth("brandnew@test.com", "g-new"),
        userRepo,
        tokenService
    ).execute("tok");
    assert.deepEqual(JSON.parse(newGoogleTokens.accessToken).roles, ["user"]);

    // OTP Registration ignores frontend role: "admin"
    const pendingStore = new Map<string, PendingRegistration>();
    const otpStore = new Map<string, Otp>();
    const pendingRepo: IPendingRegistrationRepository = {
        async save(data) { pendingStore.set(data.email, data); },
        async findByEmail(email) { return pendingStore.get(email) ?? null; },
        async deleteByEmail(email) { pendingStore.delete(email); },
    };
    const otpRepo: IOtpRepository = {
        async save(o) { otpStore.set(o.email, o); },
        async findByEmailAndPurpose(email) { return otpStore.get(email) ?? null; },
        async incrementAttemps() {},
        async markAsUsed() {},
        async invalidateOtp() {},
    };
    const otpService: IOtpService = {
        generateOtp: async () => "123456",
        hashOtp: async (v) => `h:${v}`,
        compareOtp: async (v, h) => `h:${v}` === h,
    };
    const hasher: IPasswordHasher = {
        hash: async (p) => `hashed:${p}`,
        compare: async (p, h) => `hashed:${p}` === h,
    };

    const registerUc = new RegisterUserUseCase(
        hasher,
        userRepo,
        new RegisterUserValidator(),
        {
            async execute(email) {
                await otpRepo.save(
                    new Otp(
                        email,
                        "h:123456",
                        "EMAIL_VERIFICATION",
                        new Date(Date.now() + 60000)
                    )
                );
                return { message: "OTP sent" };
            },
        },
        pendingRepo
    );
    await registerUc.execute({
        fullName: "Public Applicant",
        email: "public@test.com",
        phoneNumber: "9876543219",
        password: "Password@123",
        role: "admin",
    });

    const verifyUc = new VerifyOtpUseCase(otpRepo, otpService, pendingRepo, userRepo, tokenService);
    const verified = await verifyUc.verify({ email: "public@test.com", otp: "123456", purpose: "EMAIL_VERIFICATION" });
    assert.deepEqual(JSON.parse(verified.accessToken).roles, ["user"]);
    assert.equal(JSON.parse(verified.accessToken).activeRole, "user");
});

test("Issue 5 & 6: Blocking protects superadmin/admin targets, preserves user role, and immediately revokes stale Admin sockets", async () => {
    const normalUser = new User("User One", "u1@test.com", "9876543210", undefined, ["user", "mechanic"], "u-1", undefined, "LOCAL", "active", "user");
    const adminActor = new User("Admin Actor", "a1@test.com", "9876543211", undefined, ["user", "admin"], "a-1", undefined, "LOCAL", "active", "admin");
    const otherAdmin = new User("Other Admin", "a2@test.com", "9876543212", undefined, ["user", "admin"], "a-2", undefined, "LOCAL", "active", "admin");
    const superAdmin = new User("Super Admin", "sa@test.com", "9876543213", undefined, ["superadmin"], "sa-1", undefined, "LOCAL", "active", "superadmin");

    const userRepo = createInMemoryUserRepo([normalUser, adminActor, otherAdmin, superAdmin]);

    const leftRooms: Array<{ room: string; left: string }> = [];
    const disconnectedRooms: string[] = [];
    const fakeIo = {
        in(targetRoom: string) {
            return {
                socketsLeave(left: string) {
                    leftRooms.push({ room: targetRoom, left });
                },
                disconnectSockets() {
                    disconnectedRooms.push(targetRoom);
                },
            };
        },
        to() {
            return { emit() {} };
        },
    };
    const notifier = new SocketAdminJobMonitorNotifier(fakeIo as never);
    const blockUc = new BlockUserUseCase(userRepo, notifier);
    const unblockUc = new UnblockUserUseCase(userRepo);
    const switchRoleUc = new SwitchActiveRoleUseCase(userRepo, notifier);

    // Admin cannot block Super Admin, another Admin, or self
    await assert.rejects(
        () => blockUc.execute("sa-1", { userId: "a-1", activeRole: "admin" }),
        ForbiddenError
    );
    await assert.rejects(
        () => blockUc.execute("a-2", { userId: "a-1", activeRole: "admin" }),
        ForbiddenError
    );
    await assert.rejects(
        () => blockUc.execute("a-1", { userId: "a-1", activeRole: "admin" }),
        ConflictError
    );
    await assert.rejects(
        () => unblockUc.execute("sa-1", { userId: "a-1", activeRole: "admin" }),
        ForbiddenError
    );
    await assert.rejects(
        () => unblockUc.execute("a-2", { userId: "a-1", activeRole: "admin" }),
        ForbiddenError
    );

    // AdminController forwards authenticated actor and rejects missing user
    const adminCtrl = new AdminController(
        {} as never,
        {} as never,
        blockUc,
        unblockUc,
        {} as never,
        {} as never
    );
    let ctrlStatus = 0;
    const ctrlRes = {
        status(code: number) { ctrlStatus = code; return ctrlRes; },
        json() { return ctrlRes; },
    };
    await adminCtrl.blockUser(
        { user: { userId: "a-1", activeRole: "admin" }, params: { userId: "u-1" } } as never,
        ctrlRes as never
    );
    assert.equal(ctrlStatus, 200);
    assert.equal(normalUser.status, "blocked");
    assert.deepEqual(normalUser.roles, ["user", "mechanic"]);
    assert.ok(disconnectedRooms.includes(buildUserSocketRoom("u-1")));

    // Unblocking restores active status and multi-role switching works cleanly
    await unblockUc.execute("u-1", { userId: "a-1", activeRole: "admin" });
    assert.equal(normalUser.status, "active");
    const switchedToMech = await switchRoleUc.execute("u-1", { activeRole: "mechanic" });
    assert.equal(switchedToMech.activeRole, "mechanic");
    await assert.rejects(
        () => switchRoleUc.execute("u-1", { activeRole: "admin" }),
        ForbiddenError
    );

    // SuperAdmin can block an admin; socket session is disconnected and DB-backed authMiddleware blocks stale JWT immediately
    disconnectedRooms.length = 0;
    leftRooms.length = 0;
    await blockUc.execute("a-2", { userId: "sa-1", activeRole: "superadmin" });
    assert.equal(otherAdmin.status, "blocked");
    assert.ok(disconnectedRooms.includes(buildAdminSocketRoom("a-2")));
    assert.ok(
        leftRooms.some(
            (e) =>
                e.room === buildAdminSocketRoom("a-2") &&
                e.left === ADMIN_MONITORING_ROOM
        )
    );

    // Stale JWT check on authMiddleware & socketAuthMiddleware
    const tokenService: ITokenService = {
        generateAccessToken: (p) => JSON.stringify(p),
        generateRefreshToken: (p) => JSON.stringify(p),
        verifyAccessToken: () => ({
            userId: "a-2",
            email: "a2@test.com",
            roles: ["user", "admin"],
            activeRole: "admin",
        }),
        verifyRefreshToken: (t) => JSON.parse(t),
    };

    const httpAuthErr = await new Promise<unknown>((resolve) => {
        authMiddleware(tokenService, userRepo)(
            { headers: {}, cookies: { accessToken: "stale-jwt" } } as never,
            {} as never,
            (err?: unknown) => resolve(err ?? null)
        );
    });
    assert.ok(httpAuthErr instanceof ForbiddenError);

    const sockAuthErr = await new Promise<Error | undefined>((resolve) => {
        socketAuthMiddleware(tokenService, userRepo)(
            { handshake: { headers: { cookie: "accessToken=stale-jwt" } }, data: {} } as never,
            (err) => resolve(err)
        );
    });
    assert.match(sockAuthErr?.message ?? "", /blocked/i);

    // Switching role away from admin revokes admin socket rooms immediately
    disconnectedRooms.length = 0;
    leftRooms.length = 0;
    await switchRoleUc.execute("a-1", { activeRole: "user" });
    assert.ok(
        leftRooms.some(
            (e) =>
                e.room === buildAdminSocketRoom("a-1") &&
                e.left === ADMIN_MONITORING_ROOM
        )
    );
    assert.ok(disconnectedRooms.includes(buildAdminSocketRoom("a-1")));

    // AdminTrackingSocketHandler cleans up rooms & disconnects when DB shows admin was blocked or switched role
    const trackingHandler = new AdminTrackingSocketHandler(
        { async findById() { return null; } } as never,
        userRepo,
        { async get() { return null; }, async set() {}, async delete() {} } as never
    );
    const events = new Map<string, (d: { requestId?: string }) => Promise<void>>();
    const activeRooms = new Set<string>([
        ADMIN_MONITORING_ROOM,
        "emergency-tracking:507f1f77bcf86cd799439011",
    ]);
    let socketDisconnected = false;
    let emittedError = "";
    const staleSocket = {
        data: { userId: "a-1", activeRole: "admin", roles: ["user", "admin"] },
        rooms: activeRooms,
        on(ev: string, cb: (d: { requestId?: string }) => Promise<void>) {
            events.set(ev, cb);
        },
        async leave(room: string) { activeRooms.delete(room); },
        disconnect() { socketDisconnected = true; },
        emit(ev: string, payload: { message?: string }) {
            if (ev === "admin_emergency_tracking_error") {
                emittedError = payload.message ?? "";
            }
        },
    };
    trackingHandler.register(staleSocket as never);
    await events.get("join_admin_emergency_tracking")!({
        requestId: "507f1f77bcf86cd799439011",
    });
    assert.match(emittedError, /not authorized/i);
    assert.equal(activeRooms.size, 0);
    assert.equal(socketDisconnected, true);
});
