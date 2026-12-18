import type { ActionFunctionArgs, ClientLoaderFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import {
  Await,
  Link,
  useFetcher,
  useLoaderData,
  useNavigate,
  useNavigation,
  useRouteError,
} from "react-router";
import { useState, useRef, useCallback, Suspense, useEffect } from "react";
import { SlidersHorizontal } from "lucide-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getPaginatedProducts,
  type ProductListItem,
} from "../services/shopify/products.server";
import {
  adjustInventoryQuantities,
  getStoreLocations,
  type StoreLocation,
} from "../services/shopify/inventory.server";
import { StockAdjustmentDrawer } from "../components/inventory/StockAdjustmentDrawer";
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
  Banner,
  EmptyState,
  Pagination,
  TableSkeletonRows,
  ErrorState,
} from "../components/ui";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "adjust_inventory") {
    const rawPayload = formData.get("payload");
    if (!rawPayload || typeof rawPayload !== "string") {
      return Response.json(
        { success: false, errors: ["Missing adjustment payload."] },
        { status: 400 },
      );
    }

    try {
      const { changes, reason } = JSON.parse(rawPayload);
      const result = await adjustInventoryQuantities(admin, {
        shop: session.shop,
        changes,
        reason: reason || "correction",
      });

      return Response.json(result);
    } catch (err) {
      console.error("[ProductsRoute] Inventory adjustment error:", err);
      return Response.json(
        {
          success: false,
          errors: [
            err instanceof Error ? err.message : "Failed to process adjustment.",
          ],
        },
        { status: 500 },
      );
    }
  }

  return Response.json(
    { success: false, errors: ["Unknown action intent."] },
    { status: 400 },
  );
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const query = url.searchParams.get("query") || "";
  const status = url.searchParams.get("status") || "ALL";
  const sort = url.searchParams.get("sort") || "TITLE_ASC";
  const store = url.searchParams.get("store") || "ALL";
  const after = url.searchParams.get("after") || null;
  const before = url.searchParams.get("before") || null;
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));

  let sortKey = "TITLE";
  let reverse = false;

  switch (sort) {
    case "TITLE_DESC":
      sortKey = "TITLE";
      reverse = true;
      break;
    case "CREATED_DESC":
      sortKey = "CREATED_AT";
      reverse = true;
      break;
    case "CREATED_ASC":
      sortKey = "CREATED_AT";
      reverse = false;
      break;
    case "INVENTORY_DESC":
      sortKey = "INVENTORY_TOTAL";
      reverse = true;
      break;
    case "INVENTORY_ASC":
      sortKey = "INVENTORY_TOTAL";
      reverse = false;
      break;
    default:
      sortKey = "TITLE";
      reverse = false;
  }

  const productsPromise = Promise.all([
    getPaginatedProducts(admin, {
      first: before ? undefined : 15,
      last: before ? 15 : undefined,
      after,
      before,
      query,
      status,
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
      products: result.products,
      pageInfo: result.pageInfo,
      totalCount,
      totalPages,
      currentPage,
      storeLocations,
    };
  });

  const hasWriteInventoryScope = session.scope?.includes("write_inventory") ?? true;

  return {
    productsData: productsPromise,
    currentPage: page,
    filters: { query, status, sort, store },
    hasWriteInventoryScope,
  };
};

export function clientLoader({ request, serverLoader }: ClientLoaderFunctionArgs) {
  const url = new URL(request.url);

  const query = url.searchParams.get("query") || "";
  const status = url.searchParams.get("status") || "ALL";
  const sort = url.searchParams.get("sort") || "TITLE_ASC";
  const store = url.searchParams.get("store") || "ALL";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));

  const productsPromise = serverLoader<typeof loader>().then((data) => data.productsData);

  return {
    productsData: productsPromise,
    currentPage: page,
    filters: { query, status, sort, store },
    hasWriteInventoryScope: true,
  };
}

export default function ProductsPage() {
  const {
    productsData,
    currentPage,
    filters,
    hasWriteInventoryScope,
  } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const navigation = useNavigation();

  const [selectedProductForAdjustment, setSelectedProductForAdjustment] =
    useState<ProductListItem | null>(null);
  const [storeLocations, setStoreLocations] = useState<StoreLocation[]>([]);

  useEffect(() => {
    productsData
      .then((data) => {
        if (data?.storeLocations && data.storeLocations.length > 0) {
          setStoreLocations(data.storeLocations);
        }
      })
      .catch(() => {});
  }, [productsData]);

  const adjustFetcher = useFetcher<typeof action>();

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

  const isLoading = navigation.state === "loading"
    && navigation.location?.pathname === "/app/products";
  const hasActiveFilters = Boolean(
    filters.query ||
      (filters.status && filters.status !== "ALL") ||
      (filters.sort && filters.sort !== "TITLE_ASC") ||
      (filters.store && filters.store !== "ALL"),
  );

  const handleFilterUpdate = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(window.location.search);
      if (value && value !== "ALL" && value !== "TITLE_ASC") {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      params.delete("after");
      params.delete("before");
      params.delete("page");
      navigate(`/app/products${params.toString() ? `?${params.toString()}` : ""}`);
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
        navigate(`/app/products${params.toString() ? `?${params.toString()}` : ""}`);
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
      navigate(`/app/products${params.toString() ? `?${params.toString()}` : ""}`);
    },
    [navigate, searchValue],
  );

  const handleClearFilters = useCallback(() => {
    setSearchValue("");
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    navigate("/app/products");
  }, [navigate]);

  const buildPaginationUrl = (
    cursorKey: "after" | "before",
    cursor: string | null,
    targetPage: number,
  ) => {
    const params = new URLSearchParams();
    if (filters.query) params.set("query", filters.query);
    if (filters.status && filters.status !== "ALL") params.set("status", filters.status);
    if (filters.sort && filters.sort !== "TITLE_ASC") params.set("sort", filters.sort);
    if (filters.store && filters.store !== "ALL") params.set("store", filters.store);
    if (cursor) params.set(cursorKey, cursor);
    params.set("page", String(targetPage));
    return `?${params.toString()}`;
  };

  return (
    <PageContainer>
      <PageHeader
        title="Products"
        subtitle="Manage and view products, statuses, variants, and stock from your Shopify store"
        badge={
          <Suspense
            fallback={
              <Badge tone="info">
                <span className="inline-block w-8 h-3 bg-blue-200/60 animate-pulse rounded" />
              </Badge>
            }
          >
            <Await resolve={productsData}>
              {(data) => (
                <Badge tone="info">
                  {data.totalCount} {data.totalCount === 1 ? "Product" : "Products"}
                </Badge>
              )}
            </Await>
          </Suspense>
        }
      />

      {/* Scope Warning Banner if write_inventory scope needs merchant re-authorization */}
      {!hasWriteInventoryScope && (
        <Banner
          tone="warning"
          title="Updated Permission Approval Required"
        >
          The <code>write_inventory</code> permission has been configured in <code>shopify.app.toml</code>.
          If your development store displays access errors when adjusting stock, please grant the updated permissions in your store.
        </Banner>
      )}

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
                label="Search products"
                labelAccessibilityVisibility="exclusive"
                placeholder="Search products by title..."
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

            {/* Status Filter using Polaris Web Component */}
            <div className="min-w-[140px]">
              <s-select
                label="Status"
                value={filters.status}
                onChange={(e) => {
                  const val = e.currentTarget.value ?? "ALL";
                  handleFilterUpdate("status", val);
                }}
              >
                <s-option value="ALL">All Statuses</s-option>
                <s-option value="ACTIVE">Active</s-option>
                <s-option value="DRAFT">Draft</s-option>
                <s-option value="ARCHIVED">Archived</s-option>
              </s-select>
            </div>

            {/* Sort Options using Polaris Web Component */}
            <div className="min-w-[170px]">
              <s-select
                label="Sort"
                value={filters.sort}
                onChange={(e) => {
                  const val = e.currentTarget.value ?? "TITLE_ASC";
                  handleFilterUpdate("sort", val);
                }}
              >
                <s-option value="TITLE_ASC">Title: A–Z</s-option>
                <s-option value="TITLE_DESC">Title: Z–A</s-option>
                <s-option value="CREATED_DESC">Newest First</s-option>
                <s-option value="CREATED_ASC">Oldest First</s-option>
                <s-option value="INVENTORY_DESC">Inventory: High to Low</s-option>
                <s-option value="INVENTORY_ASC">Inventory: Low to High</s-option>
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

      {/* Product Catalog Table */}
      <Card>
        <CardHeader>
          <CardTitle>Product Catalog</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Suspense fallback={<ProductsTableSkeleton />}>
            <Await
              resolve={productsData}
              errorElement={
                <div className="p-6">
                  <ErrorState
                    title="Failed to load products"
                    message="Could not load products from Shopify Admin GraphQL API. Please check your network and try again."
                    onRetry={() => window.location.reload()}
                  />
                </div>
              }
            >
              {(data) => {
                const { products, pageInfo, totalCount, totalPages } = data;

                return (
                  <>
                    {products.length === 0 && !isLoading ? (
                      <div className="p-6">
                        <EmptyState
                          title={hasActiveFilters ? "No products match your criteria" : "No products found"}
                          description={
                            hasActiveFilters
                              ? "Try adjusting your search query, changing status filter, or clearing all filters."
                              : "Your store catalog does not have any products yet. Products created in Shopify Admin will appear here."
                          }
                          action={
                            hasActiveFilters ? (
                              <Link
                                to="/app/products"
                                className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium bg-white text-gray-800 border border-gray-300 shadow-xs hover:bg-gray-50 transition-colors"
                              >
                                Clear All Filters
                              </Link>
                            ) : undefined
                          }
                        />
                      </div>
                    ) : (
                      <div className="relative">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Product</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Variants</TableHead>
                              <TableHead>Total Inventory</TableHead>
                              <TableHead align="right">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {isLoading ? (
                              <TableSkeletonRows rows={5} columns={5} />
                            ) : (
                              products.map((product: ProductListItem) => (
                                <TableRow key={product.id}>
                                  {/* Product Column: Image + Title + Handle */}
                                  <TableCell>
                                    <div className="flex items-center gap-3">
                                      {product.imageUrl ? (
                                        <img
                                          src={product.imageUrl}
                                          alt={product.title}
                                          className="w-10 h-10 object-cover rounded-md border border-gray-200 bg-gray-50 flex-shrink-0"
                                        />
                                      ) : (
                                        <div className="w-10 h-10 rounded-md border border-gray-200 bg-gray-100 flex items-center justify-center text-gray-400 flex-shrink-0 text-sm">
                                          📦
                                        </div>
                                      )}
                                      <div>
                                        <Link
                                          to={`/app/products/${product.numericId}`}
                                          className="font-semibold text-gray-900 hover:text-[#008060] transition-colors"
                                        >
                                          {product.title}
                                        </Link>
                                        <div className="text-[11px] text-gray-500 font-mono mt-0.5">
                                          {product.handle}
                                        </div>
                                      </div>
                                    </div>
                                  </TableCell>

                                  {/* Status Column */}
                                  <TableCell>
                                    <Badge
                                      tone={
                                        product.status === "ACTIVE"
                                          ? "success"
                                          : product.status === "DRAFT"
                                            ? "info"
                                            : "neutral"
                                      }
                                    >
                                      {product.status}
                                    </Badge>
                                  </TableCell>

                                  {/* Variants Column */}
                                  <TableCell>
                                    <span className="font-medium text-gray-800">
                                      {product.variantsCount}
                                    </span>{" "}
                                    <span className="text-xs text-gray-500">
                                      {product.variantsCount === 1 ? "variant" : "variants"}
                                    </span>
                                  </TableCell>

                                  {/* Total Inventory Column */}
                                  <TableCell>
                                    <Badge
                                      tone={
                                        product.totalInventory > 10
                                          ? "success"
                                          : product.totalInventory > 0
                                            ? "warning"
                                            : "critical"
                                      }
                                    >
                                      {product.totalInventory}{" "}
                                      {product.totalInventory === 1 ? "unit" : "units"}
                                    </Badge>
                                    {filters.store && filters.store !== "ALL" && (
                                      <div className="text-[10px] text-emerald-700 font-medium mt-0.5 truncate max-w-[140px]">
                                        at {storeLocations.find((l) => l.id === filters.store)?.name || "Selected Store"}
                                      </div>
                                    )}
                                  </TableCell>

                                  {/* Actions Column: Adjust Stock & View Details */}
                                  <TableCell align="right">
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setStoreLocations(data.storeLocations);
                                          setSelectedProductForAdjustment(product);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#008060] bg-[#008060]/5 hover:bg-[#008060]/15 rounded-md border border-[#008060]/20 transition-colors shadow-2xs hover:shadow-xs cursor-pointer"
                                        title="Adjust stock per variant and location"
                                      >
                                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#008060]" />
                                        <span>Adjust Stock</span>
                                      </button>
                                      <Link
                                        to={`/app/products/${product.numericId}`}
                                        className="text-xs text-gray-500 hover:text-gray-900 font-medium px-2 py-1 hover:underline"
                                      >
                                        View →
                                      </Link>
                                    </div>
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
                          infoText={`Showing ${products.length} of ${totalCount} products (Page ${currentPage} of ${totalPages})`}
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

      {/* Stock Adjustment Right Drawer */}
      <StockAdjustmentDrawer
        isOpen={Boolean(selectedProductForAdjustment)}
        onClose={() => setSelectedProductForAdjustment(null)}
        product={selectedProductForAdjustment}
        storeLocations={storeLocations}
        isSubmitting={adjustFetcher.state === "submitting"}
        actionResult={adjustFetcher.data}
        onSubmit={(changes, reason) => {
          adjustFetcher.submit(
            {
              intent: "adjust_inventory",
              payload: JSON.stringify({ changes, reason }),
            },
            { method: "post" },
          );
        }}
      />
    </PageContainer>
  );
}

function ProductsTableSkeleton() {
  return (
    <div className="relative">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Product</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Variants</TableHead>
            <TableHead>Total Inventory</TableHead>
            <TableHead align="right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableSkeletonRows rows={5} columns={5} />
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
    error instanceof Error ? error.message : "Failed to load products from Shopify Admin GraphQL API.";

  return (
    <PageContainer>
      <PageHeader
        title="Products"
        subtitle="Manage and view products from your Shopify store"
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
