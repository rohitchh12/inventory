import React, { useState } from "react";
import { MACHINE_OPERATORS, toLocalDateTimeInput } from "../../config/operators.js";

const API_BASE = "/api/machines";

export default function EditMachineLogModal({ log, machines, onClose, onSuccess }) {
  const [machineId, setMachineId] = useState(String(log.machine_id || ""));
  const [operatorName, setOperatorName] = useState(log.operator_name || "");
  const [carpenterName, setCarpenterName] = useState(log.carpenter_name || "");
  const [timeIn, setTimeIn] = useState(toLocalDateTimeInput(log.time_in));
  const [timeOut, setTimeOut] = useState(toLocalDateTimeInput(log.time_out));
  const [durationMinutes, setDurationMinutes] = useState(
    log.duration_minutes ? String(log.duration_minutes) : ""
  );
  const [remarks, setRemarks] = useState(log.remarks || "");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSave(e) {
    e.preventDefault();
    setError("");

    if (!machineId || !operatorName.trim() || !carpenterName.trim()) {
      setError("Machine, Operator, and Carpenter are required.");
      return;
    }

    const payload = {
      machineId: Number(machineId),
      operatorName: operatorName.trim(),
      carpenterName: carpenterName.trim(),
      timeIn: timeIn || null,
      timeOut: timeOut || null,
      durationMinutes: durationMinutes !== "" ? Number(durationMinutes) : null,
      remarks: remarks.trim() || null,
    };

    try {
      setSaving(true);
      const res = await fetch(`${API_BASE}/logs/${log.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to update machine entry.");
      }
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm overflow-y-auto">
      <form
        onSubmit={handleSave}
        className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl space-y-5 my-8"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Edit Machine Run #{log.id}
            </h3>
            {log.order_number && (
              <p className="text-xs text-slate-500">
                Order <span className="font-mono font-semibold">{log.order_number}</span> • Item{" "}
                <span className="font-semibold">{log.item_number}</span>
                {log.item_name ? ` — ${log.item_name}` : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-lg font-bold"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">Machine</label>
            <select
              value={machineId}
              onChange={(e) => setMachineId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Select Machine</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.machine_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">
              Machine Operator
            </label>
            <select
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Select Operator</option>
              {operatorName && !MACHINE_OPERATORS.includes(operatorName) && (
                <option value={operatorName}>{operatorName}</option>
              )}
              {MACHINE_OPERATORS.map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">Carpenter</label>
            <input
              type="text"
              value={carpenterName}
              onChange={(e) => setCarpenterName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <p className="text-xs text-slate-500">
            Tip: Clear <strong>Time Out</strong> (or <strong>Time In</strong>) and adjust{" "}
            <strong>Total Minutes</strong> to auto-recalculate the missing timestamp.
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold uppercase text-slate-600">Time In</label>
              <input
                type="datetime-local"
                value={timeIn}
                onChange={(e) => setTimeIn(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold uppercase text-slate-600">Time Out</label>
              <input
                type="datetime-local"
                value={timeOut}
                onChange={(e) => setTimeOut(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold uppercase text-slate-600">
                Total Time (Mins)
              </label>
              <input
                type="number"
                min="1"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                placeholder="e.g. 120"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold uppercase text-slate-600">
            Process / Remarks (Optional)
          </label>
          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="e.g. Cutting, Edge Banding, Grooving, Rework..."
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-6 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}