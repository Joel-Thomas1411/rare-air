import wikidataPack from '../content/packs/rare-air-wikidata.json';
import {withTranslations} from './localization.js';

const tierMap = { 100: 0, 250: 1, 500: 2, 1000: 3 };

export const legacyQuestions = [];
export const bank = [];
export const batches = [];

export const questions = Object.values(wikidataPack).map((q) => ({
  prompt: q.prompt,
  category: q.category,
  answers: q.answers.map((a) => ({
    answer: a.answer.trim(),
    tier: tierMap[a.tier] ?? 0,
    aliases: (a.aliases || []).map((x) => x.trim()),
  })),
})).map(withTranslations);

export const bankInfo = { bankSize: questions.length, latestBatch: 'wikidata' };
export const bankInfo = {bankSize:questions.length, latestBatch:batches[batches.length-1]?.batch || 'legacy'};
export { normalize, evaluate, publicQuestion } from './answers.js';
const topicGroups = [
  {
    id: 'world', label: 'Around the world', description: 'Geography and history',
    categories: ['GEOGRAPHY', 'HISTORY'],
  },
  {
    id: 'science', label: 'Science & space', description: 'Discoveries, technology and numbers',
    categories: ['SCIENCE', 'SPACE', 'TECH', 'TECHNOLOGY', 'MATH'],
  },
  {
    id: 'nature', label: 'The natural world', description: 'Animals, plants and the living planet',
    categories: ['NATURE'],
  },
  {
    id: 'movies', label: 'At the movies', description: 'Films, characters and the big screen',
    categories: ['MOVIES'],
  },
  {
    id: 'books', label: 'Books & words', description: 'Literature and language',
    categories: ['BOOKS', 'LITERATURE', 'LANGUAGE'],
  },
  {
    id: 'music', label: 'All about music', description: 'Instruments, artists and musical knowledge',
    categories: ['MUSIC'],
  },
  {
    id: 'games', label: 'Games & sport', description: 'From the game board to the playing field',
    categories: ['GAMES', 'SPORT', 'SPORTS'],
  },
  {
    id: 'arts', label: 'Art & culture', description: 'Creative works and cultural knowledge',
    categories: ['ART', 'ARTS', 'CULTURE'],
  },
  {
    id: 'everyday', label: 'Food & everyday', description: 'Familiar things with surprising answers',
    categories: ['FOOD', 'EVERYDAY'],
  },
];

function cleanText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // strip accents (é -> e)
    .replace(/^(the|a|an)\s+/i, "")                    // ignore leading "the/a/an"
    .replace(/[^a-z0-9\s]/g, "")                       // strip punctuation/hyphens
    .replace(/\s+/g, " ")
    .trim();
}

function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

function isForgivingMatch(rawGuess, rawTarget) {
  const guess = cleanText(rawGuess);
  const target = cleanText(rawTarget);
  if (!guess || !target) return false;
  if (guess === target) return true;

  // Match without spaces ("spiderman" === "spider man")
  const compactGuess = guess.replace(/\s/g, "");
  const compactTarget = target.replace(/\s/g, "");
  if (compactGuess === compactTarget) return true;

  // Allow matching a multi-word answer by last word/surname if >= 5 chars (e.g. "tarantino")
  const targetWords = target.split(" ");
  if (targetWords.length > 1 && !guess.includes(" ") && guess.length >= 5) {
    const lastWord = targetWords[targetWords.length - 1];
    if (editDistance(guess, lastWord) <= 1) return true;
  }

  // Generous typo allowance (~25% of word length, minimum 1 typo for 4+ letter words)
  const maxEdits = compactTarget.length >= 10 ? 3
    : compactTarget.length >= 7 ? 2
    : compactTarget.length >= 4 ? 1
    : 0;

  return maxEdits > 0 && editDistance(compactGuess, compactTarget) <= maxEdits;
}

export const practiceTopics = topicGroups.map(({ id, label, description, categories }) => ({
  id, label, description,
  questionCount: questions.filter(question => categories.includes(question.category)).length,
})).filter(topic => topic.questionCount >= 5);

export function schedule(key, legacyOnly = false, topic = null) {
  let seed = 2166136261;
  for (const character of 'rare-v1:' + key) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619) >>> 0;
  }
  const daily = /^\d{4}-\d{2}-\d{2}$/.test(key);
  let pool = legacyOnly
    ? [...legacyQuestions]
    : [...legacyQuestions, ...bank.filter(question => !daily || question.releasedOn <= key)];
  if (topic !== null) {
    const group = topicGroups.find(group => group.id === topic);
    if (!group || daily || legacyOnly) throw new Error('Choose an available practice topic.');
    pool = pool.filter(question => group.categories.includes(question.category));
    if (pool.length < 5) throw new Error('This topic needs more questions before takeoff.');
  }
  for (let index = pool.length - 1; index > 0; index--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const other = seed % (index + 1);
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  return pool.slice(0, 5).map(withTranslations);
}
