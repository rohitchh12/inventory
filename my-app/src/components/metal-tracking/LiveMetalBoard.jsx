import React, { useCallback, useEffect, useState } from "react";
import {
  formatDateTimeDisplay,
  formatMinutes,
  toLocalDateTimeInput,
} from "../../config/metalConfig.js";

const API_BASE = "/api/metal";

export default function LiveMetalBoard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Entry Gate Form State
  const [orderNumber, setOrderNumber] = useState("");
  const [itemNumber, setItemNumber] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemPart, setItemPart] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [entryAt, setEntryAt] = useState(toLocalDateTimeInput());
  const [submitting, setSubmitting] = useState(false);

  // Filter State
  const [searchOrder, setSearchOrder] = useState("");
  const [searchItemNo, setSearchItemNo] = useState("");
  const [searchItemName, setSearchItemName] = useState("");
  const [searchItemPart, setSearchItemPart] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL"); // 'ALL', 'Running', 'On Hold'

  // Finish In-Progress Process Modal State
  const [finishingLog, setFinishingLog] = useState(null);
  const [finishHours, setFinishHours] = useState("");
  const [finishRemarks, setFinishRemarks] = useState("");
  const [finishingLogSaving, setFinishingLogSaving] = useState(false);

  // Put on Hold Modal State
  const [holdingItem, setHoldingItem] = useState(null);
  const [holdRemarks, setHoldRemarks] = useState("");
  const [holdSaving, setHoldSaving] = useState(false);

  // Mark Item Complete Modal State
  const [completingItem, setCompletingItem] = useState(null);
  const [completedAt, setCompletedAt] = useState("");
  const [completingSaving, setCompletingSaving] = useState(false);

  // Edit Gate Item Modal State
  const [editingItem, setEditingItem] = useState(null);

  const loadActiveItems = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ status: "Active" });

      const res = await fetch(`${API_BASE}/items?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load active metal items.");
      }
      setItems(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActiveItems();
  }, [loadActiveItems]);

  const filteredItems = items.filter((item) => {
    if (statusFilter !== "ALL" && item.status !== statusFilter) return false;

    const qOrder = searchOrder.trim().toLowerCase();
    const qItemNo = searchItemNo.trim().toLowerCase();
    const qItemName = searchItemName.trim().toLowerCase();
    const qPart = searchItemPart.trim().toLowerCase();

    if (qOrder && !String(item.order_number || "").toLowerCase().includes(qOrder)) {
      return false;
    }
    if (qItemNo && !String(item.item_number || "").toLowerCase().includes(qItemNo)) {
      return false;
    }
    if (qItemName && !String(item.item_name || "").toLowerCase().includes(qItemName)) {
      return false;
    }
    if (qPart && !String(item.item_part || "").toLowerCase().includes(qPart)) {
      return false;
    }
    return true;
  });

  const runningCount = items.filter((i) => i.status === "Running").length;
  const holdCount = items.filter((i) => i.status === "On Hold").length;

  const hasActiveFilters = Boolean(
    searchOrder.trim() ||
      searchItemNo.trim() ||
      searchItemName.trim() ||
      searchItemPart.trim() ||
      statusFilter !== "ALL"
  );

  function handleResetFilters() {
    setSearchOrder("");
    setSearchItemNo("");
    setSearchItemName("");
    setSearchItemPart("");
    setStatusFilter("ALL");
  }

  async function handleLogEntryGate(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (
      !orderNumber.trim() ||
      !itemNumber.trim() ||
      !itemName.trim() ||
      !itemPart.trim() ||
      !entryAt
    ) {
      setError(
        "Please fill Order No., Item No., Item Name, Item Part, and Login Date & Time."
      );
      return;
    }

    const qtyNum = Number(quantity);
    if (isNaN(qtyNum) || qtyNum <= 0) {
      setError("Quantity must be greater than 0.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`${API_BASE}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: orderNumber.trim(),
          itemNumber: itemNumber.trim(),
          itemName: itemName.trim(),
          itemPart: itemPart.trim(),
          quantity: qtyNum,
          entryAt,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to log item.");
      }

      setMessage(
        `Order #${orderNumber.trim()} / Item ${itemNumber.trim()} (${itemPart.trim()}) logged into Metal Department.`
      );
      setOrderNumber("");
      setItemNumber("");
      setItemName("");
      setItemPart("");
      setQuantity("1");
      setEntryAt(toLocalDateTimeInput());
      loadActiveItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  // Open Finish Process Modal
  function openFinishProcessModal(log, item) {
    setFinishingLog({
      ...log,
      order_number: item.order_number,
      item_number: item.item_number,
      item_part: item.item_part,
    });
    setFinishHours("");
    setFinishRemarks(log.remarks || "");
  }

  async function handleConfirmFinishProcess(e) {
    e.preventDefault();
    if (!finishingLog) return;

    const hrsNum = Number(finishHours);
    if (!finishHours || isNaN(hrsNum) || hrsNum <= 0) {
      setError("Please enter the number of hours this process took.");
      return;
    }

    try {
      setFinishingLogSaving(true);
      setError("");
      const res = await fetch(`${API_BASE}/logs/${finishingLog.id}/complete`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durationMinutes: Math.round(hrsNum * 60),
          remarks: finishRemarks.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to finish process.");
      }

      setMessage(
        `Process finished for Order #${finishingLog.order_number} / Item ${finishingLog.item_number} (${finishingLog.item_part}) — ${hrsNum} hrs logged.`
      );
      setFinishingLog(null);
      setFinishHours("");
      setFinishRemarks("");
      loadActiveItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setFinishingLogSaving(false);
    }
  }

  function openHoldModal(item) {
    setHoldingItem(item);
    setHoldRemarks(item.hold_remarks || "");
  }

  async function handleConfirmHold(e) {
    e.preventDefault();
    if (!holdingItem) return;

    if (!holdRemarks.trim()) {
      setError("Please enter remarks for putting this item on hold.");
      return;
    }

    try {
      setHoldSaving(true);
      setError("");
      const res = await fetch(`${API_BASE}/items/${holdingItem.id}/hold`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holdRemarks: holdRemarks.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to put item on hold.");
      }

      setMessage(
        `Order #${holdingItem.order_number} / Item ${holdingItem.item_number} (${holdingItem.item_part}) placed On Hold.`
      );
      setHoldingItem(null);
      setHoldRemarks("");
      loadActiveItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setHoldSaving(false);
    }
  }

  async function handleResumeItem(item) {
    try {
      setError("");
      setMessage("");
      const res = await fetch(`${API_BASE}/items/${item.id}/resume`, {
        method: "PUT",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to resume item.");
      }

      setMessage(
        `Order #${item.order_number} / Item ${item.item_number} (${item.item_part}) resumed.`
      );
      loadActiveItems();
    } catch (err) {
      setError(err.message);
    }
  }

  function openCompleteModal(item) {
    const hasOpenProcess = (item.logs || []).some((l) => !l.time_out);
    if (hasOpenProcess) {
      setError(
        `Order #${item.order_number} / Item ${item.item_number} (${item.item_part}) still has an In-Progress process. Click "✓ Finish" on that process first and enter the hours it took.`
      );
      return;
    }

    setError("");
    setCompletingItem(item);

    if (item.logs && item.logs.length > 0) {
      const latestLog = item.logs.reduce((latest, current) =>
        new Date(current.time_out) > new Date(latest.time_out) ? current : latest
      );
      setCompletedAt(toLocalDateTimeInput(latestLog.time_out));
    } else {
      setCompletedAt(toLocalDateTimeInput());
    }
  }

  async function handleConfirmComplete(e) {
    e.preventDefault();
    if (!completingItem || !completedAt) return;

    try {
      setCompletingSaving(true);
      const res = await fetch(`${API_BASE}/items/${completingItem.id}/complete`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completedAt }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to mark item completed.");
      }

      setMessage(
        `Order #${completingItem.order_number} / Item ${completingItem.item_number} (${completingItem.item_part}) moved to Metal Item History.`
      );
      setCompletingItem(null);
      loadActiveItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setCompletingSaving(false);
    }
  }

  async function handleDeleteItem(item) {
    const ok = window.confirm(
      `Delete Order #${item.order_number} / Item ${item.item_number} (${item.item_part}) and ALL its process logs? This cannot be undone.`
    );
    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/items/${item.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to delete item.");
      }
      setMessage("Metal item deleted.");
      loadActiveItems();
    } catch (err) {
      setError(err.message);
    }
  }

  const finishPreviewEnd =
    finishingLog && finishHours !== "" && Number(finishHours) > 0
      ? formatDateTimeDisplay(
          new Date(
            new Date(finishingLog.time_in).getTime() + Math.round(Number(finishHours) * 60) * 60000
          )
        )
      : null;

  const inputClass =
    "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200";
  const labelClass = "text-xs font-semibold uppercase tracking-wide text-slate-600";

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Metal Department Gate & Floor</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Live Metal Department Board
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Log incoming metal parts, finish in-progress processes once hours are known, or put
            items on hold with remarks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 shadow-sm">
            <p className="text-xs text-slate-500">Running</p>
            <p className="text-lg font-bold text-amber-600">{runningCount}</p>
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-4 py-2 shadow-sm">
            <p className="text-xs text-rose-700">On Hold</p>
            <p className="text-lg font-bold text-rose-700">{holdCount}</p>
          </div>
        </div>
      </div>

      {/* ENTRY GATE CARD */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Item Login — Metal Department Entry Gate
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Log each item part requiring metal work (e.g. Center Table → Brass Base Frame).
          </p>
        </div>

        <form
          onSubmit={handleLogEntryGate}
          className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[0.75fr_0.75fr_1.2fr_1.2fr_0.65fr_1.25fr_auto] lg:items-end"
        >
          <div>
            <label className={labelClass}>Order No.</label>
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. 5509"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Item No.</label>
            <input
              type="text"
              value={itemNumber}
              onChange={(e) => setItemNumber(e.target.value)}
              placeholder="e.g. 10"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Item Name</label>
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Center Table"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Item Part</label>
            <input
              type="text"
              value={itemPart}
              onChange={(e) => setItemPart(e.target.value)}
              placeholder="e.g. Brass Base Frame"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Qty</label>
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="1"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Login Date & Time</label>
            <input
              type="datetime-local"
              value={entryAt}
              onChange={(e) => setEntryAt(e.target.value)}
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {submitting ? "Logging..." : "+ Log Item In"}
          </button>
        </form>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {/* ACTIVE ITEMS LIST */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Active Metal Department Items
              </h3>
              <p className="text-xs text-slate-500">
                Click <strong>✓ Finish</strong> on any In-Progress process to log hours taken, or{" "}
                <strong>✓ Complete</strong> once the entire part is done.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {["ALL", "Running", "On Hold"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === st
                      ? "bg-slate-900 text-white"
                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {st === "ALL" ? `All (${items.length})` : st}
                </button>
              ))}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {/* 4-FIELD FILTER BAR */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={labelClass}>Order No.</label>
              <input
                type="text"
                value={searchOrder}
                onChange={(e) => setSearchOrder(e.target.value)}
                placeholder="Filter by Order No..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            <div>
              <label className={labelClass}>Item No.</label>
              <input
                type="text"
                value={searchItemNo}
                onChange={(e) => setSearchItemNo(e.target.value)}
                placeholder="Filter by Item No..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            <div>
              <label className={labelClass}>Item Name</label>
              <input
                type="text"
                value={searchItemName}
                onChange={(e) => setSearchItemName(e.target.value)}
                placeholder="Filter by Item Name..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            <div>
              <label className={labelClass}>Item Part</label>
              <input
                type="text"
                value={searchItemPart}
                onChange={(e) => setSearchItemPart(e.target.value)}
                placeholder="Filter by Item Part..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-48 items-center justify-center p-6 text-sm text-slate-500">
            Loading metal department items...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {hasActiveFilters ? "No matching active items" : "No items currently in Metal Dept"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {hasActiveFilters
                ? "Try adjusting or clearing your filter fields."
                : "Use the Item Login form above when a job card enters the Metal Department."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[1280px] w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Order / Item / Part</th>
                  <th className="px-5 py-3 font-semibold">Qty</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Logged In</th>
                  <th className="px-5 py-3 font-semibold">Processes</th>
                  <th className="px-5 py-3 font-semibold">Work / Dept Time</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const isOnHold = item.status === "On Hold";
                  const hasOpenProcess = item.logs.some((l) => !l.time_out);

                  return (
                    <tr
                      key={item.id}
                      className={`align-top ${
                        isOnHold ? "bg-rose-50/40 hover:bg-rose-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                            #{item.order_number}
                          </span>
                          <span className="font-bold text-slate-900">Item {item.item_number}</span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-slate-800">
                          {item.item_name}
                        </p>
                        <p className="mt-0.5 inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          Part: {item.item_part}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-bold text-slate-800">
                        {item.quantity}
                      </td>

                      <td className="px-5 py-4">
                        {isOnHold ? (
                          <div className="space-y-1 max-w-52">
                            <span className="inline-block rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                              ⏸ On Hold
                            </span>
                            {item.hold_remarks && (
                              <p className="rounded border border-rose-200 bg-white px-2 py-1 text-xs text-rose-900">
                                {item.hold_remarks}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-block rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            Running
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                        {formatDateTimeDisplay(item.entry_at)}
                      </td>

                      <td className="min-w-96 px-5 py-4">
                        {item.logs.length === 0 ? (
                          <span className="text-xs italic text-slate-400">
                            Waiting for first process...
                          </span>
                        ) : (
                          <div className="space-y-1.5">
                            {item.logs.map((log) => {
                              const isInProgress = !log.time_out;
                              return (
                                <div
                                  key={log.id}
                                  className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                                    isInProgress
                                      ? "border-amber-300 bg-amber-50"
                                      : "border-slate-200 bg-slate-50"
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                        log.work_mode === "Manual"
                                          ? "bg-purple-100 text-purple-800"
                                          : "bg-slate-200 text-slate-800"
                                      }`}
                                    >
                                      {log.machine_name}
                                    </span>

                                    {log.process_name && (
                                      <span className="font-bold text-slate-900">
                                        • {log.process_name}
                                      </span>
                                    )}

                                    {isInProgress ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-700" />
                                        In Progress (Started {formatDateTimeDisplay(log.time_in)})
                                      </span>
                                    ) : (
                                      <>
                                        <span className="font-semibold text-indigo-700">
                                          ({formatMinutes(log.duration_minutes)})
                                        </span>
                                        <span className="text-slate-500">
                                          • {formatDateTimeDisplay(log.time_in)}
                                        </span>
                                      </>
                                    )}

                                    {log.remarks && (
                                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                                        {log.remarks}
                                      </span>
                                    )}
                                  </div>

                                  {isInProgress && (
                                    <button
                                      type="button"
                                      onClick={() => openFinishProcessModal(log, item)}
                                      className="shrink-0 rounded bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm hover:bg-amber-700 transition"
                                    >
                                      ✓ Finish Process
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs">
                        <p className="font-bold text-indigo-700">
                          Work: {formatMinutes(item.total_work_minutes)}
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          In Dept: {formatMinutes(item.dept_stay_minutes)}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openCompleteModal(item)}
                            title={
                              hasOpenProcess
                                ? "Finish the in-progress process first"
                                : "Mark entire part complete"
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition ${
                              hasOpenProcess
                                ? "bg-emerald-600/60 hover:bg-emerald-600"
                                : "bg-emerald-600 hover:bg-emerald-700"
                            }`}
                          >
                            ✓ Complete
                          </button>

                          {isOnHold ? (
                            <button
                              type="button"
                              onClick={() => handleResumeItem(item)}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              ▶ Resume
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openHoldModal(item)}
                              className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              ⏸ Hold
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setEditingItem(item)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item)}
                            className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* FINISH IN-PROGRESS PROCESS MODAL */}
      {finishingLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmFinishProcess}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Finish In-Progress Process</h3>
              <button
                type="button"
                onClick={() => setFinishingLog(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
              <p className="font-bold text-slate-900">
                Order #{finishingLog.order_number} — Item {finishingLog.item_number} (
                {finishingLog.item_part})
              </p>
              <p className="text-slate-600">
                Work: <strong>{finishingLog.machine_name}</strong>
                {finishingLog.process_name ? ` • ${finishingLog.process_name}` : ""}
              </p>
              <p className="text-slate-600">
                Started: <strong>{formatDateTimeDisplay(finishingLog.time_in)}</strong>
              </p>
            </div>

            <div>
              <label className={labelClass}>Hours Process Took *</label>
              <input
                type="number"
                step="0.25"
                min="0.05"
                value={finishHours}
                onChange={(e) => setFinishHours(e.target.value)}
                placeholder="e.g. 2 or 1.5"
                required
                autoFocus
                className={inputClass}
              />
              {finishPreviewEnd && (
                <p className="mt-1.5 text-xs font-medium text-indigo-700">
                  Calculated Process End Time: <strong>{finishPreviewEnd}</strong>
                </p>
              )}
            </div>

            <div>
              <label className={labelClass}>Remarks (Optional)</label>
              <input
                type="text"
                value={finishRemarks}
                onChange={(e) => setFinishRemarks(e.target.value)}
                placeholder="Update or add remarks..."
                className={inputClass}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFinishingLog(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={finishingLogSaving}
                className="rounded-lg bg-amber-600 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {finishingLogSaving ? "Saving..." : "Mark Process Finished"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PUT ON HOLD MODAL */}
      {holdingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmHold}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Put Item On Hold</h3>
              <button
                type="button"
                onClick={() => setHoldingItem(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-sm text-slate-600">
              Putting{" "}
              <strong>
                Order #{holdingItem.order_number} — Item {holdingItem.item_number} (
                {holdingItem.item_part})
              </strong>{" "}
              on hold. Add remarks below so the team knows what is pending.
            </p>

            <div>
              <label className={labelClass}>Hold Reason / Remarks *</label>
              <textarea
                rows={3}
                value={holdRemarks}
                onChange={(e) => setHoldRemarks(e.target.value)}
                placeholder="e.g. Waiting for brass sheet delivery / Drawing confirmation from design..."
                required
                className={inputClass}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setHoldingItem(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={holdSaving}
                className="rounded-lg bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {holdSaving ? "Saving..." : "Confirm Hold"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MARK ITEM COMPLETE MODAL */}
      {completingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmComplete}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Complete Metal Department Work</h3>
              <button
                type="button"
                onClick={() => setCompletingItem(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-sm text-slate-600">
              Confirm completion for{" "}
              <strong>
                Order #{completingItem.order_number} — Item {completingItem.item_number} (
                {completingItem.item_part})
              </strong>
              .{" "}
              {completingItem.logs && completingItem.logs.length > 0
                ? "Pre-filled with the end time of the last logged process."
                : "No processes logged yet — set the completion date & time below."}
            </p>

            <div>
              <label className={labelClass}>Completion Date & Time</label>
              <input
                type="datetime-local"
                value={completedAt}
                onChange={(e) => setCompletedAt(e.target.value)}
                required
                className={inputClass}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCompletingItem(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={completingSaving}
                className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {completingSaving ? "Saving..." : "Confirm Complete"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT ENTRY GATE ITEM MODAL */}
      {editingItem && (
        <EditMetalGateModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onSuccess={() => {
            setEditingItem(null);
            loadActiveItems();
          }}
        />
      )}
    </div>
  );
}

function EditMetalGateModal({ item, onClose, onSuccess }) {
  const [orderNumber, setOrderNumber] = useState(item.order_number || "");
  const [itemNumber, setItemNumber] = useState(item.item_number || "");
  const [itemName, setItemName] = useState(item.item_name || "");
  const [itemPart, setItemPart] = useState(item.item_part || "");
  const [quantity, setQuantity] = useState(String(item.quantity || 1));
  const [entryAt, setEntryAt] = useState(toLocalDateTimeInput(item.entry_at));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSave(e) {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await fetch(`${API_BASE}/items/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber,
          itemNumber,
          itemName,
          itemPart,
          quantity: Number(quantity),
          entryAt,
          status: item.status,
          completedAt: item.completed_at,
          holdRemarks: item.hold_remarks,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Update failed.");
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSave}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="text-base font-bold text-slate-900">Edit Metal Gate Details</h3>
          <button type="button" onClick={onClose} className="text-slate-400 font-bold">
            ✕
          </button>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 p-2 text-xs text-red-700 border border-red-200">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold uppercase text-slate-600">Order No.</label>
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-slate-600">Item No.</label>
              <input
                type="text"
                value={itemNumber}
                onChange={(e) => setItemNumber(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">Item Name</label>
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="text-xs font-semibold uppercase text-slate-600">Item Part</label>
              <input
                type="text"
                value={itemPart}
                onChange={(e) => setItemPart(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-slate-600">Qty</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">
              Login Date & Time
            </label>
            <input
              type="datetime-local"
              value={entryAt}
              onChange={(e) => setEntryAt(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}