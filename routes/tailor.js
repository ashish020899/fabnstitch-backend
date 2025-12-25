import express from "express";
import { db } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

/* ============================================
   AUTH + ROLE CHECK
============================================ */
router.use(authenticateToken);

// Tailor role check
router.use((req, res, next) => {
  if (req.user.role !== "tailor") {
    return res.status(403).json({ error: "Tailor access only" });
  }
  next();
});

/* ============================================
   DASHBOARD
   GET /api/tailor/dashboard
============================================ */
router.get("/dashboard", (req, res) => {
  const tailorId = req.user.id;

  db.query(
    `
    SELECT id, name, email, phone, city 
    FROM users WHERE id = ?
    `,
    [tailorId],
    (err, tailorResult) => {
      if (err) return res.status(500).json({ error: "Tailor fetch error" });

      db.query(
        `
        SELECT
          COUNT(*) AS total,
          SUM(status = 'confirmed') AS confirmed,
          SUM(status = 'stitching') AS stitching,
          SUM(status = 'finishing') AS finishing,
          SUM(status = 'quality_check') AS quality_check,
          SUM(status = 'ready') AS ready,
          SUM(status = 'delivered') AS delivered
        FROM orders
        WHERE tailor_id = ?
        `,
        [tailorId],
        (err, statsResult) => {
          if (err) return res.status(500).json({ error: "Stats error" });

          db.query(
            `
            SELECT 
              o.id,
              o.order_id,
              o.style,
              o.status,
              o.price,
              o.created_at,
              o.estimated_delivery,
              f.name AS fabric_name,
              f.color AS fabric_color,
              u.name AS customer_name,
              u.phone AS customer_phone
            FROM orders o
            LEFT JOIN fabrics f ON o.fabric_id = f.id
            LEFT JOIN users u ON o.user_id = u.id
            WHERE o.tailor_id = ?
              AND o.status NOT IN ('delivered')
            ORDER BY o.estimated_delivery ASC
            LIMIT 10
            `,
            [tailorId],
            (err, pendingOrders) => {
              if (err)
                return res.status(500).json({ error: "Orders error" });

              res.json({
                tailor: tailorResult[0],
                stats: statsResult[0],
                pendingOrders,
              });
            }
          );
        }
      );
    }
  );
});

/* ============================================
   GET ALL ASSIGNED ORDERS
   GET /api/tailor/orders
============================================ */
router.get("/orders", (req, res) => {
  const tailorId = req.user.id;
  const { status } = req.query;

  let query = `
    SELECT 
      o.id,
      o.order_id,
      o.style,
      o.status,
      o.price,
      o.created_at,
      o.estimated_delivery,
      o.delivery_address,
      o.notes,
      f.name AS fabric_name,
      f.color AS fabric_color,
      f.material AS fabric_material,
      u.name AS customer_name,
      u.phone AS customer_phone,
      u.email AS customer_email
    FROM orders o
    LEFT JOIN fabrics f ON o.fabric_id = f.id
    LEFT JOIN users u ON o.user_id = u.id
    WHERE o.tailor_id = ?
  `;

  const params = [tailorId];

  if (status && status !== "all") {
    query += " AND o.status = ?";
    params.push(status);
  }

  query += " ORDER BY o.estimated_delivery ASC";

  db.query(query, params, (err, orders) => {
    if (err) return res.status(500).json({ error: "Orders fetch error" });
    res.json({ orders });
  });
});

/* ============================================
   SINGLE ORDER DETAILS
   GET /api/tailor/orders/:id
============================================ */
router.get("/orders/:id", (req, res) => {
  const tailorId = req.user.id;
  const orderId = req.params.id;

  db.query(
    `
    SELECT 
      o.*,
      f.name AS fabric_name,
      f.color AS fabric_color,
      f.material AS fabric_material,
      u.name AS customer_name,
      u.phone AS customer_phone,
      u.email AS customer_email,
      u.address AS customer_address,
      u.city AS customer_city,
      m.chest,
      m.waist,
      m.shoulders,
      m.arm_length,
      m.jacket_length,
      m.neck
    FROM orders o
    LEFT JOIN fabrics f ON o.fabric_id = f.id
    LEFT JOIN users u ON o.user_id = u.id
    LEFT JOIN measurements m ON o.user_id = m.user_id
    WHERE o.order_id = ? AND o.tailor_id = ?
    `,
    [orderId, tailorId],
    (err, orders) => {
      if (err || !orders.length) {
        return res
          .status(404)
          .json({ error: "Order not found or not assigned" });
      }

      const order = orders[0];

      db.query(
        `
        SELECT 
          h.status,
          h.notes,
          h.created_at,
          u.name AS updated_by
        FROM order_status_history h
        LEFT JOIN users u ON h.updated_by = u.id
        WHERE h.order_id = ?
        ORDER BY h.created_at DESC
        `,
        [order.id],
        (err, history) => {
          if (err)
            return res.status(500).json({ error: "History error" });

          res.json({ order, history });
        }
      );
    }
  );
});

/* ============================================
   UPDATE ORDER STATUS
   PUT /api/tailor/orders/:id/status
============================================ */
router.put("/orders/:id/status", (req, res) => {
  const tailorId = req.user.id;
  const { status, notes } = req.body;

  const allowedStatuses = [
    "stitching",
    "finishing",
    "quality_check",
    "ready",
  ];

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: "Invalid status update" });
  }

  db.query(
    `
    SELECT id FROM orders 
    WHERE order_id = ? AND tailor_id = ?
    `,
    [req.params.id, tailorId],
    (err, orders) => {
      if (err || !orders.length) {
        return res.status(404).json({ error: "Order not found" });
      }

      const orderId = orders[0].id;

      db.query(
        `
        UPDATE orders 
        SET status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        `,
        [status, orderId],
        () => {
          db.query(
            `
            INSERT INTO order_status_history
            (order_id, status, notes, updated_by)
            VALUES (?, ?, ?, ?)
            `,
            [orderId, status, notes || null, tailorId],
            () => {
              res.json({
                message: "Order status updated successfully",
              });
            }
          );
        }
      );
    }
  );
});

/* ============================================
   TAILOR PROFILE
   GET /api/tailor/profile
============================================ */
router.get("/profile", (req, res) => {
  db.query(
    `
    SELECT id, email, name, phone, address, city, created_at
    FROM users WHERE id = ?
    `,
    [req.user.id],
    (err, users) => {
      if (err || !users.length) {
        return res.status(404).json({ error: "Tailor not found" });
      }

      db.query(
        `
        SELECT COUNT(*) AS total_completed
        FROM orders
        WHERE tailor_id = ? AND status = 'delivered'
        `,
        [req.user.id],
        (err, stats) => {
          if (err)
            return res.status(500).json({ error: "Stats error" });

          res.json({
            tailor: users[0],
            stats: stats[0],
          });
        }
      );
    }
  );
});

export default router;
