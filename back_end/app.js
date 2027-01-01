import { withActivityContext } from './services/activityContext.js';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { createActivityRouter } from './activity.js';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import morgan from 'morgan';
import cors from 'cors';

import { usersRouter } from './users.js';
import { workshopsRouter } from './workshops.js';
import { productionsRouter } from './productions.js';
import { analyticsRouter } from "./analytics.js";
import { materialsRouter } from "./materials.js";
import { cycleRouter } from "./cycleScheduler.js";
import { stripeRouter } from "./stripe.js";
import { showcasesRouter } from "./showcases.js";
import { homepageRouter } from "./homepage.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

export const connection = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  // Workshop and showcase DATETIME values are stored as UTC clock values.
  timezone: 'Z',
  multipleStatements: true,
  waitForConnections: true
});

export const app = express();

const PORT = process.env.PORT || 3036;

app.use(cors(
    { allowedHeaders: ['Content-Type', 'Authorization'], exposedHeaders: ['X-Request-ID'] }
));
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.set('X-Request-ID', req.requestId);
  withActivityContext({ requestId: req.requestId }, next);
});
// Route templates omit query values and token-bearing path segments.
morgan.token('safe-route', req => req.route?.path || 'unmatched');
morgan.token('request-id', req => req.requestId);
app.use(morgan(':method :safe-route :status :response-time ms request=:request-id'));

// Stripe webhook needs raw body for signature verification —
// mount it BEFORE the global express.json() parser.
app.use('/api/stripe/webhook', express.raw({ type: 'application/json' }));

app.use(express.json());

app.use('/api/admin/activity', createActivityRouter({ connection, authenticateTokenAdmin }));
app.use('/api/users', usersRouter);
app.use('/api/workshops', workshopsRouter);
app.use('/api/productions', productionsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/materials', materialsRouter);
app.use('/api/cycle', cycleRouter);
app.use('/api/stripe', stripeRouter);
app.use('/api/showcases', showcasesRouter);
app.use('/api/homepage', homepageRouter);

export async function authenticateToken(req, res, next) {
    await verifyToken(req, res, next, false);
  }
  
export async function authenticateTokenAdmin(req, res, next) {
await verifyToken(req, res, next, true);
}

async function verifyToken(req, res, next, requireAdmin) {
const authHeader = req.headers['authorization'];
const token = authHeader && authHeader.split(' ')[1];

if (!token) {
    console.warn(`[auth] rejected: reason=no_token, route=${req.route?.path || 'unmatched'}, method=${req.method}`);
    return res.status(401).send('No Access Token Provided');
}

try {
    const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);

    // Always fetch full user record
    const [[userRow]] = await connection.query(
    'SELECT user_id, email, user_type, email_verified FROM users WHERE email = ? LIMIT 1',
    [decoded.email]
    );

    if (!userRow) {
    console.warn(`[auth] rejected: reason=user_not_found, route=${req.route?.path || 'unmatched'}, reasonDetail=account_missing`);
    return res.status(403).send('Invalid user');
    }

    const isAdmin = userRow.user_type === 'admin';

    // If this route requires admin, enforce it
    if (requireAdmin && !isAdmin) {
    console.warn(`[auth] rejected: reason=admin_required, route=${req.route?.path || 'unmatched'}, userId=${userRow.user_id}`);
    return res.status(403).send('Access Denied: admin privileges required');
    }

    // Attach complete info to req.user
    req.user = {
    ...decoded,
    user_id: userRow.user_id,
    is_admin: isAdmin,
    user_type: userRow.user_type,
    email_verified: Boolean(userRow.email_verified)
    };

    next();
} catch (error) {
    console.warn(`[auth] rejected: reason=invalid_token, route=${req.route?.path || 'unmatched'}, error=${error.message}`);
    return res.status(403).send(`Invalid Token: ${error.message}`);
}
}

app.get('/health', (req,res)=>res.json({ ok:true, env:{
  PORT:process.env.PORT, HAS_ACCESS_SECRET:!!process.env.ACCESS_TOKEN_SECRET,
  DB_HOST:process.env.DB_HOST, DB_DB:process.env.DB_DATABASE
}}));

// Start the HTTP server in normal app contexts. Scripts that only need
// the DB pool (e.g. AI analysis scripts) can set DISABLE_APP_LISTEN=true
// *before* importing any modules that depend on this file.
if (!process.env.DISABLE_APP_LISTEN) {
  const server = app.listen(PORT, () => {
    console.log(`Server Listening on ${PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `\n[FATAL] Port ${PORT} is already in use. ` +
        `Another instance is likely already running.\n` +
        `  → Run "lsof -i :${PORT}" to see what owns this port.\n` +
        `  → Or "pm2 ls" to check running processes.\n`
      );
      // Exit 0 so PM2 stop_exit_codes can prevent restart loops
      process.exit(0);
    }
    console.error('Server startup error:', err);
    process.exit(1);
  });
}
