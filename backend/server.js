require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');

const authRoutes = require('./routes/auth');
const reviewRoutes = require('./routes/review');
const historyRoutes = require('./routes/history');
const errorHandler = require('./middleware/errorHandler');
const User = require('./models/User');
const Review = require('./models/Review');
const {
  validateStartupConfig,
  sanitizeConnectionError,
} = require('./utils/startupValidation');

const startupConfig = validateStartupConfig(process.env);

for (const warning of startupConfig.warnings) {
  console.warn(`⚠️ ${warning}`);
}

if (startupConfig.errors.length > 0) {
  console.error('❌ Startup configuration validation failed:');
  for (const errMessage of startupConfig.errors) {
    console.error(`   - ${errMessage}`);
  }
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1);
app.locals.persistenceMode = 'mongo';

const { allowedOrigins, isProduction, port: PORT, mongoUri: MONGODB_URI, useLocalStore } = startupConfig;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.trim().replace(/\/+$/, '');
    if (allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }

    const corsError = new Error(`Origin ${origin} is not allowed by CORS`);
    corsError.statusCode = 403;
    return callback(corsError);
  },
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(morgan(isProduction ? 'combined' : 'dev'));

// Health check (before rate limiters so platform health probes are never throttled)
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'STACKMIND API is running 🚀',
    persistenceMode: app.locals.persistenceMode,
    timestamp: new Date(),
  });
});

// Global rate limiter — 100 requests per 15 min per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api', limiter);

// Stricter limiter for AI review endpoint
const reviewLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { success: false, message: 'Review limit reached. Please wait a minute.' },
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/review', reviewLimiter, reviewRoutes);
app.use('/api/history', historyRoutes);

// Serve a built frontend when the React app is deployed from the same service.
const frontendDistPath = path.resolve(__dirname, '../frontend/dist');
const frontendIndexPath = path.join(frontendDistPath, 'index.html');

if (fs.existsSync(frontendIndexPath)) {
  app.use(express.static(frontendDistPath));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }

    return res.sendFile(frontendIndexPath);
  });
}

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Database + Server Start ─────────────────────────────────────────────────
const startServer = (mode) => {
  if (app.locals.serverStarted) return;
  app.locals.persistenceMode = mode;
  app.locals.serverStarted = true;

  app.listen(PORT, () => {
    if (mode === 'mongo') {
      console.log('✅ MongoDB connected');
    } else {
      console.warn('⚠️ Running in local file-backed mode (development only)');
    }
    console.log(`🚀 Server running on port ${PORT}`);
  });
};

if (!isProduction && useLocalStore) {
  console.warn('⚠️ USE_LOCAL_STORE=true. Starting in local file-backed mode.');
  startServer('local');
} else if (!isProduction && !MONGODB_URI) {
  console.warn('⚠️ Missing MONGODB_URI. Starting in local file-backed mode.');
  startServer('local');
} else {
  mongoose.connection.on('error', (err) => {
    console.error('❌ MongoDB runtime error:', sanitizeConnectionError(err?.message, MONGODB_URI));
  });

  mongoose
    .connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
    .then(async () => {
      await Promise.all([User.init(), Review.init()]);
      startServer('mongo');
    })
    .catch((err) => {
      console.error('❌ MongoDB connection failed:', sanitizeConnectionError(err?.message, MONGODB_URI));
      if (isProduction) {
        console.error('   Verify MONGODB_URI credentials, cluster host, database permissions, and Atlas network access rules.');
      } else {
        console.error('   Fix the Atlas connection string, whitelist your IP, or set USE_LOCAL_STORE=true for local-only development.');
      }
      process.exit(1);
    });
}

module.exports = app;
