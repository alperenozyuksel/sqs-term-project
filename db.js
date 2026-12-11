const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.POSTGRES_HOST || "127.0.0.1",
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
});

pool.on("error", (error) => {
  console.error("Veritabanı bağlantı hatası:", error.message);
});

module.exports = pool;