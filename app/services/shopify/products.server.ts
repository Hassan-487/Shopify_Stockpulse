import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../../db.server";


export interface ProductListItemVariant {
  id: string;
  numericId: string;
  title: string;
  sku: string | null;
  price: string;
  inventoryItemId: string | null;
  inventoryTracked: boolean;
  totalAvailable: number;
  locationLevels: Array<{
    locationId: string;
    locationName: string;
    available: number;
  }>;
}

export interface ProductListItem {
  id: string;
  numericId: string;
  title: string;
  handle: string;
  status: string;
  totalInventory: number;
  variantsCount: number;
  imageUrl: string | null;
  vendor: string | null;
  productType: string | null;
  createdAt: string;
  variants: ProductListItemVariant[];
}

export interface PageInfo {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
}

export interface GetProductsParams {
  first?: number;
  last?: number;
  after?: string | null;
  before?: string | null;
  query?: string;
  status?: string;
  sortKey?: string;
  reverse?: boolean;
  locationId?: string;
}

export interface PaginatedProductsResult {
  products: ProductListItem[];
  pageInfo: PageInfo;
  totalCount: number;
}

export interface ProductDetailVariantLocationLevel {
  locationId: string;
  locationName: string;
  available: number;
}

export interface ProductDetailVariant {
  id: string;
  numericId: string;
  title: string;
  price: string;
  compareAtPrice: string | null;
  sku: string | null;
  barcode: string | null;
  inventoryItemId: string | null;
  inventoryTracked: boolean;
  totalAvailable: number;
  locationLevels: ProductDetailVariantLocationLevel[];
  hasActiveAlert: boolean;
  activeAlertThreshold?: number;
}

export interface ProductDetails {
  id: string;
  numericId: string;
  title: string;
  handle: string;
  descriptionHtml: string;
  status: string;
  vendor: string | null;
  productType: string | null;
  createdAt: string;
  updatedAt: string;
  totalInventory: number;
  featuredImageUrl: string | null;
  images: Array<{ url: string; altText: string | null }>;
  variants: ProductDetailVariant[];
  hasAnyActiveAlerts: boolean;
  totalActiveAlerts: number;
}

export async function getPaginatedProducts(
  admin: AdminApiContext,
  params: GetProductsParams = {},
): Promise<PaginatedProductsResult> {
  const {
    first = 15,
    last,
    after,
    before,
    query,
    status,
    sortKey = "TITLE",
    reverse = false,
    locationId,
  } = params;

  // Construct Shopify Admin search filter query string
  const queryParts: string[] = [];

  if (status && status !== "ALL") {
    queryParts.push(`status:${status.toUpperCase()}`);
  }

  if (query && query.trim().length > 0) {
    const cleanQuery = query.trim().replace(/"/g, '\\"');
    queryParts.push(`title:*${cleanQuery}*`);
  }

  const queryString = queryParts.length > 0 ? queryParts.join(" ") : null;
  const isPagingBackward = Boolean(before && !after);

  interface GraphQLPaginatedProductsResponse {
    data?: {
      productsCount?: { count: number } | null;
      products?: {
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
            title: string;
            handle: string;
            status: string;
            totalInventory?: number | null;
            vendor?: string | null;
            productType?: string | null;
            createdAt: string;
            variantsCount?: {
              count: number;
            } | null;
            variants?: {
              edges?: Array<{
                node: {
                  id: string;
                  title: string;
                  sku?: string | null;
                  price?: string | null;
                  inventoryItem?: {
                    id: string;
                    tracked?: boolean | null;
                    inventoryLevels?: {
                      edges?: Array<{
                        node: {
                          id: string;
                          location?: {
                            id: string;
                            name: string;
                          } | null;
                          quantities?: Array<{
                            name: string;
                            quantity: number;
                          }> | null;
                        };
                      }>;
                    } | null;
                  } | null;
                };
              }>;
            } | null;
            featuredImage?: {
              url: string;
            } | null;
          };
        }>;
      } | null;
    };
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

  try {
    const response = await admin.graphql(
      `#graphql
    query GetPaginatedProducts(
      $first: Int
      $last: Int
      $after: String
      $before: String
      $query: String
      $sortKey: ProductSortKeys
      $reverse: Boolean
    ) {
      productsCount(query: $query) {
        count
      }
      products(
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
            title
            handle
            status
            totalInventory
            vendor
            productType
            createdAt
            variantsCount {
              count
            }
            variants(first: 20) {
              edges {
                node {
                  id
                  title
                  sku
                  price
                  inventoryItem {
                    id
                    tracked
                    inventoryLevels(first: 10) {
                      edges {
                        node {
                          id
                          location {
                            id
                            name
                          }
                          quantities(names: ["available"]) {
                            name
                            quantity
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
            featuredImage {
              url
            }
          }
        }
      }
    }`,
    { variables },
  );

  const json = (await response.json()) as GraphQLPaginatedProductsResponse;
  const productsConnection = json.data?.products;

  const products: ProductListItem[] =
    productsConnection?.edges?.map((edge) => {
      const node = edge.node;
      const rawId = node.id || "";
      const numericId = rawId.split("/").pop() || "";

      const variants: ProductListItemVariant[] =
        node.variants?.edges?.map((vEdge) => {
          const v = vEdge.node;
          const vRawId = v.id || "";
          const vNumericId = vRawId.split("/").pop() || "";
          const invItemId = v.inventoryItem?.id || null;
          const locationLevels =
            v.inventoryItem?.inventoryLevels?.edges?.map((lEdge) => {
              const lNode = lEdge.node;
              const avail =
                lNode.quantities?.find((q) => q.name === "available")?.quantity ?? 0;
              return {
                locationId: lNode.location?.id || "",
                locationName: lNode.location?.name || "Unknown Location",
                available: avail,
              };
            }) || [];

          const totalAvail = locationLevels.reduce(
            (sum, l) => sum + l.available,
            0,
          );

          return {
            id: v.id,
            numericId: vNumericId,
            title: v.title,
            sku: v.sku || null,
            price: v.price || "0.00",
            inventoryItemId: invItemId,
            inventoryTracked: Boolean(v.inventoryItem?.tracked),
            totalAvailable: totalAvail,
            locationLevels,
          };
        }) || [];

      return {
        id: node.id,
        numericId,
        title: node.title,
        handle: node.handle,
        status: node.status,
        totalInventory: node.totalInventory ?? 0,
        variantsCount: node.variantsCount?.count ?? 0,
        imageUrl: node.featuredImage?.url || null,
        vendor: node.vendor || null,
        productType: node.productType || null,
        createdAt: node.createdAt,
        variants,
      };
    }) ?? [];

  let finalProducts = products;
  if (isLocationFiltered && locationId) {
    const normLocId = locationId.replace(/\D/g, "");
    finalProducts = products
      .filter((p) =>
        p.variants.some((v) =>
          v.locationLevels.some(
            (l) =>
              l.locationId === locationId ||
              (normLocId && l.locationId.endsWith(normLocId)),
          ),
        ),
      )
      .map((p) => {
        const storeInventory = p.variants.reduce((sum, v) => {
          const level = v.locationLevels.find(
            (l) =>
              l.locationId === locationId ||
              (normLocId && l.locationId.endsWith(normLocId)),
          );
          return sum + (level ? level.available : 0);
        }, 0);
        return {
          ...p,
          totalInventory: storeInventory,
        };
      });
  }

  const pageInfo: PageInfo = {
    hasNextPage: isLocationFiltered ? false : Boolean(productsConnection?.pageInfo?.hasNextPage),
    hasPreviousPage: isLocationFiltered ? false : Boolean(productsConnection?.pageInfo?.hasPreviousPage),
    startCursor: productsConnection?.pageInfo?.startCursor || null,
    endCursor: productsConnection?.pageInfo?.endCursor || null,
  };

  const totalCount = isLocationFiltered
    ? finalProducts.length
    : (json?.data?.productsCount?.count ?? products.length);

  return { products: finalProducts, pageInfo, totalCount };
  } catch (error) {
    console.error("[ProductsService] Failed to query products:", error);
    return {
      products: [],
      pageInfo: {
        hasNextPage: false,
        hasPreviousPage: false,
        startCursor: null,
        endCursor: null,
      },
      totalCount: 0,
    };
  }
}

// Retrieves complete product details and connects to active LowStockAlert state
export async function getProductDetails(
  admin: AdminApiContext,
  rawProductId: string,
  shop: string,
): Promise<ProductDetails | null> {
  const productGid = rawProductId.startsWith("gid://shopify/Product/")
    ? rawProductId
    : `gid://shopify/Product/${rawProductId}`;

  const response = await admin.graphql(
    `#graphql
    query GetProductDetails($id: ID!) {
      product(id: $id) {
        id
        title
        handle
        descriptionHtml
        status
        vendor
        productType
        createdAt
        updatedAt
        totalInventory
        featuredImage {
          url
          altText
        }
        images(first: 6) {
          edges {
            node {
              url
              altText
            }
          }
        }
        variants(first: 100) {
          edges {
            node {
              id
              title
              price
              compareAtPrice
              sku
              barcode
              inventoryItem {
                id
                tracked
                inventoryLevels(first: 20) {
                  edges {
                    node {
                      id
                      location {
                        id
                        name
                      }
                      quantities(names: ["available"]) {
                        name
                        quantity
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }`,
    { variables: { id: productGid } },
  );

  interface GraphQLProductDetailsResponse {
    data?: {
      product?: {
        id: string;
        title: string;
        handle: string;
        descriptionHtml?: string | null;
        status: string;
        vendor?: string | null;
        productType?: string | null;
        createdAt: string;
        updatedAt: string;
        totalInventory?: number | null;
        featuredImage?: {
          url: string;
          altText?: string | null;
        } | null;
        images?: {
          edges?: Array<{
            node: {
              url: string;
              altText?: string | null;
            };
          }>;
        } | null;
        variants?: {
          edges?: Array<{
            node: {
              id: string;
              title: string;
              price?: string | null;
              compareAtPrice?: string | null;
              sku?: string | null;
              barcode?: string | null;
              inventoryItem?: {
                id: string;
                tracked?: boolean | null;
                inventoryLevels?: {
                  edges?: Array<{
                    node: {
                      id: string;
                      location?: {
                        id: string;
                        name: string;
                      } | null;
                      quantities?: Array<{
                        name: string;
                        quantity: number;
                      }> | null;
                    };
                  }>;
                } | null;
              } | null;
            };
          }>;
        } | null;
      } | null;
    };
  }

  const json = (await response.json()) as GraphQLProductDetailsResponse;
  const productNode = json.data?.product;

  if (!productNode) {
    return null;
  }

  const numericProductId = (productNode.id || "").split("/").pop() || "";

  // Extract variants and inventory items
  const rawVariants = productNode.variants?.edges || [];
  const variantInventoryItemIds: string[] = [];

  const parsedVariants: Array<Omit<ProductDetailVariant, "hasActiveAlert" | "activeAlertThreshold">> =
    rawVariants.map((edge) => {
      const v = edge.node;
      const numericVarId = (v.id || "").split("/").pop() || "";
      const invItemId = v.inventoryItem?.id || null;
      if (invItemId) {
        variantInventoryItemIds.push(invItemId);
        const numericInvItemId = invItemId.split("/").pop();
        if (numericInvItemId) {
          variantInventoryItemIds.push(numericInvItemId);
        }
      }

      const locationLevels: ProductDetailVariantLocationLevel[] =
        v.inventoryItem?.inventoryLevels?.edges?.map((lEdge) => {
          const lNode = lEdge.node;
          const availQty =
            lNode.quantities?.find((q) => q.name === "available")?.quantity ?? 0;
          return {
            locationId: lNode.location?.id || "",
            locationName: lNode.location?.name || "Unknown Location",
            available: availQty,
          };
        }) || [];

      const totalAvailable = locationLevels.reduce((sum, l) => sum + l.available, 0);

      return {
        id: v.id,
        numericId: numericVarId,
        title: v.title,
        price: v.price || "0.00",
        compareAtPrice: v.compareAtPrice || null,
        sku: v.sku || null,
        barcode: v.barcode || null,
        inventoryItemId: invItemId,
        inventoryTracked: Boolean(v.inventoryItem?.tracked),
        totalAvailable,
        locationLevels,
      };
    });

  // Query SQLite for any ACTIVE low stock alerts matching this product's inventory items
  const activeAlertsMap: Record<string, number> = {};
  try {
    const alerts = await prisma.lowStockAlert.findMany({
      where: {
        shop,
        status: "ACTIVE",
        inventoryItemId: { in: variantInventoryItemIds },
      },
    });

    alerts.forEach((a) => {
      activeAlertsMap[a.inventoryItemId] = a.threshold;
    });
  } catch (err) {
    console.warn("[ProductDetailsService] Could not query LowStockAlerts:", err);
  }

  let totalActiveAlerts = 0;
  const variants: ProductDetailVariant[] = parsedVariants.map((v) => {
    const invId = v.inventoryItemId || "";
    const numericInvId = invId.split("/").pop() || "";
    const isAlertActive = Boolean(
      activeAlertsMap[invId] !== undefined ||
        (numericInvId && activeAlertsMap[numericInvId] !== undefined),
    );
    const threshold =
      activeAlertsMap[invId] ?? (numericInvId ? activeAlertsMap[numericInvId] : undefined);

    if (isAlertActive) {
      totalActiveAlerts++;
    }

    return {
      ...v,
      hasActiveAlert: isAlertActive,
      activeAlertThreshold: threshold,
    };
  });

  const images: Array<{ url: string; altText: string | null }> =
    productNode.images?.edges?.map((edge) => ({
      url: edge.node.url,
      altText: edge.node.altText || null,
    })) || [];

  return {
    id: productNode.id,
    numericId: numericProductId,
    title: productNode.title,
    handle: productNode.handle,
    descriptionHtml: productNode.descriptionHtml || "",
    status: productNode.status,
    vendor: productNode.vendor || null,
    productType: productNode.productType || null,
    createdAt: productNode.createdAt,
    updatedAt: productNode.updatedAt,
    totalInventory: productNode.totalInventory ?? 0,
    featuredImageUrl: productNode.featuredImage?.url || null,
    images,
    variants,
    hasAnyActiveAlerts: totalActiveAlerts > 0,
    totalActiveAlerts,
  };
}

