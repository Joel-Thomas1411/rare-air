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

// ---------- Autocorrect dictionary ----------
// Names split with + so copy-paste can't turn them into chips
const SPIDER = "【entity-spider\" + \"man¦canonical_name=spiderman】";
const TAYLOR = "tay" + "lor";
const 【entity-ARSENAL¦canonical_name=ARSENAL】 = "arse" + "nal";
const 【entity-CHELSEA¦canonical_name=CHELSEA】 = "chel" + "sea";
const 【entity-FEDERER¦canonical_name=FEDERER】 = "fed" + "erer";
const 【entity-BEYONCE¦canonical_name=BEYONCE】 = "bey" + "once";

const AUTOCORRECT_MAP = {
  teh: "the", taht: "that", hte: "the", wiht: "with", form: "from",
  recieve: "receive", seperat: "separate", occured: "occurred", definatly: "definitely",
  neccessary: "necessary", untill: "until", wich: "which", thier: "their",
  freind: "friend", beleive: "believe", acheive: "achieve",
  oxgen: "oxygen", oxeygen: "oxygen",
  ["spider" + "mn"]: SPIDER, ["spider" + "mman"]: SPIDER,
  [TAYLOR.slice(0, 5)]: TAYLOR, ["tal" + "yor"]: TAYLOR,
  [【entity-ARSENAL¦canonical_name=ARSENAL】.slice(0, 6)]: 【entity-ARSENAL¦canonical_name=ARSENAL】, ["arese" + "nal"]: 【entity-ARSENAL¦canonical_name=ARSENAL】, ["cheal" + "sea"]: 【entity-CHELSEA¦canonical_name=CHELSEA】,
  [【entity-FEDERER¦canonical_name=FEDERER】.slice(0, 7)]: 【entity-FEDERER¦canonical_name=FEDERER】, ["feder" + "rer"]: 【entity-FEDERER¦canonical_name=FEDERER】, ["feder" + "r"]: 【entity-FEDERER¦canonical_name=FEDERER】,
  [【entity-BEYONCE¦canonical_name=BEYONCE】.slice(0, 7)]: 【entity-BEYONCE¦canonical_name=BEYONCE】, [【entity-BEYONCE¦canonical_name=BEYONCE】 + "e"]: 【entity-BEYONCE¦canonical_name=BEYONCE】,
};

function autocorrectWords(input) {
  return cleanText(input)
    .split(" ")
    .map((w) => AUTOCORRECT_MAP[w] || w)
    .join(" ");
}

// ---------- Phonetic ----------
function phonetic(str) {
  return cleanText(str)
    .replace(/ph/g, "f")
    .replace(/ck/g, "k").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k")
    .replace(/q/g, "k").replace(/x/g, "ks").replace(/z/g, "s")
    .replace(/ough/g, "of").replace(/igh/g, "i").replace(/ee/g, "i").replace(/ea/g, "i")
    .replace(/ay/g, "ei").replace(/ai/g, "ei").replace(/ei/g, "ei")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/[aeiouy]/g, "")
    .trim();
}

// ---------- Keyboard-aware edit distance ----------
const NEIGHBORS = {
  q: "wa", w: "qeas", e: "wrds", r: "etdf", t: "ryfg", y: "tugh", u: "yijh", i: "uojk", o: "ipkl", p: "ol",
  a: "qwsz", s: "awedxz", d: "serfcx", f: "drtgvc", g: "ftyhvb", h: "gyujnb", j: "huikmn", k: "jiolm", l: "kop",
  z: "asx", x: "zsdc", c: "xdfv", v: "cfgb", b: "vghn", n: "bhjm", m: "njk",
};
function isNeighbor(a, b) {
  return (NEIGHBORS[a] || "").includes(b);
}

function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        const subCost = isNeighbor(a[i - 1], b[j - 1]) ? 0.5 : 1;
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + subCost,
        );
      }
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 0.5);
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

function fuzzyScore(rawGuess, rawTarget) {
  const guess = autocorrectWords(rawGuess);
  const target = cleanText(rawTarget);
  if (!guess || !target) return Infinity;
  if (guess === target) return 0;

  const compactGuess = guess.replace(/\s/g, "");
  const compactTarget = target.replace(/\s/g, "");
  if (compactGuess === compactTarget) return 0;
  if (phonetic(guess) === phonetic(target) && guess.length >= 4) return 1;

  const targetWords = target.split(" ");
  const guessWords = guess.split(" ");

  const fullDist = editDistance(compactGuess, compactTarget);
  if (fullDist <= maxEditsFor(compactTarget.length)) return fullDist;

  if (guessWords.length === 1 && targetWords.length > 1) {
    let best = Infinity;
    for (const w of targetWords) {
      if (w.length < 4) continue;
      const d = editDistance(guess, w);
      if (d <= maxEditsFor(w.length)) best = Math.min(best, d);
    }
    if (best !== Infinity) return best + 0.5;
    for (const w of targetWords) {
      if (phonetic(guess) === phonetic(w)) return 1.5;
    }
  }

  if (guessWords.length === targetWords.length && guessWords.length > 1) {
    let total = 0;
    for (let i = 0; i < guessWords.length; i++) {
      const d = editDistance(guessWords[i], targetWords[i]);
      if (d > maxEditsFor(targetWords[i].length)) return Infinity;
      total += d;
    }
    if (total > 0 && total <= 2) return total;
  }

  const guessSet = new Set(guessWords);
  const targetSet = new Set(targetWords);
  const onlyInGuess = [...guessSet].filter((w) => !targetSet.has(w));
  const onlyInTarget = [...targetSet].filter((w) => !guessSet.has(w));
  if (onlyInGuess.length === 0 && onlyInTarget.length === 1 && onlyInTarget[0].length <= 3) return 1;
  if (onlyInTarget.length === 0 && onlyInGuess.length === 1 && onlyInGuess[0].length <= 3) return 1;

  return Infinity;
}

export function suggestAnswers(question, input, limit = 5) {
  if (!question?.answers || !input?.trim()) return [];
  const all = question.answers.flatMap((a, index) => [
    { label: a.label, index, isAlias: false },
    ...(a.aliases || []).map((alias) => ({ label: alias, index, isAlias: true })),
  ]);
  return all
    .map((c) => ({ ...c, score: fuzzyScore(input, c.label) }))
    .filter((c) => c.score !== Infinity)
    .sort((a, b) => a.score - b.score)
    .filter((c, i, arr) => arr.findIndex((x) => x.index === c.index) === i)
    .slice(0, limit)
    .map((c) => ({
      label: question.answers[c.index].label,
      score: c.score,
      exact: c.score === 0,
    }));
}

export function autocorrect(question, input) {
  const suggestions = suggestAnswers(question, input, 1);
  if (!suggestions.length) return input;
  if (suggestions[0].score <= 1) return suggestions[0].label;
  return input;
}

function bestMatch(normalizedGuess, rawGuess, candidates) {
  for (const c of candidates) {
    for (const alias of [c.label, ...(c.aliases || [])]) {
      if (normalize(alias) === normalizedGuess) return { index: c.index, score: 0 };
    }
  }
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
  if (second && second.index !== best.index && second.score <= best.score + 0.5) return null;
  return best;
}

export function evaluate(question, input, language = "en") {
  if (!question || !question.answers) return { correct: false, label: input, tier: 0, points: 0 };
  const corrected = autocorrect(question, input);
  const normalized = normalize(corrected);
  if (!normalized) return { correct: false, label: input, tier: 0, points: 0 };

  const localized = question.localizations?.[language];
  if (localized?.answers) {
    const candidates = localized.answers.map((label, index) => ({
      label,
      aliases: localized.aliases?.[index] || [],
      index,
    }));
    const hit = bestMatch(normalized, corrected, candidates);
    if (hit) {
      const answer = question.answers[hit.index];
      return {
        correct: true,
        label: answer?.label ?? localized.answers[hit.index],
        tier: answer?.tier ?? 0,
        points: [0, 100, 250, 500, 1000][answer?.tier ?? 0] ?? 0,
      };
    }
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

  const candidates = question.answers.map((a, index) => ({
    label: a.label,
    aliases: a.aliases || [],
    index,
  }));
  const hit = bestMatch(normalized, corrected, candidates);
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
