-- current stock check


SELECT
    m.item_code,
    m.item_details,
    m.items_group,
    m.unit,

    COALESCE(SUM(
        CASE
            WHEN sm.movement_type = 'OPENING'
            THEN sm.quantity
            ELSE 0
        END
    ), 0) AS opening_stock,

    COALESCE(SUM(
        CASE
            WHEN sm.movement_type = 'STOCK_IN'
            THEN sm.quantity
            ELSE 0
        END
    ), 0) AS stock_in,

    COALESCE(SUM(
        CASE
            WHEN sm.movement_type = 'CONSUMPTION'
            THEN sm.quantity
            ELSE 0
        END
    ), 0) AS consumed,

    COALESCE(SUM(
        CASE
            WHEN sm.movement_type = 'OPENING'
            THEN sm.quantity
            WHEN sm.movement_type = 'STOCK_IN'
            THEN sm.quantity
            WHEN sm.movement_type = 'CONSUMPTION'
            THEN -sm.quantity
            ELSE 0
        END
    ), 0) AS current_stock



-- audit query to check whether the consumption for any material being saved in consumptions db is actually also reflected on the stock_movements db (
-- this is actually pretty useful to check whether consumption entry API or consumption entry editing API is working as it is are supposed to be

SELECT 
  m.id AS material_id,
  m.item_code,
  m.item_details,
  m.unit,
  COALESCE(ci_totals.total_consumed, 0) AS total_in_consumption_items,
  COALESCE(sm_totals.total_stock_out, 0) AS total_in_stock_movements,
  (COALESCE(ci_totals.total_consumed, 0) - COALESCE(sm_totals.total_stock_out, 0)) AS discrepancy
FROM materials m
LEFT JOIN (
  SELECT material_id, SUM(quantity) AS total_consumed
  FROM consumption_items
  GROUP BY material_id
) ci_totals ON m.id = ci_totals.material_id
LEFT JOIN (
  SELECT material_id, SUM(quantity) AS total_stock_out
  FROM stock_movements
  WHERE movement_type = 'CONSUMPTION'
  GROUP BY material_id
) sm_totals ON m.id = sm_totals.material_id
WHERE COALESCE(ci_totals.total_consumed, 0) != COALESCE(sm_totals.total_stock_out, 0)
ORDER BY m.item_code;


-- this query restores the stock_movements db based on consumption entries page

BEGIN;

-- 1. Wipe all CONSUMPTION movements (clean slate, zero duplicates, zero ghosts)
DELETE FROM stock_movements WHERE movement_type = 'CONSUMPTION';

-- 2. Cleanly rebuild every single consumption movement from consumption_items
INSERT INTO stock_movements (
  material_id,
  movement_type,
  quantity,
  movement_date,
  reference_no,
  remarks,
  consumption_id
)
SELECT 
  ci.material_id,
  'CONSUMPTION' AS movement_type,
  ci.quantity,
  c.consumption_date AS movement_date,
  c.order_no AS reference_no,
  CONCAT('Consumption for Order ', c.order_no, ', Item ', c.item_no) AS remarks,
  c.id AS consumption_id
FROM consumption_items ci
JOIN consumptions c ON c.id = ci.consumption_id;

COMMIT;
