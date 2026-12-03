const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeCode, parseResponse, fallbackAnalysis } = require('../services/geminiService');

test('parseResponse extracts emoji-delimited sections and cleans markdown formatting', () => {
  const sample = `
## **🧭 TL;DR Summary**
**Good** logic with \`O(n)\` potential.

🧠 Code Understanding
- Iterates through items cleanly.

❌ Bugs / Issues
1. Missing null guard.

⚙️ Time & Space Complexity
Time Complexity: O(n^2)
Space Complexity: O(1)

💡 Improved Code
\`\`\`javascript
function ok(arr) { return arr ?? []; }
\`\`\`
📊 Final Verdict
Needs validation guard.
`;

  const parsed = parseResponse(sample);
  assert.equal(parsed.summary, 'Good logic with O(n) potential.');
  assert.equal(parsed.codeUnderstanding, 'Iterates through items cleanly.');
  assert.equal(parsed.bugsIssues, 'Missing null guard.');
  assert.match(parsed.complexity, /Time Complexity: O\(n\^2\)/);
  assert.match(parsed.improvedCode, /function ok\(arr\)/);
  assert.equal(parsed.finalVerdict, 'Needs validation guard.');
});

test('analyzeCode falls back to static analysis when live providers are unconfigured', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevOpenRouter = process.env.OPENROUTER_API_KEY;
  process.env.GEMINI_API_KEY = 'your_gemini_api_key';
  process.env.OPENROUTER_API_KEY = '';

  try {
    const result = await analyzeCode({
      code: 'function twoSum(nums, target) {\n  for (let i = 0; i < nums.length; i++) {\n    for (let j = i + 1; j < nums.length; j++) {\n      if (nums[i] + nums[j] === target) return [i, j];\n    }\n  }\n  return [];\n}',
      language: 'javascript',
      interviewMode: true,
      focusAreas: ['performance'],
      customInstructions: '',
      contextNotes: '',
    });

    assert.equal(result.isFallback, true);
    assert.equal(result.providerUsed, 'static-fallback');
    assert.equal(result.usedBackup, true);
    assert.match(result.parsed.complexity, /O\(n²\)/);
    assert.ok(result.parsed.interviewExplanation.length > 0);
  } finally {
    process.env.GEMINI_API_KEY = prevGemini;
    process.env.OPENROUTER_API_KEY = prevOpenRouter;
  }
});

test('analyzeCode falls back to OpenRouter with openrouter/free when Gemini is unconfigured', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevOpenRouter = process.env.OPENROUTER_API_KEY;
  const prevOpenRouterModel = process.env.OPENROUTER_MODEL;
  const prevFetch = global.fetch;

  process.env.GEMINI_API_KEY = '';
  process.env.OPENROUTER_API_KEY = 'mock-openrouter-test-token';
  delete process.env.OPENROUTER_MODEL;

  let capturedPayload = null;
  global.fetch = async (_url, options) => {
    capturedPayload = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  '🧭 TL;DR Summary\nClean function.\n🧠 Code Understanding\nAdds two numbers.\n❌ Bugs / Issues\nNone.\n📊 Final Verdict\nReady to ship.',
              },
            },
          ],
        }),
    };
  };

  try {
    const result = await analyzeCode({
      code: 'function add(a, b) { return a + b; }',
      language: 'javascript',
      interviewMode: false,
      focusAreas: [],
      customInstructions: '',
      contextNotes: '',
    });

    assert.equal(capturedPayload.model, 'openrouter/free');
    assert.equal(result.isFallback, false);
    assert.equal(result.providerUsed, 'openrouter');
    assert.equal(result.modelUsed, 'openrouter/free');
    assert.equal(result.usedBackup, true);
    assert.equal(result.parsed.summary, 'Clean function.');
  } finally {
    global.fetch = prevFetch;
    process.env.GEMINI_API_KEY = prevGemini;
    process.env.OPENROUTER_API_KEY = prevOpenRouter;
    if (prevOpenRouterModel === undefined) {
      delete process.env.OPENROUTER_MODEL;
    } else {
      process.env.OPENROUTER_MODEL = prevOpenRouterModel;
    }
  }
});

test('fallbackAnalysis reports non-empty sections for interviewMode=false and true', () => {
  const standard = fallbackAnalysis('console.log(1);', 'javascript', false);
  assert.ok(standard.summary);
  assert.equal(standard.interviewExplanation, '');

  const interview = fallbackAnalysis('console.log(1);', 'javascript', true);
  assert.ok(interview.interviewExplanation);
  assert.ok(interview.followUpQuestions);
});

test('analyzeCode falls back from deprecated GEMINI_MODEL to gemini-3.5-flash-lite on 404', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevGeminiModel = process.env.GEMINI_MODEL;
  const prevOpenRouter = process.env.OPENROUTER_API_KEY;
  const prevFetch = global.fetch;

  process.env.GEMINI_API_KEY = 'AQ.Ab8RN6MockTestKeyValue1234567890';
  process.env.GEMINI_MODEL = 'gemini-2.0-flash';
  process.env.OPENROUTER_API_KEY = '';

  const requestedUrls = [];
  global.fetch = async (url) => {
    const targetUrl = String(url);
    requestedUrls.push(targetUrl);

    if (targetUrl.includes('/models/gemini-2.0-flash:')) {
      return {
        ok: false,
        status: 404,
        statusText: 'Not Found',
        json: async () => ({ error: { message: 'This model models/gemini-2.0-flash is no longer available.' } }),
      };
    }

    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: '🧭 TL;DR Summary\nClean sum.\n🧠 Code Understanding\nReduces array.\n❌ Bugs / Issues\nNone.\n📊 Final Verdict\nLooks solid.',
                },
              ],
            },
          },
        ],
      }),
    };
  };

  try {
    const result = await analyzeCode({
      code: 'function sum(arr) { return arr.reduce((a, b) => a + b, 0); }',
      language: 'javascript',
      interviewMode: false,
      focusAreas: [],
      customInstructions: '',
      contextNotes: '',
    });

    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[0], /\/models\/gemini-2\.0-flash:/);
    assert.match(requestedUrls[1], /\/models\/gemini-3\.5-flash-lite:/);
    assert.equal(result.isFallback, false);
    assert.equal(result.providerUsed, 'gemini');
    assert.equal(result.modelUsed, 'gemini-3.5-flash-lite');
    assert.equal(result.usedBackup, false);
    assert.equal(result.parsed.summary, 'Clean sum.');
  } finally {
    global.fetch = prevFetch;
    process.env.GEMINI_API_KEY = prevGemini;
    process.env.OPENROUTER_API_KEY = prevOpenRouter;
    if (prevGeminiModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = prevGeminiModel;
    }
  }
});

test('analyzeCode stops retrying Gemini on invalid key and redacts AQ keys', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevGeminiModel = process.env.GEMINI_MODEL;
  const prevOpenRouter = process.env.OPENROUTER_API_KEY;
  const prevFetch = global.fetch;

  const fakeAqKey = 'AQ.Ab8RN6MockSecretKeyValue987654321';
  process.env.GEMINI_API_KEY = fakeAqKey;
  process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
  process.env.OPENROUTER_API_KEY = '';

  let fetchCalls = 0;
  global.fetch = async () => {
    fetchCalls += 1;
    return {
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({ error: { message: `API key not valid for ${fakeAqKey}` } }),
    };
  };

  try {
    const result = await analyzeCode({
      code: 'function ok() { return 1; }',
      language: 'javascript',
      interviewMode: false,
      focusAreas: [],
      customInstructions: '',
      contextNotes: '',
    });

    assert.equal(fetchCalls, 1);
    assert.equal(result.isFallback, true);
    assert.equal(result.providerUsed, 'static-fallback');
    assert.doesNotMatch(result.fallbackReason, /AQ\.Ab8RN6MockSecretKeyValue/);
  } finally {
    global.fetch = prevFetch;
    process.env.GEMINI_API_KEY = prevGemini;
    process.env.OPENROUTER_API_KEY = prevOpenRouter;
    if (prevGeminiModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = prevGeminiModel;
    }
  }
});
