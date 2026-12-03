const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const SERVER_PATH = path.resolve(__dirname, '../server.js');
const LOCAL_DB_PATH = path.resolve(__dirname, '../data/local-db.json');
const TEST_PORT = 5099;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

const waitForServerReady = async (child) => {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited prematurely with code ${child.exitCode}`);
    }
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // retry until listening
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('Timed out waiting for local test server');
};

test('end-to-end API flow works in local development mode without pre-seeded data', async () => {
  const hadExistingDb = fs.existsSync(LOCAL_DB_PATH);
  const originalDbBackup = hadExistingDb ? fs.readFileSync(LOCAL_DB_PATH, 'utf8') : null;
  if (hadExistingDb) {
    fs.unlinkSync(LOCAL_DB_PATH);
  }

  const child = spawn(process.execPath, [SERVER_PATH], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'development',
      PORT: String(TEST_PORT),
      USE_LOCAL_STORE: 'true',
      MONGODB_URI: '',
      GEMINI_API_KEY: '',
      OPENROUTER_API_KEY: '',
      JWT_SECRET: 'local-integration-test-secret-0123456789abcdef',
      CLIENT_URL: 'http://localhost:5173',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServerReady(child);

    // 1. Health endpoint
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthData = await healthRes.json();
    assert.equal(healthData.success, true);
    assert.equal(healthData.persistenceMode, 'local');

    // 2. CORS allow vs reject
    const corsRejected = await fetch(`${BASE_URL}/api/health`, {
      headers: { Origin: 'https://unauthorized.example' },
    });
    assert.equal(corsRejected.status, 403);

    const corsAllowed = await fetch(`${BASE_URL}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(corsAllowed.status, 200);
    assert.equal(corsAllowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');

    // 3. Signup
    const signupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Developer',
        email: 'dev@example.com',
        password: 'password123',
      }),
    });
    assert.equal(signupRes.status, 201);
    const signupData = await signupRes.json();
    assert.ok(signupData.token);
    assert.equal(signupData.user.email, 'dev@example.com');

    // 4. Auth /me
    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${signupData.token}` },
    });
    assert.equal(meRes.status, 200);
    const meData = await meRes.json();
    assert.equal(meData.user.name, 'Test Developer');

    // 5. Language mismatch returns HTTP 422
    const mismatchRes = await fetch(`${BASE_URL}/api/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${signupData.token}`,
      },
      body: JSON.stringify({
        code: "import math\ndef area(r):\n    return math.pi * r * r\nprint(area(2))",
        language: 'javascript',
      }),
    });
    assert.equal(mismatchRes.status, 422);
    const mismatchData = await mismatchRes.json();
    assert.equal(mismatchData.detectedLanguage, 'python');

    // 6. Valid review succeeds with static fallback when AI keys are absent
    const reviewRes = await fetch(`${BASE_URL}/api/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${signupData.token}`,
      },
      body: JSON.stringify({
        code: 'function twoSum(nums, target) {\n  for (let i = 0; i < nums.length; i++) {\n    for (let j = i + 1; j < nums.length; j++) {\n      if (nums[i] + nums[j] === target) return [i, j];\n    }\n  }\n  return [];\n}',
        language: 'javascript',
        interviewMode: true,
        focusAreas: ['performance'],
      }),
    });
    assert.equal(reviewRes.status, 201);
    const reviewData = await reviewRes.json();
    assert.equal(reviewData.isFallback, true);
    assert.equal(reviewData.providerUsed, 'static-fallback');
    assert.ok(reviewData.review.id);

    // 7. History listing, detail fetch, and deletion
    const historyRes = await fetch(`${BASE_URL}/api/history`, {
      headers: { Authorization: `Bearer ${signupData.token}` },
    });
    assert.equal(historyRes.status, 200);
    const historyData = await historyRes.json();
    assert.equal(historyData.total, 1);
    assert.equal(historyData.reviews[0].rawResponse, undefined);

    const detailRes = await fetch(`${BASE_URL}/api/history/${reviewData.review.id}`, {
      headers: { Authorization: `Bearer ${signupData.token}` },
    });
    assert.equal(detailRes.status, 200);

    const deleteRes = await fetch(`${BASE_URL}/api/history/${reviewData.review.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${signupData.token}` },
    });
    assert.equal(deleteRes.status, 200);

    const afterDeleteRes = await fetch(`${BASE_URL}/api/history/${reviewData.review.id}`, {
      headers: { Authorization: `Bearer ${signupData.token}` },
    });
    assert.equal(afterDeleteRes.status, 404);
  } finally {
    child.kill();
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(resolve, 1000);
    });

    if (hadExistingDb && originalDbBackup !== null) {
      fs.writeFileSync(LOCAL_DB_PATH, originalDbBackup);
    } else if (fs.existsSync(LOCAL_DB_PATH)) {
      fs.unlinkSync(LOCAL_DB_PATH);
    }
  }
});
