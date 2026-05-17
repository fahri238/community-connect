import pg from "pg";
import env from "./config.js";

const pool = new pg.Pool({ connectionString: env.DATABASE_URL });

pool.on("error", (err) => {
  console.error("Unexpected database pool error:", err);
});

export default pool;
