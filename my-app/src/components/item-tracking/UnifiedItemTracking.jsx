import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { formatDateTimeDisplay, formatMinutes } from "../../config/operators.js";

const API_URL = "/api/tracking/overview";

function DeptStatusBadge({ status }) {
  if (status === "Running") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
        Running
      </span>
    );
  }
  if (status === "On Hold") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
        ⏸ On Hold
      </span>
    );
  }
  if (status === "Completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
        ✓ Completed
      </span>
    );
  }
  return (
    <span className="inline-block rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
      Not Logged
    </span>
  );
}

export default function UnifiedItemTracking() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [statusView, setStatusView] = useState("ACTIVE"); // 'ACTIVE' (Running + On Hold) | 'COMPLETED' | 'ALL'
  const [deptFilter, setDeptFilter] = useState("ALL"); // 'ALL' | 'BOTH' | 'MACHINE' | 'METAL'
  const [searchOrder, setSearchOrder] = useState("");
  const [searchItemNo, setSearchItemNo] = useState("");
  const [searchItemName, setSearchItemName] = useState("");
  const [searchCarpenter, setSearchCarpenter] = useState("");

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch(API_URL);
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load unified item tracking.");
      }
      setItems(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const counts = useMemo(() => {
    const active = items.filter((i) => i.overall_status !== "Completed").length;
    const completed = items.filter((i) => i.overall_status === "Completed").length;
    return { active, completed, all: items.length };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Status view filter
      if (statusView === "ACTIVE" && item.overall_status === "Completed") return false;
      if (statusView === "COMPLETED" && item.overall_status !== "Completed") return false;

      // Department filter
      const inMachine = item.machine_status !== "Not Logged";
      const inMetal = item.metal_status !== "Not Logged";
      if (deptFilter === "BOTH" && !(inMachine && inMetal)) return false;
      if (deptFilter === "MACHINE" && !inMachine) return false;
      if (deptFilter === "METAL" && !inMetal) return false;

      // Text search filters
      const qOrder = searchOrder.trim().toLowerCase();
      const qItemNo = searchItemNo.trim().toLowerCase();
      const qItemName = searchItemName.trim().toLowerCase();
      const qCarpenter = searchCarpenter.trim().toLowerCase();

      if (qOrder && !item.order_number.toLowerCase().includes(qOrder)) return false;
      if (qItemNo && !item.item_number.toLowerCase().includes(qItemNo)) return false;
      if (qItemName && !item.item_name.toLowerCase().includes(qItemName)) return false;
      if (qCarpenter && !item.carpenter_name.toLowerCase().includes(qCarpenter)) return false;

      return true;
    });
  }, [items, statusView, deptFilter, searchOrder, searchItemNo, searchItemName, searchCarpenter]);

  const hasActiveFilters = Boolean(
    deptFilter !== "ALL" ||
      searchOrder.trim() ||
      searchItemNo.trim() ||
      searchItemName.trim() ||
      searchCarpenter.trim()
  );

  function handleResetFilters() {
    setDeptFilter("ALL");
    setSearchOrder("");
    setSearchItemNo("");
    setSearchItemName("");
    setSearchCarpenter("");
  }

  const labelClass = "text-xs font-semibold uppercase tracking-wide text-slate-600";
  const filterInputClass =
    "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200";

  return (
    <div className="space-y-6">
      {/* HEADER + QUICK DEPARTMENT DRILL-DOWN CARDS */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Unified Shop Floor View</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Live Item Tracking (Machine + Metal)
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Complete chronological timeline of every item across Machine Shop and Metal Department.
          </p>
        </div>

        {/* DIRECT DEPARTMENT ENTRY CARDS */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            to="/tracking/machines/live"
            className="group flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:border-slate-900 transition"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                Department 1
              </p>
              <p className="text-sm font-bold text-slate-900">Machine Shop →</p>
              <p className="text-[11px] text-slate-500">Gate entry, operator diary & machines</p>
            </div>
          </Link>

          <Link
            to="/tracking/metal/live"
            className="group flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:border-purple-700 transition"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-purple-700">
                Department 2
              </p>
              <p className="text-sm font-bold text-slate-900">Metal Department →</p>
              <p className="text-[11px] text-slate-500">Parts, hold status & manual/machine work</p>
            </div>
          </Link>
        </div>
      </div>

      {/* FILTER PANEL */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Status Tabs */}
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setStatusView("ACTIVE")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition ${
                statusView === "ACTIVE"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Running / Active ({counts.active})
            </button>
            <button
              type="button"
              onClick={() => setStatusView("COMPLETED")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition ${
                statusView === "COMPLETED"
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Completed ({counts.completed})
            </button>
            <button
              type="button"
              onClick={() => setStatusView("ALL")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition ${
                statusView === "ALL"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All Items ({counts.all})
            </button>
          </div>

          {/* Department Presence Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "ALL", label: "All Depts" },
              { id: "BOTH", label: "In Both Depts" },
              { id: "MACHINE", label: "Machine Shop" },
              { id: "METAL", label: "Metal Dept" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDeptFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  deptFilter === tab.id
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            ))}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* 4 Search Inputs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={labelClass}>Order No.</label>
            <input
              type="text"
              value={searchOrder}
              onChange={(e) => setSearchOrder(e.target.value)}
              placeholder="Search Order No..."
              className={filterInputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Item No.</label>
            <input
              type="text"
              value={searchItemNo}
              onChange={(e) => setSearchItemNo(e.target.value)}
              placeholder="Search Item No..."
              className={filterInputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Item Name</label>
            <input
              type="text"
              value={searchItemName}
              onChange={(e) => setSearchItemName(e.target.value)}
              placeholder="Search Item Name..."
              className={filterInputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Carpenter Name</label>
            <input
              type="text"
              value={searchCarpenter}
              onChange={(e) => setSearchCarpenter(e.target.value)}
              placeholder="Search Carpenter..."
              className={filterInputClass}
            />
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* UNIFIED ITEMS TABLE */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Showing {filteredItems.length} Item(s)
          </h3>
          <span className="text-xs text-slate-500">
            Processes sorted chronologically from earliest to latest
          </span>
        </div>

        {loading ? (
          <div className="flex min-h-48 items-center justify-center p-8 text-sm text-slate-500">
            Loading unified item tracking...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-semibold text-slate-900">No items match your filters</p>
            <p className="mt-1 text-xs text-slate-500">
              Try switching status tabs or clearing search filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[1250px] w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Order / Item</th>
                  <th className="px-5 py-3 font-semibold">Carpenter</th>
                  <th className="px-5 py-3 font-semibold">Dept Status</th>
                  <th className="px-5 py-3 font-semibold">Work Time Summary</th>
                  <th className="px-5 py-3 font-semibold">
                    Chronological Processes (Machine + Metal)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => (
                  <tr key={item.key} className="align-top hover:bg-slate-50/80">
                    {/* ORDER / ITEM / NAME */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                          #{item.order_number}
                        </span>
                        <span className="font-bold text-slate-900">Item {item.item_number}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          Qty: {item.quantity}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-slate-800">
                        {item.item_name || "—"}
                      </p>

                      {/* Metal Parts Breakdown if present */}
                      {item.metal_parts.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {item.metal_parts.map((part) => (
                            <span
                              key={part.id}
                              title={part.hold_remarks ? `Hold: ${part.hold_remarks}` : part.status}
                              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                                part.status === "Completed"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                  : part.status === "On Hold"
                                  ? "border-rose-200 bg-rose-50 text-rose-800"
                                  : "border-purple-200 bg-purple-50 text-purple-800"
                              }`}
                            >
                              Metal Part: {part.item_part} ({part.status})
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* CARPENTER */}
                    <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-700">
                      {item.carpenter_name || "—"}
                    </td>

                    {/* DEPARTMENT STATUSES */}
                    <td className="whitespace-nowrap px-5 py-4 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-600">Machine:</span>
                        <DeptStatusBadge status={item.machine_status} />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-600">Metal:</span>
                        <DeptStatusBadge status={item.metal_status} />
                      </div>
                    </td>

                    {/* WORK TIME SUMMARY */}
                    <td className="whitespace-nowrap px-5 py-4 text-xs space-y-1">
                      <p className="text-slate-700">
                        Machine:{" "}
                        <strong className="text-indigo-700">
                          {formatMinutes(item.machine_minutes)}
                        </strong>
                      </p>
                      <p className="text-slate-700">
                        Metal:{" "}
                        <strong className="text-purple-700">
                          {formatMinutes(item.metal_minutes)}
                        </strong>
                      </p>
                      <p className="border-t border-slate-200 pt-1 font-bold text-slate-900">
                        Total: {formatMinutes(item.total_minutes)}
                      </p>
                    </td>

                    {/* SORTED CHRONOLOGICAL PROCESS LIST */}
                    <td className="min-w-[440px] px-5 py-4">
                      {item.processes.length === 0 ? (
                        <span className="text-xs italic text-slate-400">
                          Logged in gate — waiting for first process...
                        </span>
                      ) : (
                        <ol className="space-y-1.5">
                          {item.processes.map((proc, idx) => {
                            const isMetal = proc.department === "Metal Dept";
                            return (
                              <li
                                key={proc.uid}
                                className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border px-2.5 py-1.5 text-xs ${
                                  proc.is_in_progress
                                    ? "border-amber-300 bg-amber-50"
                                    : isMetal
                                    ? "border-purple-200 bg-purple-50/50"
                                    : "border-slate-200 bg-slate-50"
                                }`}
                              >
                                <span className="font-mono text-[11px] font-bold text-slate-400">
                                  {idx + 1}.
                                </span>

                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    isMetal
                                      ? "bg-purple-700 text-white"
                                      : "bg-slate-800 text-white"
                                  }`}
                                >
                                  {isMetal ? "Metal" : "Machine"}
                                </span>

                                <span className="font-bold text-slate-900">{proc.title}</span>

                                {proc.subtitle && (
                                  <span className="text-slate-700">({proc.subtitle})</span>
                                )}

                                {proc.item_part && (
                                  <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-purple-800 border border-purple-200">
                                    Part: {proc.item_part}
                                  </span>
                                )}

                                {proc.is_in_progress ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-700" />
                                    In Progress • {formatDateTimeDisplay(proc.time_in)}
                                  </span>
                                ) : (
                                  <>
                                    <span className="font-semibold text-indigo-700">
                                      [{formatMinutes(proc.duration_minutes)}]
                                    </span>
                                    <span className="text-slate-500">
                                      • {formatDateTimeDisplay(proc.time_in)}
                                    </span>
                                  </>
                                )}

                                {proc.remarks && (
                                  <span className="rounded bg-white px-1.5 py-0.5 text-[11px] text-slate-600 border border-slate-200">
                                    {proc.remarks}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}