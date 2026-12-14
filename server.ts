import { startServer } from './server/index.js';

startServer().catch((err) => {
  console.error('Failed to start VideoShow Studio server:', err);
  process.exit(1);
});
