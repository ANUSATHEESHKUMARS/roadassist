import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getApiErrorMessage } from "@/api/apiError";
import { scheduledBookingService } from "@/services/booking/scheduledBookingService";
import type {
    DiscoverySortOption,
} from "@/types/review";
import type {
    BookingDetailsResponse,
    BookingLocation,
    BookingSlot,
    BookingStatusResponse,
    BookingStep,
    CreateBookingReservationResponse,
    CreatePaymentOrderResponse,
    DiscoveredMechanicItem,
    DiscoverMechanicsResponse,
    PaymentPhase,
    ScheduledBookingState,
    VerifyPaymentResponse,
} from "@/types/user/scheduledBooking";
import type { Vehicle } from "@/types/user/vehicle";
import { isRequestAborted } from "@/utils/reviewFormat";
import {
    getRazorpayConstructor,
    loadRazorpayScript,
    type RazorpayPaymentFailedResponse,
    type RazorpayPaymentSuccessResponse,
} from "@/utils/loadRazorpay";

const INITIAL_STATE: ScheduledBookingState = {
    step: "vehicle",
    selectedVehicle: null,
    serviceType: "",
    problemDescription: "",
    location: null,
    scheduledDate: "",
    slot: null,
    discoveryResult: null,
    selectedMechanic: null,
    reservation: null,
    paymentOrder: null,
    confirmation: null,
    bookingStatus: null,
    bookingDetails: null,
    paymentPhase: "idle",
};

function computeRemainingSeconds(expiresAt: string | undefined, nowMs: number): number | null {
    if (!expiresAt) return null;
    const expiryMs = new Date(expiresAt).getTime();
    if (Number.isNaN(expiryMs)) return null;
    const diff = Math.floor((expiryMs - nowMs) / 1000);
    return diff > 0 ? diff : 0;
}

export interface InitiatePaymentPrefill {
    name?: string;
    email?: string;
}

const DISCOVERY_PAGE_LIMIT = 10;

export function useScheduledBooking() {
    const [state, setState] = useState<ScheduledBookingState>(INITIAL_STATE);
    const [discoverySortBy, setDiscoverySortBy] =
        useState<DiscoverySortOption>("recommended");
    const [discoveryPage, setDiscoveryPage] = useState<number>(1);
    const [nowMs, setNowMs] = useState<number>(() => Date.now());
    const [isDiscovering, setIsDiscovering] = useState(false);
    const [isReserving, setIsReserving] = useState(false);
    const [isRecoveringStatus, setIsRecoveringStatus] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const paymentSettledRef = useRef(false);
    const discoverRequestSeqRef = useRef(0);
    const discoverAbortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        return () => {
            discoverAbortRef.current?.abort();
        };
    }, []);

    const reservationExpiresAt = state.reservation?.reservationExpiresAt;

    // Tick clock every second while an active pending_payment reservation exists
    useEffect(() => {
        if (!reservationExpiresAt || state.paymentPhase === "confirmed") {
            return;
        }

        const interval = window.setInterval(() => {
            setNowMs(Date.now());
        }, 1000);

        return () => window.clearInterval(interval);
    }, [reservationExpiresAt, state.paymentPhase]);

    const remainingSeconds = useMemo(() => {
        if (!reservationExpiresAt || state.paymentPhase === "confirmed") {
            return null;
        }
        return computeRemainingSeconds(reservationExpiresAt, nowMs);
    }, [reservationExpiresAt, state.paymentPhase, nowMs]);

    const isReservationExpired = useMemo(() => {
        if (state.paymentPhase === "confirmed") return false;
        if (!state.reservation) return false;
        if (state.reservation.status === "expired") return true;
        return remainingSeconds !== null && remainingSeconds <= 0;
    }, [state.reservation, state.paymentPhase, remainingSeconds]);

    const clearError = useCallback(() => setError(null), []);

    const setStep = useCallback((step: BookingStep) => {
        setError(null);
        setState((prev) => ({ ...prev, step }));
    }, []);

    const selectVehicle = useCallback((vehicle: Vehicle) => {
        setError(null);
        setDiscoveryPage(1);
        setState((prev) => ({
            ...prev,
            selectedVehicle: vehicle,
            discoveryResult: null,
            selectedMechanic: null,
        }));
    }, []);

    const setServiceType = useCallback((serviceType: string) => {
        setError(null);
        setDiscoveryPage(1);
        setState((prev) => ({
            ...prev,
            serviceType,
            discoveryResult: null,
            selectedMechanic: null,
        }));
    }, []);

    const setProblemDescription = useCallback((problemDescription: string) => {
        setError(null);
        setState((prev) => ({
            ...prev,
            problemDescription,
        }));
    }, []);

    const setLocation = useCallback((location: BookingLocation | null) => {
        setError(null);
        setDiscoveryPage(1);
        setState((prev) => ({
            ...prev,
            location,
            discoveryResult: null,
            selectedMechanic: null,
        }));
    }, []);

    const setScheduledDate = useCallback((scheduledDate: string) => {
        setError(null);
        setDiscoveryPage(1);
        setState((prev) => ({
            ...prev,
            scheduledDate,
            discoveryResult: null,
            selectedMechanic: null,
        }));
    }, []);

    const setSlot = useCallback((slot: BookingSlot) => {
        setError(null);
        setDiscoveryPage(1);
        setState((prev) => ({
            ...prev,
            slot,
            discoveryResult: null,
            selectedMechanic: null,
        }));
    }, []);

    const selectMechanic = useCallback((mechanic: DiscoveredMechanicItem | null) => {
        setError(null);
        setState((prev) => ({ ...prev, selectedMechanic: mechanic }));
    }, []);

    const resetReservation = useCallback(() => {
        paymentSettledRef.current = false;
        setError(null);
        setState((prev) => ({
            ...prev,
            reservation: null,
            paymentOrder: null,
            confirmation: null,
            bookingStatus: null,
            paymentPhase: "idle",
            step: "mechanics",
        }));
    }, []);

    const resetBooking = useCallback(() => {
        discoverAbortRef.current?.abort();
        paymentSettledRef.current = false;
        setError(null);
        setDiscoverySortBy("recommended");
        setDiscoveryPage(1);
        setState(INITIAL_STATE);
    }, []);

    const discoverMechanics = useCallback(
        async (options?: {
            sortBy?: DiscoverySortOption;
            page?: number;
            preserveSelected?: boolean;
        }): Promise<DiscoverMechanicsResponse | null> => {
            const { selectedVehicle, serviceType, location, scheduledDate, slot } =
                state;

            if (!selectedVehicle) {
                setError("Please select a vehicle.");
                return null;
            }
            if (!serviceType.trim()) {
                setError("Please select a service type.");
                return null;
            }
            if (!location) {
                setError("Please select a service location.");
                return null;
            }
            if (!scheduledDate || !slot) {
                setError("Please select both a booking date and shift.");
                return null;
            }

            const targetSort = options?.sortBy ?? discoverySortBy;
            const targetPage = options?.page ?? 1;
            const requestId = ++discoverRequestSeqRef.current;

            discoverAbortRef.current?.abort();
            const controller = new AbortController();
            discoverAbortRef.current = controller;

            try {
                setIsDiscovering(true);
                setError(null);
                setDiscoverySortBy(targetSort);
                setDiscoveryPage(targetPage);

                const result = await scheduledBookingService.discoverMechanics(
                    {
                        scheduledDate,
                        slot,
                        vehicleId: selectedVehicle.id,
                        serviceType: serviceType.trim(),
                        latitude: location.latitude,
                        longitude: location.longitude,
                        sortBy: targetSort,
                        page: targetPage,
                        limit: DISCOVERY_PAGE_LIMIT,
                    },
                    controller.signal
                );

                if (discoverRequestSeqRef.current !== requestId) {
                    return null;
                }

                setState((prev) => ({
                    ...prev,
                    discoveryResult: result,
                    selectedMechanic: options?.preserveSelected
                        ? prev.selectedMechanic
                        : null,
                    step: "mechanics",
                }));

                return result;
            } catch (err) {
                if (
                    isRequestAborted(err) ||
                    discoverRequestSeqRef.current !== requestId
                ) {
                    return null;
                }
                const message = getApiErrorMessage(err);
                setError(message);
                return null;
            } finally {
                if (discoverRequestSeqRef.current === requestId) {
                    setIsDiscovering(false);
                }
            }
        },
        [state, discoverySortBy]
    );

    const changeDiscoverySort = useCallback(
        (nextSort: DiscoverySortOption) => {
            if (nextSort === discoverySortBy) return null;
            return discoverMechanics({
                sortBy: nextSort,
                page: 1,
                preserveSelected: true,
            });
        },
        [discoverySortBy, discoverMechanics]
    );

    const changeDiscoveryPage = useCallback(
        (nextPage: number) => {
            if (nextPage < 1 || nextPage === discoveryPage) return null;
            return discoverMechanics({
                sortBy: discoverySortBy,
                page: nextPage,
                preserveSelected: true,
            });
        },
        [discoveryPage, discoverySortBy, discoverMechanics]
    );

    const createReservation = useCallback(
        async (
            mechanicOverride?: DiscoveredMechanicItem
        ): Promise<CreateBookingReservationResponse | null> => {
            const mechanic = mechanicOverride ?? state.selectedMechanic;
            const {
                selectedVehicle,
                serviceType,
                problemDescription,
                location,
                scheduledDate,
                slot,
            } = state;

            if (!mechanic) {
                setError("Please select a mechanic before confirming.");
                return null;
            }
            if (!selectedVehicle || !serviceType.trim() || !location || !scheduledDate || !slot) {
                setError("Incomplete booking details. Please review earlier steps.");
                return null;
            }

            try {
                setIsReserving(true);
                setError(null);
                paymentSettledRef.current = false;

                const trimmedDescription = problemDescription.trim();
                const reservation = await scheduledBookingService.createReservation({
                    mechanicId: mechanic.mechanicId,
                    vehicleId: selectedVehicle.id,
                    serviceType: serviceType.trim(),
                    ...(trimmedDescription
                        ? { problemDescription: trimmedDescription }
                        : {}),
                    serviceAddress: location.address.trim(),
                    scheduledDate,
                    slot,
                    latitude: location.latitude,
                    longitude: location.longitude,
                });

                setNowMs(Date.now());
                setState((prev) => ({
                    ...prev,
                    selectedMechanic: mechanic,
                    reservation,
                    paymentOrder: null,
                    confirmation: null,
                    bookingStatus: null,
                    paymentPhase: "idle",
                    step: "payment",
                }));

                return reservation;
            } catch (err) {
                const message = getApiErrorMessage(err);
                setError(message);
                return null;
            } finally {
                setIsReserving(false);
            }
        },
        [state]
    );

    const recoverBookingStatus = useCallback(
        async (
            bookingIdOverride?: string
        ): Promise<{
            status: BookingStatusResponse;
            details?: BookingDetailsResponse;
        } | null> => {
            const targetBookingId =
                bookingIdOverride ?? state.reservation?.bookingId ?? state.bookingDetails?.bookingId;

            if (!targetBookingId) {
                setError("Booking ID is unavailable for status recovery.");
                return null;
            }

            try {
                setIsRecoveringStatus(true);
                setError(null);

                const status = await scheduledBookingService.getBookingStatus(
                    targetBookingId
                );

                if (status.status === "confirmed") {
                    const details = await scheduledBookingService.getBookingDetails(
                        targetBookingId
                    );
                    paymentSettledRef.current = true;

                    const recoveredConfirmation: VerifyPaymentResponse | null =
                        details.payment && details.allocation
                            ? {
                                  bookingId: details.bookingId,
                                  bookingStatus: details.status,
                                  paymentId: details.payment.paymentId,
                                  paymentStatus: details.payment.status,
                                  razorpayOrderId: details.payment.razorpayOrderId,
                                  razorpayPaymentId:
                                      details.payment.razorpayPaymentId ?? "",
                                  amount: details.payment.amount,
                                  currency: details.payment.currency,
                                  ...(details.confirmedAt !== undefined
                                      ? { confirmedAt: details.confirmedAt }
                                      : {}),
                                  allocation: details.allocation,
                              }
                            : null;

                    setState((prev) => ({
                        ...prev,
                        bookingStatus: status,
                        bookingDetails: details,
                        confirmation: recoveredConfirmation ?? prev.confirmation,
                        paymentPhase: "confirmed",
                        step: "confirmation",
                    }));

                    return { status, details };
                }

                const nextPhase: PaymentPhase =
                    status.status === "expired"
                        ? "failed"
                        : status.payment?.status === "failed"
                          ? "failed"
                          : state.paymentPhase === "pending_recovery"
                            ? "pending_recovery"
                            : state.paymentPhase;

                setState((prev) => ({
                    ...prev,
                    bookingStatus: status,
                    paymentPhase: nextPhase,
                    reservation: prev.reservation
                        ? { ...prev.reservation, status: status.status }
                        : prev.reservation,
                }));

                return { status };
            } catch (err) {
                const message = getApiErrorMessage(err);
                setError(message);
                return null;
            } finally {
                setIsRecoveringStatus(false);
            }
        },
        [state.bookingDetails?.bookingId, state.paymentPhase, state.reservation]
    );

    const verifyPaymentWithBackend = useCallback(
        async (
            bookingId: string,
            response: RazorpayPaymentSuccessResponse
        ): Promise<VerifyPaymentResponse | null> => {
            try {
                setState((prev) => ({ ...prev, paymentPhase: "verifying" }));
                setError(null);

                const verified = await scheduledBookingService.verifyPayment({
                    bookingId,
                    razorpayOrderId: response.razorpay_order_id,
                    razorpayPaymentId: response.razorpay_payment_id,
                    razorpaySignature: response.razorpay_signature,
                });

                paymentSettledRef.current = true;
                setState((prev) => ({
                    ...prev,
                    confirmation: verified,
                    paymentPhase: "confirmed",
                    step: "confirmation",
                    reservation: prev.reservation
                        ? { ...prev.reservation, status: verified.bookingStatus }
                        : prev.reservation,
                }));

                return verified;
            } catch (err) {
                const message = getApiErrorMessage(err);
                setError(message);
                setState((prev) => ({ ...prev, paymentPhase: "pending_recovery" }));
                void recoverBookingStatus(bookingId);
                return null;
            }
        },
        [recoverBookingStatus]
    );

    const initiatePayment = useCallback(
        async (prefill?: InitiatePaymentPrefill): Promise<boolean> => {
            const reservation = state.reservation;
            if (!reservation) {
                setError("No active reservation found. Please select a mechanic first.");
                return false;
            }

            const secondsLeft = computeRemainingSeconds(
                reservation.reservationExpiresAt,
                Date.now()
            );
            if (reservation.status === "expired" || secondsLeft === 0) {
                setError(
                    "Your slot reservation has expired. Please search availability again."
                );
                return false;
            }

            try {
                setError(null);
                paymentSettledRef.current = false;
                setState((prev) => ({ ...prev, paymentPhase: "creating_order" }));

                const order: CreatePaymentOrderResponse =
                    await scheduledBookingService.createPaymentOrder(
                        reservation.bookingId
                    );

                const scriptLoaded = await loadRazorpayScript();
                const RazorpayCtor = getRazorpayConstructor();

                if (!scriptLoaded || !RazorpayCtor) {
                    setState((prev) => ({ ...prev, paymentPhase: "failed" }));
                    setError(
                        "Unable to load Razorpay Checkout. Please check your connection and try again."
                    );
                    return false;
                }

                setState((prev) => ({
                    ...prev,
                    paymentOrder: order,
                    paymentPhase: "checkout_open",
                }));

                const razorpay = new RazorpayCtor({
                    key: order.keyId,
                    amount: order.amountPaise,
                    currency: order.currency,
                    name: "RoadAssist Enterprise",
                    description: `Scheduled Booking (${reservation.serviceType})`,
                    order_id: order.razorpayOrderId,
                    ...(prefill ? { prefill } : {}),
                    notes: {
                        bookingId: reservation.bookingId,
                    },
                    theme: {
                        color: "#ff3b30",
                    },
                    handler: (paymentResponse) => {
                        void verifyPaymentWithBackend(
                            reservation.bookingId,
                            paymentResponse
                        );
                    },
                    modal: {
                        ondismiss: () => {
                            if (paymentSettledRef.current) return;
                            setState((prev) =>
                                prev.paymentPhase === "checkout_open"
                                    ? { ...prev, paymentPhase: "cancelled" }
                                    : prev
                            );
                        },
                    },
                });

                razorpay.on(
                    "payment.failed",
                    (failedResponse: RazorpayPaymentFailedResponse) => {
                        if (paymentSettledRef.current) return;
                        const reason =
                            failedResponse.error?.description ||
                            failedResponse.error?.reason ||
                            "Payment failed at Razorpay. You can retry before your reservation expires.";
                        setError(reason);
                        setState((prev) => ({ ...prev, paymentPhase: "failed" }));
                    }
                );

                razorpay.open();
                return true;
            } catch (err) {
                const message = getApiErrorMessage(err);
                setError(message);
                setState((prev) => ({ ...prev, paymentPhase: "failed" }));
                return false;
            }
        },
        [state.reservation, verifyPaymentWithBackend]
    );

    const loadBookingDetails = useCallback(
        async (bookingId: string): Promise<BookingDetailsResponse | null> => {
            try {
                setIsRecoveringStatus(true);
                setError(null);
                const details = await scheduledBookingService.getBookingDetails(
                    bookingId
                );
                setState((prev) => ({
                    ...prev,
                    bookingDetails: details,
                }));
                return details;
            } catch (err) {
                const message = getApiErrorMessage(err);
                setError(message);
                return null;
            } finally {
                setIsRecoveringStatus(false);
            }
        },
        []
    );

    return {
        state,
        discoverySortBy,
        discoveryPage,
        remainingSeconds,
        isReservationExpired,
        isDiscovering,
        isReserving,
        isRecoveringStatus,
        error,
        clearError,
        setStep,
        selectVehicle,
        setServiceType,
        setProblemDescription,
        setLocation,
        setScheduledDate,
        setSlot,
        selectMechanic,
        resetReservation,
        resetBooking,
        discoverMechanics,
        changeDiscoverySort,
        changeDiscoveryPage,
        createReservation,
        initiatePayment,
        recoverBookingStatus,
        loadBookingDetails,
    };
}
