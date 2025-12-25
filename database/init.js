import { db } from "../db.js";

/* ============================================
   MySQL Initialization
============================================ */
export const initializeDatabase = () => {
  return new Promise((resolve, reject) => {
    db.query("SELECT 1", (err) => {
      if (err) {
        console.error("❌ MySQL connection failed:", err);
        reject(err);
      } else {
        console.log("✅ MySQL connected successfully");
        resolve();
      }
    });
  });
};
