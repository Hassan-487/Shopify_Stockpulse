import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getProductDetails,
  type ProductDetails,
} from "../services/shopify/products.server";
import { PageContainer } from "../components/layout/PageContainer";
import { PageHeader } from "../components/layout/PageHeader";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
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
  ErrorState,
} from "../components/ui";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const productId = params.id;

  if (!productId) {
    throw new Response("Product ID required", { status: 400 });
  }

  const product = await getProductDetails(admin, productId, session.shop);

  if (!product) {
    throw new Response("Product Not Found", { status: 404 });
  }

  return { product, shop: session.shop };
};

export default function ProductDetailsRoute() {
  const { product, shop } = useLoaderData<typeof loader>();
  const p = product as ProductDetails;

  return (
    <PageContainer>
      {/* Page Header */}
      <PageHeader
        title={p.title}
        subtitle={`Handle: ${p.handle} • ID: ${p.numericId}`}
        backAction={{
          url: "/app/products",
          label: "Products",
        }}
        badge={
          <div className="flex items-center gap-2">
            <Badge
              tone={
                p.status === "ACTIVE"
                  ? "success"
                  : p.status === "DRAFT"
                    ? "info"
                    : "neutral"
              }
            >
              {p.status}
            </Badge>
            {p.hasAnyActiveAlerts && (
              <Badge tone="critical">
                {p.totalActiveAlerts} Low Stock Alert{p.totalActiveAlerts > 1 ? "s" : ""}
              </Badge>
            )}
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Link
              to="/app/low-stock"
              className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium bg-white text-gray-800 border border-gray-300 shadow-xs hover:bg-gray-50 transition-colors"
            >
              Low Stock Alerts
            </Link>
            <a
              href={`https://${shop}/admin/products/${p.numericId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium bg-[#008060] text-white shadow-xs hover:bg-[#006e52] transition-colors"
            >
              Open in Shopify Admin ↗
            </a>
          </div>
        }
      />

      {/* Active Low Stock Alert Banner */}
      {p.hasAnyActiveAlerts && (
        <Banner
          tone="critical"
          title="⚠️ Low Stock Alert Active"
        >
          {p.totalActiveAlerts === 1
            ? "1 variant of this product has breached your minimum stock threshold and triggered automated notifications."
            : `${p.totalActiveAlerts} variants of this product have breached your minimum stock threshold and triggered automated notifications.`}{" "}
          <Link
            to="/app/low-stock"
            className="font-semibold underline hover:text-red-950 ml-1"
          >
            Review and manage in Low Stock Alerts →
          </Link>
        </Banner>
      )}

      {/* Main Content Layout: 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2/3 width on desktop) */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Variants Table Card */}
          <Card>
            <CardHeader
              actions={
                <span className="text-xs text-gray-500 font-medium">
                  {p.variants.length} {p.variants.length === 1 ? "Variant" : "Variants"} • {p.totalInventory} Total Units
                </span>
              }
            >
              <CardTitle>Variants & Inventory Breakdown</CardTitle>
              <CardDescription>
                Detailed stock, pricing, and active alert state across each variant
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {p.variants.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No variants found"
                    description="This product currently does not have any variants defined."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Variant</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Available</TableHead>
                      <TableHead>Stock Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {p.variants.map((v) => (
                      <TableRow key={v.id}>
                        {/* Variant Title */}
                        <TableCell>
                          <div className="font-semibold text-gray-900">
                            {v.title}
                          </div>
                          {v.barcode && (
                            <div className="text-[11px] text-gray-400">
                              Barcode: {v.barcode}
                            </div>
                          )}
                        </TableCell>

                        {/* SKU */}
                        <TableCell mono>
                          {v.sku || <span className="text-gray-400">—</span>}
                        </TableCell>

                        {/* Price */}
                        <TableCell>
                          <span className="font-semibold text-gray-900">
                            ${v.price}
                          </span>
                          {v.compareAtPrice && (
                            <span className="text-xs text-gray-400 line-through ml-1.5">
                              ${v.compareAtPrice}
                            </span>
                          )}
                        </TableCell>

                        {/* Available & Location Details */}
                        <TableCell>
                          <span
                            className={`font-bold ${
                              v.hasActiveAlert
                                ? "text-red-700"
                                : v.totalAvailable === 0
                                  ? "text-gray-400"
                                  : "text-gray-900"
                            }`}
                          >
                            {v.totalAvailable}
                          </span>
                          {v.locationLevels.length > 0 && (
                            <div className="text-[11px] text-gray-500 mt-0.5">
                              {v.locationLevels
                                .map((l) => `${l.locationName}: ${l.available}`)
                                .join(" • ")}
                            </div>
                          )}
                        </TableCell>

                        {/* Stock Status Badge */}
                        <TableCell>
                          {v.hasActiveAlert ? (
                            <Badge tone="critical">
                              Low Stock (&lt;{v.activeAlertThreshold || 10})
                            </Badge>
                          ) : v.totalAvailable > 10 ? (
                            <Badge tone="success">In Stock</Badge>
                          ) : v.totalAvailable > 0 ? (
                            <Badge tone="warning">Limited Stock</Badge>
                          ) : (
                            <Badge tone="neutral">Out of Stock</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Description Card */}
          <Card>
            <CardHeader>
              <CardTitle>Description</CardTitle>
            </CardHeader>
            <CardContent>
              {p.descriptionHtml ? (
                <div
                  className="prose prose-sm max-w-none text-xs text-gray-700 leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: p.descriptionHtml }}
                />
              ) : (
                <p className="text-xs text-gray-400 italic m-0">
                  No description provided for this product.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column (Sidebar: 1/3 width on desktop) */}
        <div className="flex flex-col gap-6">
          {/* Featured Image Card */}
          <Card>
            <CardHeader>
              <CardTitle>Media</CardTitle>
            </CardHeader>
            <CardContent>
              {p.featuredImageUrl ? (
                <div className="flex flex-col gap-3">
                  <img
                    src={p.featuredImageUrl}
                    alt={p.title}
                    className="w-full h-56 object-cover rounded-lg border border-gray-200 bg-gray-50"
                  />
                  {p.images.length > 1 && (
                    <div className="grid grid-cols-4 gap-2">
                      {p.images.slice(0, 4).map((img, idx) => (
                        <img
                          key={idx}
                          src={img.url}
                          alt={img.altText || `${p.title} thumbnail ${idx + 1}`}
                          className="w-full h-14 object-cover rounded-md border border-gray-200"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full h-44 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center text-gray-400 gap-2">
                  <span className="text-3xl">🖼️</span>
                  <span className="text-xs">No media uploaded</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Inventory Health Summary Card */}
          <Card>
            <CardHeader>
              <CardTitle>Inventory Health</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-3 text-xs">
                <div className="flex justify-between items-center py-1 border-b border-gray-100">
                  <span className="text-gray-500">Total Units</span>
                  <span className="font-bold text-gray-900">{p.totalInventory} units</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-gray-100">
                  <span className="text-gray-500">Total Variants</span>
                  <span className="font-medium text-gray-900">{p.variants.length}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-gray-100">
                  <span className="text-gray-500">Active Alert Count</span>
                  <span
                    className={`font-bold ${
                      p.totalActiveAlerts > 0 ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {p.totalActiveAlerts}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-gray-500">Inventory Status</span>
                  {p.hasAnyActiveAlerts ? (
                    <Badge tone="critical">Alert Active</Badge>
                  ) : p.totalInventory > 0 ? (
                    <Badge tone="success">Healthy</Badge>
                  ) : (
                    <Badge tone="neutral">Out of Stock</Badge>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Product Organization Metadata Card */}
          <Card>
            <CardHeader>
              <CardTitle>Product Organization</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-3 text-xs">
                <div>
                  <span className="text-gray-500 block">Vendor</span>
                  <span className="font-medium text-gray-900">
                    {p.vendor || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 block">Product Type</span>
                  <span className="font-medium text-gray-900">
                    {p.productType || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 block">Handle</span>
                  <code className="text-[11px] text-gray-700 font-mono bg-gray-100 px-1.5 py-0.5 rounded">
                    {p.handle}
                  </code>
                </div>
                <div>
                  <span className="text-gray-500 block">Created</span>
                  <span className="text-gray-700">
                    {new Date(p.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 block">Last Updated</span>
                  <span className="text-gray-700">
                    {new Date(p.updatedAt).toLocaleString()}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const errorMessage =
    error instanceof Error ? error.message : "Failed to load product details from Shopify Admin.";

  return (
    <PageContainer>
      <PageHeader
        title="Product Details"
        subtitle="Error viewing product"
        backAction={{
          url: "/app/products",
          label: "Products",
        }}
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
