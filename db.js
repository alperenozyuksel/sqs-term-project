const { Pool } = require('pg');
if (process.env.DB_SCHEMA && !/^[a-z][a-z0-9_]*$/.test(process.env.DB_SCHEMA)) {
  throw new Error('Geçersiz veritabanı şeması.');
}

const pool = new Pool({
  ...(process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.POSTGRES_HOST || '127.0.0.1',
        port: Number(process.env.POSTGRES_PORT || 5432),
        database: process.env.POSTGRES_DB,
        user: process.env.POSTGRES_USER,
        password: process.env.POSTGRES_PASSWORD,
      }),
  max: Number(process.env.DB_POOL_SIZE || 5),
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
  options: process.env.DB_SCHEMA ? `-c search_path=${process.env.DB_SCHEMA}` : undefined,
});

pool.on('error', (error) => {
  console.error('Veritabanı bağlantı hatası:', error.message);
});

module.exports = pool;
