// Preserve the tutorial entry point; implementation uses ES modules.
import('./server.mjs').catch((error) => {
  console.error('Sunucu başlatılamadı:', error.message);
  process.exitCode = 1;
});
