import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  formatDateTimeDisplay,
  getSuggestedProcesses,
} from "../../config/metalConfig.js";

const API_BASE = "/api/metal";

export default function MetalProcessEntry() {
  const [machines, setMachines] = useState([]);
  const [allItems, setAllItems] = useState([]);

  // Machine / Manual Work Selector State
  const [workMode, setWorkMode] = useState("Machine"); // 'Machine' | 'Manual'
  const [machineId, setMachineId] = useState("");
  const [machineSearch, setMachineSearch] = useState("");
  const [showMachineDropdown, setShowMachineDropdown] = useState(false);
  const machineBoxRef = useRef(null);

  // Process Dropdown + Free Text State
  const [processName, setProcessName] = useState("");
  const [showProcessDropdown, setShowProcessDropdown] = useState(false);
  const processBoxRef = useRef(null);

  // Order, Item & Part Autocomplete State
  const [orderNumber, setOrderNumber] = useState("");
  const [showOrderDropdown, setShowOrderDropdown] = useState(false);
  const orderBoxRef = useRef(null);

  const [itemNumber, setItemNumber] = useState("");
  const [showItemDropdown, setShowItemDropdown] = useState(false);
  const itemBoxRef = useRef(null);

  const [itemPart, setItemPart] = useState("");
  const [showPartDropdown, setShowPartDropdown] = useState(false);
  const partBoxRef = useRef(null);

  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("1");

  // Timing State (Hours Took is OPTIONAL when starting an in-progress process)
  const [timeIn, setTimeIn] = useState("");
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
      .catch((err) => console.error("Error loading metal items:", err));
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/list`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setMachines(data.machines || []);
      })
      .catch((err) => console.error("Error loading metal machines:", err));

    fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (machineBoxRef.current && !machineBoxRef.current.contains(e.target)) {
        setShowMachineDropdown(false);
      }
      if (processBoxRef.current && !processBoxRef.current.contains(e.target)) {
        setShowProcessDropdown(false);
      }
      if (orderBoxRef.current && !orderBoxRef.current.contains(e.target)) {
        setShowOrderDropdown(false);
      }
      if (itemBoxRef.current && !itemBoxRef.current.contains(e.target)) {
        setShowItemDropdown(false);
      }
      if (partBoxRef.current && !partBoxRef.current.contains(e.target)) {
        setShowPartDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const selectedMachineObj = useMemo(() => {
    if (workMode !== "Machine") return null;
    if (machineId) {
      return machines.find((m) => String(m.id) === String(machineId)) || null;
    }
    if (machineSearch.trim()) {
      return (
        machines.find(
          (m) => m.machine_name.toLowerCase() === machineSearch.trim().toLowerCase()
        ) || null
      );
    }
    return null;
  }, [workMode, machineId, machineSearch, machines]);

  const filteredMachines = machines.filter((m) =>
    m.machine_name.toLowerCase().includes(machineSearch.toLowerCase().trim())
  );

  const suggestedProcesses = useMemo(() => {
    const baseList = getSuggestedProcesses(
      workMode,
      selectedMachineObj ? selectedMachineObj.machine_name : ""
    );
    const q = processName.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter((p) => p.toLowerCase().includes(q));
  }, [workMode, selectedMachineObj, processName]);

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

  const itemSuggestions = useMemo(() => {
    const cleanOrd = orderNumber.trim().toLowerCase();
    if (!cleanOrd) return [];
    const cleanItm = itemNumber.trim().toLowerCase();

    const seen = new Map();
    for (const i of allItems) {
      if (i.order_number.trim().toLowerCase() !== cleanOrd) continue;
      if (
        cleanItm &&
        !i.item_number.toLowerCase().includes(cleanItm) &&
        !(i.item_name && i.item_name.toLowerCase().includes(cleanItm))
      ) {
        continue;
      }
      const key = i.item_number.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, i);
      }
    }
    return Array.from(seen.values());
  }, [allItems, orderNumber, itemNumber]);

  const partSuggestions = useMemo(() => {
    const cleanOrd = orderNumber.trim().toLowerCase();
    const cleanItm = itemNumber.trim().toLowerCase();
    if (!cleanOrd || !cleanItm) return [];
    const cleanPrt = itemPart.trim().toLowerCase();

    return allItems.filter(
      (i) =>
        i.order_number.trim().toLowerCase() === cleanOrd &&
        i.item_number.trim().toLowerCase() === cleanItm &&
        (!cleanPrt || i.item_part.toLowerCase().includes(cleanPrt))
    );
  }, [allItems, orderNumber, itemNumber, itemPart]);

  const matchedExistingPart = useMemo(() => {
    const cleanOrd = orderNumber.trim().toLowerCase();
    const cleanItm = itemNumber.trim().toLowerCase();
    const cleanPrt = itemPart.trim().toLowerCase();
    if (!cleanOrd || !cleanItm || !cleanPrt) return null;

    return (
      allItems.find(
        (i) =>
          i.order_number.trim().toLowerCase() === cleanOrd &&
          i.item_number.trim().toLowerCase() === cleanItm &&
          i.item_part.trim().toLowerCase() === cleanPrt
      ) || null
    );
  }, [allItems, orderNumber, itemNumber, itemPart]);

  function applyMatchedPart(item) {
    setItemNumber(item.item_number);
    setItemPart(item.item_part);
    if (item.item_name) setItemName(item.item_name);
    if (item.quantity) setQuantity(String(item.quantity));
  }

  function getCalculatedPreview() {
    if (!timeIn) return null;
    const start = new Date(timeIn);
    if (isNaN(start.getTime())) return null;

    const durMins =
      totalHours !== "" && !isNaN(Number(totalHours)) && Number(totalHours) > 0
        ? Math.round(Number(totalHours) * 60)
        : null;

    if (durMins) {
      const end = new Date(start.getTime() + durMins * 60000);
      return {
        isOpen: false,
        inStr: formatDateTimeDisplay(start),
        outStr: formatDateTimeDisplay(end),
        mins: durMins,
      };
    }

    return {
      isOpen: true,
      inStr: formatDateTimeDisplay(start),
    };
  }

  const preview = getCalculatedPreview();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!orderNumber.trim() || !itemNumber.trim() || !itemPart.trim()) {
      setError("Please fill Order No., Item No., and Item Part.");
      return;
    }

    if (workMode === "Machine" && !selectedMachineObj) {
      setError("Please select a valid Machine from the list or choose Manual Work.");
      return;
    }

    if (workMode === "Manual" && !processName.trim()) {
      setError("Please select or enter a Process for Manual Work.");
      return;
    }

    const effectiveItemName =
      itemName.trim() || (matchedExistingPart ? matchedExistingPart.item_name : "");
    if (!matchedExistingPart && !effectiveItemName) {
      setError("This is a new item/part not yet in the Entry Gate. Item Name is required.");
      return;
    }

    if (!timeIn) {
      setError("Please enter Process Start Time.");
      return;
    }

    if (totalHours !== "" && (isNaN(Number(totalHours)) || Number(totalHours) <= 0)) {
      setError("Hours Process Took must be greater than 0 (or leave blank if still in progress).");
      return;
    }

    const durationMinutes =
      totalHours !== "" && Number(totalHours) > 0 ? Math.round(Number(totalHours) * 60) : null;

    try {
      setSaving(true);
      const res = await fetch(`${API_BASE}/logs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workMode,
          machineId: workMode === "Machine" ? Number(selectedMachineObj.id) : null,
          processName: processName.trim() || null,
          orderNumber: orderNumber.trim(),
          itemNumber: itemNumber.trim(),
          itemName: effectiveItemName,
          itemPart: itemPart.trim(),
          quantity: Number(quantity) || 1,
          timeIn,
          durationMinutes,
          remarks: remarks.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to save process entry.");
      }

      const windowText = data.log.time_out
        ? `${formatDateTimeDisplay(data.log.time_in)} → ${formatDateTimeDisplay(data.log.time_out)}`
        : `Started at ${formatDateTimeDisplay(data.log.time_in)} (In Progress — finish on Live Metal Board)`;

      setMessage(
        `${data.message} Order #${orderNumber.trim()} Item ${itemNumber.trim()} (${itemPart.trim()}) — ${windowText}.`
      );

      setOrderNumber("");
      setItemNumber("");
      setItemPart("");
      setItemName("");
      setQuantity("1");
      setProcessName("");
      setTimeIn("");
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
        <p className="text-sm font-medium text-slate-500">Metal Department Work Log</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Add Metal Process Entry
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Log the Process Start Time right away—leave Hours Taken blank if the item is still in
          progress, and mark it finished later on the Live Metal Board.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6"
      >
        {/* STEP 1: ITEM & PART SELECTION */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {/* ORDER NO */}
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
                  Logged Orders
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

          {/* ITEM NO */}
          <div ref={itemBoxRef} className="relative">
            <label className={labelClass}>Item No.</label>
            <div className="relative">
              <input
                type="text"
                value={itemNumber}
                onChange={(e) => {
                  setItemNumber(e.target.value);
                  setShowItemDropdown(true);
                }}
                onFocus={() => setShowItemDropdown(true)}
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
              <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase text-slate-400">
                  Items in #{orderNumber.trim()}
                </div>
                {itemSuggestions.map((itm) => (
                  <button
                    key={itm.id}
                    type="button"
                    onClick={() => {
                      setItemNumber(itm.item_number);
                      if (itm.item_name) setItemName(itm.item_name);
                      setShowItemDropdown(false);
                      setShowPartDropdown(true);
                    }}
                    className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs last:border-b-0 hover:bg-slate-100"
                  >
                    <span className="font-bold text-slate-900">Item {itm.item_number}</span>
                    {itm.item_name && <span className="text-slate-600"> — {itm.item_name}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ITEM PART */}
          <div ref={partBoxRef} className="relative">
            <div className="flex items-center justify-between">
              <label className={labelClass}>Item Part</label>
              {matchedExistingPart && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    matchedExistingPart.status === "Completed"
                      ? "bg-emerald-100 text-emerald-800"
                      : matchedExistingPart.status === "On Hold"
                      ? "bg-rose-100 text-rose-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {matchedExistingPart.status}
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={itemPart}
                onChange={(e) => {
                  const val = e.target.value;
                  setItemPart(val);
                  setShowPartDropdown(true);

                  const exact = allItems.find(
                    (i) =>
                      i.order_number.trim().toLowerCase() === orderNumber.trim().toLowerCase() &&
                      i.item_number.trim().toLowerCase() === itemNumber.trim().toLowerCase() &&
                      i.item_part.trim().toLowerCase() === val.trim().toLowerCase()
                  );
                  if (exact) {
                    if (exact.item_name) setItemName(exact.item_name);
                    if (exact.quantity) setQuantity(String(exact.quantity));
                  }
                }}
                onFocus={() => setShowPartDropdown(true)}
                placeholder="e.g. Base Frame"
                className={`${inputClass} pr-8`}
              />
              {itemPart && (
                <button
                  type="button"
                  onClick={() => {
                    setItemPart("");
                    setShowPartDropdown(true);
                  }}
                  className="absolute right-2.5 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
                >
                  ✕
                </button>
              )}
            </div>

            {showPartDropdown && partSuggestions.length > 0 && (
              <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase text-slate-400">
                  Logged Parts
                </div>
                {partSuggestions.map((prt) => (
                  <button
                    key={prt.id}
                    type="button"
                    onClick={() => {
                      applyMatchedPart(prt);
                      setShowPartDropdown(false);
                    }}
                    className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs last:border-b-0 hover:bg-slate-100"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{prt.item_part}</span>
                      <span className="text-[10px] font-semibold text-slate-500">
                        Qty: {prt.quantity}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{prt.item_name}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ITEM NAME */}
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

          {/* QUANTITY */}
          <div>
            <label className={labelClass}>Quantity</label>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {/* STEP 2: MACHINE vs MANUAL WORK & PROCESS */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {/* MACHINE OR MANUAL WORK SELECTOR */}
          <div ref={machineBoxRef} className="relative">
            <div className="flex items-center justify-between">
              <label className={labelClass}>Machine / Work Type</label>
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setWorkMode("Machine");
                    setProcessName("");
                  }}
                  className={`rounded px-2 py-0.5 text-[11px] font-bold transition ${
                    workMode === "Machine"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Machine
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWorkMode("Manual");
                    setMachineId("");
                    setMachineSearch("");
                    setProcessName("");
                    setShowProcessDropdown(true);
                  }}
                  className={`rounded px-2 py-0.5 text-[11px] font-bold transition ${
                    workMode === "Manual"
                      ? "bg-purple-700 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Manual Work
                </button>
              </div>
            </div>

            {workMode === "Manual" ? (
              <div className="mt-1.5 flex items-center justify-between rounded-lg border border-purple-300 bg-purple-50 px-3 py-2.5 text-sm font-semibold text-purple-900">
                <span>Manual Work (No Machine)</span>
                <button
                  type="button"
                  onClick={() => setWorkMode("Machine")}
                  className="text-xs font-medium text-purple-700 underline hover:text-purple-950"
                >
                  Switch to Machine
                </button>
              </div>
            ) : (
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
                  placeholder="Select Drill, Buffing, Khairat, Welding..."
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

                {showMachineDropdown && (
                  <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-300 bg-white shadow-lg">
                    {filteredMachines.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMachineId(String(m.id));
                          setMachineSearch(m.machine_name);
                          setShowMachineDropdown(false);
                        }}
                        className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-100 ${
                          String(m.id) === String(machineId)
                            ? "bg-slate-200 font-semibold text-slate-900"
                            : "text-slate-700"
                        }`}
                      >
                        {m.machine_name}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setWorkMode("Manual");
                        setMachineId("");
                        setMachineSearch("");
                        setShowMachineDropdown(false);
                        setProcessName("");
                        setShowProcessDropdown(true);
                      }}
                      className="block w-full border-t border-slate-200 bg-purple-50 px-3 py-2 text-left text-sm font-semibold text-purple-800 hover:bg-purple-100"
                    >
                      + Manual Work (No Machine)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* PROCESS DROPDOWN + CUSTOM TEXT */}
          <div ref={processBoxRef} className="relative">
            <div className="flex items-center justify-between">
              <label className={labelClass}>Process</label>
              <span className="text-[11px] text-slate-400">
                {workMode === "Manual" ? "Required for Manual Work" : "Optional (select or type)"}
              </span>
            </div>

            <div className="relative">
              <input
                type="text"
                value={processName}
                onChange={(e) => {
                  setProcessName(e.target.value);
                  setShowProcessDropdown(true);
                }}
                onFocus={() => setShowProcessDropdown(true)}
                placeholder={
                  workMode === "Manual"
                    ? "Cutting, Cladding, Casting, Painting, Grinding..."
                    : "Optional — pick from dropdown or type..."
                }
                className={`${inputClass} pr-8`}
              />
              {processName && (
                <button
                  type="button"
                  onClick={() => {
                    setProcessName("");
                    setShowProcessDropdown(true);
                  }}
                  className="absolute right-2.5 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
                >
                  ✕
                </button>
              )}
            </div>

            {showProcessDropdown && suggestedProcesses.length > 0 && (
              <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase text-slate-400">
                  {workMode === "Manual"
                    ? "Manual Work Processes"
                    : `${selectedMachineObj?.machine_name || "Machine"} Operations`}
                </div>
                {suggestedProcesses.map((proc) => (
                  <button
                    key={proc}
                    type="button"
                    onClick={() => {
                      setProcessName(proc);
                      setShowProcessDropdown(false);
                    }}
                    className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-100 ${
                      proc === processName
                        ? "bg-slate-100 font-semibold text-slate-900"
                        : "text-slate-700"
                    }`}
                  >
                    {proc}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* REMARKS */}
          <div>
            <label className={labelClass}>Remarks (Optional)</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Brass finish, 2 coats, rework..."
              className={inputClass}
            />
          </div>
        </div>

        {/* COMPLETED ITEM NOTICE */}
        {matchedExistingPart && matchedExistingPart.status === "Completed" && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <strong>Note:</strong> Order #{matchedExistingPart.order_number} / Item{" "}
            {matchedExistingPart.item_number} ({matchedExistingPart.item_part}) is already marked{" "}
            <strong>Completed</strong>. Adding a finished process will update its completion date &
            time.
          </div>
        )}

        {/* STEP 3: PROCESS TIMING */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Process Timing
            </h3>
            <span className="text-xs text-slate-500">
              Leave <strong>Hours Process Took</strong> blank if the process is still running
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Process Start Time *</label>
              <input
                type="datetime-local"
                value={timeIn}
                onChange={(e) => setTimeIn(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className={labelClass}>Hours Process Took</label>
                <span className="text-[11px] text-slate-400">Optional if still in progress</span>
              </div>
              <input
                type="number"
                step="0.25"
                min="0"
                value={totalHours}
                onChange={(e) => setTotalHours(e.target.value)}
                placeholder="Leave blank if still running (or e.g. 2)"
                className={inputClass}
              />
            </div>
          </div>

          {preview && (
            <div
              className={`rounded-lg border px-4 py-2.5 text-xs flex flex-wrap items-center gap-x-4 gap-y-1 ${
                preview.isOpen
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-indigo-200 bg-indigo-50 text-indigo-900"
              }`}
            >
              {preview.isOpen ? (
                <>
                  <span className="font-bold">Status: In Progress</span>
                  <span>Started: {preview.inStr}</span>
                  <span>
                    (You can enter Hours Taken & mark this process finished on the Live Metal
                    Board)
                  </span>
                </>
              ) : (
                <>
                  <span className="font-bold">Completed Process Window:</span>
                  <span>Start: {preview.inStr}</span>
                  <span>End: {preview.outStr}</span>
                  <span className="font-semibold">
                    Duration: {(preview.mins / 60).toFixed(2)} hrs ({preview.mins} mins)
                  </span>
                </>
              )}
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
            {saving
              ? "Saving..."
              : totalHours !== "" && Number(totalHours) > 0
              ? "Save Completed Process"
              : "Start Process (In Progress)"}
          </button>
        </div>
      </form>
    </div>
  );
}