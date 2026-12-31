import React, { useCallback, useEffect, useState } from "react";
import { formatDateTimeDisplay, formatMinutes } from "../../config/metalConfig.js";
import EditMetalLogModal from "./EditMetalLogModal.jsx";

const API_BASE = "/api/metal";

export default function MetalItemHistory() {
  const [items, setItems] = useState([]);
  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [filterOrder, setFilterOrder] = useState("");
  const [filterItem, setFilterItem] = useState("");
  const [filterPart, setFilterPart] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  const [editingLog, setEditingLog] = useState(null);

  const loadHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ status: "Completed" });
      if (filterOrder.trim()) params.append("orderNo", filterOrder.trim());
      if (filterItem.trim()) params.append("itemNo", filterItem.trim());
      if (filterPart.trim()) params.append("itemPart", filterPart.trim());

      const res = await fetch(`${API_BASE}/items?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load metal item history.");
      }
      setItems(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filterOrder, filterItem, filterPart]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    fetch(`${API_BASE}/list`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setMachines(data.machines || []);
      })
      .catch(() => {});
  }, []);

  async function handleReopenItem(item) {
    const ok = window.confirm(
      `Move Order #${item.order_number} / Item ${item.item_number} (${item.item_part}) back to Live Metal Board?`
    );
    if (!ok) return;

    try {
      setError("");
      setMessage("");
      const res = await fetch(`${API_BASE}/items/${item.id}/reopen`, {
        method: "PUT",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to reopen item.");
      }
      setMessage(
        `Order #${item.order_number} / Item ${item.item_number} (${item.item_part}) moved back to Live Metal Board.`
      );
      loadHistory();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteLog(logId) {
    if (!window.confirm("Delete this process entry?")) return;
    try {
      const res = await fetch(`${API_BASE}/logs/${logId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Delete failed.");
      loadHistory();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteItem(item) {
    if (
      !window.confirm(
        `Delete completed record for Order #${item.order_number} Item ${item.item_number} (${item.item_part}) and all its logs?`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/items/${item.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Delete failed.");
      loadHistory();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Completed Metal Jobs</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Metal Item History
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Compare Actual Work Time vs. Total Metal Department Time, reopen parts to Live Board,
            or edit/delete steps.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 shadow-sm">
          <p className="text-xs text-slate-500">Completed Parts</p>
          <p className="text-lg font-bold text-slate-900">{items.length}</p>
        </div>
      </div>

      {/* SEARCH FILTERS */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Order No.
            </label>
            <input
              type="text"
              value={filterOrder}
              onChange={(e) => setFilterOrder(e.target.value)}
              placeholder="e.g. 5509"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Item No.
            </label>
            <input
              type="text"
              value={filterItem}
              onChange={(e) => setFilterItem(e.target.value)}
              placeholder="e.g. 10"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Item Part
            </label>
            <input
              type="text"
              value={filterPart}
              onChange={(e) => setFilterPart(e.target.value)}
              placeholder="e.g. Base Frame"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setFilterOrder("");
              setFilterItem("");
              setFilterPart("");
            }}
            className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Clear Filters
          </button>
        </div>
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

      {/* COMPLETED ITEMS LIST */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading completed metal history...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">No completed metal parts found</p>
          <p className="mt-1 text-xs text-slate-500">
            Parts marked complete on the Live Metal Board appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const isExpanded = expandedId === item.id;
            return (
              <div
                key={item.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                        Order #{item.order_number}
                      </span>
                      <span className="text-base font-bold text-slate-900">
                        Item {item.item_number} — {item.item_name}
                      </span>
                      <span className="rounded bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                        Part: {item.item_part} (Qty: {item.quantity})
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                        Completed
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Login: {formatDateTimeDisplay(item.entry_at)} • Completed:{" "}
                      {formatDateTimeDisplay(item.completed_at)}
                    </p>
                  </div>

                  {/* TWO KEY METRICS + ACTIONS */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-1.5">
                      <p className="text-[11px] font-semibold uppercase text-indigo-600">
                        Actual Work Time
                      </p>
                      <p className="text-sm font-bold text-indigo-950">
                        {formatMinutes(item.total_work_minutes)} ({item.logs.length} steps)
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                      <p className="text-[11px] font-semibold uppercase text-slate-500">
                        Time in Metal Dept
                      </p>
                      <p className="text-sm font-bold text-slate-900">
                        {formatMinutes(item.dept_stay_minutes)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      {isExpanded ? "Hide History ▲" : "View Process History ▼"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleReopenItem(item)}
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition"
                    >
                      ↺ Reopen to Live
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item)}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {/* EXPANDED TIMELINE */}
                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50 p-5">
                    {item.logs.length === 0 ? (
                      <p className="text-xs italic text-slate-500">
                        No processes were logged for this part.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="min-w-full text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-100 uppercase text-slate-600">
                            <tr>
                              <th className="px-4 py-2.5">Step</th>
                              <th className="px-4 py-2.5">Machine / Mode</th>
                              <th className="px-4 py-2.5">Process</th>
                              <th className="px-4 py-2.5">Start Time</th>
                              <th className="px-4 py-2.5">End Time</th>
                              <th className="px-4 py-2.5">Duration</th>
                              <th className="px-4 py-2.5">Remarks</th>
                              <th className="px-4 py-2.5 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {item.logs.map((log, idx) => (
                              <tr key={log.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3 font-semibold text-slate-500">
                                  #{idx + 1}
                                </td>
                                <td className="px-4 py-3 font-bold text-slate-900">
                                  {log.machine_name}
                                </td>
                                <td className="px-4 py-3 text-slate-700">
                                  {log.process_name || "—"}
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                  {formatDateTimeDisplay(log.time_in)}
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                  {formatDateTimeDisplay(log.time_out)}
                                </td>
                                <td className="px-4 py-3 font-semibold text-indigo-700">
                                  {formatMinutes(log.duration_minutes)}
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                  {log.remarks || "—"}
                                </td>
                                <td className="px-4 py-3 text-right space-x-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingLog({
                                        ...log,
                                        order_number: item.order_number,
                                        item_number: item.item_number,
                                        item_part: item.item_part,
                                      })
                                    }
                                    className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLog(log.id)}
                                    className="rounded border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-600 hover:bg-red-50"
                                  >
                                    Delete
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editingLog && (
        <EditMetalLogModal
          log={editingLog}
          machines={machines}
          onClose={() => setEditingLog(null)}
          onSuccess={() => {
            setEditingLog(null);
            loadHistory();
          }}
        />
      )}
    </div>
  );
}