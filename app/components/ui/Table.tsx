import React from "react";

export interface TableProps
  extends React.TableHTMLAttributes<HTMLTableElement> {
  children: React.ReactNode;
  containerClassName?: string;
  className?: string;
}

export function Table({
  children,
  containerClassName = "",
  className = "",
  ...props
}: TableProps) {
  return (
    <div
      className={`w-full overflow-x-auto border border-gray-200 rounded-xl bg-white shadow-xs ${containerClassName}`.trim()}
    >
      <table
        className={`w-full border-collapse text-left text-xs ${className}`.trim()}
        {...props}
      >
        {children}
      </table>
    </div>
  );
}

export function TableHeader({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead className={className} {...props}>
      {children}
    </thead>
  );
}

export function TableBody({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody className={className} {...props}>
      {children}
    </tbody>
  );
}

export function TableRow({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={`border-b border-gray-200 last:border-b-0 hover:bg-gray-50/80 transition-colors ${className}`.trim()}
      {...props}
    >
      {children}
    </tr>
  );
}

export interface TableHeadProps
  extends React.ThHTMLAttributes<HTMLTableCellElement> {
  align?: "left" | "center" | "right";
}

export function TableHead({
  children,
  className = "",
  align = "left",
  ...props
}: TableHeadProps) {
  const alignClass =
    align === "center"
      ? "text-center"
      : align === "right"
        ? "text-right"
        : "text-left";

  return (
    <th
      className={`bg-gray-50 text-gray-500 font-semibold text-xs uppercase tracking-wider px-4 py-3 border-b border-gray-200 whitespace-nowrap ${alignClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </th>
  );
}

export interface TableCellProps
  extends React.TdHTMLAttributes<HTMLTableCellElement> {
  align?: "left" | "center" | "right";
  mono?: boolean;
}

export function TableCell({
  children,
  className = "",
  align = "left",
  mono = false,
  ...props
}: TableCellProps) {
  const alignClass =
    align === "center"
      ? "text-center"
      : align === "right"
        ? "text-right"
        : "text-left";

  return (
    <td
      className={`px-4 py-3.5 text-gray-800 align-middle ${
        mono ? "font-mono text-xs" : ""
      } ${alignClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </td>
  );
}
