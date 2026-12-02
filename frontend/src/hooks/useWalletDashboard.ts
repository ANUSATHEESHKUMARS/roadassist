import { useCallback, useEffect, useRef, useState } from "react";

import { getApiErrorMessage } from "@/api/apiError";
import { useToast } from "@/components/ui/toast/ToastProvider";
import type {
    PaginatedWalletTransactions,
    WalletBalanceSummary,
    WalletDashboardResponse,
    WalletTransactionItem,
    WalletTransactionsQuery,
} from "@/types/wallet";

const DEFAULT_PAGE_SIZE = 10;

const EMPTY_FILTERS: WalletTransactionsQuery = {
    type: "",
    direction: "",
    balanceBucket: "",
    fromDate: "",
    toDate: "",
};

interface UseWalletDashboardOptions {
    fetchDashboard: (
        query?: WalletTransactionsQuery
    ) => Promise<WalletDashboardResponse>;
    fetchTransactions: (
        query?: WalletTransactionsQuery
    ) => Promise<PaginatedWalletTransactions>;
}

export function useWalletDashboard({
    fetchDashboard,
    fetchTransactions,
}: UseWalletDashboardOptions) {
    const { showToast } = useToast();

    const [summary, setSummary] = useState<WalletBalanceSummary | null>(null);
    const [transactions, setTransactions] = useState<WalletTransactionItem[]>(
        []
    );
    const [totalRecords, setTotalRecords] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const [totalPages, setTotalPages] = useState(1);
    const [filters, setFilters] =
        useState<WalletTransactionsQuery>(EMPTY_FILTERS);

    const [loading, setLoading] = useState(true);
    const [transactionsLoading, setTransactionsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [refreshTick, setRefreshTick] = useState(0);
    const hasLoadedSummaryRef = useRef(false);
    const forceFullReloadRef = useRef(true);
    const requestSeqRef = useRef(0);

    useEffect(() => {
        const seq = ++requestSeqRef.current;
        const shouldLoadSummary =
            forceFullReloadRef.current || !hasLoadedSummaryRef.current;
        forceFullReloadRef.current = false;

        const requestPromise = shouldLoadSummary
            ? fetchDashboard({
                  ...filters,
                  page: currentPage,
                  limit: pageSize,
              }).then((data) => {
                  if (seq !== requestSeqRef.current) return;
                  setSummary(data.summary);
                  setTransactions(data.transactions.items);
                  setTotalRecords(data.transactions.total);
                  setCurrentPage(data.transactions.page);
                  setPageSize(data.transactions.limit);
                  setTotalPages(data.transactions.totalPages);
                  hasLoadedSummaryRef.current = true;
              })
            : fetchTransactions({
                  ...filters,
                  page: currentPage,
                  limit: pageSize,
              }).then((txData) => {
                  if (seq !== requestSeqRef.current) return;
                  setTransactions(txData.items);
                  setTotalRecords(txData.total);
                  setCurrentPage(txData.page);
                  setPageSize(txData.limit);
                  setTotalPages(txData.totalPages);
              });

        requestPromise
            .then(() => {
                if (seq === requestSeqRef.current) {
                    setError(null);
                }
            })
            .catch((err: unknown) => {
                if (seq !== requestSeqRef.current) return;
                const message = getApiErrorMessage(err);
                setError(message);
                showToast(message, "error");
            })
            .finally(() => {
                if (seq === requestSeqRef.current) {
                    setLoading(false);
                    setTransactionsLoading(false);
                }
            });
    }, [
        currentPage,
        pageSize,
        filters,
        refreshTick,
        fetchDashboard,
        fetchTransactions,
        showToast,
    ]);

    const handleRefresh = useCallback(() => {
        forceFullReloadRef.current = true;
        setLoading(true);
        setError(null);
        setRefreshTick((t) => t + 1);
    }, []);

    const handleFilterChange = useCallback(
        (next: Partial<WalletTransactionsQuery>) => {
            setTransactionsLoading(true);
            setError(null);
            setFilters((prev) => ({ ...prev, ...next }));
            setCurrentPage(1);
        },
        []
    );

    const handleResetFilters = useCallback(() => {
        setTransactionsLoading(true);
        setError(null);
        setFilters(EMPTY_FILTERS);
        setCurrentPage(1);
    }, []);

    const handlePageChange = useCallback((page: number) => {
        setTransactionsLoading(true);
        setError(null);
        setCurrentPage(page);
    }, []);

    const handlePageSizeChange = useCallback((size: number) => {
        setTransactionsLoading(true);
        setError(null);
        setPageSize(size);
        setCurrentPage(1);
    }, []);

    return {
        summary,
        transactions,
        totalRecords,
        currentPage,
        pageSize,
        totalPages,
        filters,
        loading,
        transactionsLoading,
        error,
        handleRefresh,
        handleFilterChange,
        handleResetFilters,
        handlePageChange,
        handlePageSizeChange,
    };
}
