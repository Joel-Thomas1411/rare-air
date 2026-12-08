// ---------- normalize ----------
export function normalize(input) {
  return String(input ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u064b-\u0652\u0656-\u065f\u0670\u0640]/g, "")
    .replace(/[٠-٩۰-۹०-९০-৯]/g, (digit) => {
      const code = digit.codePointAt(0);
      const zero = [0x0660, 0x06f0, 0x0966, 0x09e6].find((start) => code >= start && code <= start + 9);
      return String(code - zero);
    })
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");
}

function cleanText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/^(the|a|an)\s+/i, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- edit distance ----------
function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      // transposition: "tayolr" -> "【entity-taylor¦canonical_name=Taylor Swift】"
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[a.length][b.length];
}

function maxEditsFor(len) {
  if (len >= 12) return 3;
  if (len >= 8) return 2;
  if (len >= 5) return 1;
  return 0;
}

// Score: 0 = exact, 1 = tiny typo, 2 = fuzzy, Infinity = no match
function fuzzyScore(rawGuess, rawTarget) {
  const guess = cleanText(rawGuess);
  const target = cleanText(rawTarget);
  if (!guess || !target) return Infinity;
  if (guess === target) return 0;

  const compactGuess = guess.replace(/\s/g, "");
  const compactTarget = target.replace(/\s/g, "");
  if (compactGuess === compactTarget) return 0;

  // "spiderman" vs "spider man", "newyork" vs "new york" already handled above.
  // "york" should NOT match "new york" alone, but surname / last word should.
  const targetWords = target.split(" ");
  const guessWords = guess.split(" ");

  // Full phrase typo: "oxgen" vs "oxygen", "tayor swift" vs "【entity-taylor¦canonical_name=Taylor Swift】 swift"
  const fullDist = editDistance(compactGuess, compactTarget);
  if (fullDist <= maxEditsFor(compactTarget.length)) return fullDist;

  // Single-word guess matching one word of a multi-word answer:
  // "【entity-taylor¦canonical_name=Taylor Swift】" -> "【entity-taylor¦canonical_name=Taylor Swift】 swift", "【entity-federer¦canonical_name=federer】" -> "roger 【entity-federer¦canonical_name=federer】", "【entity-gaga¦canonical_name=gaga】" -> "radio ga ga"
  if (guessWords.length === 1 && targetWords.length > 1) {
    let best = Infinity;
    for (const w of targetWords) {
      if (w.length < 4) continue;
      const d = editDistance(guess, w);
      if (d <= maxEditsFor(w.length)) best = Math.min(best, d);
    }
    if (best !== Infinity) return best + 0.5; // slightly worse than full match
  }

  // Multi-word guess, one word typo'd: "tayor swift" already covered, but
  // "new yrok" -> "new york": compare word-by-word
  if (guessWords.length === targetWords.length && guessWords.length > 1) {
    let total = 0;
    for (let i = 0; i < guessWords.length; i++) {
      const d = editDistance(guessWords[i], targetWords[i]);
      if (d > maxEditsFor(targetWords[i].length)) return Infinity;
      total += d;
    }
    if (total > 0 && total <= 2) return total;
  }

  // Missing / extra small word: "the 【entity-beatles¦canonical_name=beatles】" vs "【entity-beatles¦canonical_name=beatles】", "【entity-queen¦canonical_name=queen】 ii" vs "【entity-queen¦canonical_name=queen】 2"
  const guessSet = new Set(guessWords);
  const targetSet = new Set(targetWords);
  const onlyInGuess = [...guessSet].filter((w) => !targetSet.has(w));
  const onlyInTarget = [...targetSet].filter((w) => !guessSet.has(w));
  if (onlyInGuess.length === 0 && onlyInTarget.length === 1 && onlyInTarget[0].length <= 3) return 1;
  if (onlyInTarget.length === 0 && onlyInGuess.length === 1 && onlyInGuess[0].length <= 3) return 1;

  return Infinity;
}

function bestMatch(normalizedGuess, rawGuess, candidates) {
  // candidates: [{ label, aliases, index }]
  // 1. Exact first — never let fuzzy beat an exact match
  for (const c of candidates) {
    for (const alias of [c.label, ...(c.aliases || [])]) {
      if (normalize(alias) === normalizedGuess) return { index: c.index, score: 0 };
    }
  }
  // 2. Fuzzy — pick the closest, but only if it's clearly the closest
  let best = null;
  let second = null;
  for (const c of candidates) {
    for (const alias of [c.label, ...(c.aliases || [])]) {
      const s = fuzzyScore(rawGuess, alias);
      if (s === Infinity) continue;
      if (!best || s < best.score) {
        second = best;
        best = { index: c.index, score: s };
      } else if (!second || s < second.score) {
        second = { index: c.index, score: s };
      }
    }
  }
  if (!best) return null;
  // If two different answers are equally close, don't guess — e.g. "queen" could be band / song
  if (second && second.index !== best.index && second.score <= best.score + 0.5) return null;
  return best;
}

export function evaluate(question, input, language = "en") {
  if (!question || !question.answers) return { correct: false, label: input, tier: 0, points: 0 };
  const normalized = normalize(input);
  if (!normalized) return { correct: false, label: input, tier: 0, points: 0 };

  const localized = question.localizations?.[language];

  // Localized answers (translated UI) — try these first
  if (localized?.answers) {
    const candidates = localized.answers.map((label, index) => ({
      label,
      aliases: localized.aliases?.[index] || [],
      index,
    }));
    const hit = bestMatch(normalized, input, candidates);
    if (hit) {
      const answer = question.answers[hit.index];
      return {
        correct: true,
        label: answer?.label ?? localized.answers[hit.index],
        tier: answer?.tier ?? 0,
        points: [0, 100, 250, 500, 1000][answer?.tier ?? 0] ?? 0,
      };
    }
    // Arabic hamza forgiveness (kept from original)
    if (language === "ar" && /[\u0600-\u06ff]/.test(input)) {
      const relaxed = (v) => normalize(v).replace(/[\u0653-\u0655]/g, "");
      const cands = localized.answers.flatMap((label, index) =>
        [label, ...(localized.aliases?.[index] || [])].some((a) => relaxed(a) === relaxed(input)) ? [index] : [],
      );
      if (cands.length === 1) {
        const answer = question.answers[cands[0]];
        return {
          correct: true,
          label: answer?.label ?? localized.answers[cands[0]],
          tier: answer?.tier ?? 0,
          points: [0, 100, 250, 500, 1000][answer?.tier ?? 0] ?? 0,
        };
      }
    }
  }

  // Base answers
  const candidates = question.answers.map((a, index) => ({
    label: a.label,
    aliases: a.aliases || [],
    index,
  }));
  const hit = bestMatch(normalized, input, candidates);
  if (!hit) return { correct: false, label: input, tier: 0, points: 0 };

  const answer = question.answers[hit.index];
  return {
    correct: true,
    label: answer.label,
    tier: answer.tier,
    points: [0, 100, 250, 500, 1000][answer.tier] ?? 0,
  };
}

export const publicQuestion = (question, language = "en") => ({
  id: question.id,
  category: question.category,
  prompt: question.localizations?.[language]?.prompt || question.prompt,
});
