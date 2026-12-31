import express from "express";
import pool from "../db.js";

const router = express.Router();

/*
|--------------------------------------------------------------------------
| GET UNIFIED ITEM TRACKING (Merges Machine Shop + Metal Dept by Order + Item)
|--------------------------------------------------------------------------
*/
router.get("/overview", async (req, res) => {
  try {
    // 1. Fetch all Machine Shop items
    const machineItemsRes = await pool.query(`
      SELECT
        si.id,
        si.order_number,
        si.item_number,
        si.item_name,
        si.quantity,
        si.carpenter_name,
        si.status,
        si.entry_at,
        si.completed_at
      FROM shop_items si
      ORDER BY si.entry_at DESC
    `);

    // 2. Fetch all Machine Shop logs
    const machineLogsRes = await pool.query(`
      SELECT
        ml.id,
        ml.shop_item_id,
        m.machine_name,
        ml.operator_name,
        ml.carpenter_name,
        ml.time_in,
        ml.time_out,
        ml.duration_minutes,
        ml.remarks
      FROM machine_logs ml
      INNER JOIN machines m ON m.id = ml.machine_id
      ORDER BY ml.time_in ASC
    `);

    // 3. Fetch all Metal Dept items (note: an order+item can have multiple parts)
    const metalItemsRes = await pool.query(`
      SELECT
        mi.id,
        mi.order_number,
        mi.item_number,
        mi.item_name,
        mi.item_part,
        mi.quantity,
        mi.status,
        mi.hold_remarks,
        mi.entry_at,
        mi.completed_at
      FROM metal_items mi
      ORDER BY mi.entry_at DESC
    `);

    // 4. Fetch all Metal Dept logs
    const metalLogsRes = await pool.query(`
      SELECT
        ml.id,
        ml.metal_item_id,
        ml.work_mode,
        COALESCE(m.machine_name, 'Manual Work') AS machine_name,
        ml.process_name,
        ml.time_in,
        ml.time_out,
        ml.duration_minutes,
        ml.remarks
      FROM metal_logs ml
      LEFT JOIN metal_machines m ON m.id = ml.machine_id
      ORDER BY ml.time_in ASC
    `);

    // Index logs by parent IDs
    const machineLogsByItemId = {};
    for (const log of machineLogsRes.rows) {
      if (!machineLogsByItemId[log.shop_item_id]) {
        machineLogsByItemId[log.shop_item_id] = [];
      }
      machineLogsByItemId[log.shop_item_id].push(log);
    }

    const metalLogsByItemId = {};
    for (const log of metalLogsRes.rows) {
      if (!metalLogsByItemId[log.metal_item_id]) {
        metalLogsByItemId[log.metal_item_id] = [];
      }
      metalLogsByItemId[log.metal_item_id].push(log);
    }

    // Merge map keyed by normalized "order_number::item_number"
    const mergedMap = new Map();

    function getOrCreateEntry(orderNumber, itemNumber, itemName, quantity, carpenterName) {
      const key = `${String(orderNumber).trim().toLowerCase()}::${String(itemNumber)
        .trim()
        .toLowerCase()}`;

      if (!mergedMap.has(key)) {
        mergedMap.set(key, {
          key,
          order_number: String(orderNumber).trim(),
          item_number: String(itemNumber).trim(),
          item_name: String(itemName || "").trim(),
          quantity: Number(quantity || 1),
          carpenter_name: String(carpenterName || "").trim(),
          machine_status: "Not Logged", // 'Running' | 'Completed' | 'Not Logged'
          metal_status: "Not Logged",   // 'Running' | 'On Hold' | 'Completed' | 'Not Logged'
          metal_parts: [],
          machine_minutes: 0,
          metal_minutes: 0,
          earliest_entry: null,
          processes: [],
        });
      }

      const entry = mergedMap.get(key);
      if (!entry.item_name && itemName) entry.item_name = String(itemName).trim();
      if (!entry.carpenter_name && carpenterName) {
        entry.carpenter_name = String(carpenterName).trim();
      }
      return entry;
    }

    // Populate Machine Shop records
    for (const si of machineItemsRes.rows) {
      const entry = getOrCreateEntry(
        si.order_number,
        si.item_number,
        si.item_name,
        si.quantity,
        si.carpenter_name
      );

      entry.machine_status = si.status; // 'Running' or 'Completed'
      if (si.quantity) entry.quantity = Number(si.quantity);

      if (si.entry_at) {
        const ts = new Date(si.entry_at).getTime();
        if (!entry.earliest_entry || ts < entry.earliest_entry) {
          entry.earliest_entry = ts;
        }
      }

      const logs = machineLogsByItemId[si.id] || [];
      for (const l of logs) {
        const mins = Number(l.duration_minutes || 0);
        entry.machine_minutes += mins;
        entry.processes.push({
          uid: `mach-${l.id}`,
          department: "Machine Shop",
          title: l.machine_name,
          subtitle: l.operator_name ? `Operator: ${l.operator_name}` : null,
          item_part: null,
          time_in: l.time_in,
          time_out: l.time_out,
          duration_minutes: l.duration_minutes,
          is_in_progress: !l.time_out,
          remarks: l.remarks,
        });
      }
    }

    // Populate Metal Department records (handles multiple parts per Order + Item)
    const metalStatusesByKey = {};

    for (const mi of metalItemsRes.rows) {
      const entry = getOrCreateEntry(
        mi.order_number,
        mi.item_number,
        mi.item_name,
        mi.quantity,
        ""
      );

      if (!metalStatusesByKey[entry.key]) {
        metalStatusesByKey[entry.key] = [];
      }
      metalStatusesByKey[entry.key].push(mi.status);

      entry.metal_parts.push({
        id: mi.id,
        item_part: mi.item_part,
        quantity: Number(mi.quantity || 1),
        status: mi.status,
        hold_remarks: mi.hold_remarks,
      });

      if (mi.entry_at) {
        const ts = new Date(mi.entry_at).getTime();
        if (!entry.earliest_entry || ts < entry.earliest_entry) {
          entry.earliest_entry = ts;
        }
      }

      const logs = metalLogsByItemId[mi.id] || [];
      for (const l of logs) {
        const mins = Number(l.duration_minutes || 0);
        entry.metal_minutes += mins;
        entry.processes.push({
          uid: `met-${l.id}`,
          department: "Metal Dept",
          title: l.machine_name,
          subtitle: l.process_name || null,
          item_part: mi.item_part,
          time_in: l.time_in,
          time_out: l.time_out,
          duration_minutes: l.duration_minutes,
          is_in_progress: !l.time_out,
          remarks: l.remarks,
        });
      }
    }

    // Finalize combined Metal status, Overall status, and chronological process sorting
    const unifiedItems = Array.from(mergedMap.values()).map((entry) => {
      const mStatuses = metalStatusesByKey[entry.key] || [];
      if (mStatuses.length > 0) {
        if (mStatuses.includes("Running")) {
          entry.metal_status = "Running";
        } else if (mStatuses.includes("On Hold")) {
          entry.metal_status = "On Hold";
        } else {
          entry.metal_status = "Completed";
        }
      }

      // Sort all processes across both departments chronologically by time_in
      entry.processes.sort((a, b) => new Date(a.time_in) - new Date(b.time_in));

      // Overall item status across shop
      const hasOpenProcess = entry.processes.some((p) => p.is_in_progress);
      let overall_status = "Completed";
      if (
        entry.machine_status === "Running" ||
        entry.metal_status === "Running" ||
        hasOpenProcess
      ) {
        overall_status = "Running";
      } else if (entry.metal_status === "On Hold") {
        overall_status = "On Hold";
      }

      return {
        ...entry,
        overall_status,
        total_minutes: entry.machine_minutes + entry.metal_minutes,
      };
    });

    // Sort items by most recent activity / entry first
    unifiedItems.sort((a, b) => (b.earliest_entry || 0) - (a.earliest_entry || 0));

    res.json({ success: true, items: unifiedItems });
  } catch (error) {
    console.error("Failed to fetch unified item tracking:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;