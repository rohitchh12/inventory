import React, { useCallback, useEffect, useState } from "react";
import { formatDateTimeDisplay, formatMinutes } from "../../config/metalConfig.js";
import EditMetalLogModal from "./EditMetalLogModal.jsx";

const API_BASE = "/api/metal";

export default function MetalMachineHistory() {
  const [machines, setMachines] = useState([]);
  const [manualSummary, setManualSummary] = useState({ total_runs: 0, total_minutes: 0 });
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [error, setError] = useState("");

  const [editingLog, setEditingLog] = useState(null);

  const loadSummary = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/list`);
      const data = await res.json();
      if (data.success) {
        const list = data.machines || [];
        setMachines(list);
        setManualSummary(data.manualSummary || { total_runs: 0, total_minutes: 0 });
        if (!selectedTarget) {
          setSelectedTarget(list.length > 0 ? list[0].id : "manual");
        }
      }
    } catch (err) {
      setError("Failed to load metal machines.");
    }
  }, [selectedTarget]);

  const loadLogs = useCallback(async (target) => {
    if (!target) return;
    try {
      setLoadingLogs(true);
      setError("");
      const res = await fetch(`${API_BASE}/logs/by-machine/${target}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load work logs.");
      }
      setLogs(data.logs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (selectedTarget) {
      loadLogs(selectedTarget);
    }
  }, [selectedTarget, loadLogs]);

  async function handleDeleteLog(logId) {
    if (!window.confirm("Delete this process entry?")) return;
    try {
      const res = await fetch(`${API_BASE}/logs/${logId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Delete failed.");
      loadLogs(selectedTarget);
      loadSummary();
    } catch (err) {
      setError(err.message);
    }
  }

  const activeTitle =
    selectedTarget === "manual"
      ? "Manual Work (Cutting, Cladding, Casting, Painting, Grinding)"
      : machines.find((m) => m.id === selectedTarget)?.machine_name || "";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">Metal Utilization & Logs</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Metal Machines & Manual Work
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Select any machine card or Manual Work below to inspect all logged metal parts and run
          durations.
        </p>
      </div>

      {/* MACHINE + MANUAL SELECTOR CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {machines.map((m) => {
          const isSelected = m.id === selectedTarget;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedTarget(m.id)}
              className={`rounded-xl border p-5 text-left transition shadow-sm ${
                isSelected
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-900 hover:border-slate-400"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">{m.machine_name}</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    isSelected
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  Machine
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs">
                <span className={isSelected ? "text-slate-300" : "text-slate-500"}>
                  Runs: <strong>{m.total_runs}</strong>
                </span>
                <span className={isSelected ? "text-slate-300" : "text-slate-500"}>
                  Time: <strong>{formatMinutes(m.total_minutes)}</strong>
                </span>
              </div>
            </button>
          );
        })}

        {/* MANUAL WORK CARD */}
        <button
          type="button"
          onClick={() => setSelectedTarget("manual")}
          className={`rounded-xl border p-5 text-left transition shadow-sm ${
            selectedTarget === "manual"
              ? "border-purple-900 bg-purple-900 text-white"
              : "border-purple-200 bg-purple-50/50 text-slate-900 hover:border-purple-400"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Manual Work</h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                selectedTarget === "manual"
                  ? "bg-purple-400/20 text-purple-200"
                  : "bg-purple-100 text-purple-800"
              }`}
            >
              Bench / Hand
            </span>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs">
            <span className={selectedTarget === "manual" ? "text-purple-200" : "text-slate-600"}>
              Runs: <strong>{manualSummary.total_runs}</strong>
            </span>
            <span className={selectedTarget === "manual" ? "text-purple-200" : "text-slate-600"}>
              Time: <strong>{formatMinutes(manualSummary.total_minutes)}</strong>
            </span>
          </div>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* WORK LOGS TABLE */}
      {activeTitle && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-bold text-slate-900">{activeTitle} — Work Log</h3>
            <p className="text-xs text-slate-500">Showing {logs.length} recorded process(es)</p>
          </div>

          {loadingLogs ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading work logs...</div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No processes logged here yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1000px] w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Order / Item / Part</th>
                    <th className="px-5 py-3 font-semibold">Qty</th>
                    <th className="px-5 py-3 font-semibold">Item Status</th>
                    <th className="px-5 py-3 font-semibold">Process</th>
                    <th className="px-5 py-3 font-semibold">Start Time</th>
                    <th className="px-5 py-3 font-semibold">End Time</th>
                    <th className="px-5 py-3 font-semibold">Duration</th>
                    <th className="px-5 py-3 font-semibold">Remarks</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <div>
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                            #{log.order_number}
                          </span>{" "}
                          <span className="font-semibold text-slate-900">
                            Item {log.item_number}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {log.item_name} • <strong>{log.item_part}</strong>
                        </p>
                      </td>
                      <td className="px-5 py-4 font-semibold text-slate-700">{log.quantity}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            log.item_status === "Completed"
                              ? "bg-emerald-50 text-emerald-700"
                              : log.item_status === "On Hold"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {log.item_status}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-medium text-slate-800">
                        {log.process_name || "—"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                        {formatDateTimeDisplay(log.time_in)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                        {log.time_out ? (
                          formatDateTimeDisplay(log.time_out)
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            In Progress
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-indigo-700">
                        {log.duration_minutes ? formatMinutes(log.duration_minutes) : "—"}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">{log.remarks || "—"}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setEditingLog(log)}
                          className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLog(log.id)}
                          className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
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
        </section>
      )}

      {editingLog && (
        <EditMetalLogModal
          log={editingLog}
          machines={machines}
          onClose={() => setEditingLog(null)}
          onSuccess={() => {
            setEditingLog(null);
            loadLogs(selectedTarget);
            loadSummary();
          }}
        />
      )}
    </div>
  );
}