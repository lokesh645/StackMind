const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const {
  validateStartupConfig,
  parseAllowedOrigins,
  sanitizeConnectionError,
} = require('../utils/startupValidation');

const STRONG_SECRET = '9f8e7d6c5b4a3928172635445566778899aabbccddeeff001122334455667788';
const VALID_MONGO_URI = ['mongodb+srv://', 'sample_user', ':', 'sample_pass', '@cluster0.example.invalid/stackmind?retryWrites=true&w=majority'].join('');
const SERVER_PATH = path.resolve(__dirname, '../server.js');

test('parseAllowedOrigins trims whitespace and trailing slashes', () => {
  const origins = parseAllowedOrigins(' https://app.vercel.app/ , http://localhost:5173/// , ');
  assert.deepEqual(origins, ['https://app.vercel.app', 'http://localhost:5173']);
});

test('sanitizeConnectionError redacts credentials and raw connection strings', () => {
  const secretUri = ['mongodb+srv://', 'alice', ':', 'SuperSecretPass99', '@cluster0.example.invalid/stackmind'].join('');
  const localSecretUri = ['mongodb://', 'bob', ':', 'OtherSecret', '@10.0.0.1:27017/db'].join('');
  const rawMessage = `Authentication failed connecting to ${secretUri} and ${localSecretUri}`;
  const sanitized = sanitizeConnectionError(rawMessage, secretUri);

  assert.equal(sanitized.includes('SuperSecretPass99'), false);
  assert.equal(sanitized.includes('OtherSecret'), false);
  assert.equal(sanitized.includes('alice'), false);
  assert.equal(sanitized.includes('bob'), false);
  assert.match(sanitized, /\[redacted-mongodb-uri\]/);
  assert.match(sanitized, /mongodb:\/\/\*\*\*:\*\*\*@10\.0\.0\.1:27017\/db/);
});

test('production rejects missing MONGODB_URI, USE_LOCAL_STORE=true, weak JWT_SECRET, and missing CLIENT_URL', () => {
  const result = validateStartupConfig({
    NODE_ENV: 'production',
    USE_LOCAL_STORE: 'true',
    JWT_SECRET: 'your_super_secret_jwt_key_change_this_in_production',
    CLIENT_URL: '',
  });

  assert.equal(result.isProduction, true);
  assert.ok(result.errors.some((e) => e.includes('USE_LOCAL_STORE=true')));
  assert.ok(result.errors.some((e) => e.includes('MONGODB_URI is required')));
  assert.ok(result.errors.some((e) => e.includes('JWT_SECRET')));
  assert.ok(result.errors.some((e) => e.includes('CLIENT_URL is required')));
});

test('production rejects short or repetitive JWT_SECRET and placeholder URIs/origins', () => {
  const shortSecretResult = validateStartupConfig({
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb+srv://<username>:<password>@<cluster>.mongodb.net/stackmind',
    JWT_SECRET: 'short-secret',
    CLIENT_URL: 'https://your-app.vercel.app/dashboard',
  });

  assert.ok(shortSecretResult.errors.some((e) => e.includes('MONGODB_URI is invalid')));
  assert.ok(shortSecretResult.errors.some((e) => e.includes('at least 32 characters')));
  assert.ok(shortSecretResult.errors.some((e) => e.includes('placeholder')));

  const lowEntropyResult = validateStartupConfig({
    NODE_ENV: 'production',
    MONGODB_URI: VALID_MONGO_URI,
    JWT_SECRET: 'a'.repeat(40),
    CLIENT_URL: '*',
  });

  assert.ok(lowEntropyResult.errors.some((e) => e.includes('placeholder or weak')));
  assert.ok(lowEntropyResult.errors.some((e) => e.includes('wildcard')));
});

test('production passes validation with strong JWT_SECRET, valid MONGODB_URI, and CLIENT_URL', () => {
  const result = validateStartupConfig({
    NODE_ENV: 'production',
    PORT: '10000',
    MONGODB_URI: VALID_MONGO_URI,
    JWT_SECRET: STRONG_SECRET,
    CLIENT_URL: 'https://stackmind-friend.vercel.app/',
    GEMINI_API_KEY: 'mock-gemini-key',
  });

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.allowedOrigins, ['https://stackmind-friend.vercel.app']);
  assert.equal(result.port, '10000');
});

test('development preserves local fallback mode when MONGODB_URI is absent or USE_LOCAL_STORE=true', () => {
  const noUriResult = validateStartupConfig({
    NODE_ENV: 'development',
    JWT_SECRET: 'local-dev-secret',
  });
  assert.deepEqual(noUriResult.errors, []);
  assert.deepEqual(noUriResult.allowedOrigins, ['http://localhost:5173']);

  const localStoreResult = validateStartupConfig({
    NODE_ENV: 'development',
    USE_LOCAL_STORE: 'true',
  });
  assert.deepEqual(localStoreResult.errors, []);
});

test('server.js process exits non-zero in production when USE_LOCAL_STORE=true or config is invalid', () => {
  const run = spawnSync(process.execPath, [SERVER_PATH], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      USE_LOCAL_STORE: 'true',
      JWT_SECRET: 'placeholder_secret',
    },
    encoding: 'utf8',
    timeout: 10000,
  });

  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /Startup configuration validation failed/);
  assert.match(run.stderr, /USE_LOCAL_STORE=true/);
  assert.equal(run.stderr.includes('placeholder_secret'), false);
});

test('server.js process exits non-zero without leaking credentials when production MongoDB connection fails', () => {
  const badPassword = 'SuperSecretTestPassword123';
  const badUri = ['mongodb://', 'baduser', ':', badPassword, '@127.0.0.1:1/stackmind?serverSelectionTimeoutMS=500'].join('');
  const run = spawnSync(process.execPath, [SERVER_PATH], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      MONGODB_URI: badUri,
      JWT_SECRET: STRONG_SECRET,
      CLIENT_URL: 'https://stackmind-friend.vercel.app',
    },
    encoding: 'utf8',
    timeout: 20000,
  });

  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /MongoDB connection failed/);
  assert.equal(run.stderr.includes(badPassword), false);
  assert.equal(run.stderr.includes('baduser'), false);
});
