
const API_ROUTES = {
  AUTH: {
    REGISTER: "/auth/register",
    VERIFY_OTP: "/auth/verifyotp",
    LOGIN: "/auth/login",
    GOOGLE_LOGIN: "/auth/google",
    RESEND_OTP: "/auth/resend",
    CURRENT_USER: "/auth/me",
    LOGOUT: "/auth/logout",
    FORGOT_PASSWORD: "/auth/forget-password",
    VERIFY_RESET_OTP: "/auth/verify-reset-otp",
    RESET_PASSWORD: "/auth/reset-password",
  },

  USER: {
    PROFILE: "/user/profile",
  },

  VEHICLE: {
    CREATE: "/vehicle/create",
    LIST: "/vehicle/getvehicles",

    BY_ID: (vehicleId: string) => `/vehicle/${vehicleId}`,
  },


  MECHANIC: {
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

    MEDIA_BY_ID: (mediaId: string) =>
      `/admin/media/${mediaId}`,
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
  },
  SUPERADMIN: {
    ADMINS: "/superadmin/admins",
    PLATFORM_REVENUE: {
      WALLET: "/superadmin/platform-revenue/wallet",
      TRANSACTIONS: "/superadmin/platform-revenue/wallet/transactions",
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
} as const;

export default API_ROUTES;
