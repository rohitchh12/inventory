import React, { useCallback, useEffect, useState } from "react";
import {
  formatDateTimeDisplay,
  formatMinutes,
  toLocalDateTimeInput,
} from "../../config/operators.js";

const API_BASE = "/api/machines";

export default function LiveShopBoard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Entry Gate Form State
  const [orderNumber, setOrderNumber] = useState("");
  const [itemNumber, setItemNumber] = useState("");
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [carpenterName, setCarpenterName] = useState("");
  const [entryAt, setEntryAt] = useState(toLocalDateTimeInput());
  const [submitting, setSubmitting] = useState(false);

  // Search filters on Running Board
  const [searchOrder, setSearchOrder] = useState("");
  const [searchItemNo, setSearchItemNo] = useState("");
  const [searchItemName, setSearchItemName] = useState("");
  const [searchCarpenter, setSearchCarpenter] = useState("");

  // Mark Complete Modal State
  const [completingItem, setCompletingItem] = useState(null);
  const [completedAt, setCompletedAt] = useState("");
  const [completingSaving, setCompletingSaving] = useState(false);

  // Edit Gate Item Modal State
  const [editingItem, setEditingItem] = useState(null);

  const loadRunningItems = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ status: "Running" });

      const res = await fetch(`${API_BASE}/items?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load running items.");
      }
      setItems(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRunningItems();
  }, [loadRunningItems]);

  // Client-side filtering across Order No., Item No., Item Name, and Carpenter Name
  const filteredItems = items.filter((item) => {
    const qOrder = searchOrder.trim().toLowerCase();
    const qItemNo = searchItemNo.trim().toLowerCase();
    const qItemName = searchItemName.trim().toLowerCase();
    const qCarpenter = searchCarpenter.trim().toLowerCase();

    if (qOrder && !String(item.order_number || "").toLowerCase().includes(qOrder)) {
      return false;
    }
    if (qItemNo && !String(item.item_number || "").toLowerCase().includes(qItemNo)) {
      return false;
    }
    if (qItemName && !String(item.item_name || "").toLowerCase().includes(qItemName)) {
      return false;
    }
    if (qCarpenter && !String(item.carpenter_name || "").toLowerCase().includes(qCarpenter)) {
      return false;
    }
    return true;
  });

  const hasActiveFilters = Boolean(
    searchOrder.trim() || searchItemNo.trim() || searchItemName.trim() || searchCarpenter.trim()
  );

  function handleResetFilters() {
    setSearchOrder("");
    setSearchItemNo("");
    setSearchItemName("");
    setSearchCarpenter("");
  }

  async function handleLogEntryGate(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (
      !orderNumber.trim() ||
      !itemNumber.trim() ||
      !itemName.trim() ||
      !carpenterName.trim() ||
      !entryAt
    ) {
      setError(
        "Please fill Order No., Item No., Item Name, Carpenter Name, and Entry Date & Time."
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
          quantity: qtyNum,
          carpenterName: carpenterName.trim(),
          entryAt,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to log item.");
      }

      setMessage(
        `Order ${orderNumber.trim()} / Item ${itemNumber.trim()} (${itemName.trim()}, Qty: ${qtyNum}) logged into shop.`
      );
      setOrderNumber("");
      setItemNumber("");
      setItemName("");
      setQuantity("1");
      setCarpenterName("");
      setEntryAt(toLocalDateTimeInput());
      loadRunningItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function openCompleteModal(item) {
    setCompletingItem(item);

    const completedLogs = (item.logs || []).filter((l) => Boolean(l.time_out));
    if (completedLogs.length > 0) {
      const latestLog = completedLogs.reduce((latest, current) =>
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
        `Order ${completingItem.order_number} / Item ${completingItem.item_number} moved to Item History.`
      );
      setCompletingItem(null);
      loadRunningItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setCompletingSaving(false);
    }
  }

  async function handleDeleteItem(item) {
    const ok = window.confirm(
      `Delete Order ${item.order_number} / Item ${item.item_number} and ALL its machine runs? This cannot be undone.`
    );
    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/items/${item.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to delete item.");
      }
      setMessage("Item deleted.");
      loadRunningItems();
    } catch (err) {
      setError(err.message);
    }
  }

  const inputClass =
    "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200";
  const labelClass = "text-xs font-semibold uppercase tracking-wide text-slate-600";

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Machine Shop Gate & Floor</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Live Machine Shop Board
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Log incoming job cards and track items currently running in the machine shop.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 shadow-sm">
          <p className="text-xs text-slate-500">
            {hasActiveFilters ? "Matching / Active Items" : "Active Items in Shop"}
          </p>
          <p className="text-lg font-bold text-amber-600">
            {hasActiveFilters ? `${filteredItems.length} / ${items.length}` : items.length}
          </p>
        </div>
      </div>

      {/* ENTRY GATE CARD */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Entry Gate — Log Item Into Machine Shop
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Enter the job card details when a carpenter brings a new item (you can backdate Date &
            Time if logging later).
          </p>
        </div>

        <form
          onSubmit={handleLogEntryGate}
          className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[0.7fr_0.7fr_1.35fr_0.6fr_1.05fr_1.25fr_auto] lg:items-end"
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
              placeholder="e.g. Wardrobe Shutter"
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
            <label className={labelClass}>Carpenter Name</label>
            <input
              type="text"
              value={carpenterName}
              onChange={(e) => setCarpenterName(e.target.value)}
              placeholder="e.g. Tehseen"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Shop Entry Date & Time</label>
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

      {/* RUNNING ITEMS LIST */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Currently Running Items</h3>
              <p className="text-xs text-slate-500">
                Live processes recorded so far with date, time, and duration. Mark complete once
                carpenter confirms all parts are done.
              </p>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="self-start sm:self-auto rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                Clear Filters
              </button>
            )}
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
              <label className={labelClass}>Carpenter Name</label>
              <input
                type="text"
                value={searchCarpenter}
                onChange={(e) => setSearchCarpenter(e.target.value)}
                placeholder="Filter by Carpenter..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-48 items-center justify-center p-6 text-sm text-slate-500">
            Loading running items...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {hasActiveFilters ? "No matching running items" : "No items currently running"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {hasActiveFilters
                ? "Try adjusting or clearing your filter fields."
                : "Use the Entry Gate form above whenever a carpenter brings a job card."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[1250px] w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Order / Item</th>
                  <th className="px-5 py-3 font-semibold">Qty</th>
                  <th className="px-5 py-3 font-semibold">Carpenter</th>
                  <th className="px-5 py-3 font-semibold">Logged In Shop</th>
                  <th className="px-5 py-3 font-semibold">Processes Done So Far</th>
                  <th className="px-5 py-3 font-semibold">Machine Time</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="align-top hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                          #{item.order_number}
                        </span>
                        <span className="font-bold text-slate-900">Item {item.item_number}</span>
                      </div>
                      {item.item_name && (
                        <p className="mt-1 text-xs font-medium text-slate-600">{item.item_name}</p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-bold text-slate-800">
                      {item.quantity}
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-700">{item.carpenter_name}</td>

                    <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                      {formatDateTimeDisplay(item.entry_at)}
                    </td>

                    <td className="min-w-80 px-5 py-4">
                      {item.logs.length === 0 ? (
                        <span className="text-xs italic text-slate-400">
                          Waiting for first machine run...
                        </span>
                      ) : (
                        <div className="space-y-1.5">
                          {item.logs.map((log) => {
                            const isInProgress = !log.time_out;
                            return (
                              <div
                                key={log.id}
                                className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border px-2.5 py-1 text-xs ${
                                  isInProgress
                                    ? "border-amber-300 bg-amber-50"
                                    : "border-slate-200 bg-slate-50"
                                }`}
                              >
                                <span className="font-bold text-slate-900">{log.machine_name}</span>
                                {isInProgress ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                                    Running
                                  </span>
                                ) : (
                                  <span className="font-semibold text-indigo-700">
                                    ({formatMinutes(log.duration_minutes)})
                                  </span>
                                )}
                                <span className="text-slate-500">
                                  • {formatDateTimeDisplay(log.time_in)}
                                </span>
                                {log.remarks && (
                                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                                    {log.remarks}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-900">
                      {formatMinutes(item.total_machining_minutes)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openCompleteModal(item)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition"
                        >
                          ✓ Mark Complete
                        </button>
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MARK COMPLETE MODAL */}
      {completingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmComplete}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Complete Machine Shop Work</h3>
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
                Order #{completingItem.order_number} — Item {completingItem.item_number}
                {completingItem.item_name ? ` (${completingItem.item_name})` : ""}
              </strong>
              .{" "}
              {(completingItem.logs || []).some((l) => Boolean(l.time_out))
                ? "Pre-filled with the end time of the last finished machine process."
                : "No finished machine runs yet — set the completion date & time below."}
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
        <EditGateItemModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onSuccess={() => {
            setEditingItem(null);
            loadRunningItems();
          }}
        />
      )}
    </div>
  );
}

function EditGateItemModal({ item, onClose, onSuccess }) {
  const [orderNumber, setOrderNumber] = useState(item.order_number || "");
  const [itemNumber, setItemNumber] = useState(item.item_number || "");
  const [itemName, setItemName] = useState(item.item_name || "");
  const [quantity, setQuantity] = useState(String(item.quantity ?? 1));
  const [carpenterName, setCarpenterName] = useState(item.carpenter_name || "");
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
          quantity: Number(quantity),
          carpenterName,
          entryAt,
          status: item.status,
          completedAt: item.completed_at,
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
          <h3 className="text-base font-bold text-slate-900">Edit Entry Gate Details</h3>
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

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="text-xs font-semibold uppercase text-slate-600">Item Name</label>
              <input
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-slate-600">Qty</label>
              <input
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">Carpenter Name</label>
            <input
              type="text"
              value={carpenterName}
              onChange={(e) => setCarpenterName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">
              Shop Entry Date & Time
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
