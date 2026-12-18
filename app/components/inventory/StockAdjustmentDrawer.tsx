import { useState, useEffect } from "react";
import {
  X,
  Package,
  MapPin,
  AlertCircle,
  SlidersHorizontal,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { ProductListItem } from "../../services/shopify/products.server";
import type { StoreLocation } from "../../services/shopify/inventory.server";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Banner } from "../ui/Banner";

export interface StockAdjustmentDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  product: ProductListItem | null;
  storeLocations?: StoreLocation[];
  isSubmitting?: boolean;
  actionResult?: {
    success?: boolean;
    errors?: string[];
    userErrors?: Array<{ field?: string[]; message: string; code?: string }>;
    adjustedChanges?: Array<{
      name: string;
      delta: number;
      quantityAfterChange?: number | null;
      inventoryItemId?: string;
      locationId?: string;
    }>;
  } | null;
  onSubmit: (
    changes: Array<{
      inventoryItemId: string;
      locationId: string;
      delta: number;
      currentQuantity?: number | null;
    }>,
    reason: string,
  ) => void;
}

export function StockAdjustmentDrawer({
  isOpen,
  onClose,
  product,
  storeLocations = [],
  isSubmitting = false,
  actionResult,
  onSubmit,
}: StockAdjustmentDrawerProps) {
  const [reason, setReason] = useState<string>("correction");
  // deltas map: key = `${inventoryItemId}:${locationId}`, value = delta amount
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [selectedExtraLocations, setSelectedExtraLocations] = useState<
    Record<string, string>
  >({});

  // Reset deltas and state when product changes or drawer opens
  useEffect(() => {
    if (isOpen) {
      setDeltas({});
      setReason("correction");
      setSelectedExtraLocations({});
    }
  }, [isOpen, product?.id]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen && !product) return null;

  const getDeltaKey = (invItemId: string, locId: string) =>
    `${invItemId}___${locId}`;

  const handleDeltaChange = (
    invItemId: string,
    locId: string,
    value: number,
  ) => {
    const key = getDeltaKey(invItemId, locId);
    setDeltas((prev) => {
      const next = { ...prev };
      if (value === 0 || isNaN(value)) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
  };

  const handleQuickAdjust = (
    invItemId: string,
    locId: string,
    increment: number,
  ) => {
    const key = getDeltaKey(invItemId, locId);
    const current = deltas[key] || 0;
    const nextVal = current + increment;
    handleDeltaChange(invItemId, locId, nextVal);
  };

  const pendingChanges = Object.entries(deltas)
    .filter(([, delta]) => delta !== 0 && !isNaN(delta))
    .map(([key, delta]) => {
      const [inventoryItemId, locationId] = key.split("___");
      // Look up current quantity from product variants
      let currentQuantity: number | null = null;
      for (const v of product?.variants || []) {
        if (v.inventoryItemId === inventoryItemId) {
          const loc = v.locationLevels?.find((l) => l.locationId === locationId);
          if (loc && typeof loc.available === "number") {
            currentQuantity = loc.available;
            break;
          }
        }
      }
      return { inventoryItemId, locationId, delta, currentQuantity };
    });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingChanges.length === 0 || isSubmitting) return;
    onSubmit(pendingChanges, reason);
  };

  const variants = product?.variants || [];

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden transition-opacity duration-300 ${
        isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
      }`}
      aria-labelledby="slide-over-title"
      role="dialog"
      aria-modal="true"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close backdrop"
        tabIndex={-1}
        className={`fixed inset-0 bg-gray-900/40 backdrop-blur-xs transition-opacity duration-300 w-full h-full border-none cursor-default ${
          isOpen ? "opacity-100" : "opacity-0"
        }`}
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div className="fixed inset-y-0 right-0 pl-10 max-w-full flex">
        <div
          className={`w-screen max-w-xl bg-white shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out ${
            isOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {/* Drawer Header */}
          <div className="px-6 py-5 border-b border-gray-200 bg-gray-50/70 flex items-start justify-between">
            <div className="flex items-start gap-3.5">
              {product?.imageUrl ? (
                <img
                  src={product.imageUrl}
                  alt={product.title}
                  className="w-12 h-12 object-cover rounded-lg border border-gray-200 bg-white flex-shrink-0 shadow-2xs"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg border border-gray-200 bg-white flex items-center justify-center text-gray-400 flex-shrink-0 shadow-2xs">
                  <Package className="w-6 h-6 text-gray-400" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="slide-over-title"
                    className="text-base font-bold text-gray-900 leading-tight"
                  >
                    Adjust Stock
                  </h2>
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#008060]/10 text-[#008060]">
                    GraphQL Mutation
                  </span>
                </div>
                <p className="text-sm font-semibold text-gray-800 mt-0.5 truncate max-w-xs">
                  {product?.title}
                </p>
                <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                  <span>
                    Total:{" "}
                    <strong className="text-gray-900">
                      {product?.totalInventory ?? 0}
                    </strong>{" "}
                    units
                  </span>
                  <span>•</span>
                  <span>
                    {variants.length} {variants.length === 1 ? "variant" : "variants"}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="p-1.5 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors focus:outline-none"
              title="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drawer Feedback Banners */}
          <div className="px-6 pt-4 space-y-3">
            {actionResult?.success && (
              <Banner tone="success" title="Inventory successfully adjusted!">
                Stock quantities have been updated in Shopify Admin. The product catalog has refreshed.
              </Banner>
            )}

            {actionResult?.success === false && actionResult.errors && (
              <Banner tone="critical" title="Failed to adjust stock">
                <ul className="list-disc pl-4 space-y-1 mt-1 text-xs">
                  {actionResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </Banner>
            )}
          </div>

          {/* Drawer Body - Scrollable */}
          <form
            id="stock-adjust-form"
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto px-6 py-4 space-y-6"
          >
            {/* Reason selector */}
            <div className="bg-gray-50 rounded-lg p-3.5 border border-gray-200">
              <label
                htmlFor="adjustment-reason"
                className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5"
              >
                Adjustment Reason
              </label>
              <select
                id="adjustment-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={isSubmitting}
                className="w-full h-9 px-3 text-xs text-gray-800 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-[#008060] focus:border-[#008060] cursor-pointer"
              >
                <option value="correction">Inventory Correction (Count error)</option>
                <option value="received">Received / Restocked</option>
                <option value="damaged">Damaged / Defective Items</option>
                <option value="shrinkage">Theft / Shrinkage</option>
                <option value="promotion">Promotion / Marketing Sample</option>
                <option value="other">Other / Custom</option>
              </select>
              <p className="text-[11px] text-gray-500 mt-1.5">
                Sent to Shopify&apos;s <code>inventoryAdjustQuantities</code> GraphQL API as the audit reason.
              </p>
            </div>

            {/* Variants List */}
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Variants & Locations
                </h3>
                {pendingChanges.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDeltas({})}
                    className="text-xs text-gray-500 hover:text-red-600 flex items-center gap-1 font-medium transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset changes
                  </button>
                )}
              </div>

              {variants.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-500 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                  No variants found for this product.
                </div>
              ) : (
                variants.map((variant) => {
                  const invItemId = variant.inventoryItemId;
                  const locationLevels = variant.locationLevels || [];

                  return (
                    <div
                      key={variant.id}
                      className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-2xs"
                    >
                      {/* Variant Bar */}
                      <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4 text-gray-400" />
                          <span className="font-semibold text-xs text-gray-900">
                            {variant.title}
                          </span>
                          {variant.sku && (
                            <span className="text-[11px] text-gray-500 font-mono bg-white px-1.5 py-0.5 rounded border border-gray-200">
                              SKU: {variant.sku}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <Badge
                            tone={
                              variant.totalAvailable > 10
                                ? "success"
                                : variant.totalAvailable > 0
                                  ? "warning"
                                  : "critical"
                            }
                          >
                            {variant.totalAvailable} total available
                          </Badge>
                          {!variant.inventoryTracked && (
                            <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 font-medium">
                              Untracked
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Locations under this Variant */}
                      <div className="p-4 space-y-3.5">
                        {!invItemId ? (
                          <div className="text-xs text-amber-600 italic">
                            No Shopify inventory item linked to this variant.
                          </div>
                        ) : locationLevels.length === 0 ? (
                          <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg text-xs text-amber-800 space-y-2">
                            <div className="flex items-center gap-1.5 font-medium">
                              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                              <span>Not currently stocked at any specific location.</span>
                            </div>
                            {storeLocations.length > 0 && (
                              <div className="pt-2 border-t border-amber-200">
                                <label
                                  htmlFor={`extra-location-${variant.id}`}
                                  className="block text-[11px] font-semibold text-gray-700 mb-1"
                                >
                                  Select a store location to stock this variant:
                                </label>
                                <div className="flex items-center gap-2">
                                  <select
                                    id={`extra-location-${variant.id}`}
                                    value={selectedExtraLocations[variant.id] || storeLocations[0]?.id || ""}
                                    onChange={(e) =>
                                      setSelectedExtraLocations((prev) => ({
                                        ...prev,
                                        [variant.id]: e.target.value,
                                      }))
                                    }
                                    className="flex-1 h-8 px-2 text-xs bg-white border border-gray-300 rounded focus:outline-none"
                                  >
                                    {storeLocations.map((loc) => (
                                      <option key={loc.id} value={loc.id}>
                                        {loc.name}
                                      </option>
                                    ))}
                                  </select>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      const locId =
                                        selectedExtraLocations[variant.id] ||
                                        storeLocations[0]?.id;
                                      if (locId) {
                                        handleDeltaChange(invItemId, locId, 1);
                                      }
                                    }}
                                  >
                                    Add Stock
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          locationLevels.map((loc) => {
                            const deltaKey = getDeltaKey(invItemId, loc.locationId);
                            const deltaValue = deltas[deltaKey] || 0;
                            const newTotal = loc.available + deltaValue;

                            return (
                              <div
                                key={loc.locationId}
                                className={`p-3 rounded-lg border transition-colors ${
                                  deltaValue !== 0
                                    ? "border-[#008060] bg-emerald-50/20"
                                    : "border-gray-200 bg-white"
                                }`}
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <div className="flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-gray-400" />
                                    <span className="text-xs font-semibold text-gray-800">
                                      {loc.locationName}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-500">
                                      Current:{" "}
                                      <strong className="text-gray-900">
                                        {loc.available}
                                      </strong>
                                    </span>
                                    {deltaValue !== 0 && (
                                      <span
                                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                          deltaValue > 0
                                            ? "bg-emerald-100 text-emerald-800"
                                            : "bg-red-100 text-red-800"
                                        }`}
                                      >
                                        → New: {newTotal} (
                                        {deltaValue > 0 ? `+${deltaValue}` : deltaValue})
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Adjustment Controls */}
                                <div className="flex items-center gap-2 mt-2 flex-wrap">
                                  {/* Quick Buttons */}
                                  <div className="inline-flex rounded-md shadow-2xs" role="group">
                                    <button
                                      type="button"
                                      disabled={isSubmitting}
                                      onClick={() =>
                                        handleQuickAdjust(invItemId, loc.locationId, -5)
                                      }
                                      className="px-2 py-1 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-l-md hover:bg-gray-50 transition-colors disabled:opacity-50"
                                      title="Subtract 5"
                                    >
                                      -5
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSubmitting}
                                      onClick={() =>
                                        handleQuickAdjust(invItemId, loc.locationId, -1)
                                      }
                                      className="px-2 py-1 text-xs font-semibold text-gray-700 bg-white border-t border-b border-r border-gray-300 hover:bg-gray-50 transition-colors disabled:opacity-50"
                                      title="Subtract 1"
                                    >
                                      -1
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSubmitting}
                                      onClick={() =>
                                        handleQuickAdjust(invItemId, loc.locationId, 1)
                                      }
                                      className="px-2 py-1 text-xs font-semibold text-gray-700 bg-white border-t border-b border-r border-gray-300 hover:bg-gray-50 transition-colors disabled:opacity-50"
                                      title="Add 1"
                                    >
                                      +1
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSubmitting}
                                      onClick={() =>
                                        handleQuickAdjust(invItemId, loc.locationId, 5)
                                      }
                                      className="px-2 py-1 text-xs font-semibold text-gray-700 bg-white border-t border-b border-r border-gray-300 rounded-r-md hover:bg-gray-50 transition-colors disabled:opacity-50"
                                      title="Add 5"
                                    >
                                      +5
                                    </button>
                                  </div>

                                  {/* Direct Input */}
                                  <div className="flex items-center gap-1.5 flex-1 min-w-[120px]">
                                    <input
                                      type="number"
                                      placeholder="Adjustment (e.g. +5, -2)"
                                      value={deltaValue === 0 ? "" : deltaValue}
                                      onChange={(e) =>
                                        handleDeltaChange(
                                          invItemId,
                                          loc.locationId,
                                          parseInt(e.target.value, 10) || 0,
                                        )
                                      }
                                      disabled={isSubmitting}
                                      className="w-full h-8 px-2.5 text-xs font-mono text-gray-900 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-[#008060] focus:border-[#008060]"
                                    />
                                    {deltaValue !== 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDeltaChange(invItemId, loc.locationId, 0)
                                        }
                                        className="text-xs text-gray-400 hover:text-gray-600 p-1"
                                        title="Clear adjustment"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {newTotal < 0 && (
                                  <p className="text-[11px] text-amber-600 mt-1.5 flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                                    Notice: Adjusting below 0 will create negative available stock in Shopify.
                                  </p>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </form>

          {/* Drawer Footer */}
          <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-between gap-3">
            <div className="text-xs text-gray-600">
              {pendingChanges.length === 0 ? (
                <span className="text-gray-400">No adjustments specified</span>
              ) : (
                <span className="font-semibold text-gray-900 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#008060]" />
                  {pendingChanges.length}{" "}
                  {pendingChanges.length === 1
                    ? "adjustment ready"
                    : "adjustments ready"}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="stock-adjust-form"
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                disabled={pendingChanges.length === 0 || isSubmitting}
                leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
              >
                Update Stock
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
