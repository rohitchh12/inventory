import React, { useCallback, useEffect, useState } from "react";
import { formatDateTimeDisplay, formatMinutes } from "../../config/operators.js";
import EditMachineLogModal from "./EditMachineLogModal.jsx";

const API_BASE = "/api/machines";

export default function MachineHistory() {
  const [machines, setMachines] = useState([]);
  const [selectedMachineId, setSelectedMachineId] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [error, setError] = useState("");

  const [editingLog, setEditingLog] = useState(null);

  const loadMachines = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/list`);
      const data = await res.json();
      if (data.success) {
        const list = data.machines || [];
        setMachines(list);
        if (list.length > 0 && !selectedMachineId) {
          setSelectedMachineId(list[0].id);
        }
      }
    } catch (err) {
      setError("Failed to load machines.");
    }
  }, [selectedMachineId]);

  const loadMachineLogs = useCallback(async (machineId) => {
    if (!machineId) return;
    try {
      setLoadingLogs(true);
      setError("");
      const res = await fetch(`${API_BASE}/logs/by-machine/${machineId}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load machine logs.");
      }
      setLogs(data.logs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    loadMachines();
  }, [loadMachines]);

  useEffect(() => {
    if (selectedMachineId) {
      loadMachineLogs(selectedMachineId);
    }
  }, [selectedMachineId, loadMachineLogs]);

  async function handleDeleteLog(logId) {
    if (!window.confirm("Delete this machine entry?")) return;
    try {
      const res = await fetch(`${API_BASE}/logs/${logId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Delete failed.");
      loadMachineLogs(selectedMachineId);
      loadMachines();
    } catch (err) {
      setError(err.message);
    }
  }

  const activeMachine = machines.find((m) => m.id === selectedMachineId);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">Machine Utilization & Logs</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Machine History & Health
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Tap any machine card below to inspect all items processed on it, total run hours, and edit
          or delete records.
        </p>
      </div>

      {/* MACHINE SELECTOR CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {machines.map((m) => {
          const isSelected = m.id === selectedMachineId;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMachineId(m.id)}
              className={`rounded-xl border p-5 text-left transition shadow-sm ${
                isSelected
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-900 hover:border-slate-400"
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">{m.machine_name}</h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isSelected
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  Active
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs">
                <span className={isSelected ? "text-slate-300" : "text-slate-500"}>
                  Total Runs: <strong>{m.total_runs}</strong>
                </span>
                <span className={isSelected ? "text-slate-300" : "text-slate-500"}>
                  Total Time: <strong>{formatMinutes(m.total_minutes)}</strong>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* SELECTED MACHINE LOGS TABLE */}
      {activeMachine && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {activeMachine.machine_name} — Work Log
              </h3>
              <p className="text-xs text-slate-500">
                Showing {logs.length} recorded run(s) on this machine
              </p>
            </div>
          </div>

          {loadingLogs ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading machine logs...</div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No items logged on {activeMachine.machine_name} yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1050px] w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Order / Item</th>
                    <th className="px-5 py-3 font-semibold">Qty</th>
                    <th className="px-5 py-3 font-semibold">Item Status</th>
                    <th className="px-5 py-3 font-semibold">Operator</th>
                    <th className="px-5 py-3 font-semibold">Carpenter</th>
                    <th className="px-5 py-3 font-semibold">Time In</th>
                    <th className="px-5 py-3 font-semibold">Time Out</th>
                    <th className="px-5 py-3 font-semibold">Duration</th>
                    <th className="px-5 py-3 font-semibold">Remarks</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => {
                    const isInProgress = !log.time_out;
                    return (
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
                          {log.item_name && (
                            <p className="mt-0.5 text-xs text-slate-500">{log.item_name}</p>
                          )}
                        </td>
                        <td className="px-5 py-4 font-semibold text-slate-700">
                          {log.quantity ?? 1}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              log.item_status === "Completed"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {log.item_status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-slate-700">{log.operator_name}</td>
                        <td className="px-5 py-4 text-slate-700">{log.carpenter_name}</td>
                        <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                          {formatDateTimeDisplay(log.time_in)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                          {isInProgress ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                              Running
                            </span>
                          ) : (
                            formatDateTimeDisplay(log.time_out)
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-semibold text-indigo-700">
                          {isInProgress ? "—" : formatMinutes(log.duration_minutes)}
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SHARED EDIT MODAL */}
      {editingLog && (
        <EditMachineLogModal
          log={editingLog}
          machines={machines}
          onClose={() => setEditingLog(null)}
          onSuccess={() => {
            setEditingLog(null);
            loadMachineLogs(selectedMachineId);
            loadMachines();
          }}
        />
      )}
    </div>
  );
}
