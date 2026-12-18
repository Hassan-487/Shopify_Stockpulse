import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { NavMenu } from "@shopify/app-bridge-react";

import { authenticate } from "../shopify.server";
import {
  getActiveAlertsCount,
  getRecentActiveAlerts,
} from "../services/low-stock.server";
import { AppShell } from "../components/layout/AppShell";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);

  let activeAlertsCount = 0;
  let recentAlerts: Array<{
    id: string;
    productTitle: string | null;
    variantTitle: string | null;
    sku: string | null;
    available: number;
    threshold: number;
    locationName: string | null;
  }> = [];

  let storeName = session.shop.replace(".myshopify.com", "");

  try {
    const [count, alerts, shopRes] = await Promise.all([
      getActiveAlertsCount(session.shop),
      getRecentActiveAlerts(session.shop, 4),
      admin.graphql(`query GetShopName { shop { name } }`),
    ]);
    activeAlertsCount = count;
    recentAlerts = alerts;

    const shopJson = (await shopRes.json()) as { data?: { shop?: { name?: string } } };
    if (shopJson.data?.shop?.name) {
      storeName = shopJson.data.shop.name;
    }
  } catch (err) {
    console.error("Failed to query app layout metadata:", err);
  }

  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    shop: session.shop,
    storeName,
    activeAlertsCount,
    recentAlerts,
  };
};

export default function App() {
  const { apiKey, shop, storeName, activeAlertsCount, recentAlerts } =
    useLoaderData<typeof loader>();

  return (
    <AppProvider apiKey={apiKey}>
      {/* Shopify Admin left sidebar App Bridge navigation */}
      <NavMenu>
        <Link to="/app" rel="home">Dashboard</Link>
        <Link to="/app/products">Products</Link>
        <Link to="/app/orders">Orders</Link>
        <Link to="/app/low-stock">Low Stock</Link>
        <Link to="/app/inventory/forecast">Forecast</Link>
        <Link to="/app/settings">Settings</Link>
      </NavMenu>

      {/* Embedded Application Shell & Brand Top Bar */}
      <AppShell
        shop={shop}
        storeName={storeName}
        activeAlertCount={activeAlertsCount}
        recentAlerts={recentAlerts}
      >
        <Outlet />
      </AppShell>
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
