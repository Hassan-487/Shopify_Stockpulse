import type { ClientLoaderFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import {
  Await,
  Link,
  useLoaderData,
  useNavigate,
  useNavigation,
  useRouteError,
} from "react-router";
import { useRef, useCallback, Suspense, useEffect, useState } from "react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getPaginatedOrders,
  type OrderListItem,
} from "../services/shopify/orders.server";
import {
  getStoreLocations,
  type StoreLocation,
} from "../services/shopify/inventory.server";
import { PageContainer } from "../components/layout/PageContainer";
import { PageHeader } from "../components/layout/PageHeader";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Badge,
  EmptyState,
  Pagination,
  TableSkeletonRows,
  Banner,
  ErrorState,
} from "../components/ui";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const query = url.searchParams.get("query") || "";
  const financialStatus = url.searchParams.get("financialStatus") || "ALL";
  const fulfillmentStatus = url.searchParams.get("fulfillmentStatus") || "ALL";
  const sort = url.searchParams.get("sort") || "CREATED_DESC";
  const store = url.searchParams.get("store") || "ALL";
  const after = url.searchParams.get("after") || null;
  const before = url.searchParams.get("before") || null;
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));

  let sortKey = "CREATED_AT";
  let reverse = true;

  switch (sort) {
    case "CREATED_ASC":
      sortKey = "CREATED_AT";
      reverse = false;
      break;
    case "NUMBER_DESC":
      sortKey = "ORDER_NUMBER";
      reverse = true;
      break;
    case "NUMBER_ASC":
      sortKey = "ORDER_NUMBER";
      reverse = false;
      break;
    case "TOTAL_DESC":
      sortKey = "TOTAL_PRICE";
      reverse = true;
      break;
    case "TOTAL_ASC":
      sortKey = "TOTAL_PRICE";
      reverse = false;
      break;
    default:
      sortKey = "CREATED_AT";
      reverse = true;
  }

  const ordersPromise = Promise.all([
    getPaginatedOrders(admin, {
      first: before ? undefined : 15,
      last: before ? 15 : undefined,
      after,
      before,
      query,
      financialStatus,
      fulfillmentStatus,
      sortKey,
      reverse,
      locationId: store,
    }),
    getStoreLocations(admin),
  ]).then(([result, storeLocations]) => {
    const totalCount = result.totalCount;
    const totalPages = Math.max(1, Math.ceil(totalCount / 15));
    const currentPage = Math.min(page, totalPages);
    return {
      orders: result.orders,
      pageInfo: result.pageInfo,
      totalCount,
      totalPages,
      currentPage,
      requiresScope: result.requiresScope ?? false,
      storeLocations,
    };
  });

  return {
    ordersData: ordersPromise,
    currentPage: page,
    filters: { query, financialStatus, fulfillmentStatus, sort, store },
    shop: session.shop,
  };
};

export function clientLoader({ request, serverLoader }: ClientLoaderFunctionArgs) {
  const url = new URL(request.url);

  const query = url.searchParams.get("query") || "";
  const financialStatus = url.searchParams.get("financialStatus") || "ALL";
  const fulfillmentStatus = url.searchParams.get("fulfillmentStatus") || "ALL";
  const sort = url.searchParams.get("sort") || "CREATED_DESC";
  const store = url.searchParams.get("store") || "ALL";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));

  const ordersPromise = serverLoader<typeof loader>().then((data) => data.ordersData);

  return {
    ordersData: ordersPromise,
    currentPage: page,
    filters: { query, financialStatus, fulfillmentStatus, sort, store },
    shop: "",
  };
}

export default function OrdersPage() {
  const {
    ordersData,
    currentPage,
    filters,
  } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const navigation = useNavigation();

  const [storeLocations, setStoreLocations] = useState<StoreLocation[]>([]);

  useEffect(() => {
    ordersData
      .then((data) => {
        if (data?.storeLocations && data.storeLocations.length > 0) {
          setStoreLocations(data.storeLocations);
        }
      })
      .catch(() => {});
  }, [ordersData]);

  const [searchValue, setSearchValue] = useState(filters.query);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSearchValue(filters.query);
  }, [filters.query]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  const isLoading =
    navigation.state === "loading" &&
    navigation.location?.pathname === "/app/orders";
  const hasActiveFilters = Boolean(
    filters.query ||
      (filters.financialStatus && filters.financialStatus !== "ALL") ||
      (filters.fulfillmentStatus && filters.fulfillmentStatus !== "ALL") ||
      (filters.sort && filters.sort !== "CREATED_DESC") ||
      (filters.store && filters.store !== "ALL"),
  );

  const handleFilterUpdate = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(window.location.search);
      if (value && value !== "ALL" && value !== "CREATED_DESC") {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      params.delete("after");
      params.delete("before");
      params.delete("page");
      navigate(`/app/orders${params.toString() ? `?${params.toString()}` : ""}`);
    },
    [navigate],
  );

  const handleSearchInput = useCallback(
    (val: string) => {
      setSearchValue(val);
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
      searchTimerRef.current = setTimeout(() => {
        const params = new URLSearchParams(window.location.search);
        if (val.trim()) {
          params.set("query", val.trim());
        } else {
          params.delete("query");
        }
        params.delete("after");
        params.delete("before");
        params.delete("page");
        navigate(`/app/orders${params.toString() ? `?${params.toString()}` : ""}`);
      }, 400);
    },
    [navigate],
  );

  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
      const params = new URLSearchParams(window.location.search);
      if (searchValue.trim()) {
        params.set("query", searchValue.trim());
      } else {
        params.delete("query");
      }
      params.delete("after");
      params.delete("before");
      params.delete("page");
      navigate(`/app/orders${params.toString() ? `?${params.toString()}` : ""}`);
    },
    [navigate, searchValue],
  );

  const handleClearFilters = useCallback(() => {
    setSearchValue("");
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    navigate("/app/orders");
  }, [navigate]);

  const buildPaginationUrl = (
    cursorKey: "after" | "before",
    cursor: string | null,
    targetPage: number,
  ) => {
    const params = new URLSearchParams();
    if (filters.query) params.set("query", filters.query);
    if (filters.financialStatus && filters.financialStatus !== "ALL") {
      params.set("financialStatus", filters.financialStatus);
    }
    if (filters.fulfillmentStatus && filters.fulfillmentStatus !== "ALL") {
      params.set("fulfillmentStatus", filters.fulfillmentStatus);
    }
    if (filters.sort && filters.sort !== "CREATED_DESC") {
      params.set("sort", filters.sort);
    }
    if (filters.store && filters.store !== "ALL") {
      params.set("store", filters.store);
    }
    if (cursor) params.set(cursorKey, cursor);
    params.set("page", String(targetPage));
    return `?${params.toString()}`;
  };

  const getFinancialBadgeTone = (status: string) => {
    switch (status.toUpperCase()) {
      case "PAID":
        return "success";
      case "PENDING":
      case "AUTHORIZED":
      case "PARTIALLY_PAID":
        return "warning";
      case "REFUNDED":
      case "VOIDED":
        return "neutral";
      default:
        return "neutral";
    }
  };

  const getFulfillmentBadgeTone = (status: string) => {
    switch (status.toUpperCase()) {
      case "FULFILLED":
        return "success";
      case "UNFULFILLED":
        return "warning";
      case "PARTIALLY_FULFILLED":
      case "ON_HOLD":
        return "info";
      default:
        return "neutral";
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Orders"
        subtitle="Track customer orders, financial status, fulfillment progression, and commerce lifecycle"
        badge={
          <Suspense
            fallback={
              <Badge tone="info">
                <span className="inline-block w-8 h-3 bg-blue-200/60 animate-pulse rounded" />
              </Badge>
            }
          >
            <Await resolve={ordersData}>
              {(data) => (
                <Badge tone="info">
                  {data.totalCount} {data.totalCount === 1 ? "Order" : "Orders"}
                </Badge>
              )}
            </Await>
          </Suspense>
        }
      />

      {/* Scope Warning Banner if read_orders scope is pending */}
      <Suspense fallback={null}>
        <Await resolve={ordersData}>
          {(data) =>
            data.requiresScope ? (
              <Banner tone="warning" title="Orders Scope Approval Pending">
                The <code>read_orders</code> access scope has been configured in{" "}
                <code>shopify.app.toml</code>. Once approved in your development
                store or partner dashboard, live orders will populate
                automatically.
              </Banner>
            ) : null
          }
        </Await>
      </Suspense>

      {/* Filter, Search & Sort Bar using Shopify Polaris Web Components */}
      <Card className="mb-5">
        <CardContent className="p-4">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 flex-wrap"
          >
            {/* Search Input using Polaris Web Component */}
            <div className="flex-1 min-w-[240px]">
              <s-search-field
                label="Search orders"
                labelAccessibilityVisibility="exclusive"
                placeholder="Search orders by number, customer, email..."
                value={searchValue}
                onInput={(e) => {
                  const val = e.currentTarget.value ?? "";
                  handleSearchInput(val);
                }}
              />
            </div>

            {/* Store Location Filter using Polaris Web Component */}
            <div className="min-w-[150px]">
              <s-select
                label="Store"
                value={filters.store}
                onChange={(e) => {
                  const val = e.currentTarget.value ?? "ALL";
                  handleFilterUpdate("store", val);
                }}
              >
                <s-option value="ALL">All Stores</s-option>
                {storeLocations.map((loc) => (
                  <s-option key={loc.id} value={loc.id}>
                    {loc.name}
                  </s-option>
                ))}
              </s-select>
            </div>

            {/* Financial Status Filter using Polaris Web Component */}
            <div className="min-w-[150px]">
              <s-select
                label="Payment"
                value={filters.financialStatus}
                onChange={(e) => {
                  const val = e.currentTarget.value ?? "ALL";
                  handleFilterUpdate("financialStatus", val);
                }}
              >
                <s-option value="ALL">All Payment Statuses</s-option>
                <s-option value="PAID">Paid</s-option>
                <s-option value="PENDING">Pending</s-option>
                <s-option value="AUTHORIZED">Authorized</s-option>
                <s-option value="REFUNDED">Refunded</s-option>
                <s-option value="PARTIALLY_PAID">Partially Paid</s-option>
                <s-option value="VOIDED">Voided</s-option>
              </s-select>
            </div>

            {/* Fulfillment Status Filter using Polaris Web Component */}
            <div className="min-w-[150px]">
              <s-select
                label="Fulfillment"
                value={filters.fulfillmentStatus}
                onChange={(e) => {
                  const val = e.currentTarget.value ?? "ALL";
                  handleFilterUpdate("fulfillmentStatus", val);
                }}
              >
                <s-option value="ALL">All Fulfillments</s-option>
                <s-option value="FULFILLED">Fulfilled</s-option>
                <s-option value="UNFULFILLED">Unfulfilled</s-option>
                <s-option value="PARTIALLY_FULFILLED">Partially Fulfilled</s-option>
                <s-option value="ON_HOLD">On Hold</s-option>
              </s-select>
            </div>

            {/* Sort Options using Polaris Web Component */}
            <div className="min-w-[170px]">
              <s-select
                label="Sort"
                value={filters.sort}
                onChange={(e) => {
                  const val = e.currentTarget.value ?? "CREATED_DESC";
                  handleFilterUpdate("sort", val);
                }}
              >
                <s-option value="CREATED_DESC">Date: Newest First</s-option>
                <s-option value="CREATED_ASC">Date: Oldest First</s-option>
                <s-option value="NUMBER_DESC">Order Number: High to Low</s-option>
                <s-option value="NUMBER_ASC">Order Number: Low to High</s-option>
                <s-option value="TOTAL_DESC">Total: High to Low</s-option>
                <s-option value="TOTAL_ASC">Total: Low to High</s-option>
              </s-select>
            </div>

            {/* Clear Filters using Polaris Web Component */}
            {hasActiveFilters && (
              <div className="flex items-center pb-1">
                <s-button
                  variant="tertiary"
                  onClick={handleClearFilters}
                >
                  Clear Filters
                </s-button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Orders Table Card */}
      <Card>
        <CardHeader>
          <CardTitle>Orders Directory</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Suspense fallback={<OrdersTableSkeleton />}>
            <Await
              resolve={ordersData}
              errorElement={
                <div className="p-6">
                  <ErrorState
                    title="Failed to load orders"
                    message="Could not load orders from Shopify Admin GraphQL API. Please check your connection and try again."
                    onRetry={() => window.location.reload()}
                  />
                </div>
              }
            >
              {(data) => {
                const { orders, pageInfo, totalCount, totalPages } = data;

                return (
                  <>
                    {orders.length === 0 && !isLoading ? (
                      <div className="p-6">
                        <EmptyState
                          title={
                            hasActiveFilters
                              ? "No orders match your criteria"
                              : "No orders found"
                          }
                          description={
                            hasActiveFilters
                              ? "Try adjusting your search query, changing status filter, or clearing all filters."
                              : "No orders have been placed in your Shopify store yet. When customers complete checkout, orders will appear here automatically."
                          }
                          action={
                            hasActiveFilters ? (
                              <Link
                                to="/app/orders"
                                className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium bg-white text-gray-800 border border-gray-300 shadow-xs hover:bg-gray-50 transition-colors"
                              >
                                Clear All Filters
                              </Link>
                            ) : undefined
                          }
                          icon={
                            <svg
                              className="w-6 h-6 text-gray-400"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.75"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <circle cx="9" cy="21" r="1" />
                              <circle cx="20" cy="21" r="1" />
                              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                            </svg>
                          }
                        />
                      </div>
                    ) : (
                      <div className="relative">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Order</TableHead>
                              <TableHead>Customer</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>Store</TableHead>
                              <TableHead>Total</TableHead>
                              <TableHead>Payment</TableHead>
                              <TableHead>Fulfillment</TableHead>
                              <TableHead align="right">Action</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {isLoading ? (
                              <TableSkeletonRows rows={5} columns={8} />
                            ) : (
                              orders.map((order: OrderListItem) => (
                                <TableRow key={order.id}>
                                  {/* Order Number */}
                                  <TableCell>
                                    <Link
                                      to={`/app/orders/${order.numericId}`}
                                      className="font-bold text-gray-900 hover:text-[#008060] transition-colors"
                                    >
                                      {order.name}
                                    </Link>
                                  </TableCell>

                                  {/* Customer */}
                                  <TableCell>
                                    <div className="font-medium text-gray-900">
                                      {order.customer?.displayName || "Guest"}
                                    </div>
                                    {order.customer?.email && (
                                      <div className="text-[11px] text-gray-500">
                                        {order.customer.email}
                                      </div>
                                    )}
                                  </TableCell>

                                  {/* Date */}
                                  <TableCell className="text-xs text-gray-600 whitespace-nowrap">
                                    {new Date(order.createdAt).toLocaleDateString(undefined, {
                                      month: "short",
                                      day: "numeric",
                                      year: "numeric",
                                    })}
                                  </TableCell>

                                  {/* Store */}
                                  <TableCell className="text-xs text-gray-700 whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-700 border border-gray-200 truncate max-w-[150px]">
                                      {order.locationName || "Shop location"}
                                    </span>
                                  </TableCell>

                                  {/* Total Price */}
                                  <TableCell className="font-semibold text-gray-900 whitespace-nowrap">
                                    ${order.totalPrice} {order.currencyCode}
                                  </TableCell>

                                  {/* Financial Status */}
                                  <TableCell>
                                    <Badge tone={getFinancialBadgeTone(order.financialStatus)}>
                                      {order.financialStatus}
                                    </Badge>
                                  </TableCell>

                                  {/* Fulfillment Status */}
                                  <TableCell>
                                    <Badge tone={getFulfillmentBadgeTone(order.fulfillmentStatus)}>
                                      {order.fulfillmentStatus}
                                    </Badge>
                                  </TableCell>

                                  {/* Action link */}
                                  <TableCell align="right">
                                    <Link
                                      to={`/app/orders/${order.numericId}`}
                                      className="text-xs text-[#008060] hover:text-[#006e52] font-semibold hover:underline"
                                    >
                                      View →
                                    </Link>
                                  </TableCell>
                                </TableRow>
                              ))
                            )}
                          </TableBody>
                        </Table>

                        {/* Cursor-Based Pagination Bar */}
                        <Pagination
                          hasNextPage={pageInfo.hasNextPage}
                          hasPreviousPage={pageInfo.hasPreviousPage}
                          isLoading={isLoading}
                          onNextPage={() => {
                            if (pageInfo.endCursor) {
                              navigate(
                                buildPaginationUrl(
                                  "after",
                                  pageInfo.endCursor,
                                  Math.min(currentPage + 1, totalPages),
                                ),
                              );
                            }
                          }}
                          onPreviousPage={() => {
                            if (pageInfo.startCursor) {
                              navigate(
                                buildPaginationUrl(
                                  "before",
                                  pageInfo.startCursor,
                                  Math.max(1, currentPage - 1),
                                ),
                              );
                            }
                          }}
                          infoText={`Showing ${orders.length} of ${totalCount} orders (Page ${currentPage} of ${totalPages})`}
                        />
                      </div>
                    )}
                  </>
                );
              }}
            </Await>
          </Suspense>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

function OrdersTableSkeleton() {
  return (
    <div className="relative">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Store</TableHead>
            <TableHead>Total</TableHead>
            <TableHead>Payment</TableHead>
            <TableHead>Fulfillment</TableHead>
            <TableHead align="right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableSkeletonRows rows={5} columns={8} />
        </TableBody>
      </Table>
      <div className="p-4 border-t border-gray-100 flex items-center justify-between">
        <div className="h-4 w-48 bg-gray-200 animate-pulse rounded" />
        <div className="flex gap-2">
          <div className="h-8 w-20 bg-gray-200 animate-pulse rounded" />
          <div className="h-8 w-20 bg-gray-200 animate-pulse rounded" />
        </div>
      </div>
    </div>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const errorMessage =
    error instanceof Error ? error.message : "Failed to load orders from Shopify Admin GraphQL API.";

  return (
    <PageContainer>
      <PageHeader
        title="Orders"
        subtitle="Manage customer orders from your Shopify store"
      />
      <ErrorState
        title="Something went wrong."
        message={errorMessage}
        onRetry={() => window.location.reload()}
      />
    </PageContainer>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
