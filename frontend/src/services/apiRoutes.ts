
const API_ROUTES = {
  AUTH: {
    REGISTER: "/auth/register",
    VERIFY_OTP: "/auth/verifyotp",
    LOGIN: "/auth/login",
    GOOGLE_LOGIN: "/auth/google",
    RESEND_OTP: "/auth/resend",
    CURRENT_USER: "/auth/me",
    LOGOUT: "/auth/logout",
    REFRESH: "/auth/refresh",
    CSRF_TOKEN: "/auth/csrf-token",
    FORGOT_PASSWORD: "/auth/forget-password",
    VERIFY_RESET_OTP: "/auth/verify-reset-otp",
    RESET_PASSWORD: "/auth/reset-password",
  },

  USER: {
    PROFILE: "/user/profile",
    DASHBOARD: "/user/dashboard",
    ADMIN_APPLICATIONS: {
      CONFIG: "/admin-applications/config",
      UPLOAD_DOCUMENT: "/admin-applications/documents",
      SUBMIT: "/admin-applications",
      ME: "/admin-applications/me",
      HISTORY: "/admin-applications/history",
      WITHDRAW: (applicationId: string) =>
        `/admin-applications/${encodeURIComponent(applicationId)}/withdraw`,
    },
    ADMIN_SUBSCRIPTIONS: {
      PLANS: "/admin-subscriptions/plans",
      ME: "/admin-subscriptions/me",
      PAYMENTS: "/admin-subscriptions/payments",
      PAYMENT_ORDER: "/admin-subscriptions/payment-order",
      RENEWAL_ORDER: "/admin-subscriptions/renewal-order",
      VERIFY_PAYMENT: "/admin-subscriptions/verify-payment",
      CHECK_PAYMENT_STATUS: "/admin-subscriptions/check-payment-status",
    },
    SUBSCRIPTIONS: {
      PLANS: "/user-subscriptions/plans",
      ME: "/user-subscriptions/me",
      PAYMENTS: "/user-subscriptions/payments",
      CREATE_ORDER: "/user-subscriptions/payment-order",
      VERIFY_PAYMENT: "/user-subscriptions/verify-payment",
      CHECK_STATUS: "/user-subscriptions/check-payment-status",
    },
  },

  VEHICLE: {
    CREATE: "/vehicle/create",
    LIST: "/vehicle/getvehicles",

    BY_ID: (vehicleId: string) => `/vehicle/${vehicleId}`,
  },


  MECHANIC: {
    DASHBOARD: "/mechanic/dashboard",
    DRAFT: "/mechanic/draft",
    SUBMIT: "/mechanic/submit",
    UPLOAD_MEDIA: "/mechanic/media/upload",
    MY_APPLICATION: "/mechanic/my-application",
    MY_APPLICATION_DOCUMENT_VIEW: (documentType: string) =>
      `/mechanic/my-application/documents/${encodeURIComponent(documentType)}/view`,
    BOOKINGS: "/bookings/mechanic",
    SERVICE_LOCATION: "/mechanic/service-location",
    SCHEDULE: {
      BASE: "/mechanic/schedule",
      CREATE: "/mechanic/schedule/create",
      UPDATE: "/mechanic/schedule/update",
      DATE_AVAILABILITY: "/mechanic/schedule/date-availability",
      REMOVE_DATE_AVAILABILITY: (date: string) =>
        `/mechanic/schedule/date-availability/${encodeURIComponent(date)}`,
      BOOKED_DATES: "/mechanic/schedule/booked-dates",
    },

    AVAILABILITY: "/mechanic/availability",
    NEARBY_EMERGENCY_REQUESTS: "/mechanic/emergency-requests/nearby",

    ACCEPT_EMERGENCY_REQUEST: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/accept`,

    REJECT_EMERGENCY_REQUEST: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/reject`,

    ASSIGNED_REQUEST: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}`,
    ASSIGNED_EMERGENCY_REQUESTS: "/mechanic/emergency-requests/assigned",
    START_EMERGENCY_TRAVEL: (requestId: string) => `/mechanic/emergency-requests/${requestId}/start-travel`,
    CONFIRM_EMERGENCY_ARRIVAL: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/confirm-arrival`,
    START_INSPECTION: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/inspection/start`,
    COMPLETE_INSPECTION: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/inspection/complete`,
    SUBMIT_ESTIMATE: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/estimates`,
    START_REPAIR: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/repair/start`,
    LOG_REPAIR_PROGRESS: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/repair/progress`,
    COMPLETE_REPAIR: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/repair/complete`,
    SERVICE_REPORT: (requestId: string) =>
      `/mechanic/emergency-requests/${requestId}/service-report`,
    BANK_DETAILS: "/mechanic/bank-details",
    WALLET: "/mechanic/wallet",
    WALLET_TRANSACTIONS: "/mechanic/wallet/transactions",
  },

  ADMIN: {
    DASHBOARD: "/admin/dashboard",

    USERS: "/admin/users",

    BLOCK_USER: (userId: string) =>
      `/admin/user/${userId}/block`,

    UNBLOCK_USER: (userId: string) =>
      `/admin/user/${userId}/unblock`,

    MECHANIC_APPLICATIONS: "/admin/mechanic-applications",

    APPROVE_MECHANIC_APPLICATION: (applicationId: string) =>
      `/admin/mechanic-applications/${applicationId}/approve`,

    REJECT_MECHANIC_APPLICATION: (applicationId: string) =>
      `/admin/mechanic-applications/${applicationId}/reject`,

    REVIEW_MECHANIC_SPECIALIZATION: (
      applicationId: string,
      categoryId: string,
      subcategoryId: string
    ) =>
      `/admin/mechanic-applications/${applicationId}/categories/${categoryId}/subcategories/${subcategoryId}/review`,

    MECHANIC_APPLICATION_DOCUMENT_VIEW: (
      applicationId: string,
      documentType: string
    ) =>
      `/admin/mechanic-applications/${applicationId}/documents/${encodeURIComponent(documentType)}/view`,

    REVIEW_MECHANIC_DOCUMENT: (
      applicationId: string,
      documentType: string
    ) =>
      `/admin/mechanic-applications/${applicationId}/documents/${encodeURIComponent(documentType)}/review`,

    UPLOAD_MEDIA: "/admin/media/upload",
    MEDIA: "/admin/media",
    MEDIA_PLACEMENTS: "/admin/media/placements",
    MEDIA_REPLACE: (mediaId: string) =>
      `/admin/media/${encodeURIComponent(mediaId)}/replace`,

    MEDIA_BY_ID: (mediaId: string) =>
      `/admin/media/${encodeURIComponent(mediaId)}`,
    MECHANIC_CATEGORIES: {
    BASE: "/admin/mechanic-categories",

    BY_ID: (categoryId: string) =>
        `/admin/mechanic-categories/${categoryId}`,

    UPDATE_STATUS: (categoryId: string) =>
        `/admin/mechanic-categories/${categoryId}/status`,
},
    BANK_VERIFICATIONS: {
      BASE: "/admin/bank-verifications",
      BY_ID: (bankAccountId: string) =>
        `/admin/bank-verifications/${bankAccountId}`,
      HISTORY: (bankAccountId: string) =>
        `/admin/bank-verifications/${bankAccountId}/history`,
      APPROVE: (bankAccountId: string) =>
        `/admin/bank-verifications/${bankAccountId}/approve`,
      REJECT: (bankAccountId: string) =>
        `/admin/bank-verifications/${bankAccountId}/reject`,
      REQUEST_CORRECTIONS: (bankAccountId: string) =>
        `/admin/bank-verifications/${bankAccountId}/request-corrections`,
    },
    COMMISSIONS: {
      WALLET: "/admin/commissions/wallet",
      TRANSACTIONS: "/admin/commissions/wallet/transactions",
    },
    JOBS: {
      STATS: "/admin/jobs/stats",
      LIST: "/admin/jobs",
      DETAILS: (jobType: "emergency" | "scheduled", jobId: string) =>
        `/admin/jobs/${jobType}/${jobId}`,
      EMERGENCY_REPORT: (requestId: string) =>
        `/admin/jobs/emergency/${requestId}/service-report`,
      EMERGENCY_LIVE_LOCATION: (requestId: string) =>
        `/admin/jobs/emergency/${requestId}/live-location`,
    },
    REVIEWS: {
      STATISTICS: "/admin/reviews/statistics",
      LIST: "/admin/reviews",
      DETAILS: (reviewId: string) =>
        `/admin/reviews/${encodeURIComponent(reviewId)}`,
      MODERATION_HISTORY: (reviewId: string) =>
        `/admin/reviews/${encodeURIComponent(reviewId)}/moderation-history`,
      HIDE: (reviewId: string) =>
        `/admin/reviews/${encodeURIComponent(reviewId)}/hide`,
      RESTORE: (reviewId: string) =>
        `/admin/reviews/${encodeURIComponent(reviewId)}/restore`,
      REPORTS: "/admin/reviews/reports",
      DISMISS_REPORT: (reportId: string) =>
        `/admin/reviews/reports/${encodeURIComponent(reportId)}/dismiss`,
      RESOLVE_REPORT: (reportId: string) =>
        `/admin/reviews/reports/${encodeURIComponent(reportId)}/resolve`,
    },
  },
  SUPERADMIN: {
    ADMINS: "/superadmin/admins",
    ADMIN_STATS: "/superadmin/admins/stats",
    ADMIN_DETAILS: (adminId: string) =>
      `/superadmin/admins/${encodeURIComponent(adminId)}`,
    ADMIN_PAYMENTS: (adminId: string) =>
      `/superadmin/admins/${encodeURIComponent(adminId)}/payments`,
    ADMIN_SUSPEND: (adminId: string) =>
      `/superadmin/admins/${encodeURIComponent(adminId)}/suspend`,
    ADMIN_RESTORE: (adminId: string) =>
      `/superadmin/admins/${encodeURIComponent(adminId)}/restore`,
    SUBSCRIPTION_PLANS: {
      LIST: "/superadmin/subscription-plans",
      CREATE: "/superadmin/subscription-plans",
      DETAILS: (planId: string) =>
        `/superadmin/subscription-plans/${encodeURIComponent(planId)}`,
      UPDATE: (planId: string) =>
        `/superadmin/subscription-plans/${encodeURIComponent(planId)}`,
      STATUS: (planId: string) =>
        `/superadmin/subscription-plans/${encodeURIComponent(planId)}/status`,
    },
    SUBSCRIPTION_PAYMENTS: {
      LIST: "/superadmin/subscription-payments",
      DETAILS: (paymentId: string) =>
        `/superadmin/subscription-payments/${encodeURIComponent(paymentId)}`,
    },
    ADMIN_APPLICATIONS: {
      LIST: "/superadmin/admin-applications",
      STATS: "/superadmin/admin-applications/stats",
      DETAILS: (applicationId: string) =>
        `/superadmin/admin-applications/${encodeURIComponent(applicationId)}`,
      HISTORY: (applicationId: string) =>
        `/superadmin/admin-applications/${encodeURIComponent(applicationId)}/history`,
      DOCUMENT: (applicationId: string) =>
        `/superadmin/admin-applications/${encodeURIComponent(applicationId)}/document`,
      IDENTITY_VERIFICATION: (applicationId: string) =>
        `/superadmin/admin-applications/${encodeURIComponent(applicationId)}/identity-verification`,
      RESCAN_DOCUMENT: (applicationId: string) =>
        `/superadmin/admin-applications/${encodeURIComponent(applicationId)}/document/rescan`,
      APPROVE: (applicationId: string) =>
        `/superadmin/admin-applications/${encodeURIComponent(applicationId)}/approve`,
      REJECT: (applicationId: string) =>
        `/superadmin/admin-applications/${encodeURIComponent(applicationId)}/reject`,
    },
    PLATFORM_REVENUE: {
      WALLET: "/superadmin/platform-revenue/wallet",
      TRANSACTIONS: "/superadmin/platform-revenue/wallet/transactions",
    },
    USER_SUBSCRIPTION_PLANS: {
      LIST: "/superadmin/user-subscription-plans",
      CREATE: "/superadmin/user-subscription-plans",
      UPDATE: (planId: string) =>
        `/superadmin/user-subscription-plans/${encodeURIComponent(planId)}`,
      STATUS: (planId: string) =>
        `/superadmin/user-subscription-plans/${encodeURIComponent(planId)}/status`,
    },
    USER_SUBSCRIPTIONS: {
      LIST: "/superadmin/user-subscriptions",
      PAYMENTS: "/superadmin/user-subscription-payments",
    },
  },


  MEDIA: {
    PUBLIC: "/media",
  },

  EMERGENCY_REQUEST: {
    BASE: "/emergency-requests",
    RTC_CONFIG: "/emergency-requests/rtc-config",
    UPLOAD_IMAGES: "/emergency-requests/images",
    MY_REQUESTS: "/emergency-requests/my-requests",
    MY_ACTIVE_REQUEST: "/emergency-requests/my-active-request",

    BY_ID: (requestId: string) =>
      `/emergency-requests/${requestId}`,

    CANCEL: (requestId: string) =>
      `/emergency-requests/${requestId}/cancel`,

    APPROVE_ESTIMATE: (requestId: string, estimateId: string) =>
      `/emergency-requests/${requestId}/estimates/${estimateId}/approve`,

    REJECT_ESTIMATE: (requestId: string, estimateId: string) =>
      `/emergency-requests/${requestId}/estimates/${estimateId}/reject`,

    CREATE_PAYMENT_ORDER: (requestId: string) =>
      `/emergency-requests/${requestId}/payment-order`,

    VERIFY_PAYMENT: (requestId: string) =>
      `/emergency-requests/${requestId}/verify-payment`,

    SERVICE_REPORT: (requestId: string) =>
      `/emergency-requests/${requestId}/service-report`,
  },

  BOOKING: {
    BASE: "/bookings",
    ELIGIBILITY: "/bookings/eligibility",
    MY_BOOKINGS: "/bookings/my-bookings",
    AVAILABLE_SLOTS: "/bookings/available-slots",
    DISCOVER: "/bookings/discover",
    RESERVATIONS: "/bookings/reservations",

    PAYMENT_ORDER: (bookingId: string) =>
      `/bookings/${bookingId}/payment-order`,

    VERIFY_PAYMENT: (bookingId: string) =>
      `/bookings/${bookingId}/verify-payment`,

    STATUS: (bookingId: string) =>
      `/bookings/${bookingId}/status`,

    BY_ID: (bookingId: string) => `/bookings/${bookingId}`,

    CANCEL: (bookingId: string) =>
      `/bookings/${bookingId}/cancel`,

    MECHANIC_BOOKINGS: "/bookings/mechanic",

    MECHANIC_BOOKING_DETAILS: (bookingId: string) =>
      `/bookings/mechanic/${bookingId}`,

    MECHANIC_START_SERVICE: (bookingId: string) =>
      `/bookings/mechanic/${bookingId}/start`,

    MECHANIC_COMPLETE_SERVICE: (bookingId: string) =>
      `/bookings/mechanic/${bookingId}/complete`,
  },

  REVIEWS: {
    BASE: "/reviews",
    BY_ID: (reviewId: string) =>
      `/reviews/${encodeURIComponent(reviewId)}`,
    SERVICE_ELIGIBILITY: (serviceType: "scheduled" | "emergency", serviceId: string) =>
      `/reviews/services/${encodeURIComponent(serviceType)}/${encodeURIComponent(serviceId)}/eligibility`,
    MECHANIC_REVIEWS: (mechanicId: string) =>
      `/reviews/mechanics/${encodeURIComponent(mechanicId)}`,
    REPORT: (reviewId: string) =>
      `/reviews/${encodeURIComponent(reviewId)}/report`,
    MY_REPORTS: "/reviews/my-reports",
    MECHANIC_DASHBOARD: "/reviews/mechanic/dashboard",
    MECHANIC_MY_REVIEWS: "/reviews/mechanic/my-reviews",
  },

  AI: {
    VEHICLE_ASSISTANT: "/ai/vehicle-assistant",
  },

  COMPLAINTS: {
    BASE: "/complaints",
    UPLOAD_EVIDENCE: "/complaints/evidence",
    MY: "/complaints/my",
    BY_ID: (id: string) => `/complaints/${encodeURIComponent(id)}`,

    MECHANIC_DISCIPLINARY_STATUS: "/mechanic/disciplinary-status",
    MECHANIC_UPLOAD_EVIDENCE: "/mechanic/complaints/evidence",
    MECHANIC_LIST: "/mechanic/complaints",
    MECHANIC_BY_ID: (id: string) =>
      `/mechanic/complaints/${encodeURIComponent(id)}`,
    MECHANIC_RESPOND: (id: string) =>
      `/mechanic/complaints/${encodeURIComponent(id)}/respond`,

    ADMIN_LIST: "/admin/complaints",
    ADMIN_BY_ID: (id: string) => `/admin/complaints/${encodeURIComponent(id)}`,
    ADMIN_CLAIM: (id: string) =>
      `/admin/complaints/${encodeURIComponent(id)}/review`,
    ADMIN_REQUEST_RESPONSE: (id: string) =>
      `/admin/complaints/${encodeURIComponent(id)}/request-response`,
    ADMIN_RESOLVE: (id: string) =>
      `/admin/complaints/${encodeURIComponent(id)}/resolve`,
  },
} as const;

export default API_ROUTES;
