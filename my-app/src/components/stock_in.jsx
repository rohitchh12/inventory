import { useState, useEffect, useMemo } from "react";
import "../index.css";

const PAGE_SIZE = 15;

export default function StockIn() {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filter states
  const [selectedGroup, setSelectedGroup] = useState("");
  const [materialSearch, setMaterialSearch] = useState("");
  const [afterDate, setAfterDate] = useState("");
  const [beforeDate, setBeforeDate] = useState("");

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError("");

        const res = await fetch("/api/stock_in");
        const result1 = await res.json();

        if (!res.ok || !result1.success) {
          throw new Error(
            result1.error || result1.message || "Failed to load stock in records"
          );
        }

        setMaterials(result1.data || []);
      } catch (err) {
        console.error("Failed to load stock in:", err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  // Extract distinct sorted material groups
  const materialGroups = useMemo(() => {
    const groups = new Set();
    materials.forEach((item) => {
      if (item.group && item.group.trim()) {
        groups.add(item.group.trim());
      }
    });
    return Array.from(groups).sort((a, b) => a.localeCompare(b));
  }, [materials]);

  // Apply all filters
  const filteredMaterials = useMemo(() => {
    const query = materialSearch.toLowerCase().trim();

    return materials.filter((item) => {
      // 1. Material Group filter
      if (selectedGroup && (item.group || "").trim() !== selectedGroup) {
        return false;
      }

      // 2. Material Name or Code filter
      if (query) {
        const nameMatch = (item.mname || "").toLowerCase().includes(query);
        const codeMatch = (item.itemCode || "").toLowerCase().includes(query);
        if (!nameMatch && !codeMatch) {
          return false;
        }
      }

      // Normalize item date to YYYY-MM-DD for reliable string comparison
      const itemDateStr = item.indate ? String(item.indate).slice(0, 10) : "";

      // 3. On or After date filter
      if (afterDate && (!itemDateStr || itemDateStr < afterDate)) {
        return false;
      }

      // 4. On or Before date filter
      if (beforeDate && (!itemDateStr || itemDateStr > beforeDate)) {
        return false;
      }

      return true;
    });
  }, [materials, selectedGroup, materialSearch, afterDate, beforeDate]);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedGroup, materialSearch, afterDate, beforeDate]);

  const totalPages = Math.max(1, Math.ceil(filteredMaterials.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedMaterials = useMemo(() => {
    const startIndex = (safePage - 1) * PAGE_SIZE;
    return filteredMaterials.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredMaterials, safePage]);

  const hasActiveFilters =
    Boolean(selectedGroup) ||
    Boolean(materialSearch.trim()) ||
    Boolean(afterDate) ||
    Boolean(beforeDate);

  function handleResetFilters() {
    setSelectedGroup("");
    setMaterialSearch("");
    setAfterDate("");
    setBeforeDate("");
    setCurrentPage(1);
  }

  const inputClass =
    "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200";

  const labelClass =
    "text-xs font-semibold uppercase tracking-wide text-slate-600";

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Stock In</h2>
          <p className="mt-1 text-sm text-slate-500">
            View all incoming material stock movements and entries.
          </p>
        </div>

        <div className="text-xs font-medium text-slate-500">
          Showing{" "}
          <span className="font-semibold text-slate-800">
            {filteredMaterials.length}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-slate-800">
            {materials.length}
          </span>{" "}
          entries
        </div>
      </div>

      {/* Filters Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          {/* Material Group */}
          <div>
            <label className={labelClass}>Material Group</label>
            <select
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              className={inputClass}
            >
              <option value="">All Groups</option>
              {materialGroups.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          </div>

          {/* Material Name / Code */}
          <div>
            <label className={labelClass}>Material Name / Code</label>
            <input
              type="text"
              value={materialSearch}
              onChange={(e) => setMaterialSearch(e.target.value)}
              placeholder="Search name or code..."
              className={inputClass}
            />
          </div>

          {/* After Date (From) */}
          <div>
            <label className={labelClass}>From Date (After)</label>
            <input
              type="date"
              value={afterDate}
              onChange={(e) => setAfterDate(e.target.value)}
              className={inputClass}
            />
          </div>

          {/* Before Date (To) */}
          <div>
            <label className={labelClass}>To Date (Before)</label>
            <input
              type="date"
              value={beforeDate}
              onChange={(e) => setBeforeDate(e.target.value)}
              className={inputClass}
            />
          </div>

          {/* Reset Button */}
          <div>
            <button
              type="button"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Stock In Table Card (Contained Scroll Window + Pagination) */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
          <h3 className="font-semibold text-slate-900">Stock In Records</h3>
          <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-medium text-slate-600">
            Page {safePage} of {totalPages}
          </span>
        </div>

        {loading ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            Loading stock in records...
          </div>
        ) : filteredMaterials.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            {hasActiveFilters
              ? "No stock in records match your filters."
              : "No stock in records found."}
          </div>
        ) : (
          <>
            {/* Scrollable Fixed-Height Table Window */}
            <div className="max-h-[540px] overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 shadow-sm">
                  <tr className="border-b border-slate-200 text-left">
                    <th className="px-4 py-3 font-semibold text-slate-600">
                      S.No.
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600">
                      Group
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600">
                      Material Code
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600">
                      Material Name
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600">
                      Unit
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-slate-600">
                      Quantity
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-slate-600">
                      Movement Date
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedMaterials.map((item, index) => {
                    const serialNumber = (safePage - 1) * PAGE_SIZE + index + 1;

                    return (
                      <tr
                        key={item.id || serialNumber}
                        className="hover:bg-slate-50"
                      >
                        <td className="px-4 py-3 text-slate-500">
                          {serialNumber}
                        </td>
                        <td className="px-4 py-3">
                          {item.group ? (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {item.group}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {item.itemCode}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {item.mname}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {item.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900">
                          {Number(item.quantity || 0).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500">
                          {item.indate
                            ? new Date(
                                `${String(item.indate).slice(0, 10)}T00:00:00`
                              ).toLocaleDateString("en-GB")
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3 sm:flex-row">
              <p className="text-xs text-slate-600">
                Showing{" "}
                <span className="font-semibold text-slate-900">
                  {(safePage - 1) * PAGE_SIZE + 1}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-slate-900">
                  {Math.min(safePage * PAGE_SIZE, filteredMaterials.length)}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-slate-900">
                  {filteredMaterials.length}
                </span>{" "}
                entries
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage(1)}
                  disabled={safePage === 1}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  First
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Prev
                </button>

                <span className="px-2 text-xs font-semibold text-slate-700">
                  {safePage} / {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={safePage === totalPages}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={safePage === totalPages}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Last
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}