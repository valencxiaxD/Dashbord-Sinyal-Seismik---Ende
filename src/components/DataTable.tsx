"use client";

import React, { useState } from "react";
import { Download, Search } from "lucide-react";

interface DataTableProps {
  title: string;
  subtitle?: string;
  rows: Record<string, any>[];
  csvFilename?: string;
  searchable?: boolean;
}

export default function DataTable({
  title,
  subtitle,
  rows,
  csvFilename = "seismic_export.csv",
  searchable = true,
}: DataTableProps) {
  const [query, setQuery] = useState("");

  if (!rows || rows.length === 0) {
    return (
      <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
        <h3 className="text-[15px] font-bold text-[#151B18]">{title}</h3>
        <p className="mt-2 text-xs text-[#5B7366]">Tidak ada data tersedia.</p>
      </div>
    );
  }

  const columns = Object.keys(rows[0]);
  const filtered = query.trim()
    ? rows.filter((r) =>
        columns.some((col) =>
          String(r[col] ?? "")
            .toLowerCase()
            .includes(query.toLowerCase())
        )
      )
    : rows;

  const handleExportCsv = () => {
    const header = columns.join(",");
    const body = filtered
      .map((row) =>
        columns
          .map((col) => {
            const val = row[col] ?? "";
            const str = String(val).replace(/"/g, '""');
            return `"${str}"`;
          })
          .join(",")
      )
      .join("\n");
    const blob = new Blob([`${header}\n${body}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderCell = (val: any) => {
    if (val === null || val === undefined) return "—";
    const s = String(val);
    if (s === "VALID" || s === "Success") {
      return (
        <span className="inline-flex items-center rounded-full bg-[#E5F7ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#1A6B3C]">
          {s}
        </span>
      );
    }
    if (s === "TIDAK VALID" || s === "PERLU PERHATIAN") {
      return (
        <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
          {s}
        </span>
      );
    }
    if (typeof val === "number") {
      if (Number.isInteger(val)) return val.toLocaleString("en-US");
      if (Math.abs(val) !== 0 && (Math.abs(val) < 0.001 || Math.abs(val) >= 1e6)) {
        return val.toExponential(3);
      }
      return val.toLocaleString("en-US", { maximumFractionDigits: 4 });
    }
    return s;
  };

  return (
    <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-bold text-[#151B18]">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#5B7366]">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {searchable && rows.length > 3 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B8577]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter baris..."
                className="rounded-full border border-mint-border bg-[#F6FBF9] py-1.5 pl-8 pr-3 text-xs text-[#151B18] placeholder-[#7C9688] focus:border-[#4D7111] focus:outline-none"
              />
            </div>
          )}
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF9D4] px-3 py-1.5 text-xs font-semibold text-[#2E4A09] transition hover:bg-[#C3E956]"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#EAF3EF]">
        <table className="min-w-full divide-y divide-[#EAF3EF] text-left text-xs">
          <thead className="bg-[#F3FAF7] text-[11px] font-bold uppercase tracking-wider text-[#466353]">
            <tr>
              {columns.map((col) => (
                <th key={col} className="whitespace-nowrap px-3.5 py-2.5">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F7F4] bg-white">
            {filtered.map((row, idx) => (
              <tr
                key={idx}
                className="transition-colors hover:bg-[#F7FCF9]"
              >
                {columns.map((col) => (
                  <td
                    key={col}
                    className="whitespace-nowrap px-3.5 py-2.5 font-medium text-[#1D3527]"
                  >
                    {renderCell(row[col])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
