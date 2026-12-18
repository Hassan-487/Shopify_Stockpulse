import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getOrderDetail,
  type OrderDetail,
} from "../services/shopify/orders.server";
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
  const orderId = params.id;

  if (!orderId) {
    throw new Response("Order ID required", { status: 400 });
  }

  const order = await getOrderDetail(admin, orderId);

  if (!order) {
    throw new Response("Order Not Found", { status: 404 });
  }

  return { order, shop: session.shop };
};

export default function OrderDetailsRoute() {
  const { order, shop } = useLoaderData<typeof loader>();
  const o = order as OrderDetail;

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

  const isPaid = o.financialStatus.toUpperCase() === "PAID";
  const isFulfilled = o.fulfillmentStatus.toUpperCase() === "FULFILLED";

  return (
    <PageContainer>
      {/* Page Header */}
      <PageHeader
        title={`Order ${o.name}`}
        subtitle={`Placed on ${new Date(o.createdAt).toLocaleString(undefined, {
          dateStyle: "long",
          timeStyle: "short",
        })}`}
        backAction={{
          url: "/app/orders",
          label: "Orders",
        }}
        badge={
          <div className="flex items-center gap-2 flex-wrap">
            <Badge tone={getFinancialBadgeTone(o.financialStatus)}>
              {o.financialStatus}
            </Badge>
            <Badge tone={getFulfillmentBadgeTone(o.fulfillmentStatus)}>
              {o.fulfillmentStatus}
            </Badge>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <a
              href={`https://${shop}/admin/orders/${o.numericId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium bg-[#008060] text-white shadow-xs hover:bg-[#006e52] transition-colors"
            >
              Open in Shopify Admin ↗
            </a>
          </div>
        }
      />

      {/* Cancellation Notice if applicable */}
      {o.cancelledAt && (
        <Banner tone="critical" title="Order Cancelled">
          This order was cancelled on {new Date(o.cancelledAt).toLocaleDateString()}.
          {o.cancelReason && ` Reason: ${o.cancelReason}`}
        </Banner>
      )}

      {/* Commerce Lifecycle Flow Card */}
      <Card className="mb-6 bg-gradient-to-r from-gray-50 via-white to-gray-50">
        <CardContent className="p-4">
          <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-3">
            Commerce Lifecycle Progression
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            {/* Step 1: Customer */}
            <div className="p-2.5 rounded-lg bg-white border border-gray-200 shadow-2xs">
              <div className="text-base mb-1">👤</div>
              <div className="text-xs font-bold text-gray-900">Customer</div>
              <div className="text-[11px] text-gray-500 truncate mt-0.5">
                {o.customer?.displayName || "Guest"}
              </div>
            </div>

            {/* Step 2: Order Placed */}
            <div className="p-2.5 rounded-lg bg-white border border-gray-200 shadow-2xs">
              <div className="text-base mb-1">🧾</div>
              <div className="text-xs font-bold text-gray-900">Order Placed</div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                {o.name}
              </div>
            </div>

            {/* Step 3: Line Items */}
            <div className="p-2.5 rounded-lg bg-white border border-gray-200 shadow-2xs">
              <div className="text-base mb-1">📦</div>
              <div className="text-xs font-bold text-gray-900">Line Items</div>
              <div className="text-[11px] text-gray-500 mt-0.5">
                {o.lineItems.reduce((acc, i) => acc + i.quantity, 0)} items
              </div>
            </div>

            {/* Step 4: Payment */}
            <div className="p-2.5 rounded-lg bg-white border border-gray-200 shadow-2xs">
              <div className="text-base mb-1">💳</div>
              <div className="text-xs font-bold text-gray-900">Payment</div>
              <div className="text-[11px] mt-0.5">
                <span className={isPaid ? "text-emerald-700 font-semibold" : "text-amber-700 font-semibold"}>
                  {o.financialStatus}
                </span>
              </div>
            </div>

            {/* Step 5: Fulfillment */}
            <div className="p-2.5 rounded-lg bg-white border border-gray-200 shadow-2xs col-span-2 sm:col-span-1">
              <div className="text-base mb-1">🚚</div>
              <div className="text-xs font-bold text-gray-900">Fulfillment</div>
              <div className="text-[11px] mt-0.5">
                <span className={isFulfilled ? "text-emerald-700 font-semibold" : "text-amber-700 font-semibold"}>
                  {o.fulfillmentStatus}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Grid: 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2/3 width on desktop) */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Line Items Card */}
          <Card>
            <CardHeader
              actions={
                <span className="text-xs text-gray-500 font-medium">
                  {o.lineItems.length} {o.lineItems.length === 1 ? "Line Item" : "Line Items"}
                </span>
              }
            >
              <CardTitle>Items Ordered</CardTitle>
              <CardDescription>
                Products, quantities, and pricing breakdown for this order
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {o.lineItems.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No items in order"
                    description="This order does not contain line items."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead align="center">Quantity</TableHead>
                      <TableHead align="right">Price</TableHead>
                      <TableHead align="right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {o.lineItems.map((item) => (
                      <TableRow key={item.id}>
                        {/* Title & Product Info */}
                        <TableCell>
                          <div className="flex items-center gap-3">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.title}
                                className="w-10 h-10 object-cover rounded-md border border-gray-200 bg-gray-50 flex-shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-md border border-gray-200 bg-gray-100 flex items-center justify-center text-gray-400 flex-shrink-0 text-sm">
                                🛍️
                              </div>
                            )}
                            <div>
                              {item.productNumericId ? (
                                <Link
                                  to={`/app/products/${item.productNumericId}`}
                                  className="font-semibold text-gray-900 hover:text-[#008060] transition-colors"
                                >
                                  {item.title}
                                </Link>
                              ) : (
                                <span className="font-semibold text-gray-900">
                                  {item.title}
                                </span>
                              )}
                              {item.variantTitle && (
                                <div className="text-[11px] text-gray-500 mt-0.5">
                                  {item.variantTitle}
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        {/* SKU */}
                        <TableCell mono>
                          {item.sku || <span className="text-gray-400">—</span>}
                        </TableCell>

                        {/* Quantity */}
                        <TableCell align="center">
                          <span className="font-semibold text-gray-900">
                            {item.quantity}
                          </span>
                        </TableCell>

                        {/* Unit Price */}
                        <TableCell align="right">
                          ${item.unitPrice}
                        </TableCell>

                        {/* Total Price */}
                        <TableCell align="right" className="font-bold text-gray-900">
                          ${item.totalPrice}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Payment & Financial Breakdown Card */}
          <Card>
            <CardHeader
              actions={
                <Badge tone={getFinancialBadgeTone(o.financialStatus)}>
                  {o.financialStatus}
                </Badge>
              }
            >
              <CardTitle>Payment & Billing Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="flex justify-between items-center text-gray-600">
                  <span>Subtotal</span>
                  <span>${o.subtotalPrice} {o.currencyCode}</span>
                </div>
                {Number(o.discountPrice) > 0 && (
                  <div className="flex justify-between items-center text-emerald-700 font-medium">
                    <span>Discount</span>
                    <span>-${o.discountPrice} {o.currencyCode}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-gray-600">
                  <span>Shipping</span>
                  <span>${o.shippingPrice} {o.currencyCode}</span>
                </div>
                <div className="flex justify-between items-center text-gray-600">
                  <span>Estimated Tax</span>
                  <span>${o.taxPrice} {o.currencyCode}</span>
                </div>
                <div className="border-t border-gray-200 pt-2.5 mt-1 flex justify-between items-center text-sm font-bold text-gray-900">
                  <span>Total Amount</span>
                  <span>${o.totalPrice} {o.currencyCode}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Fulfillment Card */}
          <Card>
            <CardHeader
              actions={
                <Badge tone={getFulfillmentBadgeTone(o.fulfillmentStatus)}>
                  {o.fulfillmentStatus}
                </Badge>
              }
            >
              <CardTitle>Fulfillment & Tracking</CardTitle>
            </CardHeader>
            <CardContent>
              {o.fulfillments.length === 0 ? (
                <div className="text-xs text-gray-500 py-2">
                  No fulfillment records created yet for this order. Complete fulfillment in your Shopify Admin.
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {o.fulfillments.map((f) => (
                    <div key={f.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-gray-900">
                          Fulfillment #{f.id.split("/").pop()}
                        </span>
                        <Badge tone={getFulfillmentBadgeTone(f.status)}>
                          {f.status}
                        </Badge>
                      </div>
                      <div className="text-xs text-gray-500">
                        Dispatched on {new Date(f.createdAt).toLocaleDateString()}
                      </div>
                      {f.trackingNumber && (
                        <div className="text-xs text-gray-700 bg-gray-50 p-2.5 rounded border border-gray-200 mt-1 flex items-center justify-between">
                          <div>
                            <span className="font-semibold">{f.trackingCompany || "Carrier"}: </span>
                            <span className="font-mono">{f.trackingNumber}</span>
                          </div>
                          {f.trackingUrl && (
                            <a
                              href={f.trackingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#008060] font-semibold hover:underline"
                            >
                              Track Package ↗
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column (Sidebar: 1/3 width on desktop) */}
        <div className="flex flex-col gap-6">
          {/* Customer Card */}
          <Card>
            <CardHeader>
              <CardTitle>Customer Details</CardTitle>
            </CardHeader>
            <CardContent>
              {o.customer ? (
                <div className="flex flex-col gap-2.5 text-xs">
                  <div>
                    <span className="text-gray-400 block text-[11px]">Name</span>
                    <span className="font-semibold text-gray-900 text-sm">
                      {o.customer.displayName}
                    </span>
                  </div>
                  {o.customer.email && (
                    <div>
                      <span className="text-gray-400 block text-[11px]">Email</span>
                      <a
                        href={`mailto:${o.customer.email}`}
                        className="text-[#008060] hover:underline font-medium"
                      >
                        {o.customer.email}
                      </a>
                    </div>
                  )}
                  {o.customer.phone && (
                    <div>
                      <span className="text-gray-400 block text-[11px]">Phone</span>
                      <span className="text-gray-700">{o.customer.phone}</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-gray-500">
                    <span>Lifetime Store Orders</span>
                    <span className="font-semibold text-gray-900">
                      {o.customer.numberOfOrders}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-gray-500">
                  Guest checkout • No customer account linked.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Shipping Address Card */}
          <Card>
            <CardHeader>
              <CardTitle>Shipping Destination</CardTitle>
            </CardHeader>
            <CardContent>
              {o.shippingAddress ? (
                <div className="text-xs text-gray-700 leading-relaxed">
                  {o.shippingAddress.name && (
                    <div className="font-semibold text-gray-900 mb-1">
                      {o.shippingAddress.name}
                    </div>
                  )}
                  {o.shippingAddress.address1 && <div>{o.shippingAddress.address1}</div>}
                  {o.shippingAddress.address2 && <div>{o.shippingAddress.address2}</div>}
                  <div>
                    {[
                      o.shippingAddress.city,
                      o.shippingAddress.province,
                      o.shippingAddress.zip,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                  {o.shippingAddress.country && (
                    <div className="font-medium text-gray-800 mt-0.5">
                      {o.shippingAddress.country}
                    </div>
                  )}
                  {o.shippingAddress.phone && (
                    <div className="text-gray-500 mt-2">
                      Tel: {o.shippingAddress.phone}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-gray-500">
                  No physical shipping address recorded (digital or in-store order).
                </div>
              )}
            </CardContent>
          </Card>

          {/* Notes & Order Metadata Card */}
          <Card>
            <CardHeader>
              <CardTitle>Order Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-2.5 text-xs">
                <div>
                  <span className="text-gray-400 block text-[11px]">Shopify Order ID</span>
                  <code className="text-[11px] text-gray-700 font-mono bg-gray-100 px-1.5 py-0.5 rounded">
                    {o.numericId}
                  </code>
                </div>
                <div>
                  <span className="text-gray-400 block text-[11px]">Order Date</span>
                  <span className="text-gray-700">
                    {new Date(o.createdAt).toLocaleDateString()}
                  </span>
                </div>
                {o.note && (
                  <div className="pt-2 border-t border-gray-100">
                    <span className="text-gray-400 block text-[11px] mb-1">Customer / Staff Note</span>
                    <div className="p-2 bg-amber-50/60 border border-amber-100 rounded text-amber-900 italic text-xs">
                      &ldquo;{o.note}&rdquo;
                    </div>
                  </div>
                )}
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
    error instanceof Error ? error.message : "Failed to load order details from Shopify Admin.";

  return (
    <PageContainer>
      <PageHeader
        title="Order Details"
        subtitle="Error viewing order"
        backAction={{
          url: "/app/orders",
          label: "Orders",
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
