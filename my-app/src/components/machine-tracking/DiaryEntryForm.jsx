import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MACHINE_OPERATORS, formatDateTimeDisplay } from "../../config/operators.js";

const API_BASE = "/api/machines";

export default function DiaryEntryForm() {
  const [machines, setMachines] = useState([]);
  const [allItems, setAllItems] = useState([]);

  // Machine Searchable Dropdown State
  const [machineId, setMachineId] = useState("");
  const [machineSearch, setMachineSearch] = useState("");
  const [showMachineDropdown, setShowMachineDropdown] = useState(false);
  const machineBoxRef = useRef(null);

  // Operator Searchable Dropdown State
  const [operatorName, setOperatorName] = useState("");
  const [operatorSearch, setOperatorSearch] = useState("");
  const [showOperatorDropdown, setShowOperatorDropdown] = useState(false);
  const operatorBoxRef = useRef(null);

  // Order & Item Autocomplete Dropdown State
  const [orderNumber, setOrderNumber] = useState("");
  const [showOrderDropdown, setShowOrderDropdown] = useState(false);
  const orderBoxRef = useRef(null);

  const [itemNumber, setItemNumber] = useState("");
  const [showItemDropdown, setShowItemDropdown] = useState(false);
  const itemBoxRef = useRef(null);

  const [itemName, setItemName] = useState("");
  const [carpenterName, setCarpenterName] = useState("");

  const [timeIn, setTimeIn] = useState("");
  const [timeOut, setTimeOut] = useState("");
  const [totalHours, setTotalHours] = useState("");
  const [remarks, setRemarks] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fetchItems = useCallback(() => {
    fetch(`${API_BASE}/items`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setAllItems(data.items || []);
      })
      .catch((err) => console.error("Error loading shop items:", err));
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/list`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setMachines(data.machines || []);
      })
      .catch((err) => console.error("Error loading machines:", err));

    fetchItems();
  }, [fetchItems]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleOutsideClick(e) {
      if (machineBoxRef.current && !machineBoxRef.current.contains(e.target)) {
        setShowMachineDropdown(false);
      }
      if (operatorBoxRef.current && !operatorBoxRef.current.contains(e.target)) {
        setShowOperatorDropdown(false);
      }
      if (orderBoxRef.current && !orderBoxRef.current.contains(e.target)) {
        setShowOrderDropdown(false);
      }
      if (itemBoxRef.current && !itemBoxRef.current.contains(e.target)) {
        setShowItemDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const filteredMachines = machines.filter((m) =>
    m.machine_name.toLowerCase().includes(machineSearch.toLowerCase().trim())
  );

  const filteredOperators = MACHINE_OPERATORS.filter((op) =>
    op.toLowerCase().includes(operatorSearch.toLowerCase().trim())
  );

  // Unique Order Numbers matching current orderNumber input
  const orderSuggestions = useMemo(() => {
    const query = orderNumber.trim().toLowerCase();
    const seen = new Map();
    for (const item of allItems) {
      const ord = item.order_number;
      if (!query || ord.toLowerCase().includes(query)) {
        if (!seen.has(ord.toLowerCase())) {
          seen.set(ord.toLowerCase(), ord);
        }
      }
    }
    return Array.from(seen.values());
  }, [allItems, orderNumber]);

  // Item Numbers paired with the typed Order Number (both Running & Completed)
  const itemSuggestions = useMemo(() => {
    const cleanOrd = orderNumber.trim().toLowerCase();
    if (!cleanOrd) return [];
    const cleanItm = itemNumber.trim().toLowerCase();

    return allItems.filter(
      (i) =>
        i.order_number.trim().toLowerCase() === cleanOrd &&
        (!cleanItm ||
          i.item_number.toLowerCase().includes(cleanItm) ||
          (i.item_name && i.item_name.toLowerCase().includes(cleanItm)))
    );
  }, [allItems, orderNumber, itemNumber]);

  // Exact match check for currently entered Order No + Item No
  const matchedExistingItem = useMemo(() => {
    const cleanOrd = orderNumber.trim().toLowerCase();
    const cleanItm = itemNumber.trim().toLowerCase();
    if (!cleanOrd || !cleanItm) return null;

    return (
      allItems.find(
        (i) =>
          i.order_number.trim().toLowerCase() === cleanOrd &&
          i.item_number.trim().toLowerCase() === cleanItm
      ) || null
    );
  }, [allItems, orderNumber, itemNumber]);

  // Auto-fill Item Name & Carpenter Name when an existing Order + Item pair is matched
  function applyMatchedItem(item) {
    setItemNumber(item.item_number);
    if (item.item_name) setItemName(item.item_name);
    if (item.carpenter_name) setCarpenterName(item.carpenter_name);
  }

  function handleItemBlur() {
    if (matchedExistingItem) {
      if (!itemName.trim() && matchedExistingItem.item_name) {
        setItemName(matchedExistingItem.item_name);
      }
      if (!carpenterName.trim() && matchedExistingItem.carpenter_name) {
        setCarpenterName(matchedExistingItem.carpenter_name);
      }
    }
  }

  function getCalculatedPreview() {
    const durMins =
      totalHours !== "" && !isNaN(Number(totalHours)) && Number(totalHours) > 0
        ? Math.round(Number(totalHours) * 60)
        : null;

    if (timeIn && timeOut) {
      const start = new Date(timeIn);
      const end = new Date(timeOut);
      const diff = Math.round((end - start) / 60000);
      if (diff > 0) {
        return {
          inStr: formatDateTimeDisplay(start),
          outStr: formatDateTimeDisplay(end),
          mins: diff,
        };
      }
    } else if (timeIn && durMins) {
      const start = new Date(timeIn);
      const end = new Date(start.getTime() + durMins * 60000);
      return {
        inStr: formatDateTimeDisplay(start),
        outStr: formatDateTimeDisplay(end),
        mins: durMins,
      };
    } else if (timeOut && durMins) {
      const end = new Date(timeOut);
      const start = new Date(end.getTime() - durMins * 60000);
      return {
        inStr: formatDateTimeDisplay(start),
        outStr: formatDateTimeDisplay(end),
        mins: durMins,
      };
    }
    return null;
  }

  const preview = getCalculatedPreview();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    let resolvedMachineId = machineId;
    if (!resolvedMachineId && machineSearch.trim()) {
      const exactMachine = machines.find(
        (m) => m.machine_name.toLowerCase() === machineSearch.trim().toLowerCase()
      );
      if (exactMachine) resolvedMachineId = String(exactMachine.id);
    }

    let resolvedOperator = operatorName;
    if (!resolvedOperator && operatorSearch.trim()) {
      const exactOp = MACHINE_OPERATORS.find(
        (op) => op.toLowerCase() === operatorSearch.trim().toLowerCase()
      );
      if (exactOp) resolvedOperator = exactOp;
    }

    if (!resolvedMachineId || !orderNumber.trim() || !itemNumber.trim() || !resolvedOperator) {
      setError(
        "Please select a valid Machine and Operator from the list, and fill Order No. and Item No."
      );
      return;
    }

    const effectiveItemName =
      itemName.trim() || (matchedExistingItem ? matchedExistingItem.item_name : "");
    const effectiveCarpenter =
      carpenterName.trim() || (matchedExistingItem ? matchedExistingItem.carpenter_name : "");

    if (!matchedExistingItem && (!effectiveItemName || !effectiveCarpenter)) {
      setError(
        "This is a new item not yet logged in the Entry Gate. Both Item Name and Carpenter Name are required."
      );
      return;
    }

    const durationMinutes =
      totalHours !== "" && !isNaN(Number(totalHours)) && Number(totalHours) > 0
        ? Math.round(Number(totalHours) * 60)
        : null;

    try {
      setSaving(true);
      const res = await fetch(`${API_BASE}/logs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          machineId: Number(resolvedMachineId),
          orderNumber: orderNumber.trim(),
          itemNumber: itemNumber.trim(),
          itemName: effectiveItemName,
          operatorName: resolvedOperator,
          carpenterName: effectiveCarpenter,
          timeIn: timeIn || null,
          timeOut: timeOut || null,
          durationMinutes,
          remarks: remarks.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to save diary entry.");
      }

      setMessage(
        `${data.message} Order #${orderNumber.trim()} Item ${itemNumber.trim()} (${formatDateTimeDisplay(
          data.log.time_in
        )} → ${formatDateTimeDisplay(data.log.time_out)}).`
      );

      setOrderNumber("");
      setItemNumber("");
      setItemName("");
      setCarpenterName("");
      setTimeIn("");
      setTimeOut("");
      setTotalHours("");
      setRemarks("");
      fetchItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200";
  const labelClass = "text-xs font-semibold uppercase tracking-wide text-slate-600";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-slate-500">Operator Diary Log</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Machine Process Entry
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Type to search machines or operators, pick from logged orders/items or enter a new item,
          and fill any two of Time In, Time Out, or Total Hours.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {/* SEARCHABLE MACHINE DROPDOWN */}
          <div ref={machineBoxRef} className="relative">
            <label className={labelClass}>Machine Name</label>
            <div className="relative">
              <input
                type="text"
                value={machineSearch}
                onChange={(e) => {
                  setMachineSearch(e.target.value);
                  setMachineId("");
                  setShowMachineDropdown(true);
                }}
                onFocus={() => setShowMachineDropdown(true)}
                placeholder="Type or select machine..."
                className={`${inputClass} pr-8`}
              />
              {machineSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setMachineSearch("");
                    setMachineId("");
                    setShowMachineDropdown(true);
                  }}
                  className="absolute right-2.5 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
                >
                  ✕
                </button>
              )}
            </div>

            {showMachineDropdown && (
              <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-600 bg-white shadow-lg">
                {filteredMachines.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-slate-900 bg-red-300">No matching machine</div>
                ) : (
                  filteredMachines.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMachineId(String(m.id));
                        setMachineSearch(m.machine_name);
                        setShowMachineDropdown(false);
                      }}
                      className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-400 ${
                        String(m.id) === String(machineId)
                          ? "bg-slate-200 font-semibold text-slate-900"
                          : "text-slate-700"
                      }`}
                    >
                      {m.machine_name}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* SEARCHABLE OPERATOR DROPDOWN */}
          <div ref={operatorBoxRef} className="relative">
            <label className={labelClass}>Machine Operator</label>
            <div className="relative">
              <input
                type="text"
                value={operatorSearch}
                onChange={(e) => {
                  setOperatorSearch(e.target.value);
                  setOperatorName("");
                  setShowOperatorDropdown(true);
                }}
                onFocus={() => setShowOperatorDropdown(true)}
                placeholder="Type or select operator..."
                className={`${inputClass} pr-8`}
              />
              {operatorSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setOperatorSearch("");
                    setOperatorName("");
                    setShowOperatorDropdown(true);
                  }}
                  className="absolute right-2.5 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
                >
                  ✕
                </button>
              )}
            </div>

            {showOperatorDropdown && (
              <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-700 bg-white shadow-lg">
                {filteredOperators.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-slate-900 bg-red-200">No matching operator</div>
                ) : (
                  filteredOperators.map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => {
                        setOperatorName(op);
                        setOperatorSearch(op);
                        setShowOperatorDropdown(false);
                      }}
                      className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-400 ${
                        op === operatorName
                          ? "bg-slate-100 font-semibold text-slate-900"
                          : "text-slate-700"
                      }`}
                    >
                      {op}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* ORDER NO WITH SUGGESTIONS (FILLS ONLY ORDER NO) */}
          <div ref={orderBoxRef} className="relative">
            <label className={labelClass}>Order No.</label>
            <div className="relative">
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => {
                  setOrderNumber(e.target.value);
                  setShowOrderDropdown(true);
                }}
                onFocus={() => setShowOrderDropdown(true)}
                placeholder="e.g. 5509"
                className={`${inputClass} pr-8`}
              />
              {orderNumber && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderNumber("");
                    setShowOrderDropdown(true);
                  }}
                  className="absolute right-2.5 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
                >
                  ✕
                </button>
              )}
            </div>

            {showOrderDropdown && orderSuggestions.length > 0 && (
              <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase text-slate-400">
                  Logged Orders (or type new)
                </div>
                {orderSuggestions.map((ord) => (
                  <button
                    key={ord}
                    type="button"
                    onClick={() => {
                      setOrderNumber(ord);
                      setShowOrderDropdown(false);
                      setShowItemDropdown(true);
                    }}
                    className="block w-full px-3 py-2 text-left font-mono text-sm font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    #{ord}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ITEM NO WITH SUGGESTIONS FOR THAT ORDER NO (HIGHLIGHTS COMPLETED ITEMS) */}
          <div ref={itemBoxRef} className="relative">
            <div className="flex items-center justify-between">
              <label className={labelClass}>Item No.</label>
              {matchedExistingItem && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    matchedExistingItem.status === "Completed"
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : "bg-amber-100 text-amber-800 border border-amber-300"
                  }`}
                >
                  {matchedExistingItem.status === "Completed"
                    ? "Already Completed"
                    : "In Live Shop"}
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={itemNumber}
                onChange={(e) => {
                  const val = e.target.value;
                  setItemNumber(val);
                  setShowItemDropdown(true);

                  const exact = allItems.find(
                    (i) =>
                      i.order_number.trim().toLowerCase() === orderNumber.trim().toLowerCase() &&
                      i.item_number.trim().toLowerCase() === val.trim().toLowerCase()
                  );
                  if (exact) {
                    if (exact.item_name) setItemName(exact.item_name);
                    if (exact.carpenter_name) setCarpenterName(exact.carpenter_name);
                  }
                }}
                onFocus={() => setShowItemDropdown(true)}
                onBlur={handleItemBlur}
                placeholder="e.g. 10"
                className={`${inputClass} pr-8`}
              />
              {itemNumber && (
                <button
                  type="button"
                  onClick={() => {
                    setItemNumber("");
                    setShowItemDropdown(true);
                  }}
                  className="absolute right-2.5 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
                >
                  ✕
                </button>
              )}
            </div>

            {showItemDropdown && itemSuggestions.length > 0 && (
              <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase text-slate-400">
                  Items in Order #{orderNumber.trim()}
                </div>
                {itemSuggestions.map((item) => {
                  const isCompleted = item.status === "Completed";
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        applyMatchedItem(item);
                        setShowItemDropdown(false);
                      }}
                      className={`block w-full border-b border-slate-100 px-3 py-2 text-left text-xs last:border-b-0 hover:bg-slate-100 ${
                        isCompleted ? "bg-emerald-50/40" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          Item {item.item_number}
                          {item.item_name ? ` — ${item.item_name}` : ""}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isCompleted
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : "bg-amber-100 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {isCompleted ? "Completed" : "Running"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Carpenter: <strong className="text-slate-700">{item.carpenter_name}</strong>
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ITEM NAME */}
          <div>
            <div className="flex items-center justify-between">
              <label className={labelClass}>Item Name</label>
              <span className="text-[11px] text-slate-400">
                {matchedExistingItem ? "Auto-filled from shop" : "Required for new item"}
              </span>
            </div>
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Wardrobe Shutter"
              className={inputClass}
            />
          </div>

          {/* CARPENTER NAME */}
          <div>
            <div className="flex items-center justify-between">
              <label className={labelClass}>Carpenter Name</label>
              <span className="text-[11px] text-slate-400">
                {matchedExistingItem ? "Optional (fetched from gate)" : "Required for new item"}
              </span>
            </div>
            <input
              type="text"
              value={carpenterName}
              onChange={(e) => setCarpenterName(e.target.value)}
              placeholder={
                matchedExistingItem
                  ? matchedExistingItem.carpenter_name
                  : "e.g. Irshad (Required for new)"
              }
              className={inputClass}
            />
          </div>

          {/* REMARKS */}
          <div className="sm:col-span-2 lg:col-span-3">
            <label className={labelClass}>Process / Remarks (Optional)</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Cutting, Edge Banding, Grooving..."
              className={inputClass}
            />
          </div>
        </div>

        {/* COMPLETED ITEM NOTICE */}
        {matchedExistingItem && matchedExistingItem.status === "Completed" && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <strong>Note:</strong> Order #{matchedExistingItem.order_number} / Item{" "}
            {matchedExistingItem.item_number} is already marked <strong>Completed</strong> in Item
            History. Adding this process will automatically update its completion date & time to the
            latest process end time.
          </div>
        )}

        {/* SMART 3-WAY TIME & DURATION */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Machine Timing (Fill Any Two)
            </h3>
            <span className="text-xs text-slate-500">
              Example: Time In 1:00 PM + Total Hours 2 → Auto fills Time Out 3:00 PM
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div>
              <label className={labelClass}>Time In</label>
              <input
                type="datetime-local"
                value={timeIn}
                onChange={(e) => setTimeIn(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Time Out</label>
              <input
                type="datetime-local"
                value={timeOut}
                onChange={(e) => setTimeOut(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Total Time on Machine (Hours)</label>
              <input
                type="number"
                step="0.25"
                min="0"
                value={totalHours}
                onChange={(e) => setTotalHours(e.target.value)}
                placeholder="e.g. 2 or 1.5"
                className={inputClass}
              />
            </div>
          </div>

          {preview && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs text-indigo-900 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-bold">Calculated Entry:</span>
              <span>In: {preview.inStr}</span>
              <span>Out: {preview.outStr}</span>
              <span className="font-semibold">
                Duration: {(preview.mins / 60).toFixed(2)} hrs ({preview.mins} mins)
              </span>
            </div>
          )}
        </div>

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

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-8 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {saving ? "Saving..." : "Save Diary Entry"}
          </button>
        </div>
      </form>
    </div>
  );
}