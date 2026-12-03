const LANGUAGE_SIGNATURES = {
  javascript: [
    /(?:^|\n)\s*(?:const|let|var)\s+\w+\s*=/,
    /\bconsole\.log\s*\(/,
    /\bfunction\s+\w+\s*\(/,
    /=>/,
    /\bimport\s+.*\sfrom\s+['"]/,
  ],
  typescript: [
    /\binterface\s+\w+/,
    /\btype\s+\w+\s*=/,
    /:\s*(?:string|number|boolean|void|never|unknown|any|object|Record<|Array<|Promise<)/,
    /\b(?:enum|implements|readonly)\b/,
    /\bas\s+[A-Za-z_][\w<>[\]|]*/,
  ],
  python: [
    /(?:^|\n)\s*def\s+\w+\s*\([^)]*\)\s*:/,
    /(?:^|\n)\s*class\s+\w+(?:\s*\([^)]*\))?\s*:/,
    /\bimport\s+\w+/,
    /\bprint\s*\(/,
    /:\s*(?:$|#)/m,
  ],
  java: [
    /\bpublic\s+class\s+\w+/,
    /\bSystem\.out\.println\s*\(/,
    /\bimport\s+java\./,
    /\bpublic\s+static\s+void\s+main\s*\(/,
    /\bnew\s+\w+\s*\(/,
  ],
  cpp: [
    /(?:^|\n)\s*#include\s*<[^>]+>/,
    /\busing\s+namespace\s+std\s*;/,
    /\bstd::[A-Za-z_]\w*/,
    /\bcout\s*<</,
    /\bcin\s*>>/,
    /\bvector<[^>]+>/,
    /\bint\s+main\s*\(/,
  ],
  c: [
    /(?:^|\n)\s*#include\s*<[^>]+>/,
    /\bprintf\s*\(/,
    /\bscanf\s*\(/,
    /\bint\s+main\s*\(/,
    /\bstruct\s+\w+/,
  ],
  csharp: [
    /\busing\s+System\s*;/,
    /\bConsole\.WriteLine\s*\(/,
    /\bnamespace\s+\w+/,
    /\bpublic\s+class\s+\w+/,
    /\bstring\[\]\s+args\b/,
  ],
  go: [
    /(?:^|\n)\s*package\s+main\b/,
    /\bfunc\s+main\s*\(/,
    /\bfmt\.Print(?:ln|f)?\s*\(/,
    /\bimport\s*\(/,
    /\b:=\s*/,
  ],
  rust: [
    /\bfn\s+main\s*\(\)/,
    /\bprintln!\s*\(/,
    /\blet\s+mut\b/,
    /\buse\s+std::/,
    /\bimpl\s+\w+/,
  ],
  ruby: [
    /(?:^|\n)\s*def\s+\w+(?:\s*\([^)]*\))?\s*(?:$|#)/m,
    /\bputs\s+/,
    /(?:^|\n)\s*end\s*$/m,
    /\brequire\s+['"]/,
    /\bclass\s+\w+(?!.*:\s*$)/m,
  ],
  php: [
    /<\?php/,
    /\becho\s+/,
    /\$\w+/,
    /\brequire(?:_once)?\s*\(/,
    /\bfunction\s+\w+\s*\(/,
  ],
  swift: [
    /\bimport\s+Foundation\b/,
    /\bprint\s*\(/,
    /\bfunc\s+\w+\s*\(/,
    /\bvar\s+\w+\s*:/,
    /\blet\s+\w+\s*:/,
  ],
  kotlin: [
    /\bfun\s+main\s*\(/,
    /\bprintln\s*\(/,
    /\bval\s+\w+\s*:/,
    /\bvar\s+\w+\s*:/,
    /\bdata\s+class\s+\w+/,
  ],
  sql: [
    /\bSELECT\b/i,
    /\bFROM\b/i,
    /\bWHERE\b/i,
    /\bINSERT\s+INTO\b/i,
    /\bCREATE\s+TABLE\b/i,
  ],
  html: [
    /<!doctype\s+html>/i,
    /<html[\s>]/i,
    /<body[\s>]/i,
    /<div[\s>]/i,
    /<script[\s>]/i,
  ],
  css: [
    /[.#]?[A-Za-z_-][\w-]*\s*\{/,
    /\b(?:display|position|margin|padding|color|background)\s*:/i,
    /@media\b/i,
    /@keyframes\b/i,
  ],
};

const LANGUAGE_STRONG_SIGNATURES = {
  javascript: [/\bimport\s+.*\sfrom\s+['"]/, /\bconsole\.log\s*\(/, /\bdocument\.(?:getElementById|querySelector)\b/],
  typescript: [
    /\binterface\s+\w+/,
    /\btype\s+\w+\s*=/,
    /:\s*(?:string|number|boolean|void|never|unknown|any|object|Record<|Array<|Promise<)/,
    /\b(?:enum|implements|readonly)\b/,
  ],
  python: [/\bdef\s+\w+\s*\([^)]*\)\s*:/, /\bclass\s+\w+(?:\s*\([^)]*\))?\s*:/, /\bimport\s+\w+/, /\bif\s+__name__\s*==\s*['"]__main__['"]:/],
  java: [/\bpublic\s+class\s+\w+/, /\bpublic\s+static\s+void\s+main\s*\(/, /\bSystem\.out\.println\s*\(/, /\bimport\s+java\./],
  cpp: [/\b#include\s*<[^>]+>/, /\busing\s+namespace\s+std\s*;/, /\bstd::[A-Za-z_]\w*/, /\bvector<[^>]+>/],
  c: [/\b#include\s*<[^>]+>/, /\bprintf\s*\(/, /\bscanf\s*\(/, /\b(?:malloc|free|calloc)\s*\(/],
  csharp: [/\busing\s+System\s*;/, /\bConsole\.WriteLine\s*\(/, /\bnamespace\s+\w+/],
  go: [/\bpackage\s+main\b/, /\bfunc\s+main\s*\(/, /\bfmt\.Print(?:ln|f)?\s*\(/, /\b:=\s*/],
  rust: [/\bfn\s+main\s*\(\)/, /\bprintln!\s*\(/, /\blet\s+mut\b/, /\buse\s+std::/],
  ruby: [/^\s*def\s+\w+(?:\s*\([^)]*\))?\s*(?:$|#)/m, /\bputs\s+/, /\brequire\s+['"]/],
  php: [/<\?php/, /\becho\s+/, /\$\w+->/],
  swift: [/\bimport\s+Foundation\b/, /\bfunc\s+\w+\s*\(/, /\bguard\s+let\b/],
  kotlin: [/\bfun\s+\w+\s*\(/, /\bprintln\s*\(/, /\bdata\s+class\s+\w+/],
  sql: [/\bSELECT\b/i, /\bFROM\b/i, /\bCREATE\s+TABLE\b/i],
  html: [/<!doctype\s+html>/i, /<html[\s>]/i, /<body[\s>]/i],
  css: [/@media\b/i, /@keyframes\b/i, /\b(?:display|position|margin|padding|color|background)\s*:/i],
};

const getLanguageScore = (code, language) => {
  const basicScore = (LANGUAGE_SIGNATURES[language] || []).reduce(
    (score, pattern) => score + (pattern.test(code) ? 1 : 0),
    0
  );
  const strongScore = (LANGUAGE_STRONG_SIGNATURES[language] || []).reduce(
    (score, pattern) => score + (pattern.test(code) ? 2 : 0),
    0
  );
  return basicScore + strongScore;
};

const detectLanguageFromCode = (code = '') => {
  const normalizedCode = String(code || '');
  if (normalizedCode.trim().length < 12) {
    return { language: null, score: 0 };
  }

  const scored = Object.keys(LANGUAGE_SIGNATURES)
    .map((language) => ({
      language,
      score: getLanguageScore(normalizedCode, language),
    }))
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  const runnerUp = scored[1];

  if (!best || best.score < 2) {
    return { language: null, score: 0 };
  }

  const gap = best.score - (runnerUp?.score || 0);
  if (runnerUp && gap < 2 && best.score < 5) {
    return { language: null, score: best.score };
  }

  return { language: best.language, score: best.score };
};

module.exports = { detectLanguageFromCode };
