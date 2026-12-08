"use client";

import { useMemo, useState } from "react";
import { ExpenseStatus } from "@prisma/client";
import { ExpenseRow } from "./ExpenseRow";

export interface ExpenseVM {
  id: string;
  date: string;
  createdAt: string;
  propertyId: string | null;
  propertyAddress: string | null;
  description: string;
  subcategory: string;
  status: ExpenseStatus;
  amount: string;
  receiptUrl: string | null;
}

type SortKey =
  | "date" | "createdAt" | "propertyAddress" | "description" | "subcategory" | "status" | "amount" | "receipt";

type DateField = "date" | "createdAt";

const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Column {
  key: SortKey;
  label: string;
  /** text sorts A→Z first; numbers, dates and receipt-present sort high→low first */
  numeric?: boolean;
  num?: boolean; // right-aligned cell
}

const COLUMNS: Column[] = [
  { key: "date", label: "Date of Transaction", numeric: true },
  { key: "createdAt", label: "Added", numeric: true },
  { key: "propertyAddress", label: "Property" },
  { key: "description", label: "Description" },
  { key: "subcategory", label: "Subcategory" },
  { key: "status", label: "Status" },
  { key: "amount", label: "Amount", numeric: true, num: true },
  { key: "receipt", label: "Receipt", numeric: true },
];

function compare(a: ExpenseVM, b: ExpenseVM, key: SortKey): number {
  switch (key) {
    case "amount":
      return Number(a.amount) - Number(b.amount);
    case "receipt":
      return (a.receiptUrl ? 1 : 0) - (b.receiptUrl ? 1 : 0);
    case "date":
    case "createdAt":
      return a[key].localeCompare(b[key]); // ISO YYYY-MM-DD sorts chronologically
    case "propertyAddress":
      // General (null) sorts to the end of A→Z.
      return (a.propertyAddress ?? "￿").localeCompare(b.propertyAddress ?? "￿");
    default:
      return a[key].localeCompare(b[key]);
  }
}

export function ExpensesTable({
  expenses,
  properties,
}: {
  expenses: ExpenseVM[];
  properties: { id: string; address: string }[];
}) {
  // Default: newest receipt first, matching the previous static order.
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [dir, setDir] = useState<"asc" | "desc">("desc");

  // Date-range filter.
  const [dateField, setDateField] = useState<DateField>("date");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const hasRange = Boolean(from || to);

  function clickHeader(col: Column) {
    if (col.key === sortKey) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      // Sensible first direction per type: dates/amounts high→low, text A→Z.
      setDir(col.numeric ? "desc" : "asc");
    }
  }

  const filtered = useMemo(() => {
    if (!hasRange) return expenses;
    return expenses.filter((e) => {
      const d = dateField === "date" ? e.date : e.createdAt;
      if (!d) return false; // an undated row can't fall inside a range
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
  }, [expenses, dateField, from, to, hasRange]);

  const sorted = useMemo(() => {
    const mult = dir === "asc" ? 1 : -1;
    // Stable: fall back to id so equal keys keep a consistent order.
    return [...filtered].sort((a, b) => compare(a, b, sortKey) * mult || a.id.localeCompare(b.id));
  }, [filtered, sortKey, dir]);

  const total = useMemo(() => filtered.reduce((s, e) => s + Number(e.amount), 0), [filtered]);

  return (
    <>
      <div className="fd-filter">
        <label className="fd-filter-field">
          <span>Filter by</span>
          <select value={dateField} onChange={(e) => setDateField(e.target.value as DateField)}>
            <option value="date">Date of transaction</option>
            <option value="createdAt">Date added</option>
          </select>
        </label>
        <label className="fd-filter-field">
          <span>From</span>
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="fd-filter-field">
          <span>To</span>
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        {hasRange && (
          <button type="button" className="fd-btn ghost sm" onClick={() => { setFrom(""); setTo(""); }}>
            Clear
          </button>
        )}
        <div className="fd-filter-summary">
          {hasRange ? `${filtered.length} of ${expenses.length}` : `${expenses.length} expense${expenses.length === 1 ? "" : "s"}`}
          {" · "}
          <strong>{money(total)}</strong>
        </div>
      </div>

    <div className="fd-tw">
      <table className="fd-t">
        <thead>
          <tr>
            {COLUMNS.map((col) => {
              const active = col.key === sortKey;
              return (
                <th key={col.key} className={col.num ? "num" : undefined}>
                  <button
                    type="button"
                    className={`sortbtn${active ? " active" : ""}`}
                    onClick={() => clickHeader(col)}
                    aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
                  >
                    {col.label}
                    <span className="car" aria-hidden="true">{active ? (dir === "asc" ? "▲" : "▼") : "↕"}</span>
                  </button>
                </th>
              );
            })}
            <th></th>
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && (
            <tr>
              <td colSpan={9} className="empty">
                {hasRange ? "No expenses in that date range." : "No expenses logged yet."}
              </td>
            </tr>
          )}
          {sorted.map((e) => (
            <ExpenseRow key={e.id} expense={e} properties={properties} />
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
