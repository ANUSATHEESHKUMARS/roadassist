import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AdminUser,
  AuthProvider,
  UserStats,
  UserStatus,
} from "@/types/admin/user";
import { getApiErrorMessage } from "@/api/apiError";
import ConfirmActionModal from "@/components/admin/layout/ConfirmActionModal";
import { UserManagementHeader } from "@/components/admin/user/UserMangementHeader";
import { UserStatsCards } from "@/components/admin/user/UserStatsCards";
import { UserSearchAndFilters } from "@/components/admin/user/UserSearchAndFilters";
import { UserTable } from "@/components/admin/user/UserTable";
import { UserPagination } from "@/components/admin/user/UserPagination";
import { Button } from "@/components/ui/button";
import {
  blockAdminUser,
  getAdminUser,
  unblockAdminuser,
} from "@/services/admin/adminUserService";
import { useToast } from "@/components/ui/toast/ToastProvider";

interface PendingStatusAction {
  user: AdminUser;
  action: "block" | "unblock";
}

const DEFAULT_STATS: UserStats = {
  totalUsers: 0,
  activeUsers: 0,
  blockedUsers: 0,
};

export default function AdminUserPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<UserStats>(DEFAULT_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | UserStatus>("all");
  const [providerFilter, setProviderFilter] = useState<"all" | AuthProvider>(
    "all"
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPage, setTotalPage] = useState(0);
  const [totalRecords, setTotalRecords] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [pendingAction, setPendingAction] =
    useState<PendingStatusAction | null>(null);
  const [isMutatingStatus, setIsMutatingStatus] = useState(false);

  const latestRequestIdRef = useRef(0);
  const { showToast } = useToast();

  const fetchUsers = useCallback(
    async (
      searchValue: string,
      page: number,
      limit: number,
      statusValue: "all" | UserStatus,
      providerValue: "all" | AuthProvider
    ) => {
      const requestId = ++latestRequestIdRef.current;
      try {
        setIsLoading(true);
        setError(null);

        const response = await getAdminUser({
          search: searchValue,
          page,
          limit,
          ...(statusValue !== "all" ? { status: statusValue } : {}),
          ...(providerValue !== "all"
            ? { authProvider: providerValue }
            : {}),
        });

        if (requestId !== latestRequestIdRef.current) return;

        setUsers(response.data);
        setStats(response.stats ?? DEFAULT_STATS);
        setCurrentPage(response.pagination.currentPage);
        setTotalPage(response.pagination.totalPage);
        setTotalRecords(response.pagination.totalRecords);
        setPageSize(response.pagination.pageSize);
      } catch (err) {
        if (requestId !== latestRequestIdRef.current) return;
        setError(getApiErrorMessage(err) || "Failed to load customers");
      } finally {
        if (requestId === latestRequestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    const requestId = ++latestRequestIdRef.current;

    const loadInitialUsers = async () => {
      try {
        const response = await getAdminUser({ page: 1, limit: 10 });
        if (!cancelled && requestId === latestRequestIdRef.current) {
          setUsers(response.data);
          setStats(response.stats ?? DEFAULT_STATS);
          setCurrentPage(response.pagination.currentPage);
          setTotalPage(response.pagination.totalPage);
          setTotalRecords(response.pagination.totalRecords);
          setPageSize(response.pagination.pageSize);
          setError(null);
        }
      } catch (err) {
        if (!cancelled && requestId === latestRequestIdRef.current) {
          setError(getApiErrorMessage(err) || "Failed to load customers");
        }
      } finally {
        if (!cancelled && requestId === latestRequestIdRef.current) {
          setIsLoading(false);
        }
      }
    };

    void loadInitialUsers();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleConfirmStatusAction = async () => {
    if (!pendingAction || isMutatingStatus) return;

    const { user, action } = pendingAction;
    try {
      setIsMutatingStatus(true);
      const response =
        action === "block"
          ? await blockAdminUser(user.userId)
          : await unblockAdminuser(user.userId);

      showToast(
        response.message ||
          (action === "block"
            ? "Customer blocked successfully"
            : "Customer unblocked successfully"),
        "success"
      );
      setPendingAction(null);

      await fetchUsers(
        search,
        currentPage,
        pageSize,
        statusFilter,
        providerFilter
      );
    } catch (err) {
      showToast(
        getApiErrorMessage(err) ||
          (action === "block"
            ? "Failed to block customer"
            : "Failed to unblock customer"),
        "error"
      );
    } finally {
      setIsMutatingStatus(false);
    }
  };

  const handlePageChange = (page: number) => {
    void fetchUsers(search, page, pageSize, statusFilter, providerFilter);
  };

  const handleSearch = (value: string) => {
    setSearch(value);
    setCurrentPage(1);
    void fetchUsers(value, 1, pageSize, statusFilter, providerFilter);
  };

  const handleStatusChange = (status: "all" | UserStatus) => {
    setStatusFilter(status);
    setCurrentPage(1);
    void fetchUsers(search, 1, pageSize, status, providerFilter);
  };

  const handleProviderChange = (provider: "all" | AuthProvider) => {
    setProviderFilter(provider);
    setCurrentPage(1);
    void fetchUsers(search, 1, pageSize, statusFilter, provider);
  };

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setProviderFilter("all");
    setCurrentPage(1);
    void fetchUsers("", 1, pageSize, "all", "all");
  };

  const handleRefresh = () => {
    void fetchUsers(search, currentPage, pageSize, statusFilter, providerFilter);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
    void fetchUsers(search, 1, size, statusFilter, providerFilter);
  };

  if (error) {
    return (
      <div className="space-y-6">
        <UserManagementHeader />

        <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-destructive">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
          >
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <UserManagementHeader />

      <UserStatsCards stats={stats} />

      <UserSearchAndFilters
        searchQuery={search}
        statusFilter={statusFilter}
        providerFilter={providerFilter}
        isLoading={isLoading}
        onSearch={handleSearch}
        onStatusChange={handleStatusChange}
        onProviderChange={handleProviderChange}
        onReset={handleResetFilters}
        onRefresh={handleRefresh}
      />

      <UserTable
        users={users}
        isLoading={isLoading}
        mutatingUserId={isMutatingStatus ? pendingAction?.user.userId : null}
        onBlock={(user) => setPendingAction({ user, action: "block" })}
        onUnblock={(user) => setPendingAction({ user, action: "unblock" })}
      />

      <UserPagination
        currentPage={currentPage}
        totalPages={totalPage}
        totalRecords={totalRecords}
        pageSize={pageSize}
        disabled={isLoading}
        itemLabel="customers"
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />

      {pendingAction && (
        <ConfirmActionModal
          title={
            pendingAction.action === "block"
              ? "Block Customer Account"
              : "Unblock Customer Account"
          }
          message={
            pendingAction.action === "block"
              ? `Are you sure you want to block ${pendingAction.user.fullName} (${pendingAction.user.email})? They will be prevented from accessing customer services.`
              : `Are you sure you want to unblock ${pendingAction.user.fullName} (${pendingAction.user.email}) and restore platform access?`
          }
          confirmLabel={
            pendingAction.action === "block"
              ? "Block Account"
              : "Unblock Account"
          }
          loading={isMutatingStatus}
          onConfirm={() => void handleConfirmStatusAction()}
          onCancel={() => {
            if (!isMutatingStatus) {
              setPendingAction(null);
            }
          }}
        />
      )}
    </div>
  );
}