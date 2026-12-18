import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";

export interface OrderListItem {
  id: string;
  numericId: string;
  name: string;
  createdAt: string;
  financialStatus: string;
  fulfillmentStatus: string;
  totalPrice: string;
  currencyCode: string;
  customer: {
    displayName: string;
    email: string | null;
  } | null;
  locationName?: string | null;
  locationId?: string | null;
}

export interface OrdersPageInfo {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
}

export interface GetOrdersParams {
  first?: number;
  last?: number;
  after?: string | null;
  before?: string | null;
  query?: string;
  financialStatus?: string;
  fulfillmentStatus?: string;
  sortKey?: string;
  reverse?: boolean;
  locationId?: string;
}

export interface PaginatedOrdersResult {
  orders: OrderListItem[];
  pageInfo: OrdersPageInfo;
  totalCount: number;
  requiresScope?: boolean;
}

export interface OrderLineItem {
  id: string;
  title: string;
  variantTitle: string | null;
  sku: string | null;
  quantity: number;
  unitPrice: string;
  totalPrice: string;
  imageUrl: string | null;
  productId: string | null;
  productNumericId: string | null;
}

export interface OrderFulfillment {
  id: string;
  status: string;
  createdAt: string;
  trackingCompany: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
}

export interface OrderShippingAddress {
  name: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  province: string | null;
  zip: string | null;
  country: string | null;
  phone: string | null;
}

export interface OrderDetail {
  id: string;
  numericId: string;
  name: string;
  createdAt: string;
  financialStatus: string;
  fulfillmentStatus: string;
  currencyCode: string;
  subtotalPrice: string;
  shippingPrice: string;
  taxPrice: string;
  discountPrice: string;
  totalPrice: string;
  note: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  customer: {
    id: string;
    displayName: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    phone: string | null;
    numberOfOrders: string | number;
  } | null;
  shippingAddress: OrderShippingAddress | null;
  fulfillments: OrderFulfillment[];
  lineItems: OrderLineItem[];
}

export async function getPaginatedOrders(
  admin: AdminApiContext,
  params: GetOrdersParams = {},
): Promise<PaginatedOrdersResult> {
  const {
    first = 15,
    last,
    after,
    before,
    query,
    financialStatus,
    fulfillmentStatus,
    sortKey = "CREATED_AT",
    reverse = true,
    locationId,
  } = params;

  // Build Shopify Admin GraphQL search query string
  const queryParts: string[] = [];

  if (financialStatus && financialStatus !== "ALL") {
    queryParts.push(`financial_status:${financialStatus.toLowerCase()}`);
  }

  if (fulfillmentStatus && fulfillmentStatus !== "ALL") {
    queryParts.push(`fulfillment_status:${fulfillmentStatus.toLowerCase()}`);
  }

  if (locationId && locationId !== "ALL") {
    const numericLocId = locationId.replace(/\D/g, "");
    queryParts.push(`location_id:${numericLocId || locationId}`);
  }

  if (query && query.trim().length > 0) {
    const cleanQuery = query.trim().replace(/"/g, '\\"');
    queryParts.push(cleanQuery);
  }

  const queryString = queryParts.length > 0 ? queryParts.join(" ") : null;
  const isPagingBackward = Boolean(before && !after);

  interface GraphQLPaginatedOrdersResponse {
    data?: {
      ordersCount?: { count: number } | null;
      orders?: {
        pageInfo?: {
          hasNextPage?: boolean;
          hasPreviousPage?: boolean;
          startCursor?: string | null;
          endCursor?: string | null;
        } | null;
        edges?: Array<{
          cursor?: string;
          node: {
            id: string;
            name: string;
            createdAt: string;
            displayFinancialStatus: string | null;
            displayFulfillmentStatus: string | null;
            physicalLocation?: {
              id: string;
              name: string;
            } | null;
            fulfillments?: Array<{
              location?: {
                id: string;
                name: string;
              } | null;
            }>;
            totalPriceSet?: {
              shopMoney?: {
                amount: string;
                currencyCode: string;
              } | null;
            } | null;
            customer?: {
              displayName: string | null;
              email: string | null;
            } | null;
          };
        }>;
      } | null;
    };
    errors?: Array<{ message?: string }>;
  }

  const isLocationFiltered = Boolean(locationId && locationId !== "ALL");

  const variables: Record<string, unknown> = {
    query: queryString,
    sortKey,
    reverse,
  };

  if (isPagingBackward) {
    variables.last = last || 20;
    variables.before = before;
  } else {
    variables.first = isLocationFiltered ? 50 : (first || 20);
    variables.after = after || null;
  }

  let json: GraphQLPaginatedOrdersResponse | null = null;

  try {
    const response = await admin.graphql(
      `#graphql
      query GetPaginatedOrders(
        $first: Int
        $last: Int
        $after: String
        $before: String
        $query: String
        $sortKey: OrderSortKeys
        $reverse: Boolean
      ) {
        ordersCount(query: $query) {
          count
        }
        orders(
          first: $first
          last: $last
          after: $after
          before: $before
          query: $query
          sortKey: $sortKey
          reverse: $reverse
        ) {
          pageInfo {
            hasNextPage
            hasPreviousPage
            startCursor
            endCursor
          }
          edges {
            cursor
            node {
              id
              name
              createdAt
              displayFinancialStatus
              displayFulfillmentStatus
              physicalLocation {
                id
                name
              }
              fulfillments {
                location {
                  id
                  name
                }
              }
              totalPriceSet {
                shopMoney {
                  amount
                  currencyCode
                }
              }
              customer {
                displayName
                email
              }
            }
          }
        }
      }`,
      { variables },
    );
    json = (await response.json()) as GraphQLPaginatedOrdersResponse;
  } catch {
    // If querying customer failed (e.g. read_customers scope pending approval), query orders without customer
    try {
      const responseWithoutCustomer = await admin.graphql(
        `#graphql
        query GetPaginatedOrdersWithoutCustomer(
          $first: Int
          $last: Int
          $after: String
          $before: String
          $query: String
          $sortKey: OrderSortKeys
          $reverse: Boolean
        ) {
          ordersCount(query: $query) {
            count
          }
          orders(
            first: $first
            last: $last
            after: $after
            before: $before
            query: $query
            sortKey: $sortKey
            reverse: $reverse
          ) {
            pageInfo {
              hasNextPage
              hasPreviousPage
              startCursor
              endCursor
            }
            edges {
              cursor
              node {
                id
                name
                createdAt
                displayFinancialStatus
                displayFulfillmentStatus
                totalPriceSet {
                  shopMoney {
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
        }`,
        { variables },
      );
      json = (await responseWithoutCustomer.json()) as GraphQLPaginatedOrdersResponse;
    } catch (orderErr) {
      console.error("[OrdersService] Failed to query orders:", orderErr);
    }
  }

  try {
    // Check for access scope rejection
    if (json?.errors && json.errors.some((e) => e.message?.includes("Access denied"))) {
      console.warn("[OrdersService] Access denied for orders field. read_orders scope required.");
      return {
        orders: [],
        pageInfo: {
          hasNextPage: false,
          hasPreviousPage: false,
          startCursor: null,
          endCursor: null,
        },
        totalCount: 0,
        requiresScope: true,
      };
    }

    const ordersConnection = json?.data?.orders;

    const orders: OrderListItem[] =
      ordersConnection?.edges?.map((edge) => {
        const node = edge.node;
        const rawId = node.id || "";
        const numericId = rawId.split("/").pop() || "";
        const locName =
          node.physicalLocation?.name ||
          node.fulfillments?.find((f) => f.location?.name)?.location?.name ||
          null;
        const locId =
          node.physicalLocation?.id ||
          node.fulfillments?.find((f) => f.location?.id)?.location?.id ||
          null;

        return {
          id: node.id,
          numericId,
          name: node.name,
          createdAt: node.createdAt,
          financialStatus: node.displayFinancialStatus || "UNKNOWN",
          fulfillmentStatus: node.displayFulfillmentStatus || "UNFULFILLED",
          totalPrice: node.totalPriceSet?.shopMoney?.amount || "0.00",
          currencyCode: node.totalPriceSet?.shopMoney?.currencyCode || "USD",
          customer: node.customer
            ? {
                displayName: node.customer.displayName || "Customer",
                email: node.customer.email || null,
              }
            : null,
          locationName: locName,
          locationId: locId,
        };
      }) ?? [];

    let finalOrders = orders;
    if (isLocationFiltered && locationId) {
      const normLocId = locationId.replace(/\D/g, "");
      finalOrders = orders.filter((o) => {
        // If order explicitly has location, match against it
        if (o.locationId) {
          return o.locationId === locationId || (normLocId && o.locationId.endsWith(normLocId));
        }
        // Otherwise, since Shopify already filtered by location_id in the GraphQL query, accept it
        return true;
      });
    }

    const pageInfo: OrdersPageInfo = {
      hasNextPage: isLocationFiltered ? false : Boolean(ordersConnection?.pageInfo?.hasNextPage),
      hasPreviousPage: isLocationFiltered ? false : Boolean(ordersConnection?.pageInfo?.hasPreviousPage),
      startCursor: ordersConnection?.pageInfo?.startCursor || null,
      endCursor: ordersConnection?.pageInfo?.endCursor || null,
    };

    const totalCount = isLocationFiltered
      ? finalOrders.length
      : (json?.data?.ordersCount?.count ?? orders.length);

    return { orders: finalOrders, pageInfo, totalCount, requiresScope: false };
  } catch (error) {
    console.error("[OrdersService] Failed to query orders:", error);
    return {
      orders: [],
      pageInfo: {
        hasNextPage: false,
        hasPreviousPage: false,
        startCursor: null,
        endCursor: null,
      },
      totalCount: 0,
      requiresScope: false,
    };
  }
}

// Retrieves complete order details for commerce lifecycle inspection
export async function getOrderDetail(
  admin: AdminApiContext,
  rawOrderId: string,
): Promise<OrderDetail | null> {
  const orderGid = rawOrderId.startsWith("gid://shopify/Order/")
    ? rawOrderId
    : `gid://shopify/Order/${rawOrderId}`;

  interface GraphQLOrderDetailResponse {
    data?: {
      order?: {
        id: string;
        name: string;
        createdAt: string;
        note?: string | null;
        cancelledAt?: string | null;
        cancelReason?: string | null;
        displayFinancialStatus?: string | null;
        displayFulfillmentStatus?: string | null;
        totalPriceSet?: { shopMoney?: { amount: string; currencyCode: string } | null } | null;
        subtotalPriceSet?: { shopMoney?: { amount: string; currencyCode: string } | null } | null;
        totalShippingPriceSet?: { shopMoney?: { amount: string; currencyCode: string } | null } | null;
        totalTaxSet?: { shopMoney?: { amount: string; currencyCode: string } | null } | null;
        totalDiscountsSet?: { shopMoney?: { amount: string; currencyCode: string } | null } | null;
        customer?: {
          id: string;
          displayName?: string | null;
          firstName?: string | null;
          lastName?: string | null;
          email?: string | null;
          phone?: string | null;
          numberOfOrders: string | number;
        } | null;
        shippingAddress?: OrderShippingAddress | null;
        fulfillments?: Array<{
          id: string;
          status: string;
          createdAt: string;
          trackingInfo?: Array<{
            company?: string | null;
            number?: string | null;
            url?: string | null;
          }> | null;
        }> | null;
        lineItems?: {
          edges?: Array<{
            node: {
              id: string;
              title: string;
              variantTitle?: string | null;
              sku?: string | null;
              quantity: number;
              originalUnitPriceSet?: { shopMoney?: { amount: string; currencyCode: string } | null } | null;
              discountedTotalSet?: { shopMoney?: { amount: string; currencyCode: string } | null } | null;
              image?: { url: string } | null;
              product?: { id: string; handle: string } | null;
            };
          }>;
        } | null;
      } | null;
    };
  }

  let json: GraphQLOrderDetailResponse | null = null;

  try {
    const response = await admin.graphql(
      `#graphql
      query GetOrderDetail($id: ID!) {
        order(id: $id) {
          id
          name
          createdAt
          note
          cancelledAt
          cancelReason
          displayFinancialStatus
          displayFulfillmentStatus
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          subtotalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          totalShippingPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          totalTaxSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          totalDiscountsSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          customer {
            id
            displayName
            firstName
            lastName
            email
            phone
            numberOfOrders
          }
          shippingAddress {
            name
            address1
            address2
            city
            province
            zip
            country
            phone
          }
          fulfillments(first: 10) {
            id
            status
            createdAt
            trackingInfo(first: 5) {
              company
              number
              url
            }
          }
          lineItems(first: 50) {
            edges {
              node {
                id
                title
                variantTitle
                sku
                quantity
                originalUnitPriceSet {
                  shopMoney {
                    amount
                    currencyCode
                  }
                }
                discountedTotalSet {
                  shopMoney {
                    amount
                    currencyCode
                  }
                }
                image {
                  url
                }
                product {
                  id
                  handle
                }
              }
            }
          }
        }
      }`,
      { variables: { id: orderGid } },
    );
    json = (await response.json()) as GraphQLOrderDetailResponse;
  } catch {
    // If querying customer/address failed (read_customers missing on token), query without customer and shippingAddress
    try {
      const responseWithoutCustomer = await admin.graphql(
        `#graphql
        query GetOrderDetailWithoutCustomer($id: ID!) {
          order(id: $id) {
            id
            name
            createdAt
            note
            cancelledAt
            cancelReason
            displayFinancialStatus
            displayFulfillmentStatus
            totalPriceSet {
              shopMoney {
                amount
                currencyCode
              }
            }
            subtotalPriceSet {
              shopMoney {
                amount
                currencyCode
              }
            }
            totalShippingPriceSet {
              shopMoney {
                amount
                currencyCode
              }
            }
            totalTaxSet {
              shopMoney {
                amount
                currencyCode
              }
            }
            totalDiscountsSet {
              shopMoney {
                amount
                currencyCode
              }
            }
            fulfillments(first: 10) {
              id
              status
              createdAt
              trackingInfo(first: 5) {
                company
                number
                url
              }
            }
            lineItems(first: 50) {
              edges {
                node {
                  id
                  title
                  variantTitle
                  sku
                  quantity
                  originalUnitPriceSet {
                    shopMoney {
                      amount
                      currencyCode
                    }
                  }
                  discountedTotalSet {
                    shopMoney {
                      amount
                      currencyCode
                    }
                  }
                  image {
                    url
                  }
                  product {
                    id
                    handle
                  }
                }
              }
            }
          }
        }`,
        { variables: { id: orderGid } },
      );
      json = (await responseWithoutCustomer.json()) as GraphQLOrderDetailResponse;
    } catch (err) {
      console.error("[OrdersService] Failed to query order details:", err);
    }
  }

  try {
    const node = json?.data?.order;

  if (!node) {
    return null;
  }

  const numericId = (node.id || "").split("/").pop() || "";
  const currency = node.totalPriceSet?.shopMoney?.currencyCode || "USD";

  const lineItems: OrderLineItem[] =
    node.lineItems?.edges?.map((edge) => {
      const item = edge.node;
      const prodGid = item.product?.id || null;
      const prodNumId = prodGid ? prodGid.split("/").pop() || null : null;

      return {
        id: item.id,
        title: item.title,
        variantTitle: item.variantTitle || null,
        sku: item.sku || null,
        quantity: item.quantity ?? 1,
        unitPrice: item.originalUnitPriceSet?.shopMoney?.amount || "0.00",
        totalPrice: item.discountedTotalSet?.shopMoney?.amount || "0.00",
        imageUrl: item.image?.url || null,
        productId: prodGid,
        productNumericId: prodNumId,
      };
    }) || [];

  const fulfillments: OrderFulfillment[] =
    node.fulfillments?.map((f) => {
      const tracking = f.trackingInfo?.[0];
      return {
        id: f.id,
        status: f.status || "UNKNOWN",
        createdAt: f.createdAt,
        trackingCompany: tracking?.company || null,
        trackingNumber: tracking?.number || null,
        trackingUrl: tracking?.url || null,
      };
    }) || [];

    return {
      id: node.id,
      numericId,
      name: node.name,
      createdAt: node.createdAt,
      financialStatus: node.displayFinancialStatus || "UNKNOWN",
      fulfillmentStatus: node.displayFulfillmentStatus || "UNFULFILLED",
      currencyCode: currency,
      subtotalPrice: node.subtotalPriceSet?.shopMoney?.amount || "0.00",
      shippingPrice: node.totalShippingPriceSet?.shopMoney?.amount || "0.00",
      taxPrice: node.totalTaxSet?.shopMoney?.amount || "0.00",
      discountPrice: node.totalDiscountsSet?.shopMoney?.amount || "0.00",
      totalPrice: node.totalPriceSet?.shopMoney?.amount || "0.00",
      note: node.note || null,
      cancelledAt: node.cancelledAt || null,
      cancelReason: node.cancelReason || null,
      customer: node.customer
        ? {
            id: node.customer.id,
            displayName: node.customer.displayName || "Customer",
            firstName: node.customer.firstName || null,
            lastName: node.customer.lastName || null,
            email: node.customer.email || null,
            phone: node.customer.phone || null,
            numberOfOrders: node.customer.numberOfOrders || 1,
          }
        : null,
      shippingAddress: node.shippingAddress
        ? {
            name: node.shippingAddress.name || null,
            address1: node.shippingAddress.address1 || null,
            address2: node.shippingAddress.address2 || null,
            city: node.shippingAddress.city || null,
            province: node.shippingAddress.province || null,
            zip: node.shippingAddress.zip || null,
            country: node.shippingAddress.country || null,
            phone: node.shippingAddress.phone || null,
          }
        : null,
      fulfillments,
      lineItems,
    };
  } catch (error) {
    console.error("[OrdersService] Failed to query order details:", error);
    return null;
  }
}
