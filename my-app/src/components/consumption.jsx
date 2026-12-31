import React, { useCallback, useEffect, useState } from "react";

const CONSUMPTIONS_API_URL = "/api/consumptions";
const MATERIALS_API_URL = "/api/materials";

function formatDateForDisplay(date) {
  if (!date) return "";
  const raw = String(date);
  const dateString = raw.includes("T") ? raw.split("T")[0] : raw.slice(0, 10);
  const [year, month, day] = dateString.split("-");
  if (!year || !month || !day) return dateString;
  return `${day}/${month}/${year}`;
}

export default function Consumption() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Search Filters
  const [filterOrder, setFilterOrder] = useState("");
  const [filterItem, setFilterItem] = useState("");
  const [filterEmployee, setFilterEmployee] = useState("");
  const [filterMaterial, setFilterMaterial] = useState("");
  const [showMaterialDropdown, setShowMaterialDropdown] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  // Multi-selection
  const [selectedIds, setSelectedIds] = useState([]);

  // Delete state
  const [deletingId, setDeletingId] = useState(null);

  // Modals
  const [editingEntry, setEditingEntry] = useState(null);
  const [isBulkEditing, setIsBulkEditing] = useState(false);

  // Materials master list
  const [materials, setMaterials] = useState([]);

  /*
  |--------------------------------------------------------------------------
  | LOAD CONSUMPTIONS
  |--------------------------------------------------------------------------
  */
  const loadConsumptions = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();
      if (filterOrder.trim()) params.append("orderNo", filterOrder.trim());
      if (filterItem.trim()) params.append("itemNo", filterItem.trim());
      if (filterEmployee.trim()) params.append("employeeName", filterEmployee.trim());

      const url = `${CONSUMPTIONS_API_URL}?${params.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.message || "Failed to load consumptions.");
      }

      setEntries(data.consumptions || []);
      setSelectedIds([]);
      setCurrentPage(1);
    } catch (fetchError) {
      console.error("Failed to load consumptions:", fetchError);
      setError(fetchError.message || "Failed to load consumption records.");
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [filterOrder, filterItem, filterEmployee]);

  useEffect(() => {
    loadConsumptions();
  }, [loadConsumptions]);

  // Load materials master list
  useEffect(() => {
    fetch(MATERIALS_API_URL)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.materials)) {
          setMaterials(data.materials);
        }
      })
      .catch((err) => console.error("Error loading materials:", err));
  }, []);

  // Listen to reload events
  useEffect(() => {
    function refresh() {
      loadConsumptions();
    }
    window.addEventListener("veneerConsumptionUpdated", refresh);
    window.addEventListener("MaterialConsumptionUpdated", refresh);
    return () => {
      window.removeEventListener("veneerConsumptionUpdated", refresh);
      window.removeEventListener("MaterialConsumptionUpdated", refresh);
    };
  }, [loadConsumptions]);

  /*
  |--------------------------------------------------------------------------
  | CLIENT-SIDE MATERIAL FILTER & PAGINATION SLICING
  |--------------------------------------------------------------------------
  */
  const filteredEntries = entries.filter((entry) => {
    const q = filterMaterial.toLowerCase().trim();
    if (!q) return true;
    return (
      Array.isArray(entry.veneers) &&
      entry.veneers.some(
        (v) =>
          (v.code && v.code.toLowerCase().includes(q)) ||
          (v.name && v.name.toLowerCase().includes(q)) ||
          `${v.code || ""} - ${v.name || ""}`.toLowerCase().includes(q)
      )
    );
  });

  const dropdownMaterials = materials.filter((m) => {
    const q = filterMaterial.toLowerCase().trim();
    if (!q) return true;
    return (
      (m.item_code && m.item_code.toLowerCase().includes(q)) ||
      (m.item_details && m.item_details.toLowerCase().includes(q)) ||
      `${m.item_code || ""} - ${m.item_details || ""}`.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [filterMaterial]);

  const totalPages = Math.ceil(filteredEntries.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedEntries = filteredEntries.slice(startIndex, startIndex + itemsPerPage);

  /*
  |--------------------------------------------------------------------------
  | SELECTION & ACTION HANDLERS
  |--------------------------------------------------------------------------
  */
  const isAllPageSelected =
    paginatedEntries.length > 0 &&
    paginatedEntries.every((entry) => selectedIds.includes(entry.id));

  function handleSelectAll(e) {
    const pageIds = paginatedEntries.map((entry) => entry.id);
    if (e.target.checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    } else {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    }
  }

  function handleSelectOne(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleResetFilters() {
    setFilterOrder("");
    setFilterItem("");
    setFilterEmployee("");
    setFilterMaterial("");
    setShowMaterialDropdown(false);
  }

  async function handleDeleteEntry(entry) {
    const confirmed = window.confirm(
      `Remove consumption entry #${entry.id} (Order ${entry.orderNo}, Item ${entry.itemNo})? This will also remove its stock movement and restore stock.`
    );
    if (!confirmed) return;

    try {
      setDeletingId(entry.id);
      setError("");

      const res = await fetch(`${CONSUMPTIONS_API_URL}/${entry.id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to delete consumption entry.");
      }

      window.dispatchEvent(new Event("MaterialConsumptionUpdated"));
      loadConsumptions();
    } catch (err) {
      console.error("Delete consumption failed:", err);
      setError(err.message || "Failed to delete consumption entry.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Material Consumption</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Consumption Directory
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, and manage consumption records.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setIsBulkEditing(true)}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
            >
              Batch Edit ({selectedIds.length})
            </button>
          )}

          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 shadow-sm">
            <p className="text-xs text-slate-500">Total Found</p>
            <p className="text-lg font-semibold text-slate-900">{filteredEntries.length}</p>
          </div>
        </div>
      </div>

      {/* FILTER PANEL */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Order No.
            </label>
            <input
              type="text"
              value={filterOrder}
              onChange={(e) => setFilterOrder(e.target.value)}
              placeholder="e.g. 5482"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-500"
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
              placeholder="e.g. 01"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-500"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Employee Name
            </label>
            <input
              type="text"
              value={filterEmployee}
              onChange={(e) => setFilterEmployee(e.target.value)}
              placeholder="e.g. Irshad / Kaushik"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-500"
            />
          </div>

          {/* MATERIAL SEARCH & SELECT FILTER */}
          <div className="relative">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Material
            </label>
            <div className="relative mt-1">
              <input
                type="text"
                value={filterMaterial}
                onChange={(e) => {
                  setFilterMaterial(e.target.value);
                  setShowMaterialDropdown(true);
                }}
                onFocus={() => setShowMaterialDropdown(true)}
                onBlur={() => setTimeout(() => setShowMaterialDropdown(false), 150)}
                placeholder="Select or type code/name..."
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 pr-8 text-sm text-slate-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-500"
              />
              {filterMaterial && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setFilterMaterial("");
                    setShowMaterialDropdown(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600"
                  title="Clear material filter"
                >
                  ✕
                </button>
              )}
            </div>

            {showMaterialDropdown && dropdownMaterials.length > 0 && (
              <div className="absolute z-40 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {dropdownMaterials.slice(0, 50).map((mat) => (
                  <button
                    key={mat.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setFilterMaterial(`${mat.item_code} - ${mat.item_details}`);
                      setShowMaterialDropdown(false);
                    }}
                    className="block w-full border-b border-slate-50 px-3 py-2 text-left text-xs last:border-b-0 hover:bg-slate-100"
                  >
                    <span className="font-mono font-semibold text-slate-900">
                      {mat.item_code}
                    </span>{" "}
                    - <span className="text-slate-600">{mat.item_details}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* TABLE */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">Loading records...</h3>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <h3 className="text-sm font-semibold text-slate-900">No matching consumption entries</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Adjust your filters to see entries here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-[1100px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-center w-12">
                      <input
                        type="checkbox"
                        checked={isAllPageSelected}
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                      />
                    </th>
                    <th className="px-3 py-3 font-semibold">S.No.</th>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Order No.</th>
                    <th className="px-5 py-3 font-semibold">Item No.</th>
                    <th className="px-5 py-3 font-semibold">Item Name</th>
                    <th className="px-5 py-3 font-semibold">Employee</th>
                    <th className="px-5 py-3 font-semibold">Materials Used</th>
                    <th className="px-5 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedEntries.map((entry, index) => {
                    const isSelected = selectedIds.includes(entry.id);
                    return (
                      <tr
                        key={entry.id}
                        className={`align-top transition ${
                          isSelected ? "bg-indigo-50/50" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="px-4 py-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleSelectOne(entry.id)}
                            className="rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                          />
                        </td>

                        <td className="px-3 py-4 font-medium text-slate-500">
                          {startIndex + index + 1}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                          {formatDateForDisplay(entry.date)}
                        </td>

                        <td className="px-5 py-4">
                          <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                            {entry.orderNo}
                          </span>
                        </td>

                        <td className="px-5 py-4 font-medium text-slate-800">{entry.itemNo}</td>

                        <td className="min-w-48 px-5 py-4 font-medium text-slate-800">
                          {entry.itemName}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                          {entry.employeeName}
                        </td>

                        <td className="min-w-80 px-5 py-4">
                          <div className="space-y-1.5">
                            {entry.veneers.map((veneer, vIdx) => (
                              <div
                                key={`${entry.id}-${vIdx}`}
                                className="flex flex-wrap items-center gap-2"
                              >
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                                  {veneer.code}
                                </span>
                                <span className="text-slate-700">{veneer.name}</span>
                                <span className="text-xs font-medium text-slate-500">
                                  ({veneer.quantity} {veneer.unit})
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingEntry(entry)}
                              disabled={deletingId === entry.id}
                              className="rounded border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 transition"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry)}
                              disabled={deletingId === entry.id}
                              className="rounded border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 shadow-sm hover:bg-red-100 hover:border-red-300 disabled:opacity-50 transition"
                            >
                              {deletingId === entry.id ? "Removing..." : "Remove"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* PAGINATION FOOTER */}
            <PaginationControls
              totalItems={filteredEntries.length}
              itemsPerPage={itemsPerPage}
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={(newSize) => {
                setItemsPerPage(newSize);
                setCurrentPage(1);
              }}
            />
          </>
        )}
      </section>

      {/* SINGLE ENTRY EDIT MODAL */}
      {editingEntry && (
        <EditConsumptionModal
          entry={editingEntry}
          materials={materials}
          onClose={() => setEditingEntry(null)}
          onSuccess={() => {
            setEditingEntry(null);
            loadConsumptions();
          }}
        />
      )}

      {/* BULK EDIT MODAL */}
      {isBulkEditing && (
        <BulkEditModal
          selectedIds={selectedIds}
          onClose={() => setIsBulkEditing(false)}
          onSuccess={() => {
            setIsBulkEditing(false);
            loadConsumptions();
          }}
        />
      )}
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| PAGINATION CONTROLS COMPONENT
|--------------------------------------------------------------------------
*/
function PaginationControls({
  totalItems,
  itemsPerPage,
  currentPage,
  totalPages,
  onPageChange,
  onItemsPerPageChange,
}) {
  if (totalItems === 0) return null;

  const startItem = (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalItems);

  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else if (currentPage <= 3) {
      pages.push(1, 2, 3, 4, "...", totalPages);
    } else if (currentPage >= totalPages - 2) {
      pages.push(1, "...", totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    } else {
      pages.push(1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages);
    }
    return pages;
  };

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Showing <span className="font-semibold text-slate-900">{startItem}</span>–
          <span className="font-semibold text-slate-900">{endItem}</span> of{" "}
          <span className="font-semibold text-slate-900">{totalItems}</span>
        </span>

        <select
          value={itemsPerPage}
          onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-slate-500 focus:outline-none"
        >
          <option value={15}>15 / page</option>
          <option value={20}>20 / page</option>
          <option value={50}>50 / page</option>
          <option value={100}>100 / page</option>
        </select>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage === 1}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 transition"
          >
            Previous
          </button>

          {getPageNumbers().map((page, idx) =>
            page === "..." ? (
              <span key={`ellipsis-${idx}`} className="px-2 text-xs text-slate-400">
                ...
              </span>
            ) : (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  currentPage === page
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {page}
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 transition"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| SINGLE ENTRY EDIT MODAL COMPONENT
|--------------------------------------------------------------------------
*/
function EditConsumptionModal({ entry, materials, onClose, onSuccess }) {
  const [date, setDate] = useState(
    entry.date ? String(entry.date).split("T")[0] : ""
  );
  const [orderNo, setOrderNo] = useState(entry.orderNo || "");
  const [itemNo, setItemNo] = useState(entry.itemNo || "");
  const [itemName, setItemName] = useState(entry.itemName || "");
  const [employeeName, setEmployeeName] = useState(entry.employeeName || "");

  const [veneers, setVeneers] = useState(
    entry.veneers.map((v) => ({
      id: v.id || `${Date.now()}-${Math.random()}`,
      materialId: v.materialId,
      code: v.code,
      name: v.name,
      unit: v.unit,
      quantity: v.quantity,
    }))
  );

  const [selectedMaterialId, setSelectedMaterialId] = useState("");
  const [materialSearch, setMaterialSearch] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [quantity, setQuantity] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedMaterial = materials.find((m) => String(m.id) === String(selectedMaterialId));

  const filteredMaterials = materials.filter((m) => {
    const q = materialSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      (m.item_code && m.item_code.toLowerCase().includes(q)) ||
      (m.item_details && m.item_details.toLowerCase().includes(q))
    );
  });

  function handleAddMaterial() {
    setError("");
    if (!selectedMaterialId || !selectedMaterial) {
      setError("Please select a valid material.");
      return;
    }
    const numQty = Number(quantity);
    if (!quantity || isNaN(numQty) || numQty <= 0) {
      setError("Please enter a valid quantity greater than 0.");
      return;
    }

    setVeneers((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        materialId: selectedMaterial.id,
        code: selectedMaterial.item_code,
        name: selectedMaterial.item_details,
        unit: selectedMaterial.unit,
        quantity: numQty,
      },
    ]);

    setSelectedMaterialId("");
    setMaterialSearch("");
    setShowResults(false);
    setQuantity("");
  }

  function handleRemoveMaterial(id) {
    setVeneers((prev) => prev.filter((v) => v.id !== id));
  }

  async function handleSave() {
    setError("");
    if (!date || !orderNo.trim() || !itemNo.trim() || !itemName.trim() || !employeeName.trim()) {
      setError("Please complete all order details.");
      return;
    }

    if (veneers.length === 0) {
      setError("At least one material is required.");
      return;
    }

    const payload = {
      date,
      orderNo: orderNo.trim(),
      itemNo: itemNo.trim(),
      itemName: itemName.trim(),
      employeeName: employeeName.trim(),
      veneers: veneers.map((v) => ({
        materialId: v.materialId,
        quantity: Number(v.quantity),
      })),
    };

    try {
      setSaving(true);
      const res = await fetch(`${CONSUMPTIONS_API_URL}/${entry.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to update record.");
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
      <div className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl space-y-5 my-8">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="text-lg font-bold text-slate-900">
            Edit Consumption Entry #{entry.id}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-lg font-bold"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700 border border-red-200">
            {error}
          </div>
        )}

        {/* ORDER DETAILS */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">Order No.</label>
            <input
              type="text"
              value={orderNo}
              onChange={(e) => setOrderNo(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">Item No.</label>
            <input
              type="text"
              value={itemNo}
              onChange={(e) => setItemNo(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="text-xs font-semibold uppercase text-slate-600">Item Name</label>
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">Employee Name</label>
            <input
              type="text"
              value={employeeName}
              onChange={(e) => setEmployeeName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* MATERIALS SECTION */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Materials Used
          </h4>

          {/* Add Material Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px_auto] items-end">
            <div className="relative">
              <label className="text-xs font-medium text-slate-600">Search Material</label>
              <input
                type="text"
                value={materialSearch}
                onChange={(e) => {
                  setMaterialSearch(e.target.value);
                  setShowResults(true);
                  setSelectedMaterialId("");
                }}
                onFocus={() => setShowResults(true)}
                placeholder="Search by code or details..."
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />

              {showResults && (
                <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                  {filteredMaterials.slice(0, 50).map((mat) => (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => {
                        setSelectedMaterialId(String(mat.id));
                        setMaterialSearch(`${mat.item_code} - ${mat.item_details}`);
                        setShowResults(false);
                      }}
                      className="block w-full px-3 py-2 text-left text-xs hover:bg-slate-100"
                    >
                      <span className="font-semibold text-slate-900">{mat.item_code}</span> -{" "}
                      <span className="text-slate-600">{mat.item_details}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600">Quantity</label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="0.00"
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm pr-10"
                />
                {selectedMaterial && (
                  <span className="absolute right-2 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-slate-400">
                    {selectedMaterial.unit}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddMaterial}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              + Add
            </button>
          </div>

          {/* Veneers Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-slate-100 uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Details</th>
                  <th className="px-3 py-2">Qty</th>
                  <th className="px-3 py-2">Unit</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {veneers.map((v) => (
                  <tr key={v.id}>
                    <td className="px-3 py-2 font-mono font-semibold">{v.code}</td>
                    <td className="px-3 py-2 text-slate-700">{v.name}</td>
                    <td className="px-3 py-2 font-bold">{v.quantity}</td>
                    <td className="px-3 py-2 text-slate-500">{v.unit}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveMaterial(v.id)}
                        className="text-red-600 hover:text-red-800 font-semibold"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ACTIONS */}
        <div className="flex justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-slate-900 px-6 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| BATCH EDIT MODAL COMPONENT
|--------------------------------------------------------------------------
*/
function BulkEditModal({ selectedIds, onClose, onSuccess }) {
  const [date, setDate] = useState("");
  const [employeeName, setEmployeeName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleBatchSave() {
    if (!date && !employeeName.trim()) {
      setError("Please specify at least a new Date or Employee Name to update.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const res = await fetch("/api/consumptions-batch", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          date: date || undefined,
          employeeName: employeeName.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to update selected entries.");
      }

      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="text-base font-bold text-slate-900">
            Batch Edit ({selectedIds.length} Entries)
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 font-bold">
            ✕
          </button>
        </div>

        <p className="text-xs text-slate-500">
          Fields left blank will keep their existing values across all selected entries.
        </p>

        {error && (
          <div className="rounded-lg bg-red-50 p-2 text-xs text-red-700 border border-red-200">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">New Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase text-slate-600">
              New Employee Name
            </label>
            <input
              type="text"
              value={employeeName}
              onChange={(e) => setEmployeeName(e.target.value)}
              placeholder="Leave empty to keep unchanged"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleBatchSave}
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Updating..." : "Apply to Selected"}
          </button>
        </div>
      </div>
    </div>
  );
}