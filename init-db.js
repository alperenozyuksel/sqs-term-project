const pool = require('./db');
import('./store.mjs').then(async ({ initialize }) => {
  try {
    await initialize();
    console.log('Veritabanı hazır; mevcut kayıtlar korundu.');
  } catch (error) {
    console.error('Veritabanı hazırlanamadı:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
});
