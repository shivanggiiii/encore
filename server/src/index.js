require('dotenv').config();

// The JWT secret must be set in server/.env. There is deliberately no default value.
const jwtSecret = process.env.JWT_SECRET || '';
if (jwtSecret.length < 16 || jwtSecret.startsWith('change_this')) {
  console.error('\nJWT_SECRET is missing or too weak. Copy server/.env.example to server/.env and set JWT_SECRET to a long random string.');
  console.error('Generate one with:  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"\n');
  process.exit(1);
}

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./db/connection');
const { seedAdmin } = require('./db/seedAdmin');

async function start() {
  await connectDB();
  await seedAdmin();

  const app = express();
  // CORS: the React app is normally served by this same server (one URL), so no CORS is needed.
  // If the React app is hosted somewhere else, list its address(es) in CORS_ORIGIN (comma separated).
  // In development (no CORS_ORIGIN, not production) every origin is allowed to keep things easy.
  const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean);
  if (corsOrigins.length) app.use(cors({ origin: corsOrigins }));
  else if (process.env.NODE_ENV !== 'production') app.use(cors());
  app.use(express.json());

  app.use('/api/health', require('./routes/health'));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/tickets', require('./routes/tickets'));
  app.use('/api/purchases', require('./routes/purchases'));
  app.use('/api/transactions', require('./routes/transactions'));
  app.use('/api/admin', require('./routes/admin'));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Route not found' }));

  // Production mode: after `npm run build`, the API server also serves the React app (one port, one command)
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
