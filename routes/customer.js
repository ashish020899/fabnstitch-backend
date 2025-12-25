import express from "express";
import { body, validationResult } from "express-validator";
import { db } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

/* ============================================
   AUTH REQUIRED FOR ALL CUSTOMER ROUTES
============================================ */
router.use(authenticateToken);

/* ============================================
   DASHBOARD (STATS + SUMMARY)
   GET /api/customer/dashboard
============================================ */
router.get("/dashboard", (req, res) => {
  const userId = req.user.id;

  db.query(
    `
    SELECT 
      COUNT(*) AS totalOrders,
      SUM(status IN ('pending','confirmed','stitching','finishing')) AS activeOrders,
      SUM(status = 'delivered') AS completedOrders
    FROM orders WHERE user_id = ?
    `,
    [userId],
    (err, stats) => {
      if (err) return res.status(500).json({ error: "Stats error" });

      db.query(
        `
        SELECT id, name, email, phone, city 
        FROM users WHERE id = ?
        `,
        [userId],
        (err, users) => {
          if (err) return res.status(500).json({ error: "User error" });

          res.json({
            user: users[0],
            stats: stats[0],
          });
        }
      );
    }
  );
});

/* ============================================
   PROFILE
   GET /api/customer/profile
============================================ */
router.get("/profile", (req, res) => {
  db.query(
    `
    SELECT id, email, name, phone, address, city, created_at 
    FROM users WHERE id = ?
    `,
    [req.user.id],
    (err, results) => {
      if (err) return res.status(500).json({ error: "Profile error" });
      if (!results.length) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json({ user: results[0] });
    }
  );
});

/* ============================================
   UPDATE PROFILE
   PUT /api/customer/profile
============================================ */
router.put(
  "/profile",
  [
    body("name").optional().notEmpty(),
    body("phone").optional().notEmpty(),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, phone, address, city } = req.body;

    db.query(
      `
      UPDATE users SET
        name = COALESCE(?, name),
        phone = COALESCE(?, phone),
        address = COALESCE(?, address),
        city = COALESCE(?, city)
      WHERE id = ?
      `,
      [name, phone, address, city, req.user.id],
      (err) => {
        if (err) return res.status(500).json({ error: "Update failed" });
        res.json({ message: "Profile updated successfully" });
      }
    );
  }
);

/* ============================================
   MEASUREMENTS
   GET /api/customer/measurements
============================================ */
router.get("/measurements", (req, res) => {
  db.query(
    "SELECT * FROM measurements WHERE user_id = ?",
    [req.user.id],
    (err, rows) => {
      if (err) return res.status(500).json({ error: "Measurements error" });
      res.json({ measurements: rows[0] || null });
    }
  );
});

/* ============================================
   ORDERS (WITH JOINS)
   GET /api/customer/orders
============================================ */
router.get("/orders", (req, res) => {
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
      u.name AS tailor_name
    FROM orders o
    LEFT JOIN fabrics f ON o.fabric_id = f.id
    LEFT JOIN users u ON o.tailor_id = u.id
    WHERE o.user_id = ?
    ORDER BY o.created_at DESC
    `,
    [req.user.id],
    (err, orders) => {
      if (err) return res.status(500).json({ error: "Orders error" });
      res.json({ orders });
    }
  );
});

/* ============================================
   SINGLE ORDER + HISTORY
   GET /api/customer/orders/:id
============================================ */
router.get("/orders/:id", (req, res) => {
  const orderId = req.params.id;

  db.query(
    `
    SELECT * FROM orders 
    WHERE order_id = ? AND user_id = ?
    `,
    [orderId, req.user.id],
    (err, orders) => {
      if (err || !orders.length) {
        return res.status(404).json({ error: "Order not found" });
      }

      db.query(
        `
        SELECT status, notes, created_at 
        FROM order_status_history
        WHERE order_id = ?
        ORDER BY created_at DESC
        `,
        [orders[0].id],
        (err, history) => {
          if (err) return res.status(500).json({ error: "History error" });
          res.json({ order: orders[0], history });
        }
      );
    }
  );
});

/* ============================================
   SUPPORT TICKETS
   GET /api/customer/tickets
============================================ */
router.get("/tickets", (req, res) => {
  db.query(
    `
    SELECT * FROM tickets
    WHERE user_id = ?
    ORDER BY created_at DESC
    `,
    [req.user.id],
    (err, tickets) => {
      if (err) return res.status(500).json({ error: "Tickets error" });
      res.json({ tickets });
    }
  );
});

/* ============================================
   CREATE SUPPORT TICKET
   POST /api/customer/tickets
============================================ */
router.post(
  "/tickets",
  [
    body("subject").notEmpty(),
    body("message").notEmpty(),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { subject, message, priority = "medium" } = req.body;

    db.query(
      `
      INSERT INTO tickets (user_id, subject, message, priority)
      VALUES (?, ?, ?, ?)
      `,
      [req.user.id, subject, message, priority],
      (err, result) => {
        if (err) return res.status(500).json({ error: "Ticket create error" });
        res.status(201).json({
          message: "Ticket created successfully",
          ticketId: result.insertId,
        });
      }
    );
  }
);

export default router;


