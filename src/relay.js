import { schedule, evaluate, publicQuestion } from "./questions.js";
import { answerLabel } from "./localization.js";

export const relayLimits = {
  capacity: 10,
  stages: 5,
  hearts: 3,
  clock: 30000,
  floor: 8000,
  lifetime: 86400000,
};

export function createRelay(code, name, token, now, options = {}) {
  return {
    id: crypto.randomUUID(),
    code,
    status: "waiting",
    created: now,
    expires: now + relayLimits.lifetime,
    capacity: [2, 3, 6, 10].includes(options.capacity) ? options.capacity : 6,
    visibility: options.visibility === "public" ? "public" : "private",
    rated: options.rated === true,
    automatic: options.automatic === true,
    pool: options.pool || null,
    host: token,
    players: [
      {
        id: crypto.randomUUID(),
        token,
        name,
        hearts: relayLimits.hearts,
        score: 0,
        charge: 0,
        account: options.account || null,
        rating: options.rating || 1000,
        buddy: options.buddy || "swallow",
        left: false,
      },
    ],
    questions: Array.from(
      { length: options.automatic || options.capacity === 10 ? 6 : 1 },
      () => schedule("relay:" + crypto.randomUUID()),
    ).flat(),
    stage: 0,
    turn: 0,
    submitted: {},
    deadline: null,
    used: [],
    events: [],
  };
}

function active(room) {
  return room.players.filter((player) => !player.left && player.hearts > 0);
}

function nextPilot(room) {
  for (let offset = 1; offset <= room.players.length; offset++) {
    const index = (room.current + offset) % room.players.length;
    const player = room.players[index];
    if (!player.left && player.hearts > 0) return index;
  }
  return room.current;
}

function record(room, event) {
  room.events.push({ ...event, id: room.turn, stage: room.stage });
  room.events = room.events.slice(-24);
}

function finishIfNeeded(room) {
  if (room.stage >= room.questions.length || active(room).length < 2) {
    room.status = "finished";
    room.deadline = null;
    return true;
  }
  return false;
}

function nextStage(room, now) {
  room.stage++;
  room.used = [];
  for (const p of room.players) p.submitted = false;
  if (!finishIfNeeded(room)) room.deadline = now + relayLimits.clock;
}

export function settleRelay(room, now) {
  while (room.status === "playing" && now >= room.deadline) {
    const expiredAt = room.deadline;
    for (const p of active(room)) {
      if (!p.submitted) {
        p.hearts--;
        record(room, { kind: "timeout", pilot: p.id });
      }
    }
    room.turn++;
    nextStage(room, expiredAt);
  }
}


export function relayAction(room, action, token, body, language, now) {
  settleRelay(room, now);
  const pilot = room.players.find((player) => player.token === token);
  if (action === "join") {
    if (pilot && !pilot.left) return {};
    if (room.status !== "waiting")
      return { error: "This flight has already started." };
    if (
      body.account &&
      room.players.some((item) => item.account === body.account && !item.left)
    )
      return { error: "You already have a seat in this flight." };
    if (
      room.players.filter((player) => !player.left).length >=
      (room.capacity || 6)
    )
      return { error: "This room is full. Create another flight." };
    room.players = room.players.filter((player) => !player.left);
    room.players.push({
      id: crypto.randomUUID(),
      token,
      name: body.name,
      hearts: relayLimits.hearts,
      score: 0,
      charge: 0,
      account: body.account || null,
      rating: body.rating || 1000,
      buddy: body.buddy || "swallow",
      left: false,
      submitted: false,
    });
    room.turn++;
    return {};
  }
  if (!pilot || pilot.left)
    return { error: "Rejoin this room to take a seat.", forbidden: true };
  if (action === "state") return {};
  if (action === "leave") {
    pilot.left = true;
    pilot.hearts = 0;
    room.turn++;
    if (room.host === token)
      room.host = room.players.find((player) => !player.left)?.token || "";
    if (
      room.status === "playing" &&
      !finishIfNeeded(room) &&
      active(room).every((p) => p.submitted)
    ) {
      nextStage(room, now);
    }
    if (room.status === "waiting" && active(room).length === 0)
      room.status = "finished";
    return {};
  }
  if (action === "start") {
    if (room.rated && active(room).length < (room.capacity || 6))
      return { error: "Waiting for the rated table to fill." };
    if (room.status !== "waiting") return {};
    if (room.host !== token)
      return { error: "Only the host can start this flight." };
    if (active(room).length < 2)
      return { error: "Invite at least one other pilot." };
    room.status = "playing";
    room.startedAt = now;
    for (const p of room.players) p.submitted = false;
    room.deadline = now + relayLimits.clock;
    room.turn++;
    return {};
  }
  if (action !== "answer") return { error: "Choose an available room action." };
  if (room.status !== "playing") return {};
  if (pilot.submitted)
    return { feedback: "You already locked in for this stage." };
  const question = room.questions[room.stage];
  const result = evaluate(question, body.answer, language);
  if (!result.correct)
    return { feedback: "Try another answer before the clock runs out." };
  pilot.submitted = true;
  pilot.score += result.points;
  pilot.charge = (pilot.charge || 0) + (result.tier >= 3 ? result.points : 0);
  if (pilot.charge >= 1500) {
    pilot.charge -= 1500;
    pilot.hearts = Math.min(5, pilot.hearts + 1);
  }
  room.turn++;
  record(room, {
    kind: "answer",
    pilot: pilot.id,
    label: result.label,
    points: result.points,
  });
  if (active(room).every((p) => p.submitted)) nextStage(room, now);
  return {};
}


export function publicRelay(room, token, language, now) {
  const self = room.players.find(
    (player) => player.token === token && !player.left,
  );
  const standings = [...room.players].sort(
    (a, b) => b.hearts - a.hearts || b.score - a.score,
  );
  const rank = (player) =>
    standings.findIndex(
      (other) => other.hearts === player.hearts && other.score === player.score,
    ) + 1;
  return {
    code: room.code,
    language,
    status: room.status,
    turn: room.turn,
    stage: Math.min(room.stage + 1, room.questions.length),
    stages: room.questions.length,
    capacity: room.capacity || 6,
    rated: !!room.rated,
    visibility: room.visibility || "private",
    automatic: !!room.automatic,
    serverNow: now,
    expires: room.expires,
    self: self?.id || null,
    isHost: room.host === token,
    current: room.status === "playing" ? room.players[room.current].id : null,
    deadline: room.deadline,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      hearts: player.hearts,
      score: player.score,
      charge: player.charge || 0,
      buddy: player.buddy || "swallow",
      account: player.account || null,
      identity: player.identity || player.account || player.id,
      rating: player.rating || 1000,
      left: player.left,
      rank: rank(player),
    })),
    question:
      room.status === "playing"
        ? publicQuestion(room.questions[room.stage], language)
        : null,
    used:
      room.status === "playing"
        ? room.used.map((label) =>
            answerLabel(room.questions[room.stage], label, language),
          )
        : [],
    events: room.events.map((event) => ({
      ...event,
      label: event.label
        ? answerLabel(room.questions[event.stage], event.label, language)
        : null,
    })),
  };
}
