
import {
    adminEntitlement,
    auth,
    authcontroller,
    corsAllowedOrigins,
    csrfProtectionMiddleware,
    customerReviewController,
    mechanicReviewController,
    originValidationMiddleware,
    reviewReportController,
    verifyotpcontroller,
} from './di/container.js';
import { parseStrictOrigin } from './application/constants/securityConfig.ts';
import { errorHandlingMiddleware } from './presentation/middlewares/ErrorHandlingMiddleware.ts';
import createRoutes from './presentation/routes/index.ts';
import express from 'express';
import cookieParser from 'cookie-parser';
import vehilceRouter from './presentation/routes/vehicleRoutes.ts';
import cors from 'cors';
import adminRouter from './presentation/routes/adminRoutes.ts';
import superadminRouter from './presentation/routes/superAdminRoutes.ts';
import adminSubscriptionPlanRouter from './presentation/routes/adminSubscriptionPlanRoutes.ts';
import userSubscriptionRouter from './presentation/routes/userSubscriptionRoutes.ts';
import adminApplicationRouter from './presentation/routes/adminApplicationRoutes.ts';
import mediaRouter from './presentation/routes/mediaRoutes.ts';
import mechanicRouter from './presentation/routes/mechanicRoutes.ts';

import { createEmergencyRequestRouter } from './presentation/routes/emergencyRequestRoute.ts';
import { CreateEmergencyRequestController } from './presentation/controllers/EmergencyRequestController.ts';
import sceduleRouter from './presentation/routes/sceduleRoute.ts';
import bookingRouter from './presentation/routes/bookingRoutes.ts';
import webhookRouter from './presentation/routes/webhookRoutes.ts';
import vehicleAssistantRouter from './presentation/routes/vehicleAssistantRoutes.ts';
import userDashboardRouter from './presentation/routes/userDashboardRoutes.ts';
import complaintRouter from './presentation/routes/complaintRoutes.ts';
import { createReviewRouter } from './presentation/routes/reviewRoutes.ts';

export function createApp(
    createEmergencyRequestController: CreateEmergencyRequestController
) {
    const app = express();

    app.use((req, res, next) => {
        console.log("REQUEST ENTERED EXPRESS:", req.method, req.url);
        next();
    });

    app.use(express.json({
        verify: (req, _res, buf) => {
            (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
        }
    }));
    app.use(cookieParser());

    app.use(cors({
        origin: (origin, callback) => {
            if (!origin) {
                callback(null, false);
                return;
            }
            const parsedOrigin = parseStrictOrigin(origin);
            if (parsedOrigin && corsAllowedOrigins.has(parsedOrigin)) {
                callback(null, true);
                return;
            }
            callback(null, false);
        },
        credentials: true,
        methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    }));

    app.use(originValidationMiddleware);
    app.use(csrfProtectionMiddleware);

    app.get('/', (req, res) => {
        res.status(200).json({
            message: 'Server is working'
        });
    });

    app.use('/api', createRoutes(authcontroller, verifyotpcontroller));
    app.use('/api/admin', adminRouter);
    app.use('/api/vehicle', vehilceRouter);
    app.use('/api/superadmin', superadminRouter);
    app.use('/api/admin-subscriptions', adminSubscriptionPlanRouter);
    app.use('/api/user-subscriptions', userSubscriptionRouter);
    app.use('/api/admin-applications', adminApplicationRouter);
    app.use('/api/media', mediaRouter);
    app.use('/api/mechanic', mechanicRouter);
    app.use("/api/mechanic/schedule", sceduleRouter);
    app.use("/api/bookings", bookingRouter);
    app.use(
        '/api/emergency-requests',
        createEmergencyRequestRouter(createEmergencyRequestController)
    );
    app.use('/api/webhooks', webhookRouter);
    app.use('/api/ai', vehicleAssistantRouter);
    app.use('/api/user', userDashboardRouter);
    app.use('/api/complaints', complaintRouter);
    app.use(
        '/api/reviews',
        createReviewRouter(
            customerReviewController,
            auth,
            adminEntitlement,
            mechanicReviewController,
            reviewReportController
        )
    );


    app.use(errorHandlingMiddleware);

    return app;
}
