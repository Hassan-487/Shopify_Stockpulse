import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
  useRouteError,
} from "react-router";
import { useState } from "react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getAppSettings,
  updateAppSettings,
} from "../services/settings.server";
import { PageContainer } from "../components/layout/PageContainer";
import { PageHeader } from "../components/layout/PageHeader";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  Badge,
  Button,
  Banner,
  ErrorState,
} from "../components/ui";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await getAppSettings(session.shop);

  return {
    settings,
    shop: session.shop,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "save_settings") {
    const rawThreshold = formData.get("lowStockThreshold");
    const parsedThreshold = parseInt(String(rawThreshold || "10"), 10);
    const lowStockThreshold = isNaN(parsedThreshold) ? 10 : parsedThreshold;

    const emailAlertsEnabled =
      formData.get("emailAlertsEnabled") === "on" ||
      formData.get("emailAlertsEnabled") === "true";

    const inAppAlertsEnabled =
      formData.get("inAppAlertsEnabled") === "on" ||
      formData.get("inAppAlertsEnabled") === "true";

    const alertEmailRecipient =
      (formData.get("alertEmailRecipient") as string) || null;

    try {
      await updateAppSettings(session.shop, {
        lowStockThreshold,
        emailAlertsEnabled,
        inAppAlertsEnabled,
        alertEmailRecipient,
      });

      return {
        success: true,
        message: "Inventory threshold and notification preferences saved successfully.",
      };
    } catch (err) {
      console.error("Failed to update app settings:", err);
      return {
        success: false,
        message: "Failed to save settings. Please try again.",
      };
    }
  }

  return { success: false, message: "Unknown action intent" };
};

export default function SettingsPage() {
  const { settings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSaving = navigation.state === "submitting";

  const [threshold, setThreshold] = useState<number>(settings.lowStockThreshold);
  const [emailAlerts, setEmailAlerts] = useState<boolean>(settings.emailAlertsEnabled);
  const [inAppAlerts, setInAppAlerts] = useState<boolean>(settings.inAppAlertsEnabled);
  const [customRecipient, setCustomRecipient] = useState<string>(
    settings.alertEmailRecipient || "",
  );

  const presetThresholds = [5, 10, 20, 50];

  return (
    <PageContainer>
      <PageHeader
        title="Settings & Preferences"
        subtitle="Configure store-wide inventory safety thresholds and notification channels"
        badge={<Badge tone="success">Operational</Badge>}
      />

      {/* Action feedback banners */}
      {actionData?.message && (
        <Banner
          tone={actionData.success ? "success" : "critical"}
          title={actionData.success ? "Success" : "Error"}
        >
          {actionData.message}
        </Banner>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Settings Column (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          <Form method="post">
            <input type="hidden" name="intent" value="save_settings" />

            {/* Threshold Configuration Card */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Low-Stock Safety Threshold</CardTitle>
                <CardDescription>
                  Define the quantity limit that triggers automated alerts and notifications
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="lowStockThreshold"
                      className="block text-xs font-semibold text-gray-900 mb-1.5"
                    >
                      Threshold Limit (Units)
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        id="lowStockThreshold"
                        name="lowStockThreshold"
                        type="number"
                        min={1}
                        max={500}
                        value={threshold}
                        onChange={(e) => setThreshold(parseInt(e.target.value, 10) || 1)}
                        className="w-32 h-10 px-3 text-sm font-semibold text-gray-900 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#008060] focus:border-transparent"
                      />
                      <span className="text-xs text-gray-600 font-medium">
                        units remaining in inventory
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">
                      When available stock for any variant drops strictly below this number (
                      <code className="bg-gray-100 px-1 py-0.5 rounded text-[11px] text-gray-800">
                        available &lt; {threshold}
                      </code>
                      ), an active low-stock incident is recorded.
                    </p>
                  </div>

                  {/* Preset Pills */}
                  <div>
                    <span className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2">
                      Quick Presets
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {presetThresholds.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setThreshold(preset)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all ${threshold === preset
                              ? "bg-[#008060] text-white border-[#008060] shadow-xs"
                              : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                            }`}
                        >
                          {preset} units {preset === 10 ? "(Standard)" : ""}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Notification Channels Card */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Notification Channels</CardTitle>
                <CardDescription>
                  Choose how and where automated inventory warnings are delivered
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Email Dispatch Toggle */}
                <div className="flex items-start justify-between gap-4 p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                  <div className="space-y-0.5">
                    <label
                      htmlFor="emailAlertsEnabled"
                      className="text-xs font-semibold text-gray-900 cursor-pointer"
                    >
                      Automated Email Dispatch
                    </label>
                    <p className="text-xs text-gray-500">
                      Send urgent low-stock incident emails via SMTP when thresholds breach
                    </p>
                  </div>
                  <input
                    id="emailAlertsEnabled"
                    name="emailAlertsEnabled"
                    type="checkbox"
                    checked={emailAlerts}
                    onChange={(e) => setEmailAlerts(e.target.checked)}
                    className="w-4 h-4 text-[#008060] border-gray-300 rounded focus:ring-[#008060] cursor-pointer mt-0.5"
                  />
                </div>

                {/* Custom Recipient Email */}
                {emailAlerts && (
                  <div className="pl-1 space-y-1.5">
                    <label
                      htmlFor="alertEmailRecipient"
                      className="block text-xs font-semibold text-gray-900"
                    >
                      Alert Recipient Email (Optional)
                    </label>
                    <input
                      id="alertEmailRecipient"
                      name="alertEmailRecipient"
                      type="email"
                      value={customRecipient}
                      onChange={(e) => setCustomRecipient(e.target.value)}
                      placeholder="e.g. inventory@yourstore.com (leave blank for store owner)"
                      className="w-full h-9 px-3 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#008060] text-gray-900 placeholder-gray-400"
                    />
                    <p className="text-[11px] text-gray-500">
                      If left blank, notifications will be automatically routed to the authenticated
                      Shopify store owner email address.
                    </p>
                  </div>
                )}

                {/* In-App Feed Toggle */}
                <div className="flex items-start justify-between gap-4 p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                  <div className="space-y-0.5">
                    <label
                      htmlFor="inAppAlertsEnabled"
                      className="text-xs font-semibold text-gray-900 cursor-pointer"
                    >
                      In-App Notification Stream
                    </label>
                    <p className="text-xs text-gray-500">
                      Log event cards in the ShopAway Notification Center and light up the top-bar bell
                    </p>
                  </div>
                  <input
                    id="inAppAlertsEnabled"
                    name="inAppAlertsEnabled"
                    type="checkbox"
                    checked={inAppAlerts}
                    onChange={(e) => setInAppAlerts(e.target.checked)}
                    className="w-4 h-4 text-[#008060] border-gray-300 rounded focus:ring-[#008060] cursor-pointer mt-0.5"
                  />
                </div>
              </CardContent>

              <CardFooter>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isSaving}
                  disabled={isSaving}
                >
                  Save Settings
                </Button>
              </CardFooter>
            </Card>
          </Form>
        </div>

     
      </div>
    </PageContainer>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const errorMessage =
    error instanceof Error ? error.message : "Failed to load store settings.";

  return (
    <PageContainer>
      <PageHeader
        title="Settings & Preferences"
        subtitle="Error loading store settings"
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
