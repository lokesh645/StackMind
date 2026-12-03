const MIN_PRODUCTION_JWT_SECRET_LENGTH = 32;

const WEAK_OR_PLACEHOLDER_PATTERNS = [
  'your_super_secret',
  'replace_with',
  'replace-with',
  'change_this',
  'change-this',
  'changeme',
  'change_me',
  'placeholder',
  'your_jwt_secret',
  'jwt_secret',
  'supersecret',
  'secret_key',
  'my_secret',
  'default_secret',
  'dev_secret',
  'test_secret',
  '<jwt_secret>',
  '<secret>',
  'password',
  '123456',
  'qwerty',
  'example',
];

const PLACEHOLDER_MONGO_PATTERNS = [
  '<username>',
  '<user>',
  '<password>',
  '<cluster>',
  '<dbname>',
  'your_mongodb_uri',
  'your-cluster',
];

const PLACEHOLDER_ORIGIN_PATTERNS = [
  '<',
  '>',
  'your-frontend',
  'your-vercel',
  'your-app',
  'your-domain',
  'example.com',
];

const normalizeOrigin = (origin = '') => origin.trim().replace(/\/+$/, '');

const parseAllowedOrigins = (value = '') =>
  String(value || '')
    .split(',')
    .map((origin) => normalizeOrigin(origin))
    .filter(Boolean);

const sanitizeConnectionError = (message = '', mongoUri = '') => {
  let sanitized = String(message || 'Connection failed');

  if (mongoUri && String(mongoUri).trim()) {
    sanitized = sanitized.split(String(mongoUri).trim()).join('[redacted-mongodb-uri]');
  }

  sanitized = sanitized
    .replace(/(mongodb(?:\+srv)?:\/\/)([^@\s/]+)@/gi, '$1***:***@')
    .replace(/\/\/([^:@\s]+):([^@\s]+)@/g, '//***:***@');

  return sanitized;
};

const isPlaceholderOrWeakJwtSecret = (secret = '') => {
  const trimmed = String(secret || '').trim();
  if (!trimmed) return true;

  const lower = trimmed.toLowerCase();
  if (WEAK_OR_PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern))) {
    return true;
  }

  // Reject single-character or overly repetitive strings such as "aaaa..."
  if (new Set(trimmed).size < 8) {
    return true;
  }

  return false;
};

const isPlaceholderMongoUri = (uri = '') => {
  const lower = String(uri || '').trim().toLowerCase();
  return PLACEHOLDER_MONGO_PATTERNS.some((pattern) => lower.includes(pattern));
};

const isValidMongoUri = (uri = '') => {
  const trimmed = String(uri || '').trim();
  return /^mongodb(?:\+srv)?:\/\/(?:[^@\s/]+@)?[^/\s?]+/i.test(trimmed);
};

const validateOriginEntry = (origin) => {
  if (origin === '*') {
    return 'CLIENT_URL cannot contain wildcard "*" when credentials are enabled.';
  }

  const lower = origin.toLowerCase();
  if (PLACEHOLDER_ORIGIN_PATTERNS.some((pattern) => lower.includes(pattern))) {
    return 'CLIENT_URL contains placeholder values. Set it to your deployed frontend origin URL.';
  }

  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return `CLIENT_URL entry "${origin}" is not a valid URL.`;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return `CLIENT_URL entry "${origin}" must use http:// or https://.`;
  }

  if (parsed.origin !== origin) {
    return `CLIENT_URL entry "${origin}" must be an origin without paths, query strings, or hashes.`;
  }

  return null;
};

const validateStartupConfig = (env = process.env) => {
  const nodeEnv = String(env.NODE_ENV || '').trim().toLowerCase();
  const isProduction = nodeEnv === 'production';
  const port = env.PORT || 5000;
  const useLocalStore = String(env.USE_LOCAL_STORE || '').trim().toLowerCase() === 'true';
  const mongoUri = String(env.MONGODB_URI || '').trim();
  const jwtSecret = String(env.JWT_SECRET || '').trim();
  const rawClientUrl = String(env.CLIENT_URL || '').trim();
  const allowedOrigins = parseAllowedOrigins(
    isProduction ? rawClientUrl : rawClientUrl || 'http://localhost:5173'
  );

  const errors = [];
  const warnings = [];

  if (isProduction) {
    if (useLocalStore) {
      errors.push(
        'USE_LOCAL_STORE=true is not allowed when NODE_ENV=production. Configure MONGODB_URI instead.'
      );
    }

    if (!mongoUri) {
      errors.push(
        'MONGODB_URI is required when NODE_ENV=production. Local JSON fallback is disabled in production.'
      );
    } else if (isPlaceholderMongoUri(mongoUri) || !isValidMongoUri(mongoUri)) {
      errors.push(
        'MONGODB_URI is invalid or still contains placeholder values. Provide a valid mongodb:// or mongodb+srv:// URI.'
      );
    }

    if (!jwtSecret) {
      errors.push('JWT_SECRET is required when NODE_ENV=production.');
    } else {
      if (jwtSecret.length < MIN_PRODUCTION_JWT_SECRET_LENGTH) {
        errors.push(
          `JWT_SECRET must be at least ${MIN_PRODUCTION_JWT_SECRET_LENGTH} characters long when NODE_ENV=production.`
        );
      }
      if (isPlaceholderOrWeakJwtSecret(jwtSecret)) {
        errors.push(
          'JWT_SECRET uses a placeholder or weak pattern. Generate a strong random secret for production.'
        );
      }
    }

    if (!rawClientUrl || allowedOrigins.length === 0) {
      errors.push(
        'CLIENT_URL is required when NODE_ENV=production (set it to your frontend origin, e.g. https://your-app.vercel.app).'
      );
    } else {
      for (const origin of allowedOrigins) {
        const originError = validateOriginEntry(origin);
        if (originError) {
          errors.push(originError);
        } else if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
          warnings.push(
            `CLIENT_URL includes local origin "${origin}" while NODE_ENV=production.`
          );
        }
      }
    }
  } else {
    if (!useLocalStore && mongoUri && (isPlaceholderMongoUri(mongoUri) || !isValidMongoUri(mongoUri))) {
      errors.push(
        'MONGODB_URI is invalid or still contains placeholder values. Fix MONGODB_URI or set USE_LOCAL_STORE=true for local development.'
      );
    }

    if (!jwtSecret) {
      warnings.push('JWT_SECRET is not set. Auth routes require JWT_SECRET to sign and verify tokens.');
    } else if (jwtSecret.length < MIN_PRODUCTION_JWT_SECRET_LENGTH || isPlaceholderOrWeakJwtSecret(jwtSecret)) {
      warnings.push(
        'JWT_SECRET is short or uses a placeholder value. Use a strong 32+ character secret before deploying to production.'
      );
    }

    for (const origin of allowedOrigins) {
      const originError = validateOriginEntry(origin);
      if (originError) {
        errors.push(originError);
      }
    }
  }

  const hasGeminiKey = Boolean(String(env.GEMINI_API_KEY || '').trim());
  const hasOpenRouterKey = Boolean(String(env.OPENROUTER_API_KEY || '').trim());
  if (!hasGeminiKey && !hasOpenRouterKey) {
    warnings.push(
      'Neither GEMINI_API_KEY nor OPENROUTER_API_KEY is configured. Code reviews will use static fallback analysis.'
    );
  }

  return {
    isProduction,
    port,
    useLocalStore,
    mongoUri,
    allowedOrigins,
    errors,
    warnings,
  };
};

module.exports = {
  MIN_PRODUCTION_JWT_SECRET_LENGTH,
  parseAllowedOrigins,
  sanitizeConnectionError,
  isPlaceholderOrWeakJwtSecret,
  isPlaceholderMongoUri,
  isValidMongoUri,
  validateStartupConfig,
};
