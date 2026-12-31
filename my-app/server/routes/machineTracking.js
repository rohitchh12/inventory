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
| HELPER: 4-Way Time & Duration Calculator (Supports Live In-Progress Runs)
|--------------------------------------------------------------------------
*/
function resolveTimes({ timeIn, timeOut, durationMinutes }) {
  const hasIn = Boolean(timeIn);
  const hasOut = Boolean(timeOut);
  const dur =
    durationMinutes !== undefined && durationMinutes !== null && durationMinutes !== ""
      ? Number(durationMinutes)
      : null;

  // Case 1: Both Time In and Time Out provided (Completed Run)
  if (hasIn && hasOut) {
    const start = new Date(timeIn);
    const end = new Date(timeOut);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return { error: "Invalid Time In or Time Out format." };
    }
    const diffMins = Math.round((end.getTime() - start.getTime()) / 60000);
    if (diffMins <= 0) {
      return { error: "Time Out must be after Time In." };
    }
    return {
      timeIn: toLocalSqlTimestamp(start),
      timeOut: toLocalSqlTimestamp(end),
      durationMinutes: diffMins,
      isRunning: false,
    };
  }

  // Case 2: Time In + Duration provided
  if (hasIn && dur !== null && dur > 0) {
    const start = new Date(timeIn);
    if (isNaN(start.getTime())) {
      return { error: "Invalid Time In format." };
    }
    const end = new Date(start.getTime() + dur * 60000);
    return {
      timeIn: toLocalSqlTimestamp(start),
      timeOut: toLocalSqlTimestamp(end),
      durationMinutes: Math.round(dur),
      isRunning: false,
    };
  }

  // Case 3: Time Out + Duration provided
  if (hasOut && dur !== null && dur > 0) {
    const end = new Date(timeOut);
    if (isNaN(end.getTime())) {
      return { error: "Invalid Time Out format." };
    }
    const start = new Date(end.getTime() - dur * 60000);
    return {
      timeIn: toLocalSqlTimestamp(start),
      timeOut: toLocalSqlTimestamp(end),
      durationMinutes: Math.round(dur),
      isRunning: false,
    };
  }

  // Case 4: ONLY Time In provided (Live In-Progress Run)
  if (hasIn && !hasOut && (dur === null || dur === 0)) {
    const start = new Date(timeIn);
    if (isNaN(start.getTime())) {
      return { error: "Invalid Time In format." };
    }
    return {
      timeIn: toLocalSqlTimestamp(start),
      timeOut: null,
      durationMinutes: null,
      isRunning: true,
    };
  }

  return {
    error: "Provide Time In (for a live run), OR Time In + Time Out, OR one time + Total Duration.",
  };
}

/*
|--------------------------------------------------------------------------
| 1. GET ACTIVE MACHINES
|--------------------------------------------------------------------------
*/
router.get("/list", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        m.id,
        m.machine_name,
        m.is_active,
        COUNT(ml.id)::int AS total_runs,
        COALESCE(SUM(ml.duration_minutes), 0)::int AS total_minutes
      FROM machines m
      LEFT JOIN machine_logs ml ON ml.machine_id = m.id
      WHERE m.is_active = TRUE
      GROUP BY m.id, m.machine_name, m.is_active
      ORDER BY m.id ASC
    `);

    res.json({ success: true, machines: result.rows });
  } catch (error) {
    console.error("Failed to fetch machines:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 2. GET SHOP ITEMS (Running Board, Completed History, or All)
|--------------------------------------------------------------------------
*/
router.get("/items", async (req, res) => {
  try {
    const { status, orderNo, itemNo } = req.query;

    const conditions = [];
    const values = [];

    if (status && (status === "Running" || status === "Completed")) {
      values.push(status);
      conditions.push(`si.status = $${values.length}`);
    }

    if (orderNo && orderNo.trim()) {
      values.push(`%${orderNo.trim()}%`);
      conditions.push(`si.order_number ILIKE $${values.length}`);
    }

    if (itemNo && itemNo.trim()) {
      values.push(`%${itemNo.trim()}%`);
      conditions.push(`si.item_number ILIKE $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const itemsResult = await pool.query(
      `
      SELECT
        si.id,
        si.order_number,
        si.item_number,
        si.item_name,
        si.quantity,
        si.carpenter_name,
        si.status,
        si.entry_at,
        si.completed_at,
        si.updated_at,
        COALESCE(SUM(ml.duration_minutes), 0)::int AS total_machining_minutes,
        EXTRACT(EPOCH FROM (COALESCE(si.completed_at, NOW()) - si.entry_at)) / 60 AS shop_stay_minutes
      FROM shop_items si
      LEFT JOIN machine_logs ml ON ml.shop_item_id = si.id
      ${whereClause}
      GROUP BY si.id
      ORDER BY si.entry_at DESC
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
        ml.shop_item_id,
        ml.machine_id,
        m.machine_name,
        ml.operator_name,
        ml.carpenter_name,
        ml.time_in,
        ml.time_out,
        ml.duration_minutes,
        ml.remarks,
        ml.created_at
      FROM machine_logs ml
      INNER JOIN machines m ON m.id = ml.machine_id
      WHERE ml.shop_item_id = ANY($1::int[])
      ORDER BY ml.time_in ASC
      `,
      [itemIds]
    );

    const logsByItem = {};
    for (const log of logsResult.rows) {
      if (!logsByItem[log.shop_item_id]) {
        logsByItem[log.shop_item_id] = [];
      }
      logsByItem[log.shop_item_id].push(log);
    }

    const items = itemsResult.rows.map((item) => ({
      ...item,
      quantity: Number(item.quantity ?? 1),
      shop_stay_minutes: Math.max(0, Math.round(Number(item.shop_stay_minutes || 0))),
      logs: logsByItem[item.id] || [],
    }));

    res.json({ success: true, items });
  } catch (error) {
    console.error("Failed to fetch shop items:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 3. CREATE ENTRY GATE ITEM
|--------------------------------------------------------------------------
*/
router.post("/items", async (req, res) => {
  try {
    const { orderNumber, itemNumber, itemName, quantity, carpenterName, entryAt } = req.body;

    const cleanOrder = String(orderNumber || "").trim();
    const cleanItem = String(itemNumber || "").trim();
    const cleanItemName = String(itemName || "").trim();
    const cleanCarpenter = String(carpenterName || "").trim();
    const cleanQty = quantity !== undefined && quantity !== "" ? Number(quantity) : 1;

    if (!cleanOrder || !cleanItem || !cleanItemName || !cleanCarpenter) {
      return res.status(400).json({
        success: false,
        message: "Order Number, Item Number, Item Name, and Carpenter Name are required.",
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
        message: "Invalid Entry Date/Time format.",
      });
    }

    const result = await pool.query(
      `
      INSERT INTO shop_items (order_number, item_number, item_name, quantity, carpenter_name, entry_at, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'Running')
      RETURNING *
      `,
      [cleanOrder, cleanItem, cleanItemName, cleanQty, cleanCarpenter, entryTimestamp]
    );

    res.status(201).json({
      success: true,
      message: "Item logged into machine shop.",
      item: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This Order + Item combination is already logged in the machine shop.",
      });
    }
    console.error("Failed to create shop item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 4. UPDATE SHOP ITEM
|--------------------------------------------------------------------------
*/
router.put("/items/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      orderNumber,
      itemNumber,
      itemName,
      quantity,
      carpenterName,
      entryAt,
      completedAt,
      status,
    } = req.body;

    const cleanOrder = String(orderNumber || "").trim();
    const cleanItem = String(itemNumber || "").trim();
    const cleanItemName = String(itemName || "").trim();
    const cleanCarpenter = String(carpenterName || "").trim();
    const cleanQty = quantity !== undefined && quantity !== "" ? Number(quantity) : 1;

    if (!cleanOrder || !cleanItem || !cleanItemName || !cleanCarpenter || !entryAt) {
      return res.status(400).json({
        success: false,
        message:
          "Order Number, Item Number, Item Name, Carpenter, and Entry Date/Time are required.",
      });
    }

    if (isNaN(cleanQty) || cleanQty <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be greater than 0.",
      });
    }

    const cleanEntryAt = toLocalSqlTimestamp(entryAt);
    if (!cleanEntryAt) {
      return res.status(400).json({
        success: false,
        message: "Invalid Entry Date/Time format.",
      });
    }

    const nextStatus = status === "Completed" ? "Completed" : "Running";
    const nextCompletedAt =
      nextStatus === "Completed" ? toLocalSqlTimestamp(completedAt || new Date()) : null;

    const result = await pool.query(
      `
      UPDATE shop_items
      SET
        order_number = $1,
        item_number = $2,
        item_name = $3,
        quantity = $4,
        carpenter_name = $5,
        entry_at = $6,
        status = $7,
        completed_at = $8,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $9
      RETURNING *
      `,
      [
        cleanOrder,
        cleanItem,
        cleanItemName,
        cleanQty,
        cleanCarpenter,
        cleanEntryAt,
        nextStatus,
        nextCompletedAt,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }

    res.json({ success: true, message: "Item updated.", item: result.rows[0] });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Another record already uses this Order + Item Number.",
      });
    }
    console.error("Failed to update shop item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 5. MARK ITEM COMPLETED (Uses provided completedAt or latest process time_out)
|--------------------------------------------------------------------------
*/
router.put("/items/:id/complete", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { completedAt } = req.body;

    let finishTime;

    if (completedAt) {
      finishTime = toLocalSqlTimestamp(completedAt);
    } else {
      const lastLogRes = await pool.query(
        `SELECT MAX(time_out) AS last_time_out FROM machine_logs WHERE shop_item_id = $1`,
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
      UPDATE shop_items
      SET
        status = 'Completed',
        completed_at = $1,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
      `,
      [finishTime, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }

    res.json({
      success: true,
      message: "Item marked as completed.",
      item: result.rows[0],
    });
  } catch (error) {
    console.error("Failed to mark item completed:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 5B. REOPEN ITEM BACK TO LIVE SHOP (Set status back to 'Running')
|--------------------------------------------------------------------------
*/
router.put("/items/:id/reopen", async (req, res) => {
  try {
    const id = Number(req.params.id);

    const result = await pool.query(
      `
      UPDATE shop_items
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
      return res.status(404).json({ success: false, message: "Item not found." });
    }

    res.json({
      success: true,
      message: "Item reopened and moved back to Live Shop.",
      item: result.rows[0],
    });
  } catch (error) {
    console.error("Failed to reopen item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 6. DELETE SHOP ITEM
|--------------------------------------------------------------------------
*/
router.delete("/items/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = await pool.query(`DELETE FROM shop_items WHERE id = $1 RETURNING id`, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }

    res.json({ success: true, message: "Item and its machine history deleted." });
  } catch (error) {
    console.error("Failed to delete shop item:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 7. CREATE OR UPDATE MACHINE LOG (Supports Live In-Progress + Overlap Guard)
|--------------------------------------------------------------------------
*/
router.post("/logs", async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      existingLogId,
      machineId,
      orderNumber,
      itemNumber,
      itemName,
      quantity,
      operatorName,
      carpenterName,
      timeIn,
      timeOut,
      durationMinutes,
      remarks,
    } = req.body;

    const cleanOrder = String(orderNumber || "").trim();
    const cleanItem = String(itemNumber || "").trim();
    const cleanItemName = String(itemName || "").trim();
    const cleanOperator = String(operatorName || "").trim();
    const cleanCarpenter = String(carpenterName || "").trim();
    const cleanRemarks = remarks ? String(remarks).trim() : null;
    const cleanQty = quantity !== undefined && quantity !== "" ? Number(quantity) : 1;

    if (!machineId || !cleanOrder || !cleanItem || !cleanOperator) {
      return res.status(400).json({
        success: false,
        message: "Machine, Order No., Item No., and Operator are required.",
      });
    }

    const calculated = resolveTimes({ timeIn, timeOut, durationMinutes });
    if (calculated.error) {
      return res.status(400).json({ success: false, message: calculated.error });
    }

    await client.query("BEGIN");

    // If n8n sent an existingLogId to complete an open "In Progress" log
    if (existingLogId && !calculated.isRunning) {
      const updateRes = await client.query(
        `
        UPDATE machine_logs
        SET
          time_in = $1,
          time_out = $2,
          duration_minutes = $3,
          remarks = COALESCE($4, remarks),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $5
        RETURNING *
        `,
        [
          calculated.timeIn,
          calculated.timeOut,
          calculated.durationMinutes,
          cleanRemarks,
          Number(existingLogId),
        ]
      );

      if (updateRes.rows.length > 0) {
        const updatedLog = updateRes.rows[0];
        await client.query(
          `
          UPDATE shop_items
          SET
            completed_at = COALESCE(
              (SELECT MAX(time_out) FROM machine_logs WHERE shop_item_id = $1),
              completed_at
            ),
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $1 AND status = 'Completed'
          `,
          [updatedLog.shop_item_id]
        );

        await client.query("COMMIT");
        return res.status(200).json({
          success: true,
          updated: true,
          inProgress: false,
          message: "In-progress machine log completed.",
          log: updatedLog,
        });
      }
    }

    const itemCheck = await client.query(
      `
      SELECT id, item_name, carpenter_name, status
      FROM shop_items
      WHERE LOWER(TRIM(order_number)) = LOWER(TRIM($1))
        AND LOWER(TRIM(item_number)) = LOWER(TRIM($2))
      LIMIT 1
      `,
      [cleanOrder, cleanItem]
    );

    let shopItemId;
    let resolvedCarpenter;
    let existingStatus = null;

    if (itemCheck.rows.length > 0) {
      const existing = itemCheck.rows[0];
      shopItemId = existing.id;
      existingStatus = existing.status;
      resolvedCarpenter = cleanCarpenter || existing.carpenter_name;

      if (!existing.item_name && cleanItemName) {
        await client.query(
          `UPDATE shop_items SET item_name = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
          [cleanItemName, shopItemId]
        );
      }

      if (calculated.isRunning) {
        // Prevent duplicate open/in-progress run with the same time_in
        const openDupCheck = await client.query(
          `
          SELECT *
          FROM machine_logs
          WHERE shop_item_id = $1
            AND machine_id = $2
            AND time_in = $3::timestamp
          LIMIT 1
          `,
          [shopItemId, Number(machineId), calculated.timeIn]
        );

        if (openDupCheck.rows.length > 0) {
          await client.query("COMMIT");
          return res.status(200).json({
            success: true,
            duplicate: true,
            inProgress: openDupCheck.rows[0].time_out === null,
            message: "Run with this Time In already exists — skipped duplicate.",
            log: openDupCheck.rows[0],
          });
        }
      } else {
        // If there is an open log with the exact same time_in, close it instead of duplicating
        const openToClose = await client.query(
          `
          SELECT id
          FROM machine_logs
          WHERE shop_item_id = $1
            AND machine_id = $2
            AND time_in = $3::timestamp
            AND time_out IS NULL
          LIMIT 1
          `,
          [shopItemId, Number(machineId), calculated.timeIn]
        );

        if (openToClose.rows.length > 0) {
          const closed = await client.query(
            `
            UPDATE machine_logs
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
              cleanRemarks,
              openToClose.rows[0].id,
            ]
          );

          if (existingStatus === "Completed") {
            await client.query(
              `
              UPDATE shop_items
              SET
                completed_at = COALESCE(
                  (SELECT MAX(time_out) FROM machine_logs WHERE shop_item_id = $1),
                  completed_at
                ),
                updated_at = CURRENT_TIMESTAMP
              WHERE id = $1
              `,
              [shopItemId]
            );
          }

          await client.query("COMMIT");
          return res.status(200).json({
            success: true,
            updated: true,
            inProgress: false,
            message: "Existing in-progress run completed with Time Out.",
            log: closed.rows[0],
          });
        }

        // Standard overlap guard against completed logs
        const duplicateLogCheck = await client.query(
          `
          SELECT *
          FROM machine_logs
          WHERE shop_item_id = $1
            AND machine_id = $2
            AND time_out IS NOT NULL
            AND time_in < $4::timestamp
            AND time_out > $3::timestamp
          LIMIT 1
          `,
          [shopItemId, Number(machineId), calculated.timeIn, calculated.timeOut]
        );

        if (duplicateLogCheck.rows.length > 0) {
          await client.query("COMMIT");
          return res.status(200).json({
            success: true,
            duplicate: true,
            inProgress: false,
            message: "Overlapping entry already exists in database — skipped duplicate.",
            log: duplicateLogCheck.rows[0],
          });
        }
      }
    } else {
      if (!cleanItemName || !cleanCarpenter) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          success: false,
          message:
            "This is a new item not yet in the Entry Gate. Both Item Name and Carpenter Name are required.",
        });
      }

      resolvedCarpenter = cleanCarpenter;

      const newGateItem = await client.query(
        `
        INSERT INTO shop_items (order_number, item_number, item_name, quantity, carpenter_name, entry_at, status)
        VALUES ($1, $2, $3, $4, $5, $6, 'Running')
        RETURNING id
        `,
        [
          cleanOrder,
          cleanItem,
          cleanItemName,
          isNaN(cleanQty) || cleanQty <= 0 ? 1 : cleanQty,
          resolvedCarpenter,
          calculated.timeIn,
        ]
      );
      shopItemId = newGateItem.rows[0].id;
    }

    const logInsert = await client.query(
      `
      INSERT INTO machine_logs (
        shop_item_id,
        machine_id,
        operator_name,
        carpenter_name,
        time_in,
        time_out,
        duration_minutes,
        remarks
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
      `,
      [
        shopItemId,
        Number(machineId),
        cleanOperator,
        resolvedCarpenter,
        calculated.timeIn,
        calculated.timeOut,
        calculated.durationMinutes,
        cleanRemarks,
      ]
    );

    if (existingStatus === "Completed" && !calculated.isRunning) {
      await client.query(
        `
        UPDATE shop_items
        SET
          completed_at = COALESCE(
            (SELECT MAX(time_out) FROM machine_logs WHERE shop_item_id = $1),
            completed_at
          ),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        `,
        [shopItemId]
      );
    } else {
      await client.query(
        `UPDATE shop_items SET updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [shopItemId]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      duplicate: false,
      inProgress: calculated.isRunning,
      message: calculated.isRunning
        ? "Live in-progress machine run logged (waiting for Time Out)."
        : existingStatus === "Completed"
        ? "Machine diary entry saved and item completion date updated."
        : "Machine diary entry saved.",
      log: logInsert.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Failed to create machine log:", error);
    res.status(500).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| 8. GET LOGS BY MACHINE
|--------------------------------------------------------------------------
*/
router.get("/logs/by-machine/:machineId", async (req, res) => {
  try {
    const machineId = Number(req.params.machineId);

    const result = await pool.query(
      `
      SELECT
        ml.id,
        ml.shop_item_id,
        ml.machine_id,
        m.machine_name,
        si.order_number,
        si.item_number,
        si.item_name,
        si.quantity,
        si.status AS item_status,
        ml.operator_name,
        ml.carpenter_name,
        ml.time_in,
        ml.time_out,
        ml.duration_minutes,
        ml.remarks,
        ml.created_at
      FROM machine_logs ml
      INNER JOIN shop_items si ON si.id = ml.shop_item_id
      INNER JOIN machines m ON m.id = ml.machine_id
      WHERE ml.machine_id = $1
      ORDER BY ml.time_in DESC
      `,
      [machineId]
    );

    res.json({ success: true, logs: result.rows });
  } catch (error) {
    console.error("Failed to fetch logs by machine:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/*
|--------------------------------------------------------------------------
| 9. UPDATE MACHINE LOG (Also syncs completed_at if item is Completed)
|--------------------------------------------------------------------------
*/
router.put("/logs/:id", async (req, res) => {
  const client = await pool.connect();

  try {
    const logId = Number(req.params.id);
    const {
      machineId,
      operatorName,
      carpenterName,
      timeIn,
      timeOut,
      durationMinutes,
      remarks,
    } = req.body;

    if (!machineId || !operatorName || !carpenterName) {
      return res.status(400).json({
        success: false,
        message: "Machine, Operator, and Carpenter are required.",
      });
    }

    const calculated = resolveTimes({ timeIn, timeOut, durationMinutes });
    if (calculated.error) {
      return res.status(400).json({ success: false, message: calculated.error });
    }

    await client.query("BEGIN");

    const result = await client.query(
      `
      UPDATE machine_logs
      SET
        machine_id = $1,
        operator_name = $2,
        carpenter_name = $3,
        time_in = $4,
        time_out = $5,
        duration_minutes = $6,
        remarks = $7,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $8
      RETURNING *
      `,
      [
        Number(machineId),
        String(operatorName).trim(),
        String(carpenterName).trim(),
        calculated.timeIn,
        calculated.timeOut,
        calculated.durationMinutes,
        remarks ? String(remarks).trim() : null,
        logId,
      ]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "Machine log not found." });
    }

    const updatedLog = result.rows[0];

    await client.query(
      `
      UPDATE shop_items
      SET
        completed_at = COALESCE(
          (SELECT MAX(time_out) FROM machine_logs WHERE shop_item_id = $1),
          completed_at
        ),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND status = 'Completed'
      `,
      [updatedLog.shop_item_id]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Machine log updated.",
      log: updatedLog,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Failed to update machine log:", error);
    res.status(500).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| 10. DELETE MACHINE LOG
|--------------------------------------------------------------------------
*/
router.delete("/logs/:id", async (req, res) => {
  try {
    const logId = Number(req.params.id);
    const result = await pool.query(`DELETE FROM machine_logs WHERE id = $1 RETURNING id`, [logId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Machine log not found." });
    }

    res.json({ success: true, message: "Machine entry deleted." });
  } catch (error) {
    console.error("Failed to delete machine log:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
