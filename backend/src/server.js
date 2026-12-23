import app from './app.js';
import { env } from './config/env.js';
import { connectWithRetry } from './config/db.js';
import { startReminders } from './services/reminders.js';
import { closeAllClients } from './services/notifier.js';

const server = app.listen(env.port, () => console.log(`WorkSync API on http://localhost:${env.port}`));
// Node closes idle keep-alive sockets after 5s by default; a proxy that reuses one then gets ECONNRESET.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

connectWithRetry();
startReminders();

const shutdown = () => {
  closeAllClients(); // let browsers reconnect cleanly instead of seeing a reset
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
