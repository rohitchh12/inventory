import express from "express";
import pool from "../db.js";

const router = express.Router();

/*
|--------------------------------------------------------------------------
| HELPER: Format Date as Local Wall-Clock Timestamp (Prevents UTC -5:30 shift)
|--------------------------------------------------------------------------
*/
function toLocalSqlTimestamp(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return null;

  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/*
|--------------------------------------------------------------------------
| HELPER: Time & Duration Resolver (Supports In-Progress when allowOpen=true)
|--------------------------------------------------------------------------
*/
function resolveTimes({ timeIn, timeOut, durationMinutes }, { allowOpen = false } = {}) {
  const hasIn = Boolean(timeIn);
  const hasOut = Boolean(timeOut);
  const dur =
    durationMinutes !== undefined && durationMinutes !== null && durationMinutes !== ""
      ? Number(durationMinutes)
      : null;

  if (dur !== null && (isNaN(dur) || dur <= 0)) {
    return { error: "Hours/Duration must be greater than 0." };
  }

  // Case 1: Start Time only (In-Progress process)
  if (allowOpen && hasIn && !hasOut && dur === null) {
    const start = new Date(timeIn);
    if (isNaN(start.getTime())) {
      return { error: "Invalid Process Start Time format." };
    }
    return {
      timeIn: toLocalSqlTimestamp(start),
      timeOut: null,
      durationMinutes: null,
      isOpen: true,
    };
  }

  // Case 2: Start Time + End Time
  if (hasIn && hasOut) {
    const start = new Date(timeIn);
    const end = new Date(timeOut);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return { error: "Invalid Start Time or End Time format." };
    }
    const diffMins = Math.round((end.getTime() - start.getTime()) / 60000);
    if (diffMins <= 0) {
      return { error: "End Time must be after Start Time." };
    }
    return {
      timeIn: toLocalSqlTimestamp(start),
      timeOut: toLocalSqlTimestamp(end),
      durationMinutes: diffMins,
      isOpen: false,
    };
  }

  // Case 3: Start Time + Duration
  if (hasIn && dur !== null && dur > 0) {
    const start = new Date(timeIn);
    if (isNaN(start.getTime())) {
      return { error: "Invalid Start Time format." };
    }
    const end = new Date(start.getTime() + dur * 60000);
    return {
      timeIn: toLocalSqlTimestamp(start),
      timeOut: toLocalSqlTimestamp(end),
      durationMinutes: Math.round(dur),
      isOpen: false,
    };
  }

  // Case 4: End Time + Duration
  if (hasOut && dur !== null && dur > 0) {
    const end = new Date(timeOut);
    if (isNaN(end.getTime())) {
      return { error: "Invalid End Time format." };
    }
    const start = new Date(end.getTime() - dur * 60000);
    return {
      timeIn: toLocalSqlTimestamp(start),
      timeOut: toLocalSqlTimestamp(end),
      durationMinutes: Math.round(dur),
      isOpen: false,
    };
  }

  return {
    error: allowOpen
      ? "Provide Process Start Time (and optionally Hours Taken)."
      : "Provide Hours Process Took (or End Time).",
  };
}

/*
|--------------------------------------------------------------------------
| 1. GET ACTIVE METAL MACHINES + MANUAL WORK SUMMARY
|--------------------------------------------------------------------------
*/
router.get("/list", async (req, res) => {
  try {
    const machinesRes = await pool.query(`
      SELECT
        m.id,
        m.machine_name,
        m.is_active,
        COUNT(ml.id)::int AS total_runs,
        COALESCE(SUM(ml.duration_minutes), 0)::int AS total_minutes
      FROM metal_machines m
      LEFT JOIN metal_logs ml
        ON ml.machine_id = m.id AND ml.work_mode = 'Machine'
      WHERE m.is_active = TRUE
      GROUP BY m.id, m.machine_name, m.is_active
      ORDER BY m.id ASC
    `);

    const manualRes = await pool.query(`
      SELECT
        COUNT(id)::int AS total_runs,
        COALESCE(SUM(duration_minutes), 0)::int AS total_minutes
      FROM metal_logs
      WHERE work_mode = 'Manual'
    `);

    res.json({
      success: true,
      machines: machinesRes.rows,
      manualSummary: manualRes.rows[0] || { total_runs: 0, total_minutes: 0 },
    });
  } catch (error) {
    console.error("Failed to fetch metal machines:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 2. GET METAL ITEMS (Active [Running + On Hold], Completed, or All)
|--------------------------------------------------------------------------
*/
router.get("/items", async (req, res) => {
  try {
    const { status, orderNo, itemNo, itemPart } = req.query;

    const conditions = [];
    const values = [];

    if (status === "Active") {
      conditions.push(`mi.status IN ('Running', 'On Hold')`);
    } else if (status === "Running" || status === "On Hold" || status === "Completed") {
      values.push(status);
      conditions.push(`mi.status = $${values.length}`);
    }

    if (orderNo && orderNo.trim()) {
      values.push(`%${orderNo.trim()}%`);
      conditions.push(`mi.order_number ILIKE $${values.length}`);
    }

    if (itemNo && itemNo.trim()) {
      values.push(`%${itemNo.trim()}%`);
      conditions.push(`mi.item_number ILIKE $${values.length}`);
    }

    if (itemPart && itemPart.trim()) {
      values.push(`%${itemPart.trim()}%`);
      conditions.push(`mi.item_part ILIKE $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const itemsResult = await pool.query(
      `
      SELECT
        mi.id,
        mi.order_number,
        mi.item_number,
        mi.item_name,
        mi.item_part,
        mi.quantity,
        mi.status,
        mi.hold_remarks,
        mi.held_at,
        mi.entry_at,
        mi.completed_at,
        mi.updated_at,
        COALESCE(SUM(ml.duration_minutes), 0)::int AS total_work_minutes,
        EXTRACT(EPOCH FROM (COALESCE(mi.completed_at, NOW()) - mi.entry_at)) / 60 AS dept_stay_minutes
      FROM metal_items mi
      LEFT JOIN metal_logs ml ON ml.metal_item_id = mi.id
      ${whereClause}
      GROUP BY mi.id
      ORDER BY
        CASE WHEN mi.status = 'On Hold' THEN 1 ELSE 0 END ASC,
        mi.entry_at DESC
      `,
      values
    );

    if (itemsResult.rows.length === 0) {
      return res.json({ success: true, items: [] });
    }

    const itemIds = itemsResult.rows.map((r) => r.id);

    const logsResult = await pool.query(
      `
      SELECT
        ml.id,
        ml.metal_item_id,
        ml.work_mode,
        ml.machine_id,
        COALESCE(m.machine_name, 'Manual Work') AS machine_name,
        ml.process_name,
        ml.time_in,
        ml.time_out,
        ml.duration_minutes,
        ml.remarks,
        ml.created_at
      FROM metal_logs ml
      LEFT JOIN metal_machines m ON m.id = ml.machine_id
      WHERE ml.metal_item_id = ANY($1::int[])
      ORDER BY ml.time_in ASC
      `,
      [itemIds]
    );

    const logsByItem = {};
    for (const log of logsResult.rows) {
      if (!logsByItem[log.metal_item_id]) {
        logsByItem[log.metal_item_id] = [];
      }
      logsByItem[log.metal_item_id].push(log);
    }

    const items = itemsResult.rows.map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      dept_stay_minutes: Math.max(0, Math.round(Number(item.dept_stay_minutes || 0))),
      logs: logsByItem[item.id] || [],
    }));

    res.json({ success: true, items });
  } catch (error) {
    console.error("Failed to fetch metal items:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 3. CREATE METAL ENTRY GATE ITEM
|--------------------------------------------------------------------------
*/
router.post("/items", async (req, res) => {
  try {
    const { orderNumber, itemNumber, itemName, itemPart, quantity, entryAt } = req.body;

    const cleanOrder = String(orderNumber || "").trim();
    const cleanItem = String(itemNumber || "").trim();
    const cleanItemName = String(itemName || "").trim();
    const cleanPart = String(itemPart || "").trim();
    const cleanQty = quantity !== undefined && quantity !== "" ? Number(quantity) : 1;

    if (!cleanOrder || !cleanItem || !cleanItemName || !cleanPart) {
      return res.status(400).json({
        success: false,
        message: "Order Number, Item Number, Item Name, and Item Part are required.",
      });
    }

    if (isNaN(cleanQty) || cleanQty <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be greater than 0.",
      });
    }

    const entryTimestamp = toLocalSqlTimestamp(entryAt || new Date());
    if (!entryTimestamp) {
      return res.status(400).json({
        success: false,
        message: "Invalid Login Date/Time format.",
      });
    }

    const result = await pool.query(
      `
      INSERT INTO metal_items (order_number, item_number, item_name, item_part, quantity, entry_at, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'Running')
      RETURNING *
      `,
      [cleanOrder, cleanItem, cleanItemName, cleanPart, cleanQty, entryTimestamp]
    );

    res.status(201).json({
      success: true,
      message: "Item logged into Metal Department.",
      item: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This Order + Item + Part combination is already logged in the Metal Department.",
      });
    }
    console.error("Failed to create metal item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 4. UPDATE METAL ITEM
|--------------------------------------------------------------------------
*/
router.put("/items/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      orderNumber,
      itemNumber,
      itemName,
      itemPart,
      quantity,
      entryAt,
      completedAt,
      status,
      holdRemarks,
    } = req.body;

    const cleanOrder = String(orderNumber || "").trim();
    const cleanItem = String(itemNumber || "").trim();
    const cleanItemName = String(itemName || "").trim();
    const cleanPart = String(itemPart || "").trim();
    const cleanQty = quantity !== undefined && quantity !== "" ? Number(quantity) : 1;

    if (!cleanOrder || !cleanItem || !cleanItemName || !cleanPart || !entryAt) {
      return res.status(400).json({
        success: false,
        message:
          "Order Number, Item Number, Item Name, Item Part, and Login Date/Time are required.",
      });
    }

    const cleanEntryAt = toLocalSqlTimestamp(entryAt);
    if (!cleanEntryAt) {
      return res.status(400).json({
        success: false,
        message: "Invalid Login Date/Time format.",
      });
    }

    const nextStatus =
      status === "Completed" ? "Completed" : status === "On Hold" ? "On Hold" : "Running";
    const isOnHold = nextStatus === "On Hold";
    const nextCompletedAt =
      nextStatus === "Completed" ? toLocalSqlTimestamp(completedAt || new Date()) : null;
    const nextHoldRemarks =
      isOnHold ? String(holdRemarks || "").trim() || null : null;

    const result = await pool.query(
      `
      UPDATE metal_items
      SET
        order_number = $1,
        item_number = $2,
        item_name = $3,
        item_part = $4,
        quantity = $5,
        entry_at = $6,
        status = $7,
        completed_at = $8,
        hold_remarks = $9,
        held_at = CASE WHEN $11::boolean THEN COALESCE(held_at, CURRENT_TIMESTAMP) ELSE NULL END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $10
      RETURNING *
      `,
      [
        cleanOrder,
        cleanItem,
        cleanItemName,
        cleanPart,
        cleanQty,
        cleanEntryAt,
        nextStatus,
        nextCompletedAt,
        nextHoldRemarks,
        id,
        isOnHold,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Metal item not found." });
    }

    res.json({ success: true, message: "Metal item updated.", item: result.rows[0] });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Another record already uses this Order + Item + Part combination.",
      });
    }
    console.error("Failed to update metal item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 4B. PUT ITEM ON HOLD WITH REMARKS
|--------------------------------------------------------------------------
*/
router.put("/items/:id/hold", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const cleanRemarks = String(req.body.holdRemarks || "").trim();

    if (!cleanRemarks) {
      return res.status(400).json({
        success: false,
        message: "Please enter remarks explaining why this item is being put on hold.",
      });
    }

    const result = await pool.query(
      `
      UPDATE metal_items
      SET
        status = 'On Hold',
        hold_remarks = $1,
        held_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
      `,
      [cleanRemarks, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Metal item not found." });
    }

    res.json({
      success: true,
      message: "Item placed on hold.",
      item: result.rows[0],
    });
  } catch (error) {
    console.error("Failed to put metal item on hold:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 4C. RESUME ITEM FROM HOLD BACK TO RUNNING
|--------------------------------------------------------------------------
*/
router.put("/items/:id/resume", async (req, res) => {
  try {
    const id = Number(req.params.id);

    const result = await pool.query(
      `
      UPDATE metal_items
      SET
        status = 'Running',
        hold_remarks = NULL,
        held_at = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Metal item not found." });
    }

    res.json({
      success: true,
      message: "Item resumed and active in Metal Department.",
      item: result.rows[0],
    });
  } catch (error) {
    console.error("Failed to resume metal item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 5. MARK ITEM COMPLETED (Blocks if any process is still In Progress)
|--------------------------------------------------------------------------
*/
router.put("/items/:id/complete", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { completedAt } = req.body;

    // Prevent completing item if a process is still open / in progress
    const openLogCheck = await pool.query(
      `SELECT id FROM metal_logs WHERE metal_item_id = $1 AND time_out IS NULL LIMIT 1`,
      [id]
    );

    if (openLogCheck.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message:
          "This item has an in-progress process without hours logged. Finish that process first before marking the item complete.",
      });
    }

    let finishTime;

    if (completedAt) {
      finishTime = toLocalSqlTimestamp(completedAt);
    } else {
      const lastLogRes = await pool.query(
        `SELECT MAX(time_out) AS last_time_out FROM metal_logs WHERE metal_item_id = $1`,
        [id]
      );
      const lastTimeOut = lastLogRes.rows[0]?.last_time_out;
      finishTime = toLocalSqlTimestamp(lastTimeOut || new Date());
    }

    if (!finishTime) {
      return res.status(400).json({
        success: false,
        message: "Invalid Completion Date/Time format.",
      });
    }

    const result = await pool.query(
      `
      UPDATE metal_items
      SET
        status = 'Completed',
        completed_at = $1,
        hold_remarks = NULL,
        held_at = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
      `,
      [finishTime, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Metal item not found." });
    }

    res.json({
      success: true,
      message: "Metal item marked as completed.",
      item: result.rows[0],
    });
  } catch (error) {
    console.error("Failed to mark metal item completed:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 5B. REOPEN COMPLETED ITEM BACK TO LIVE METAL BOARD
|--------------------------------------------------------------------------
*/
router.put("/items/:id/reopen", async (req, res) => {
  try {
    const id = Number(req.params.id);

    const result = await pool.query(
      `
      UPDATE metal_items
      SET
        status = 'Running',
        completed_at = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Metal item not found." });
    }

    res.json({
      success: true,
      message: "Item reopened and moved back to Live Metal Board.",
      item: result.rows[0],
    });
  } catch (error) {
    console.error("Failed to reopen metal item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 6. DELETE METAL ITEM
|--------------------------------------------------------------------------
*/
router.delete("/items/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = await pool.query(`DELETE FROM metal_items WHERE id = $1 RETURNING id`, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Metal item not found." });
    }

    res.json({ success: true, message: "Metal item and its process logs deleted." });
  } catch (error) {
    console.error("Failed to delete metal item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 7. CREATE METAL PROCESS LOG (Supports In-Progress when Hours/End omitted)
|--------------------------------------------------------------------------
*/
router.post("/logs", async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      workMode,
      machineId,
      processName,
      orderNumber,
      itemNumber,
      itemName,
      itemPart,
      quantity,
      timeIn,
      timeOut,
      durationMinutes,
      remarks,
    } = req.body;

    const cleanMode = workMode === "Manual" ? "Manual" : "Machine";
    const cleanOrder = String(orderNumber || "").trim();
    const cleanItem = String(itemNumber || "").trim();
    const cleanItemName = String(itemName || "").trim();
    const cleanPart = String(itemPart || "").trim();
    const cleanProcess = processName ? String(processName).trim() : null;
    const cleanRemarks = remarks ? String(remarks).trim() : null;
    const cleanQty = quantity !== undefined && quantity !== "" ? Number(quantity) : 1;

    if (!cleanOrder || !cleanItem || !cleanPart) {
      return res.status(400).json({
        success: false,
        message: "Order No., Item No., and Item Part are required.",
      });
    }

    if (cleanMode === "Machine" && !machineId) {
      return res.status(400).json({
        success: false,
        message: "Please select a Machine or switch to Manual Work.",
      });
    }

    if (cleanMode === "Manual" && !cleanProcess) {
      return res.status(400).json({
        success: false,
        message: "Process is required when Manual Work is selected.",
      });
    }

    // Allow open/in-progress entry when only timeIn is provided
    const calculated = resolveTimes({ timeIn, timeOut, durationMinutes }, { allowOpen: true });
    if (calculated.error) {
      return res.status(400).json({ success: false, message: calculated.error });
    }

    await client.query("BEGIN");

    const itemCheck = await client.query(
      `
      SELECT id, item_name, status
      FROM metal_items
      WHERE LOWER(TRIM(order_number)) = LOWER(TRIM($1))
        AND LOWER(TRIM(item_number)) = LOWER(TRIM($2))
        AND LOWER(TRIM(item_part)) = LOWER(TRIM($3))
      LIMIT 1
      `,
      [cleanOrder, cleanItem, cleanPart]
    );

    let metalItemId;
    let existingStatus = null;
    const resolvedMachineId = cleanMode === "Machine" ? Number(machineId) : null;

    if (itemCheck.rows.length > 0) {
      const existing = itemCheck.rows[0];
      metalItemId = existing.id;
      existingStatus = existing.status;

      if (!existing.item_name && cleanItemName) {
        await client.query(
          `UPDATE metal_items SET item_name = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
          [cleanItemName, metalItemId]
        );
      }

      // Duplicate Guard (checks exact start time if open, or time overlap if closed)
      const dupCheck = calculated.isOpen
        ? await client.query(
            `
            SELECT *
            FROM metal_logs
            WHERE metal_item_id = $1
              AND work_mode = $2
              AND COALESCE(machine_id, 0) = COALESCE($3, 0)
              AND COALESCE(LOWER(TRIM(process_name)), '') = COALESCE(LOWER(TRIM($4)), '')
              AND time_in = $5::timestamp
              AND time_out IS NULL
            LIMIT 1
            `,
            [metalItemId, cleanMode, resolvedMachineId, cleanProcess, calculated.timeIn]
          )
        : await client.query(
            `
            SELECT *
            FROM metal_logs
            WHERE metal_item_id = $1
              AND work_mode = $2
              AND COALESCE(machine_id, 0) = COALESCE($3, 0)
              AND COALESCE(LOWER(TRIM(process_name)), '') = COALESCE(LOWER(TRIM($4)), '')
              AND time_out IS NOT NULL
              AND time_in < $6::timestamp
              AND time_out > $5::timestamp
            LIMIT 1
            `,
            [
              metalItemId,
              cleanMode,
              resolvedMachineId,
              cleanProcess,
              calculated.timeIn,
              calculated.timeOut,
            ]
          );

      if (dupCheck.rows.length > 0) {
        await client.query("COMMIT");
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: "Duplicate process entry already exists — skipped.",
          log: dupCheck.rows[0],
        });
      }
    } else {
      if (!cleanItemName) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          success: false,
          message: "This is a new item/part not yet in the Entry Gate. Item Name is required.",
        });
      }

      const newGateItem = await client.query(
        `
        INSERT INTO metal_items (order_number, item_number, item_name, item_part, quantity, entry_at, status)
        VALUES ($1, $2, $3, $4, $5, $6, 'Running')
        RETURNING id
        `,
        [
          cleanOrder,
          cleanItem,
          cleanItemName,
          cleanPart,
          isNaN(cleanQty) || cleanQty <= 0 ? 1 : cleanQty,
          calculated.timeIn,
        ]
      );
      metalItemId = newGateItem.rows[0].id;
    }

    const logInsert = await client.query(
      `
      INSERT INTO metal_logs (
        metal_item_id,
        work_mode,
        machine_id,
        process_name,
        time_in,
        time_out,
        duration_minutes,
        remarks
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
      `,
      [
        metalItemId,
        cleanMode,
        resolvedMachineId,
        cleanProcess,
        calculated.timeIn,
        calculated.timeOut,
        calculated.durationMinutes,
        cleanRemarks,
      ]
    );

    if (existingStatus === "Completed" && !calculated.isOpen) {
      await client.query(
        `
        UPDATE metal_items
        SET
          completed_at = (
            SELECT MAX(time_out) FROM metal_logs WHERE metal_item_id = $1
          ),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        `,
        [metalItemId]
      );
    } else {
      await client.query(
        `UPDATE metal_items SET updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [metalItemId]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      duplicate: false,
      message: calculated.isOpen
        ? "Process started & logged as In Progress."
        : existingStatus === "Completed"
        ? "Process entry saved and item completion date updated."
        : "Metal process entry saved.",
      log: logInsert.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Failed to create metal log:", error);
    res.status(500).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| 7B. COMPLETE AN IN-PROGRESS PROCESS (Requires Hours Taken or End Time)
|--------------------------------------------------------------------------
*/
router.put("/logs/:id/complete", async (req, res) => {
  const client = await pool.connect();

  try {
    const logId = Number(req.params.id);
    const { durationMinutes, timeOut, remarks } = req.body;

    const existingRes = await client.query(`SELECT * FROM metal_logs WHERE id = $1`, [logId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Process log not found." });
    }

    const existingLog = existingRes.rows[0];

    const calculated = resolveTimes(
      {
        timeIn: existingLog.time_in,
        timeOut: timeOut || null,
        durationMinutes,
      },
      { allowOpen: false }
    );

    if (calculated.error) {
      return res.status(400).json({ success: false, message: calculated.error });
    }

    await client.query("BEGIN");

    const updatedRes = await client.query(
      `
      UPDATE metal_logs
      SET
        time_out = $1,
        duration_minutes = $2,
        remarks = COALESCE($3, remarks),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *
      `,
      [
        calculated.timeOut,
        calculated.durationMinutes,
        remarks !== undefined && String(remarks).trim() !== "" ? String(remarks).trim() : null,
        logId,
      ]
    );

    const updatedLog = updatedRes.rows[0];

    await client.query(
      `
      UPDATE metal_items
      SET
        completed_at = COALESCE(
          (SELECT MAX(time_out) FROM metal_logs WHERE metal_item_id = $1),
          completed_at
        ),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND status = 'Completed'
      `,
      [updatedLog.metal_item_id]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Process marked as finished.",
      log: updatedLog,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Failed to complete metal process:", error);
    res.status(500).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| 8. GET LOGS BY MACHINE OR MANUAL WORK ('manual' for Manual Work)
|--------------------------------------------------------------------------
*/
router.get("/logs/by-machine/:target", async (req, res) => {
  try {
    const { target } = req.params;
    const isManual = target === "manual";

    const query = isManual
      ? `
      SELECT
        ml.id,
        ml.metal_item_id,
        ml.work_mode,
        ml.machine_id,
        'Manual Work' AS machine_name,
        ml.process_name,
        mi.order_number,
        mi.item_number,
        mi.item_name,
        mi.item_part,
        mi.quantity,
        mi.status AS item_status,
        ml.time_in,
        ml.time_out,
        ml.duration_minutes,
        ml.remarks,
        ml.created_at
      FROM metal_logs ml
      INNER JOIN metal_items mi ON mi.id = ml.metal_item_id
      WHERE ml.work_mode = 'Manual'
      ORDER BY ml.time_in DESC
      `
      : `
      SELECT
        ml.id,
        ml.metal_item_id,
        ml.work_mode,
        ml.machine_id,
        m.machine_name,
        ml.process_name,
        mi.order_number,
        mi.item_number,
        mi.item_name,
        mi.item_part,
        mi.quantity,
        mi.status AS item_status,
        ml.time_in,
        ml.time_out,
        ml.duration_minutes,
        ml.remarks,
        ml.created_at
      FROM metal_logs ml
      INNER JOIN metal_items mi ON mi.id = ml.metal_item_id
      INNER JOIN metal_machines m ON m.id = ml.machine_id
      WHERE ml.work_mode = 'Machine' AND ml.machine_id = $1
      ORDER BY ml.time_in DESC
      `;

    const result = isManual
      ? await pool.query(query)
      : await pool.query(query, [Number(target)]);

    res.json({ success: true, logs: result.rows });
  } catch (error) {
    console.error("Failed to fetch metal logs:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 9. UPDATE METAL PROCESS LOG (Supports keeping open or closing)
|--------------------------------------------------------------------------
*/
router.put("/logs/:id", async (req, res) => {
  const client = await pool.connect();

  try {
    const logId = Number(req.params.id);
    const {
      workMode,
      machineId,
      processName,
      timeIn,
      timeOut,
      durationMinutes,
      remarks,
    } = req.body;

    const cleanMode = workMode === "Manual" ? "Manual" : "Machine";
    const cleanProcess = processName ? String(processName).trim() : null;

    if (cleanMode === "Machine" && !machineId) {
      return res.status(400).json({
        success: false,
        message: "Machine is required when Machine mode is selected.",
      });
    }

    if (cleanMode === "Manual" && !cleanProcess) {
      return res.status(400).json({
        success: false,
        message: "Process is required when Manual Work is selected.",
      });
    }

    const calculated = resolveTimes({ timeIn, timeOut, durationMinutes }, { allowOpen: true });
    if (calculated.error) {
      return res.status(400).json({ success: false, message: calculated.error });
    }

    await client.query("BEGIN");

    const result = await client.query(
      `
      UPDATE metal_logs
      SET
        work_mode = $1,
        machine_id = $2,
        process_name = $3,
        time_in = $4,
        time_out = $5,
        duration_minutes = $6,
        remarks = $7,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $8
      RETURNING *
      `,
      [
        cleanMode,
        cleanMode === "Machine" ? Number(machineId) : null,
        cleanProcess,
        calculated.timeIn,
        calculated.timeOut,
        calculated.durationMinutes,
        remarks ? String(remarks).trim() : null,
        logId,
      ]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "Metal log not found." });
    }

    const updatedLog = result.rows[0];

    await client.query(
      `
      UPDATE metal_items
      SET
        completed_at = COALESCE(
          (SELECT MAX(time_out) FROM metal_logs WHERE metal_item_id = $1),
          completed_at
        ),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND status = 'Completed'
      `,
      [updatedLog.metal_item_id]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Metal process log updated.",
      log: updatedLog,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Failed to update metal log:", error);
    res.status(500).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| 10. DELETE METAL PROCESS LOG
|--------------------------------------------------------------------------
*/
router.delete("/logs/:id", async (req, res) => {
  try {
    const logId = Number(req.params.id);
    const result = await pool.query(`DELETE FROM metal_logs WHERE id = $1 RETURNING id`, [logId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Metal log not found." });
    }

    res.json({ success: true, message: "Metal process entry deleted." });
  } catch (error) {
    console.error("Failed to delete metal log:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;