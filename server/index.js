import { config } from './config.js';
import { getDb } from './db.js';
import { seedDatabase } from './seed.js';
import { createApp } from './app.js';

getDb();
seedDatabase();

const app = createApp();
app.listen(config.port, () => {
  console.log(`Support Ticketing API running at http://localhost:${config.port}`);
});
