import express from "express";
import cors from "cors";
import pool from "./db.js";
import machineTrackingRoutes from "./routes/machineTracking.js";import metalTrackingRouter from "./routes/metalTracking.js";
import itemTrackingRouter from "./routes/itemTracking.js";




const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/machines", machineTrackingRoutes);

/*
|--------------------------------------------------------------------------
| HEALTH CHECK
|--------------------------------------------------------------------------
*/

app.get("/api/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.json({
      success: true,
      message: "Backend and PostgreSQL are connected",
      databaseTime: result.rows[0].now,
    });
  } catch (error) {
    console.error("Health check error:", error);

    res.status(500).json({
      success: false,
      message: "Database connection failed",
      error: error.message,
    });
  }
});

app.use("/api/metal", metalTrackingRouter);
app.use("/api/tracking", itemTrackingRouter);

/*
|--------------------------------------------------------------------------
| MATERIALS
|--------------------------------------------------------------------------
*/

app.get("/api/materials", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        item_code,
        item_details,
        items_group,
        unit
      FROM materials
      ORDER BY item_code
    `);

    res.json({
      success: true,
      materials: result.rows,
    });
  } catch (error) {
    console.error("Failed to fetch materials:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch materials",
      error: error.message,
    });
  }
});

/*
|--------------------------------------------------------------------------
| GET CONSUMPTIONS
|--------------------------------------------------------------------------
|
| Returns consumption records together with their veneer/material items.
|
*/

/*
|--------------------------------------------------------------------------
| DELETE CONSUMPTION (Header + Items + Linked Stock Movements)
|--------------------------------------------------------------------------
*/
app.delete("/api/consumptions/:id", async (req, res) => {
  const client = await pool.connect();
  const consumptionId = Number(req.params.id);

  if (!Number.isInteger(consumptionId) || consumptionId <= 0) {
    client.release();
    return res.status(400).json({
      success: false,
      message: "Invalid consumption ID.",
    });
  }

  try {
    await client.query("BEGIN");

    // 1. Lock and fetch the existing consumption record (needed for legacy unlinked stock_movements fallback)
    const existingCheck = await client.query(
      `SELECT id, order_no, item_no FROM consumptions WHERE id = $1 FOR UPDATE`,
      [consumptionId]
    );

    if (existingCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Consumption entry not found.",
      });
    }

    const record = existingCheck.rows[0];
    const legacyRemark = `Consumption for Order ${record.order_no}, Item ${record.item_no}`;

    // 2. Delete associated stock_movements (both directly linked via consumption_id and older unlinked rows)
    await client.query(
      `
      DELETE FROM stock_movements
      WHERE movement_type = 'CONSUMPTION'
        AND (
          consumption_id = $1
          OR (consumption_id IS NULL AND reference_no = $2 AND remarks = $3)
        )
      `,
      [consumptionId, record.order_no, legacyRemark]
    );

    // 3. Delete child consumption_items
    await client.query(
      `DELETE FROM consumption_items WHERE consumption_id = $1`,
      [consumptionId]
    );

    // 4. Delete main consumption header
    await client.query(
      `DELETE FROM consumptions WHERE id = $1`,
      [consumptionId]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: `Consumption entry #${consumptionId} and its stock movements were removed.`,
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Rollback failed:", rollbackError);
    }
    console.error("Delete consumption error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete consumption entry.",
      error: error.message,
    });
  } finally {
    client.release();
  }
});


/*
|--------------------------------------------------------------------------
| GET CONSUMPTIONS (With Dynamic Filters)
|--------------------------------------------------------------------------
*/


app.get("/api/consumptions", async (req, res) => {
  try {
    const { orderNo, itemNo, employeeName } = req.query;

    const conditions = [];
    const values = [];

    if (orderNo && orderNo.trim()) {
      values.push(`%${orderNo.trim()}%`);
      conditions.push(`order_no ILIKE $${values.length}`);
    }

    if (itemNo && itemNo.trim()) {
      values.push(`%${itemNo.trim()}%`);
      conditions.push(`item_no ILIKE $${values.length}`);
    }

    if (employeeName && employeeName.trim()) {
      values.push(`%${employeeName.trim()}%`);
      conditions.push(`employee_name ILIKE $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const consumptionResult = await pool.query(
      `
      SELECT
        id,
        TO_CHAR(consumption_date, 'YYYY-MM-DD') AS consumption_date,
        order_no,
        item_no,
        item_name,
        employee_name,
        created_at
      FROM consumptions
      ${whereClause}
      ORDER BY id DESC
    `,
      values
    );

    if (consumptionResult.rows.length === 0) {
      return res.json({ success: true, consumptions: [] });
    }

    const consumptionIds = consumptionResult.rows.map((row) => row.id);

    const itemResult = await pool.query(
      `
      SELECT
        ci.id,
        ci.consumption_id,
        ci.material_id,
        ci.quantity,
        ci.unit,
        m.item_code,
        m.item_details,
        m.items_group
      FROM consumption_items ci
      INNER JOIN materials m ON m.id = ci.material_id
      WHERE ci.consumption_id = ANY($1::int[])
      ORDER BY ci.id
    `,
      [consumptionIds]
    );

    const itemsByConsumption = {};
    for (const item of itemResult.rows) {
      if (!itemsByConsumption[item.consumption_id]) {
        itemsByConsumption[item.consumption_id] = [];
      }
      itemsByConsumption[item.consumption_id].push({
        id: item.id,
        materialId: item.material_id,
        code: item.item_code,
        name: item.item_details,
        group: item.items_group,
        quantity: Number(item.quantity),
        unit: item.unit,
      });
    }

    const consumptions = consumptionResult.rows.map((consumption) => ({
      id: consumption.id,
      date: consumption.consumption_date,
      orderNo: consumption.order_no,
      itemNo: consumption.item_no,
      itemName: consumption.item_name,
      employeeName: consumption.employee_name,
      veneers: itemsByConsumption[consumption.id] || [],
      createdAt: consumption.created_at,
    }));

    res.json({
      success: true,
      consumptions,
    });
  } catch (error) {
    console.error("Failed to fetch consumptions:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch consumptions",
      error: error.message,
    });
  }
});

/*
|--------------------------------------------------------------------------
| UPDATE CONSUMPTION (Header + Full Veneers Material Items)
|--------------------------------------------------------------------------
*/
app.put("/api/consumptions/:id", async (req, res) => {
  const client = await pool.connect();
  const consumptionId = Number(req.params.id);

  try {
    const { date, orderNo, itemNo, itemName, employeeName, veneers } = req.body;

    const cleanDate = String(date || "").trim();
    const cleanOrderNo = String(orderNo || "").trim();
    const cleanItemNo = String(itemNo || "").trim();
    const cleanItemName = String(itemName || "").trim();
    const cleanEmployeeName = String(employeeName || "").trim();

    if (!cleanDate || !cleanOrderNo || !cleanItemNo || !cleanItemName || !cleanEmployeeName) {
      return res.status(400).json({
        success: false,
        message: "All order and employee fields are required.",
      });
    }

    if (!Array.isArray(veneers) || veneers.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one material is required.",
      });
    }

    const cleanVeneers = [];
    for (const v of veneers) {
      const materialId = Number(v.materialId);
      const quantity = Number(v.quantity);

      if (!Number.isInteger(materialId) || materialId <= 0 || Number.isNaN(quantity) || quantity <= 0) {
        return res.status(400).json({
          success: false,
          message: "All material quantities must be greater than zero.",
        });
      }

      cleanVeneers.push({ materialId, quantity });
    }

    await client.query("BEGIN");

    // 1. Verify existence and grab old order/item details
    const existingCheck = await client.query(
      `SELECT id, order_no, item_no FROM consumptions WHERE id = $1 FOR UPDATE`,
      [consumptionId]
    );

    if (existingCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Consumption entry not found.",
      });
    }

    const oldRecord = existingCheck.rows[0];
    const oldRemark = `Consumption for Order ${oldRecord.order_no}, Item ${oldRecord.item_no}`;

    // 2. Validate materials
    const materialIds = [...new Set(cleanVeneers.map((v) => v.materialId))];
    const materialResult = await client.query(
      `SELECT id, item_code, item_details, items_group, unit FROM materials WHERE id = ANY($1::int[])`,
      [materialIds]
    );

    if (materialResult.rows.length !== materialIds.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        success: false,
        message: "One or more selected materials do not exist.",
      });
    }

    const materialsMap = new Map();
    for (const mat of materialResult.rows) {
      materialsMap.set(Number(mat.id), mat);
    }

    // 3. Update main consumptions table
    const updateHeaderResult = await client.query(
      `
      UPDATE consumptions
      SET
        consumption_date = $1,
        order_no = $2,
        item_no = $3,
        item_name = $4,
        employee_name = $5
      WHERE id = $6
      RETURNING *
      `,
      [cleanDate, cleanOrderNo, cleanItemNo, cleanItemName, cleanEmployeeName, consumptionId]
    );

    // 4. Delete old consumption items
    await client.query(
      `DELETE FROM consumption_items WHERE consumption_id = $1`,
      [consumptionId]
    );

    // 5. Delete previous stock movements (handles both consumption_id AND old unlinked entries)
    await client.query(
      `
      DELETE FROM stock_movements
      WHERE movement_type = 'CONSUMPTION'
        AND (
          consumption_id = $1 
          OR (consumption_id IS NULL AND reference_no = $2 AND remarks = $3)
        )
      `,
      [consumptionId, oldRecord.order_no, oldRemark]
    );

    // 6. Re-insert items & new stock movements
    const savedItems = [];

    for (const v of cleanVeneers) {
      const mat = materialsMap.get(v.materialId);

      const itemInsert = await client.query(
        `
        INSERT INTO consumption_items (consumption_id, material_id, quantity, unit)
        VALUES ($1, $2, $3, $4)
        RETURNING *
        `,
        [consumptionId, mat.id, v.quantity, mat.unit]
      );

      savedItems.push({
        id: itemInsert.rows[0].id,
        materialId: mat.id,
        code: mat.item_code,
        name: mat.item_details,
        group: mat.items_group,
        quantity: Number(itemInsert.rows[0].quantity),
        unit: mat.unit,
      });

      await client.query(
        `
        INSERT INTO stock_movements (
          material_id,
          movement_type,
          quantity,
          movement_date,
          reference_no,
          remarks,
          consumption_id
        )
        VALUES ($1, 'CONSUMPTION', $2, $3, $4, $5, $6)
        `,
        [
          mat.id,
          v.quantity,
          cleanDate,
          cleanOrderNo,
          `Consumption for Order ${cleanOrderNo}, Item ${cleanItemNo}`,
          consumptionId,
        ]
      );
    }

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Consumption entry updated successfully.",
      consumption: {
        id: updateHeaderResult.rows[0].id,
        date: updateHeaderResult.rows[0].consumption_date,
        orderNo: updateHeaderResult.rows[0].order_no,
        itemNo: updateHeaderResult.rows[0].item_no,
        itemName: updateHeaderResult.rows[0].item_name,
        employeeName: updateHeaderResult.rows[0].employee_name,
        veneers: savedItems,
        createdAt: updateHeaderResult.rows[0].created_at,
      },
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (e) {
      console.error("Rollback failed:", e);
    }
    console.error("Update consumption error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update consumption entry.",
      error: error.message,
    });
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| CREATE CONSUMPTION
|--------------------------------------------------------------------------
|
| Creates:
|
| 1. consumptions
| 2. consumption_items
| 3. stock_movements with movement_type = CONSUMPTION
|
| Everything happens inside ONE PostgreSQL transaction.
|
*/

/*
|--------------------------------------------------------------------------
| BATCH UPDATE CONSUMPTIONS
|--------------------------------------------------------------------------
*/
app.put("/api/consumptions-batch", async (req, res) => {
  const client = await pool.connect();
  const { ids, date, employeeName } = req.body;

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, message: "No entries selected." });
  }

  try {
    await client.query("BEGIN");

    if (date && employeeName) {
      await client.query(
        `UPDATE consumptions SET consumption_date = $1, employee_name = $2 WHERE id = ANY($3::int[])`,
        [date, employeeName.trim(), ids]
      );
      await client.query(
        `UPDATE stock_movements SET movement_date = $1 WHERE consumption_id = ANY($2::int[])`,
        [date, ids]
      );
    } else if (date) {
      await client.query(
        `UPDATE consumptions SET consumption_date = $1 WHERE id = ANY($2::int[])`,
        [date, ids]
      );
      await client.query(
        `UPDATE stock_movements SET movement_date = $1 WHERE consumption_id = ANY($2::int[])`,
        [date, ids]
      );
    } else if (employeeName) {
      await client.query(
        `UPDATE consumptions SET employee_name = $1 WHERE id = ANY($2::int[])`,
        [employeeName.trim(), ids]
      );
    }

    await client.query("COMMIT");
    res.json({ success: true, message: `Updated ${ids.length} entries successfully.` });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Batch update error:", error);
    res.status(500).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
});
app.get("/api/stock_in", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        sm.id,
        m.item_code, 
        m.item_details,
        m.items_group,
        sm.movement_type, 
        sm.quantity, 
        m.unit, 
        TO_CHAR(sm.movement_date, 'YYYY-MM-DD') AS movement_date,
        sm.reference_no,
        sm.remarks
      FROM materials AS m 
      JOIN stock_movements AS sm ON m.id = sm.material_id
      WHERE sm.movement_type = 'STOCK_IN' 
      ORDER BY sm.movement_date DESC, sm.id DESC
    `);

    const stock_in = result.rows.map((row) => ({
      id: row.id,
      itemCode: row.item_code,
      mname: row.item_details,
      group: row.items_group || "",
      quantity: Number(row.quantity),
      unit: row.unit,
      indate: row.movement_date,
      referenceNo: row.reference_no || "",
      remarks: row.remarks || "",
    }));

    res.json({
      success: true,
      data: stock_in,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});


app.post("/api/consumptions", async (req, res) => {
  const client = await pool.connect();

  try {
    const {
  date,
  orderNo,
  itemNo,
  itemName,
  employeeName,
  veneers,
  forceDuplicate,
} = req.body;

    /*
    |--------------------------------------------------------------------------
    | BASIC VALIDATION
    |--------------------------------------------------------------------------
    */

    const cleanDate = String(date || "").trim();
    const cleanOrderNo = String(orderNo || "").trim();
    const cleanItemNo = String(itemNo || "").trim();
    const cleanItemName = String(itemName || "").trim();
    const cleanEmployeeName = String(employeeName || "").trim();

    if (!cleanDate) {
      return res.status(400).json({
        success: false,
        message: "Consumption date is required.",
      });
    }

    if (!cleanOrderNo) {
      return res.status(400).json({
        success: false,
        message: "Order No. is required.",
      });
    }

    if (!cleanItemNo) {
      return res.status(400).json({
        success: false,
        message: "Item No. is required.",
      });
    }

    if (!cleanItemName) {
      return res.status(400).json({
        success: false,
        message: "Item Name is required.",
      });
    }

    if (!cleanEmployeeName) {
      return res.status(400).json({
        success: false,
        message: "Employee Name is required.",
      });
    }

    if (!Array.isArray(veneers) || veneers.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one veneer is required.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | CLEAN AND VALIDATE VENEERS
    |--------------------------------------------------------------------------
    */

    const cleanVeneers = [];

    for (const veneer of veneers) {
      const materialId = Number(veneer.materialId);
      const quantity = Number(veneer.quantity);

      if (
        !Number.isInteger(materialId) ||
        materialId <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid material selected.",
        });
      }

      if (
        Number.isNaN(quantity) ||
        quantity <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Each veneer quantity must be greater than 0.",
        });
      }

      cleanVeneers.push({
        materialId,
        quantity,
      });
    }

    /*
    |--------------------------------------------------------------------------
    | START DATABASE TRANSACTION
    |--------------------------------------------------------------------------
    */

    await client.query("BEGIN");

    /*
    |--------------------------------------------------------------------------
    | CHECK DUPLICATE
    |--------------------------------------------------------------------------
    */

    if (!forceDuplicate) {
  const duplicateResult = await client.query(
    `
      SELECT id
      FROM consumptions
      WHERE LOWER(TRIM(order_no)) = LOWER(TRIM($1))
        AND LOWER(TRIM(item_no)) = LOWER(TRIM($2))
      LIMIT 1
    `,
    [cleanOrderNo, cleanItemNo]
  );

  if (duplicateResult.rows.length > 0) {
    await client.query("ROLLBACK");

    return res.status(409).json({
      success: false,
      duplicate: true,
      message: `Order No. ${cleanOrderNo} + Item No. ${cleanItemNo} already exists.`,
    });
  }
}

    /*
    |--------------------------------------------------------------------------
    | VERIFY MATERIALS
    |--------------------------------------------------------------------------
    |
    | We don't trust material name/unit/code sent from React.
    | PostgreSQL remains the source of truth.
    |
    */

    const materialIds = [
      ...new Set(
        cleanVeneers.map(
          (veneer) => veneer.materialId
        )
      ),
    ];

    const materialResult = await client.query(
      `
      SELECT
        id,
        item_code,
        item_details,
        items_group,
        unit
      FROM materials
      WHERE id = ANY($1::int[])
      `,
      [materialIds]
    );

    if (
      materialResult.rows.length !==
      materialIds.length
    ) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message:
          "One or more selected materials do not exist.",
      });
    }

    const materialsMap = new Map();

    for (const material of materialResult.rows) {
      materialsMap.set(
        Number(material.id),
        material
      );
    }

    /*
    |--------------------------------------------------------------------------
    | INSERT MAIN CONSUMPTION
    |--------------------------------------------------------------------------
    */

    const consumptionResult = await client.query(
      `
      INSERT INTO consumptions (
        consumption_date,
        order_no,
        item_no,
        item_name,
        employee_name
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING
        id,
        consumption_date,
        order_no,
        item_no,
        item_name,
        employee_name,
        created_at
      `,
      [
        cleanDate,
        cleanOrderNo,
        cleanItemNo,
        cleanItemName,
        cleanEmployeeName,
      ]
    );

    const consumption =
      consumptionResult.rows[0];

    /*
    |--------------------------------------------------------------------------
    | INSERT CONSUMPTION ITEMS + STOCK MOVEMENTS
    |--------------------------------------------------------------------------
    */

    const savedItems = [];

    for (const veneer of cleanVeneers) {
      const material =
        materialsMap.get(veneer.materialId);

      /*
      |--------------------------------------------------------------
      | Insert consumption_items
      |--------------------------------------------------------------
      */

      const itemResult = await client.query(
        `
        INSERT INTO consumption_items (
          consumption_id,
          material_id,
          quantity,
          unit
        )
        VALUES ($1, $2, $3, $4)
        RETURNING
          id,
          consumption_id,
          material_id,
          quantity,
          unit
        `,
        [
          consumption.id,
          material.id,
          veneer.quantity,
          material.unit,
        ]
      );

      const savedItem = itemResult.rows[0];

      savedItems.push({
        id: savedItem.id,
        materialId: material.id,
        code: material.item_code,
        name: material.item_details,
        group: material.items_group,
        quantity: Number(
          savedItem.quantity
        ),
        unit: savedItem.unit,
      });

      /*
      |--------------------------------------------------------------
      | Insert STOCK OUT movement
      |--------------------------------------------------------------
      */

      /*
      |--------------------------------------------------------------
      | Insert STOCK OUT movement
      |--------------------------------------------------------------
      */
      await client.query(
        `
        INSERT INTO stock_movements (
          material_id,
          movement_type,
          quantity,
          movement_date,
          reference_no,
          remarks,
          consumption_id
        )
        VALUES (
          $1,
          'CONSUMPTION',
          $2,
          $3,
          $4,
          $5,
          $6
        )
        `,
        [
          material.id,
          veneer.quantity,
          cleanDate,
          cleanOrderNo,
          `Consumption for Order ${cleanOrderNo}, Item ${cleanItemNo}`,
          consumption.id, // <--- DIRECT LINK
        ]
      );
    }

    /*
    |--------------------------------------------------------------------------
    | COMMIT
    |--------------------------------------------------------------------------
    */

    await client.query("COMMIT");

    /*
    |--------------------------------------------------------------------------
    | RESPONSE
    |--------------------------------------------------------------------------
    */

    res.status(201).json({
      success: true,
      message:
        "Veneer consumption saved successfully.",
      consumption: {
        id: consumption.id,
        date: consumption.consumption_date,
        orderNo: consumption.order_no,
        itemNo: consumption.item_no,
        itemName: consumption.item_name,
        employeeName:
          consumption.employee_name,
        veneers: savedItems,
        createdAt:
          consumption.created_at,
      },
    });
  } catch (error) {
    /*
    |--------------------------------------------------------------------------
    | ROLLBACK IF ANYTHING FAILED
    |--------------------------------------------------------------------------
    */

    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Rollback failed:",
        rollbackError
      );
    }

    console.error(
      "Create consumption error:",
      error
    );

    /*
    |--------------------------------------------------------------------------
    | DUPLICATE DATABASE CONSTRAINT
    |--------------------------------------------------------------------------
    */

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "This Order No. + Item No. combination already exists.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FOREIGN KEY ERROR
    |--------------------------------------------------------------------------
    */

    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message:
          "Invalid material or related database record.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | OTHER ERROR
    |--------------------------------------------------------------------------
    */

    res.status(500).json({
      success: false,
      message:
        "Failed to save veneer consumption.",
      error: error.message,
    });
  } finally {
    client.release();
  }
});

/*
|--------------------------------------------------------------------------
| STOCK SUMMARY
|--------------------------------------------------------------------------
|
| Calculates live stock from stock_movements.
|
| Current Stock =
| OPENING + STOCK_IN - CONSUMPTION
|
*/
app.get("/api/stock_in", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        sm.id,
        m.item_code, 
        m.item_details, 
        sm.movement_type, 
        sm.quantity, 
        m.unit, 
        sm.movement_date  
      FROM materials AS m 
      JOIN stock_movements AS sm ON m.id = sm.material_id
      WHERE sm.movement_type = 'STOCK_IN' 
      ORDER BY sm.movement_date DESC
    `);

    // Return the object directly using parentheses around the braces: ({ ... })
    const stock_in = result.rows.map((row) => ({
      id: row.id,
      itemCode: row.item_code,
      mname: row.item_details,
      quantity: Number(row.quantity),
      unit: row.unit,
      indate: row.movement_date,
    }));

    res.json({
      success: true,
      data: stock_in, // Send the formatted array
    });
  } catch (err) {
    
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/api/stock", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        m.id AS material_id,
        m.item_code,
        m.item_details,
        m.items_group,
        m.unit,

        COALESCE(
          SUM(
            CASE
              WHEN sm.movement_type = 'OPENING'
              THEN sm.quantity
              ELSE 0
            END
          ),
          0
        ) AS opening_stock,

        COALESCE(
          SUM(
            CASE
              WHEN sm.movement_type = 'STOCK_IN'
              THEN sm.quantity
              ELSE 0
            END
          ),
          0
        ) AS stock_in,

        COALESCE(
          SUM(
            CASE
              WHEN sm.movement_type = 'CONSUMPTION'
              THEN sm.quantity
              ELSE 0
            END
          ),
          0
        ) AS consumption

      FROM materials m

      LEFT JOIN stock_movements sm
        ON sm.material_id = m.id

      GROUP BY
        m.id,
        m.item_code,
        m.item_details,
        m.items_group,
        m.unit

      ORDER BY m.item_code
    `);

    const stock = result.rows.map((row) => {
      const openingStock =
        Number(row.opening_stock);

      const stockIn =
        Number(row.stock_in);

      const consumption =
        Number(row.consumption);

      const currentStock =
        openingStock +
        stockIn -
        consumption;

      return {
        materialId: row.material_id,

        code: row.item_code,

        name: row.item_details,

        group: row.items_group,

        unit: row.unit,

        openingStock,

        stockIn,

        consumption,

        currentStock,
      };
    });

    res.json({
      success: true,
      stock,
    });
  } catch (error) {
    console.error(
      "Failed to fetch stock:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Failed to fetch stock",
      error: error.message,
    });
  }
});

app.post("/api/stock/opening", async (req, res) => {
  const { materialId, quantity, date, remarks } = req.body;

  try {
    if (!materialId) {
      return res.status(400).json({
        success: false,
        message: "Material is required",
      });
    }

    if (!quantity || Number(quantity) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be greater than 0",
      });
    }

    const materialCheck = await pool.query(
      `
      SELECT id, item_code, item_details, unit
      FROM materials
      WHERE id = $1
      `,
      [materialId]
    );

    if (materialCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Material not found",
      });
    }

    const result = await pool.query(
      `
      INSERT INTO stock_movements (
        material_id,
        movement_type,
        quantity,
        movement_date,
        reference_no,
        remarks
      )
      VALUES (
  $1,
  'OPENING',
  $2,
  $3,
  'OPENING-STOCK',
  $4
)
      RETURNING *
      `,
      [
  materialId,
  Number(quantity),
  date || new Date().toISOString().slice(0, 10),
  remarks || null,
]
    );

    res.status(201).json({
      success: true,
      message: "Opening stock added successfully",
      movement: result.rows[0],
      material: materialCheck.rows[0],
    });
  } catch (error) {
    console.error(
      "Failed to add opening stock:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Failed to add opening stock",
      error: error.message,
    });
  }
});

app.post("/api/stock/in", async (req, res) => {
  const {
    materialId,
    quantity,
    date,
    referenceNo,
    remarks,
  } = req.body;

  try {
    if (!materialId) {
      return res.status(400).json({
        success: false,
        message: "Material is required",
      });
    }

    if (!quantity || Number(quantity) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be greater than 0",
      });
    }

    if (!date) {
      return res.status(400).json({
        success: false,
        message: "Stock In date is required",
      });
    }

    const materialCheck = await pool.query(
      `
      SELECT id, item_code, item_details, unit
      FROM materials
      WHERE id = $1
      `,
      [materialId]
    );

    if (materialCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Material not found",
      });
    }

    const result = await pool.query(
      `
      INSERT INTO stock_movements (
        material_id,
        movement_type,
        quantity,
        movement_date,
        reference_no,
        remarks
      )
      VALUES (
        $1,
        'STOCK_IN',
        $2,
        $3,
        $4,
        $5
      )
      RETURNING *
      `,
      [
        materialId,
        Number(quantity),
        date,
        referenceNo || null,
        remarks || null,
      ]
    );

    res.status(201).json({
      success: true,
      message: "Stock In added successfully",
      movement: result.rows[0],
      material: materialCheck.rows[0],
    });
  } catch (error) {
    console.error(
      "Failed to add stock in:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Failed to add Stock In",
      error: error.message,
    });
  }
});

/*
|--------------------------------------------------------------------------
| START SERVER
|--------------------------------------------------------------------------
*/

const PORT = 5000;

app.listen(PORT, () => {
  console.log(
    `Backend running at http://localhost:${PORT}`
  );
});