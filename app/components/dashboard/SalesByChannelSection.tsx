import { useState } from "react";
import type { ChannelStoreData, SalesByChannelData } from "../../services/shopify/dashboard.server";

interface SalesByChannelSectionProps {
  data: SalesByChannelData;
}

interface ChannelSlice {
  channel: ChannelStoreData;
  percentage: number;
  startPercent: number;
}

export function SalesByChannelSection({ data }: SalesByChannelSectionProps) {
  const { channels, totalCumulativeRevenue, formattedTotalRevenue, days } = data;

  // Active hover states for interactivity
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);
  const [hoveredChannelId, setHoveredChannelId] = useState<string | null>(null);

  // Fallback if no channels exist
  if (!channels || channels.length === 0) {
    return null;
  }

  // Find the currently hovered channel (if any)
  const activeHoveredChannel = channels.find((c) => c.id === hoveredChannelId) || null;

  const dailyTotals = days.map((day) => {
    return channels.reduce((sum, ch) => {
      const match = ch.dailySales.find((s) => s.date === day.date);
      return sum + (match?.amount || 0);
    }, 0);
  });

  const rawMaxDaily = Math.max(...dailyTotals, 0);
  // Calculate a clean Y-axis max (at least 40 to match reference design if totals are small)
  const yAxisMax = rawMaxDaily <= 0 ? 40 : Math.max(40, Math.ceil(rawMaxDaily / 10) * 10);
  const yTicks = [
    yAxisMax,
    Math.round(yAxisMax * 0.75),
    Math.round(yAxisMax * 0.5),
    Math.round(yAxisMax * 0.25),
    0,
  ];

  let runningPercent = 0;
  const channelSlices: ChannelSlice[] = channels.map((channel) => {
    const percentage =
      totalCumulativeRevenue > 0
        ? (channel.allTimeRevenue / totalCumulativeRevenue) * 100
        : channels.length === 1
          ? 100
          : 0;

    const startPercent = runningPercent;
    runningPercent += percentage;

    return {
      channel,
      percentage,
      startPercent,
    };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6 items-stretch">

      <div className="bg-white border border-gray-200/90 rounded-xl p-5 shadow-xs flex flex-col justify-between hover:border-gray-300 transition-all">
        <div>
          {/* Card Title & Subtitle */}
          <div>
            <h2 className="text-sm sm:text-base font-bold text-gray-900 tracking-tight m-0">
              Sales by Channel — Last 7 days
            </h2>
            <p className="text-xs text-gray-500 mt-1 mb-0">
              Sales per day for each store, stacked by channel
            </p>
          </div>

          {/* Bar Chart Container */}
          <div className="relative mt-6 pt-4 pb-2">
            {/* Y-Axis Guidelines & Labels */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-6">
              {yTicks.map((tick, idx) => (
                <div key={idx} className="flex items-center gap-2 w-full">
                  <span className="text-[11px] font-medium text-gray-400 w-7 text-right flex-shrink-0">
                    ${tick}
                  </span>
                  <div className="w-full border-b border-dashed border-gray-200" />
                </div>
              ))}
            </div>

            {/* Bars Area */}
            <div className="relative pl-9 pr-2 h-44 flex items-end justify-between gap-2 sm:gap-4 z-10">
              {days.map((day, dayIdx) => {
                const totalForDay = dailyTotals[dayIdx];
                const heightPercent = yAxisMax > 0 ? (totalForDay / yAxisMax) * 100 : 0;
                const isHovered = hoveredBarIndex === dayIdx;

                return (
                  <div
                    key={day.date}
                    className="flex-1 flex flex-col items-center h-full justify-end relative cursor-pointer group"
                    onMouseEnter={() => setHoveredBarIndex(dayIdx)}
                    onMouseLeave={() => setHoveredBarIndex(null)}
                  >
                    {/* Tooltip on Hover matching reference design */}
                    {isHovered && totalForDay > 0 && (
                      <div className="absolute -top-16 sm:-top-20 z-30 bg-white border border-gray-200 rounded-lg shadow-xl p-2.5 text-xs pointer-events-none whitespace-nowrap min-w-[170px] animate-in fade-in zoom-in-95 duration-150">
                        <div className="text-[11px] font-semibold text-gray-700">
                          {day.label}
                        </div>
                        {channels.map((ch) => {
                          const sale = ch.dailySales.find((s) => s.date === day.date);
                          if (!sale || sale.amount <= 0) return null;
                          return (
                            <div key={ch.id} className="mt-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-900">
                                <span
                                  className="w-2.5 h-2.5 rounded-xs flex-shrink-0"
                                  style={{ backgroundColor: ch.color }}
                                />
                                <span className="truncate max-w-[140px]">
                                  {ch.displayName}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-4 mt-0.5 text-[11px] text-gray-600">
                                <span>{day.label}</span>
                                <span className="font-bold text-gray-900">
                                  ${Math.round(sale.amount)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Stacked Bar */}
                    <div
                      className="w-full max-w-[42px] rounded-t-sm overflow-hidden flex flex-col-reverse transition-all duration-200"
                      style={{
                        height: `${Math.max(heightPercent > 0 ? heightPercent : 0, totalForDay > 0 ? 6 : 0)}%`,
                        backgroundColor: totalForDay > 0 ? undefined : "transparent",
                      }}
                    >
                      {channels.map((ch) => {
                        const sale = ch.dailySales.find((s) => s.date === day.date);
                        const chAmount = sale?.amount || 0;
                        if (chAmount <= 0) return null;
                        const chPercent = totalForDay > 0 ? (chAmount / totalForDay) * 100 : 0;

                        return (
                          <div
                            key={ch.id}
                            className={`w-full transition-all ${isHovered ? "brightness-110 shadow-xs" : "opacity-90 hover:opacity-100"
                              }`}
                            style={{
                              height: `${chPercent}%`,
                              backgroundColor: ch.color,
                            }}
                          />
                        );
                      })}
                    </div>

                    {/* X-Axis Date Label */}
                    <span className="text-[11px] text-gray-500 mt-2 truncate font-medium">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Legend at Bottom */}
        <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-center gap-4 mt-2">
          {channels.map((ch) => (
            <div key={ch.id} className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-xs flex-shrink-0"
                style={{ backgroundColor: ch.color }}
              />
              <span className="text-xs font-semibold text-gray-700">
                {ch.displayName}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* RIGHT CARD: Circle Graph (All-Time Cumulative Revenue) */}
      <div className="bg-white border border-gray-200/90 rounded-xl p-5 shadow-xs flex flex-col justify-between hover:border-gray-300 transition-all">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-gray-900 tracking-tight m-0">
              All-Time Revenue
            </h2>
            <p className="text-xs text-gray-500 mt-1 mb-0">
              Cumulative revenue by store channel
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200/70">
            {channels.length} {channels.length === 1 ? "channel" : "channels"}
          </span>
        </div>

        {/* Channel Inspection Badge Pill (Dedicated non-overlapping row) */}
        <div className="h-7 flex items-center justify-center mt-3 mb-1">
          {activeHoveredChannel ? (
            <div className="inline-flex items-center gap-2 bg-gray-900 text-white rounded-full px-3 py-1 text-xs shadow-md animate-in fade-in zoom-in-95 duration-150">
              <span
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: activeHoveredChannel.color }}
              />
              <span className="font-semibold text-white max-w-[150px] truncate">
                {activeHoveredChannel.displayName}
              </span>
              <span className="text-gray-300 text-[11px]">
                {(
                  (activeHoveredChannel.allTimeRevenue /
                    Math.max(totalCumulativeRevenue, 1)) *
                  100
                ).toFixed(1)}
                %
              </span>
            </div>
          ) : (
            <span className="text-[11px] text-gray-400 font-medium">
              Hover circle segment or channel below to inspect
            </span>
          )}
        </div>

        {/* Donut Circle Container */}
        <div className="relative flex items-center justify-center my-2">
          <div className="relative w-60 h-60 flex items-center justify-center">
            {/* SVG Donut Circle (ViewBox 240x240, Center 120, 120) */}
            <svg
              className="w-full h-full transform -rotate-90 drop-shadow-xs overflow-visible"
              viewBox="0 0 240 240"
            >
              {/* Background Track: r=88, stroke=18 (Inner radius = 79px) */}
              <circle
                cx="120"
                cy="120"
                r={88}
                fill="none"
                stroke="#f3f4f6"
                strokeWidth={18}
              />

              {/* Render segments for all connected channels */}
              {channelSlices.map((slice) => {
                const isHovered = hoveredChannelId === slice.channel.id;
                // Outward expansion geometry:
                // Normal:  radius = 88, strokeWidth = 18. Inner edge = 88 - 9 = 79px. Outer edge = 88 + 9 = 97px.
                // Hovered: radius = 91, strokeWidth = 24. Inner edge = 91 - 12 = 79px. Outer edge = 91 + 12 = 103px.
                // Inner edge stays locked at 79px (ZERO inward encroachment on center text!).
                // Outer edge expands outward from 97px to 103px (+6px strictly outward expansion).
                const segRadius = isHovered ? 91 : 88;
                const segStrokeWidth = isHovered ? 24 : 18;
                const segCircumference = 2 * Math.PI * segRadius;

                const segmentLength = (slice.percentage / 100) * segCircumference;
                const isFullCircle = slice.percentage >= 99.99;
                const strokeDasharray = isFullCircle
                  ? `${segCircumference} 0`
                  : `${segmentLength} ${segCircumference - segmentLength}`;
                const strokeDashoffset = -((slice.startPercent / 100) * segCircumference);

                return (
                  <circle
                    key={slice.channel.id}
                    cx="120"
                    cy="120"
                    r={segRadius}
                    fill="none"
                    stroke={slice.channel.color}
                    strokeWidth={segStrokeWidth}
                    strokeDasharray={strokeDasharray}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap={isFullCircle ? "butt" : "round"}
                    className="transition-all duration-200 cursor-pointer"
                    style={{
                      filter: isHovered
                        ? `drop-shadow(0 2px 8px ${slice.channel.color}55)`
                        : undefined,
                    }}
                    onMouseEnter={() => setHoveredChannelId(slice.channel.id)}
                    onMouseLeave={() => setHoveredChannelId(null)}
                  />
                );
              })}
            </svg>

            {/* Center Content: Cumulative Total / Hovered Channel Details (158px inner diameter clear area) */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none p-4">
              {activeHoveredChannel ? (
                <div className="animate-in fade-in zoom-in-95 duration-150 flex flex-col items-center justify-center max-w-[146px] px-2">
                  <span className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight block truncate w-full">
                    {activeHoveredChannel.formattedRevenue}
                  </span>
                  <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full mt-1.5 inline-block border border-purple-200/60 max-w-[130px] truncate">
                    {activeHoveredChannel.channel}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center max-w-[146px] px-2">
                  <span className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight block truncate w-full">
                    {formattedTotalRevenue}
                  </span>
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider mt-1 block">
                    Total
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Legend at Bottom matching reference design */}
        <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-center gap-4 mt-2">
          {channels.map((ch) => {
            const isHovered = hoveredChannelId === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                className={`flex items-center gap-2 px-2.5 py-1 rounded-md transition-all text-left bg-transparent border-none cursor-pointer ${isHovered ? "bg-purple-50 ring-1 ring-purple-200" : "hover:bg-gray-50"
                  }`}
                onMouseEnter={() => setHoveredChannelId(ch.id)}
                onMouseLeave={() => setHoveredChannelId(null)}
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs flex-shrink-0"
                  style={{ backgroundColor: ch.color }}
                />
                <span className="text-xs font-semibold text-gray-700">
                  {ch.displayName}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
