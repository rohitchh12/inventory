import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  NavLink,
  useLocation,
} from "react-router-dom";

import Veneer from "./components/veneer.jsx";
import Consumption from "./components/consumption.jsx";
import Stock from "./components/Stock.jsx";
import Stockin from "./components/stock_in.jsx";

import UnifiedItemTracking from "./components/item-tracking/UnifiedItemTracking.jsx";

import LiveShopBoard from "./components/machine-tracking/LiveShopBoard.jsx";
import DiaryEntryForm from "./components/machine-tracking/DiaryEntryForm.jsx";
import ItemHistory from "./components/machine-tracking/ItemHistory.jsx";
import MachineHistory from "./components/machine-tracking/MachineHistory.jsx";

import LiveMetalBoard from "./components/metal-tracking/LiveMetalBoard.jsx";
import MetalProcessEntry from "./components/metal-tracking/MetalProcessEntry.jsx";
import MetalItemHistory from "./components/metal-tracking/MetalItemHistory.jsx";
import MetalMachineHistory from "./components/metal-tracking/MetalMachineHistory.jsx";

function HeaderNav() {
  const location = useLocation();
  const isTrackingSection = location.pathname.startsWith("/tracking");
  const isMachineSub = location.pathname.startsWith("/tracking/machines");
  const isMetalSub = location.pathname.startsWith("/tracking/metal");
  const isInventorySection = !isTrackingSection;

  const subLinkClass = ({ isActive }) =>
    `rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
      isActive
        ? "bg-white text-slate-900 shadow-sm"
        : "text-slate-600 hover:text-slate-900"
    }`;

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8 space-y-3">
        {/* ROW 1: BRAND + TOP-LEVEL PARENT SWITCHER (INVENTORY vs ITEM TRACKING) */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-500">
                Inventory Management
              </h1>
              <p className="text-2xl font-bold text-slate-900">
                {isTrackingSection ? "Item Tracking" : "Material Management"}
              </p>
            </div>

            {/* 2 Main Parent Modules */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-200 p-1">
              <NavLink
                to="/veneer"
                className={`rounded-md px-4 py-1.5 text-xs font-bold uppercase tracking-wide transition ${
                  isInventorySection
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Inventory
              </NavLink>
              <NavLink
                to="/tracking"
                className={`rounded-md px-4 py-1.5 text-xs font-bold uppercase tracking-wide transition ${
                  isTrackingSection
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Item Tracking
              </NavLink>
            </div>
          </div>

          {/* Inventory Sub-Nav (when Inventory is active) */}
          {isInventorySection && (
            <nav className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200 p-1">
              <NavLink to="/veneer" className={subLinkClass}>
                Entry
              </NavLink>
              <NavLink to="/consumption" className={subLinkClass}>
                Consumption List
              </NavLink>
              <NavLink to="/stock" className={subLinkClass}>
                Stock
              </NavLink>
            </nav>
          )}
        </div>

        {/* ROW 2: ITEM TRACKING NAVIGATION (Overview + Direct Links to Machine Shop & Metal Dept) */}
        {isTrackingSection && (
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
            {/* Primary Tracking Switcher */}
            <nav className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
              <NavLink to="/tracking" end className={subLinkClass}>
                All Items Overview
              </NavLink>
              <NavLink
                to="/tracking/machines/live"
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                  isMachineSub
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                Machine Tracking
              </NavLink>
              <NavLink
                to="/tracking/metal/live"
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                  isMetalSub
                    ? "bg-purple-700 text-white shadow-sm"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                Metal Dept
              </NavLink>
            </nav>

            {/* Department-Specific Sub-Tabs when drilled into Machine or Metal */}
            {isMachineSub && (
              <nav className="flex flex-wrap items-center gap-1 rounded-lg border border-indigo-100 bg-indigo-50/70 p-1">
                <NavLink to="/tracking/machines/live" className={subLinkClass}>
                  Live Shop
                </NavLink>
                <NavLink to="/tracking/machines/entry" className={subLinkClass}>
                  Diary Entry
                </NavLink>
                <NavLink to="/tracking/machines/item-history" className={subLinkClass}>
                  Item History
                </NavLink>
                <NavLink to="/tracking/machines/machine-history" className={subLinkClass}>
                  Machines
                </NavLink>
              </nav>
            )}

            {isMetalSub && (
              <nav className="flex flex-wrap items-center gap-1 rounded-lg border border-purple-100 bg-purple-50/70 p-1">
                <NavLink to="/tracking/metal/live" className={subLinkClass}>
                  Live Metal
                </NavLink>
                <NavLink to="/tracking/metal/entry" className={subLinkClass}>
                  Process Entry
                </NavLink>
                <NavLink to="/tracking/metal/item-history" className={subLinkClass}>
                  Item History
                </NavLink>
                <NavLink to="/tracking/metal/machines" className={subLinkClass}>
                  Machines & Manual
                </NavLink>
              </nav>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50">
        <HeaderNav />

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Routes>
            {/* Inventory Routes */}
            <Route path="/veneer" element={<Veneer />} />
            <Route path="/consumption" element={<Consumption />} />
            <Route path="/stock" element={<Stock />} />
            <Route path="/stock_in" element={<Stockin />} />

            {/* Master Item Tracking Overview */}
            <Route path="/tracking" element={<UnifiedItemTracking />} />

            {/* Machine Tracking Sub-Routes */}
            <Route path="/tracking/machines/live" element={<LiveShopBoard />} />
            <Route path="/tracking/machines/entry" element={<DiaryEntryForm />} />
            <Route path="/tracking/machines/item-history" element={<ItemHistory />} />
            <Route path="/tracking/machines/machine-history" element={<MachineHistory />} />

            {/* Metal Department Sub-Routes */}
            <Route path="/tracking/metal/live" element={<LiveMetalBoard />} />
            <Route path="/tracking/metal/entry" element={<MetalProcessEntry />} />
            <Route path="/tracking/metal/item-history" element={<MetalItemHistory />} />
            <Route path="/tracking/metal/machines" element={<MetalMachineHistory />} />

            {/* Backwards-compatible redirects if old URLs are bookmarked */}
            <Route path="/machines/*" element={<Navigate to="/tracking/machines/live" replace />} />
            <Route path="/metal/*" element={<Navigate to="/tracking/metal/live" replace />} />

            {/* Defaults */}
            <Route path="/" element={<Navigate to="/veneer" replace />} />
            <Route path="*" element={<Navigate to="/veneer" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;