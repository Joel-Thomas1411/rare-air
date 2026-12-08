import { questions } from "./questions.js";

const TOPICS = [
  { id: 'world', label: 'Around the world', description: 'Geography and history', categories: ['GEOGRAPHY', 'HISTORY'] },
  { id: 'science', label: 'Science & space', description: 'Discoveries, technology and numbers', categories: ['SCIENCE', 'SPACE', 'TECH', 'TECHNOLOGY', 'MATH'] },
  { id: 'nature', label: 'The natural world', description: 'Animals, plants and the living planet', categories: ['NATURE', 'ANIMALS'] },
  { id: 'movies', label: 'At the movies', description: 'Films, characters and the big screen', categories: ['MOVIES'] },
  { id: 'books', label: 'Books & words', description: 'Literature and language', categories: ['BOOKS', 'LITERATURE', 'LANGUAGE'] },
  { id: 'music', label: 'All about music', description: 'Instruments, artists and musical knowledge', categories: ['MUSIC'] },
  { id: 'games', label: 'Games & sport', description: 'From the game board to the playing field', categories: ['GAMES', 'SPORT', 'SPORTS'] },
  { id: 'arts', label: 'Art & culture', description: 'Creative works and cultural knowledge', categories: ['ART', 'ARTS', 'CULTURE'] },
  { id: 'everyday', label: 'Food & everyday', description: 'Familiar things with surprising answers', categories: ['FOOD', 'EVERYDAY', 'GENERAL'] },
];

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export const chapterRoutes = TOPICS.map((topic) => {
  const topicQuestions = questions.filter((q) =>
    topic.categories.includes(q.category)
  );
  const chapters = chunk(topicQuestions, 5).map((group, index) => ({
    id: `${topic.id}-${String(index + 1).padStart(2, "0")}`,
    number: index + 1,
    questionIds: group.map((q) => q.id),
  }));
  return {
    id: topic.id,
    label: topic.label,
    description: topic.description,
    chapters,
  };
});

const bank = new Map(questions.map((question) => [question.id, question]));

export function chapterInfo(id) {
  for (const route of chapterRoutes) {
    const chapter = route.chapters.find((chapter) => chapter.id === id);
    if (chapter)
      return {
        id: chapter.id,
        number: chapter.number,
        route: route.id,
        label: route.label,
      };
  }
  return null;
}

export function chapterQuestions(id) {
  for (const route of chapterRoutes) {
    const chapter = route.chapters.find((chapter) => chapter.id === id);
    if (chapter) return chapter.questionIds.map((id) => bank.get(id));
  }
  throw new Error("Choose an available chapter.");
}

export const publicRoutes = chapterRoutes.map((route) => ({
  id: route.id,
  label: route.label,
  description: route.description,
  chapters: route.chapters.map((chapter) => ({
    id: chapter.id,
    number: chapter.number,
  })),
}));

export function chapterFromSeed(seed) {
  const id = seed.match(/^chapter:([a-z]+-\d{2}):/)?.[1];
  return id ? chapterInfo(id) : null;
}
