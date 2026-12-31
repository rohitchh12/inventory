import express from "express";
import cors from "cors";
import { pool } from "./db.js";

const app = express();
const PORT = 5001;

app.use(cors());
app.use(express.json());

app.get("/api/materials", async (req, res) => {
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

app.get("/api/test", (req, res) => {
  res.json({
    Message: "Ran Success",
    Timestamp: new Date().toISOString(),
  });
});

app.listen(PORT, () => {
  console.log(`running on http://localhost:${PORT}`);
});