import { useState } from "react";
import { X, TrendingUp, TrendingDown, Minus, HelpCircle, AlertTriangle } from "lucide-react";
import type { InventoryForecast } from "../../services/forecast/types";
import { Badge, type BadgeTone } from "../ui/Badge";
import { Card } from "../ui/Card";

export interface ForecastDetailDrawerProps {
  forecast: InventoryForecast | null;
  isOpen: boolean;
  onClose: () => void;
  horizon?: number;
}

export function ForecastDetailDrawer({
  forecast,
  isOpen,
  onClose,
  horizon = 14,
}: ForecastDetailDrawerProps) {
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);

  if (!isOpen || !forecast) return null;

  const displayPoints = forecast.forecast.slice(0, horizon);

  // Calculate SVG scales
  const maxDemand = Math.max(...displayPoints.map((p) => p.demand), 1);
  const maxInventory = Math.max(
    forecast.currentInventory,
    ...displayPoints.map((p) => p.projectedInventory),
    1,
  );

  const chartHeight = 220;
  const chartWidth = 580;
  const paddingLeft = 45;
  const paddingRight = 20;
  const paddingTop = 25;
  const paddingBottom = 35;

  const usableWidth = chartWidth - paddingLeft - paddingRight;
  const usableHeight = chartHeight - paddingTop - paddingBottom;

  const stepX = displayPoints.length > 1 ? usableWidth / (displayPoints.length - 1) : usableWidth;

  // Inventory line path coordinates
  const invPoints = displayPoints.map((p, idx) => {
    const x = paddingLeft + idx * stepX;
    const y = paddingTop + usableHeight - (p.projectedInventory / maxInventory) * usableHeight;
    return { x, y, ...p };
  });

  const invLinePath = invPoints.reduce(
    (acc, pt, idx) => (idx === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`),
    "",
  );

  const invAreaPath = `${invLinePath} L ${paddingLeft + (displayPoints.length - 1) * stepX} ${
    paddingTop + usableHeight
  } L ${paddingLeft} ${paddingTop + usableHeight} Z`;

  // Risk Badge tone helper
  const getRiskTone = (risk: string): BadgeTone => {
    switch (risk) {
      case "OUT_OF_STOCK":
      case "HIGH":
        return "critical";
      case "MEDIUM":
        return "warning";
      case "LOW":
        return "info";
      case "HEALTHY":
        return "success";
      default:
        return "neutral";
    }
  };

  const getDataQualityTone = (dq: string): BadgeTone => {
    switch (dq) {
      case "GOOD":
        return "success";
      case "MODERATE":
        return "info";
      case "LIMITED":
        return "warning";
      default:
        return "neutral";
    }
  };

  const getReliabilityTone = (rel: string): BadgeTone => {
    switch (rel) {
      case "HIGH":
        return "success";
      case "MEDIUM":
        return "info";
      case "LOW":
        return "warning";
      default:
        return "neutral";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="forecast-drawer-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-2xl bg-white shadow-2xl flex flex-col justify-between overflow-y-auto">
          {/* Header */}
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Forecast Deep Dive
                </span>
                <h3
                  id="forecast-drawer-title"
                  className="text-lg font-bold text-gray-900 mt-0.5"
                >
                  {forecast.productTitle}
                </h3>
                <div className="flex items-center gap-2 mt-1 text-xs text-gray-600">
                  <span className="font-medium text-gray-900">{forecast.variantTitle}</span>
                  {forecast.sku && (
                    <>
                      <span>•</span>
                      <span className="font-mono text-gray-500">SKU: {forecast.sku}</span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Badges Bar */}
            <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-100">
              <Badge tone={getRiskTone(forecast.risk)}>
                Risk: {forecast.risk.replace(/_/g, " ")}
              </Badge>
              <Badge tone={getDataQualityTone(forecast.dataQuality)}>
                Data quality: {forecast.dataQuality}
              </Badge>
              <Badge tone={getReliabilityTone(forecast.reliability)}>
                Forecast reliability: {forecast.reliability}
              </Badge>
              <span className="text-xs bg-gray-100 text-gray-700 font-mono px-2 py-0.5 rounded">
                Model: {forecast.method}
              </span>
            </div>
          </div>

          {/* Drawer Body */}
          <div className="p-6 space-y-6 flex-1">
            {/* Warnings if any */}
            {forecast.warnings.length > 0 && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                {forecast.warnings.includes("OUT_OF_STOCK_DEMAND_MAY_BE_UNDERSTATED") && (
                  <div className="flex items-center gap-2 font-medium">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>Variant is currently out of stock; historical sales demand may be understated.</span>
                  </div>
                )}
                {forecast.warnings.includes("HISTORICAL_STOCKOUT_DATA_INCOMPLETE") && (
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>Historical inventory snapshots are accumulating. Prior zero-sales days are treated as observed demand.</span>
                  </div>
                )}
              </div>
            )}

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                <span className="text-[11px] font-medium text-gray-500 uppercase">Available Stock</span>
                <p className="text-xl font-bold text-gray-900 mt-1">{forecast.currentInventory}</p>
                <span className="text-[11px] text-gray-500">units total</span>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                <span className="text-[11px] font-medium text-gray-500 uppercase">Expected Demand</span>
                <p className="text-xl font-bold text-gray-900 mt-1">{forecast.expectedDailyDemand}</p>
                <span className="text-[11px] text-gray-500">units / day</span>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                <span className="text-[11px] font-medium text-gray-500 uppercase">Days Remaining</span>
                <p className="text-xl font-bold text-gray-900 mt-1">
                  {forecast.daysOfInventoryRemaining !== null
                    ? `${forecast.daysOfInventoryRemaining} d`
                    : "—"}
                </p>
                <span className="text-[11px] text-gray-500">fractional estimate</span>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                <span className="text-[11px] font-medium text-gray-500 uppercase">Estimated Stockout</span>
                <p className="text-sm font-bold text-gray-900 mt-2 truncate">
                  {forecast.predictedStockoutDate || "Beyond window"}
                </p>
                <span className="text-[11px] text-gray-500">Based on recent sales patterns</span>
              </div>
            </div>

            {/* Forecast Projection Chart (Plain SVG) */}
            <Card className="p-4">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                    {horizon}-Day Demand & Inventory Projection
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Projected available stock forward against model demand.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 bg-indigo-600 rounded-xs inline-block" />
                    <span className="text-gray-600 text-[11px]">Daily Demand</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                    <span className="text-gray-600 text-[11px]">Projected Stock</span>
                  </div>
                </div>
              </div>

              <div className="relative overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  className="w-full h-auto select-none font-sans"
                >
                  {/* Grid lines */}
                  <line
                    x1={paddingLeft}
                    y1={paddingTop}
                    x2={chartWidth - paddingRight}
                    y2={paddingTop}
                    stroke="#e5e7eb"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={paddingLeft}
                    y1={paddingTop + usableHeight / 2}
                    x2={chartWidth - paddingRight}
                    y2={paddingTop + usableHeight / 2}
                    stroke="#e5e7eb"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={paddingLeft}
                    y1={paddingTop + usableHeight}
                    x2={chartWidth - paddingRight}
                    y2={paddingTop + usableHeight}
                    stroke="#d1d5db"
                  />

                  {/* Projected inventory shaded fill & line */}
                  <path d={invAreaPath} fill="rgba(16, 185, 129, 0.08)" />
                  <path
                    d={invLinePath}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  {/* Daily demand bars */}
                  {displayPoints.map((pt, idx) => {
                    const barWidth = Math.max(4, stepX * 0.4);
                    const barHeight = (pt.demand / maxDemand) * (usableHeight * 0.6);
                    const x = paddingLeft + idx * stepX - barWidth / 2;
                    const y = paddingTop + usableHeight - barHeight;
                    const isHovered = hoveredPointIndex === idx;

                    return (
                      <g
                        key={idx}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredPointIndex(idx)}
                        onMouseLeave={() => setHoveredPointIndex(null)}
                      >
                        <rect
                          x={x}
                          y={y}
                          width={barWidth}
                          height={barHeight}
                          fill={isHovered ? "#4338ca" : "#6366f1"}
                          rx="2"
                        />
                        {/* Hover trigger zone */}
                        <rect
                          x={paddingLeft + idx * stepX - stepX / 2}
                          y={paddingTop}
                          width={stepX}
                          height={usableHeight}
                          fill="transparent"
                        />
                      </g>
                    );
                  })}

                  {/* Stock points on inventory line */}
                  {invPoints.map((pt, idx) => {
                    const isHovered = hoveredPointIndex === idx;
                    return (
                      <circle
                        key={idx}
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 5 : 3}
                        fill="#ffffff"
                        stroke="#10b981"
                        strokeWidth="2"
                      />
                    );
                  })}

                  {/* X Axis labels */}
                  {displayPoints.map((p, idx) => {
                    // Show every few labels to avoid crowding
                    const shouldShow =
                      idx === 0 ||
                      idx === displayPoints.length - 1 ||
                      (displayPoints.length > 14 ? idx % 4 === 0 : idx % 2 === 0);

                    if (!shouldShow) return null;
                    const x = paddingLeft + idx * stepX;
                    const label = p.date.slice(5); // MM-DD
                    return (
                      <text
                        key={idx}
                        x={x}
                        y={chartHeight - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#6b7280"
                      >
                        {label}
                      </text>
                    );
                  })}

                  {/* Y Axis labels (Inventory on left) */}
                  <text
                    x={paddingLeft - 8}
                    y={paddingTop + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#10b981"
                    fontWeight="bold"
                  >
                    {Math.round(maxInventory)}
                  </text>
                  <text
                    x={paddingLeft - 8}
                    y={paddingTop + usableHeight}
                    textAnchor="end"
                    fontSize="10"
                    fill="#6b7280"
                  >
                    0
                  </text>
                </svg>
              </div>

              {/* Hover detail tooltip bar */}
              {hoveredPointIndex !== null && displayPoints[hoveredPointIndex] && (
                <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded flex items-center justify-between text-xs">
                  <span className="font-semibold text-gray-700">
                    Date: {displayPoints[hoveredPointIndex].date}
                  </span>
                  <div className="flex items-center gap-4">
                    <span className="text-indigo-700">
                      Demand: <strong>{displayPoints[hoveredPointIndex].demand} units</strong>
                    </span>
                    <span className="text-emerald-700">
                      Projected Stock: <strong>{displayPoints[hoveredPointIndex].projectedInventory} units</strong>
                    </span>
                  </div>
                </div>
              )}
            </Card>

            {/* Backtest Diagnostics */}
            {forecast.backtest ? (
              <div className="border border-gray-200 rounded-lg p-4 bg-white">
                <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-2">
                  Measured Model Reliability & Backtest
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-gray-500">Model MAE</span>
                    <p className="font-semibold text-gray-900">{forecast.backtest.mae}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Baseline MAE</span>
                    <p className="font-semibold text-gray-900">{forecast.backtest.baselineMae}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Bias</span>
                    <p className="font-semibold text-gray-900">
                      {forecast.backtest.bias > 0
                        ? `+${forecast.backtest.bias}`
                        : forecast.backtest.bias}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-500">WAPE</span>
                    <p className="font-semibold text-gray-900">
                      {forecast.backtest.wape !== null
                        ? `${(forecast.backtest.wape * 100).toFixed(1)}%`
                        : "N/A"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-gray-100 rounded-lg p-3 bg-gray-50 text-xs text-gray-500">
                Forecast reliability is <strong>UNTESTED</strong> because history is below the 21-day / 8-non-zero-day threshold.
              </div>
            )}

            {/* Inventory by Location */}
            {forecast.inventoryByLocation.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-2">
                  Stock by Location
                </h4>
                <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg overflow-hidden">
                  {forecast.inventoryByLocation.map((loc) => (
                    <div
                      key={loc.locationId}
                      className="flex items-center justify-between p-2.5 text-xs bg-white"
                    >
                      <span className="font-medium text-gray-800">{loc.locationName}</span>
                      <span className="font-semibold text-gray-900">{loc.available} units</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-gray-200 bg-gray-50 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-100 shadow-2xs"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
