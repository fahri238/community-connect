// Database migration — runs the SQL schema from docs/database-schema.sql
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pool from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const sqlPath = path.resolve(__dirname, "../../docs/database-schema.sql");
  const sql = fs.readFileSync(sqlPath, "utf-8");

  console.log("⏳ Running migration from docs/database-schema.sql ...");
  try {
    await pool.query(sql);
    console.log("✅ Migration completed successfully!");
  } catch (err: any) {
    // If types/tables already exist, that's fine
    if (err.code === "42710" || err.code === "42P07") {
      console.log("ℹ️  Tables/types already exist — skipping.");
    } else {
      console.error("❌ Migration failed:", err.message);
      process.exit(1);
    }
  } finally {
    await pool.end();
  }
}

migrate();
