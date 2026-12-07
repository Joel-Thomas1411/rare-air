import { motionPreference } from "./motion.js";
import { sharePreference, formatFlightShare } from "./sharing.js";
import { initWardrobe } from "./wardrobe.js";
import { t, language, selectLanguage, initialLanguage, applyLanguage, createLanguageSelector } from "./i18n.js";
import { localizedPath } from "./locales.js";
import { initPassport } from "./passport.js";
import { setEnvironment } from "./environments.js";
import { initRelay } from "./relay.js";
import { initProgression } from "./progression.js";
import {
  request as platformRequest,
  native,
  publicOrigin,
  haptic,
  shareFlight,
} from "./platform.js";
import { createFlightIdentityGate } from "./passport-cache.js";
const flightIdentity = createFlightIdentityGate();
const api = (path, body) => {
  const request = () => platformRequest(
    body ? path : path + (path.includes("?") ? "&" : "?") + "lang=" + language(),
    body ? { ...body, language: language() } : undefined,
  );
  return ["start", "answer", "next", "resume"].includes(path)
    ? flightIdentity.run(request) : request();
};
const $ = (id) => document.getElementById(id);
const rarityNames = ["No lift", "Common", "Uncommon", "Rare", "Exceptional"];
const raritySymbols = ["–", "●", "▲", "◆", "✦"];
let game = null;
let puzzle = null;
let busy = false;
let serverOffset = 0;
let timer = null;
let scene = null;
let sceneState = { mode: "home", altitude: 0, gain: 0 };
let soundEnabled = false;
let audioContext = null;
let displayView = "home";
let answerComposing = false;

const storage = {
  get(key, fallback = null) {
    try {
      return JSON.parse(localStorage.getItem("rare:" + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem("rare:" + key, JSON.stringify(value));
    } catch {
      /* The game can still be played when local storage is unavailable. */
    }
  },
};

function literalElement(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = String(text);
  if (className) node.className = className;
  return node;
}

function element(tag, text, className) {
  return literalElement(tag, text === undefined ? undefined : t(text), className);
}

function setError(message = "") {
  $("error").textContent = t(message);
  $("error").hidden = !message;
}

function setBusy(value) {
  busy = value;
  for (const id of [
    "start",
    "practice",
    "topic-practice",
    "offline-practice",
    "submit",
    "skip",
    "play-again",
    "next",
    "language-select",
  ]) {
    $(id).disabled = value;
    $(id).setAttribute("aria-busy", String(value));
  }
}

function score() {
  return game?.answers.reduce((sum, answer) => sum + answer.points, 0) || 0;
}

function practiceLabel() {
  if (game?.chapter) return t`Chapter ${game.chapter.number} · ${t(game.chapter.label)}`;
  return puzzle?.topics?.find((topic) => topic.id === game?.topic)?.label || "Practice flight";
}

function flightHistory() {
  return [
    ...Object.values(storage.get("history", {})),
    ...(native ? storage.get("offline-history", []) : []),
  ];
}

function updateFlight(celebrate = false) {
  setEnvironment(displayView === "home" ? null : game?.chapter?.route || game?.topic);
  sceneState = {
    mode: displayView,
    altitude: displayView === "home" ? 0 : score(),
    gain: celebrate ? game?.answers.at(-1)?.points || 0 : 0,
  };
  document.body.dataset.tier = game?.answers.at(-1)?.tier || 0;
  $("best-altitude").textContent = Math.max(
    0,
    ...flightHistory().map((item) => item.score),
  ).toLocaleString(language());
  $("progress").replaceChildren(
    ...Array.from({ length: 5 }, (_, index) => {
      const answer = displayView === "home" ? null : game?.answers[index];
      const segment = element("span");
      const stage = t`STAGE ${index + 1} OF 5`;
      segment.setAttribute("role", "img");
      if (answer) {
        segment.className = "complete";
        segment.dataset.tier = answer.tier;
        segment.textContent = raritySymbols[answer.tier] || raritySymbols[0];
        segment.setAttribute("aria-label", `${stage} · ${t`${t(rarityNames[answer.tier])}, ${answer.points} meters`}`);
      } else {
        segment.setAttribute("aria-label", `${stage} · ${t("Upcoming flight stage")}`);
        if (["play", "launch"].includes(displayView) && index === game?.round) {
          segment.className = "active";
          segment.setAttribute("aria-current", "step");
          segment.setAttribute("aria-label", stage);
        }
      }
      return segment;
    }),
  );
  $("question-number").textContent =
    t(displayView === "home"
      ? "5 DAILY PROMPTS"
      : t`STAGE ${Math.min(5, game.round + (displayView === "play" || displayView === "launch" ? 1 : 0))} OF 5`);
  if (scene) scene.setFlight(sceneState);
  else $("altitude").textContent = sceneState.altitude.toLocaleString(language());
}

function show(view) {
  displayView = view;
  for (const id of ["home", "launch", "play", "reveal", "result"])
    $(id).hidden = id !== view;
  document.body.dataset.view = view;
  if (view !== "play") clearInterval(timer);
  setError();
}

function flightMarker(tier, decorative = false) {
  const marker = literalElement("i", raritySymbols[tier] || raritySymbols[0], "flight-marker");
  marker.dataset.tier = tier;
  if (decorative) marker.setAttribute("aria-hidden", "true");
  else {
    marker.setAttribute("role", "img");
    marker.setAttribute("aria-label", t(rarityNames[tier] || rarityNames[0]));
  }
  return marker;
}

function renderTray(id) {
  const slots = Array.from({ length: 5 }, (_, index) => {
    const answer = game.answers[index];
    const slot = element("div", undefined, "flight-stop");
    if (answer) {
      slot.append(
        flightMarker(answer.tier, true),
        element("small", "+" + answer.points + " m"),
      );
      slot.setAttribute(
        "aria-label",
        t`${t(rarityNames[answer.tier])}, ${answer.points} meters`,
      );
    } else {
      slot.classList.add("empty");
      if (index === game.round) slot.classList.add("pending");
      slot.setAttribute("aria-label", t("Upcoming flight stage"));
    }
    return slot;
  });
  $(id).replaceChildren(...slots);
}

let disposeHelpControls = () => {};
function openDialog(title, paragraphs) {
  disposeHelpControls();
  disposeHelpControls = () => {};
  const content = element("div");
  content.append(element("h2", title));
  paragraphs.forEach((text) => content.append(element("p", text)));
  $("modal-content").replaceChildren(content);
  $("modal").showModal();
  return content;
}

$("close-modal").onclick = () => $("modal").close();
$("modal").addEventListener("close", () => disposeHelpControls());
$("modal").addEventListener("click", (event) => {
  // Native keyboards can move the dialog between pointer down and click.
  // Keep dismissal on the explicit close/back controls in the packaged app.
  if (native) return;
  if (event.target !== $("modal")) return;
  const bounds = $("modal").getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    $("modal").close();
});

$("help").onclick = () => {
  const content = openDialog("A little knowledge. A lot of lift.", [
    "Take a five-question flight. You have 30 seconds to type one correct answer per question. Less obvious answers carry your balloon higher.",
    "Drag your balloon to surf the breeze. With the balloon focused, use arrow keys to steer and Space to catch a gust. Rare answers summon paper-plane companions and stronger updrafts.",
    "Common answers lift you 100 meters, uncommon answers 250, rare answers 500 and exceptional answers 1,000. A skipped, incorrect or expired answer adds zero. Your final altitude is the sum of all five stages, up to 5,000 meters.",
    "Enjoy the view after each answer. The next question stays hidden and its clock starts when you press Climb higher. Once a question is active, leaving the page or opening a dialog does not pause the clock.",
    "Daily flights reset at midnight UTC with one attempt per browser. Practice creates fresh sets. Capitalization, spacing, punctuation and accepted aliases are handled automatically. Answer rarity uses fixed editorial tiers.",
    "Type answers in the selected language or English. Changing language keeps your current flight and its running clock.",
  ]);
  const option = element("label", undefined, "motion-option");
  const copy = element("span", undefined, "motion-option-copy");
  const title = element("strong");
  const description = element("span");
  description.id = "motion-description";
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.id = "calmer-sky";
  toggle.setAttribute("aria-describedby", description.id);
  const refresh = () => {
    const preference = motionPreference.state();
    title.textContent = t("Calmer sky");
    description.textContent = t(preference.system
      ? "Your device's reduced-motion setting is active."
      : "Fewer animated effects. Your flight and timer stay the same.");
    toggle.setAttribute("aria-label", t("Calmer sky"));
    toggle.checked = preference.reduced;
    toggle.disabled = preference.system;
  };
  toggle.onchange = () => motionPreference.setManual(toggle.checked);
  copy.append(title, description);
  option.append(copy, toggle);
  content.children[0].after(option);
  const shareOption = element("label", undefined, "motion-option");
  const shareCopy = element("span", undefined, "motion-option-copy");
  const shareTitle = element("strong");
  const shareDescription = element("span");
  shareDescription.id = "share-link-description";
  const shareToggle = document.createElement("input");
  shareToggle.type = "checkbox";
  shareToggle.id = "share-link";
  shareToggle.setAttribute("aria-describedby", shareDescription.id);
  const refreshShare = () => {
    shareTitle.textContent = t("Include game link");
    shareDescription.textContent = t("Add the RARE Air link to shared scorecards. Saved on this device.");
    shareToggle.setAttribute("aria-label", t("Include game link"));
    shareToggle.checked = sharePreference.includesLink();
  };
  shareToggle.onchange = () => sharePreference.setIncludeLink(shareToggle.checked);
  shareCopy.append(shareTitle, shareDescription);
  shareOption.append(shareCopy, shareToggle);
  option.after(shareOption);
  const unsubscribe = motionPreference.subscribe(refresh);
  const unsubscribeShare = sharePreference.subscribe(refreshShare);
  window.addEventListener("rare:language", refresh);
  window.addEventListener("rare:language", refreshShare);
  disposeHelpControls = () => {
    unsubscribe();
    unsubscribeShare();
    window.removeEventListener("rare:language", refresh);
    window.removeEventListener("rare:language", refreshShare);
  };
  refresh();
  refreshShare();
  const tiers = element("div", undefined, "tier-list");
  [
    "Common · +100 m",
    "Uncommon · +250 m",
    "Rare · +500 m",
    "Exceptional · +1,000 m",
  ].forEach((text) => tiers.append(element("span", text)));
  content.append(tiers);
};

$("about").onclick = () => {
  const content = openDialog("Take your curiosity somewhere new.", [
    "RARE is an independent daily trivia game. Unexpected answers power a hot-air-balloon journey through an illustrated sky. It is inspired by rare-answer games, including Krillion.",
    t`The current bank has ${puzzle?.bankSize || 602} curated prompts in eleven languages. Online answers and scores are checked on the server. Offline practice is scored on your device. One point represents one game meter. Altitude is a visual game reward and answer rarity is an editorial rating.`,
    "An anonymous cookie keeps your daily flight. Game results and answers are stored for scoring and the leaderboard. Browser local storage keeps your flight history. Clearing browser data removes your local identity.",
    "The sky and balloon were created with AI image generation. Sound starts off. Reduced-motion preferences disable balloon and cloud animation. Mobile apps include native sharing, haptics and offline practice.",
  ]);
  const links = element("p");
  for (const [label, path] of [
    ["Privacy policy", "/privacy/"],
    ["Support", "/support/"],
    ...(native ? [["Third-party notices", "/licenses/"]] : []),
  ]) {
    const link = element("a", label);
    link.href = path.startsWith("/licenses/") ? path : localizedPath(path, language());
    links.append(link, document.createTextNode(" · "));
  }
  content.append(links);
};

$("stats").onclick = () => {
  const history = flightHistory();
  const content = openDialog("Your flight log.", [
    native
      ? "Your daily flights and offline practice, saved on this device."
      : "Your completed daily flights, saved on this browser.",
  ]);
  const grid = element("div", undefined, "stats-grid");
  const best = Math.max(0, ...history.map((item) => item.score));
  const average = history.length
    ? Math.round(
        history.reduce((sum, item) => sum + item.score, 0) / history.length,
      )
    : 0;
  for (const [label, value] of [
    ["FLIGHTS", history.length],
    ["AVERAGE m", average],
    ["BEST m", best],
  ]) {
    const cell = element("div");
    cell.append(element("strong", String(value)), element("small", label));
    grid.append(cell);
  }
  content.append(grid);
  progression.decorateLog(content);
  const recent = history
    .slice()
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, 7);
  for (const flight of recent) {
    const row = element("div", undefined, "history-flight");
    const label = element("div", flight.day);
    label.append(element("small", flight.score.toLocaleString(language()) + " m"));
    row.append(label);
    if (flight.tiers) {
      const stages = element("div", undefined, "history-stages");
      flight.tiers.forEach((tier) => stages.append(flightMarker(tier)));
      row.append(stages);
    }
    content.append(row);
  }
};

$("archive").onclick = () => {
  const content = openDialog("A flight worth taking.", [
    "Choose a daily flight from November 12, 2026 onwards. Each date has one attempt per browser.",
  ]);
  const form = element("form", undefined, "archive-form");
  const input = element("input");
  input.type = "date";
  input.min = "2026-11-12";
  input.max = puzzle?.day || new Date().toISOString().slice(0, 10);
  input.value = input.max;
  input.required = true;
  input.setAttribute("aria-label", t("Puzzle date"));
  const button = element("button", "Take this flight ↗", "primary");
  button.type = "submit";
  form.append(input, button);
  form.onsubmit = (event) => {
    event.preventDefault();
    $("modal").close();
    start("daily", input.value);
  };
  content.append(form);
};

function playSound(tier) {
  if (!soundEnabled || !audioContext) return;
  const notes =
    tier === 0
      ? [220, 196]
      : tier === 4
        ? [523.25, 659.25, 783.99, 1046.5]
        : [329.63, 440, 659.25];
  notes.forEach((frequency, index) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const time = audioContext.currentTime + index * 0.105;
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.05, time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.75);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.8);
  });
}

$("sound").onclick = async () => {
  try {
    audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
    await audioContext.resume();
    soundEnabled = !soundEnabled;
    $("sound").setAttribute("aria-pressed", String(soundEnabled));
    $("sound").setAttribute(
      "aria-label",
      t(soundEnabled ? "Disable sound" : "Enable sound"),
    );
    $("sound-state").textContent = t(soundEnabled ? "on" : "off");
    if (soundEnabled) playSound(1);
  } catch {
    setError("Sound is unavailable in this browser.");
  }
};

function rememberGame() {
  if (game.mode === "daily") {
    const sessions = storage.get("sessions", {});
    sessions[game.day] = game.id;
    storage.set("sessions", sessions);
  } else storage.set("practice", game.id);
}

function updateDailyButton() {
  const session = storage.get("sessions", {})[puzzle?.day];
  const complete = storage.get("history", {})[puzzle?.day];
  const label = session
    ? complete
      ? "View your flight"
      : "Resume your flight"
    : "Take flight";
  const copy = element("span", undefined, "daily-action-copy");
  copy.append(element("small", "THE DAILY CLIMB"), element("strong", label));
  const arrow = element("span", "↑", "button-arrow");
  arrow.setAttribute("aria-hidden", "true");
  $("start").replaceChildren(copy, arrow);
}

function acceptState(data) {
  game = data;
  serverOffset = game.serverNow - Date.now();
  rememberGame();
}

async function start(mode = "daily", day = puzzle?.day, topic = null, chapter = null) {
  if (busy) return;
  setBusy(true);
  setError();
  try {
    const savedId = mode === "daily" ? storage.get("sessions", {})[day] : null;
    let data;
    if (savedId) {
      try {
        data = await api("resume", { id: savedId });
      } catch (error) {
        if (error.name === "IdentityChangedError") throw error;
        if (!error.message.includes("Game not found")) throw error;
        data = await api("start", { mode, day });
      }
    } else data = await api("start", { mode, day, ...(topic ? { topic } : {}), ...(chapter ? { chapter } : {}) });
    acceptState(data);
    if (game.awaitingStart && game.answers.length === 0) await launchRound();
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  } catch (error) {
    if (error.name === "IdentityChangedError") return;
    if (displayView === "launch") home();
    setError(error.message);
  } finally {
    setBusy(false);
  }
}
$("start").onclick = () => start();
$("practice").onclick = () => start("practice");
$("topic-practice").onclick = () => {
  const content = openDialog("Choose your airspace.", [
    "Pick a subject for a five-question practice flight.",
  ]);
  const topics = puzzle?.topics || [];
  if (!topics.length) {
    content.append(element("p", "Connect to load the available topics, then try again."));
    return;
  }
  const grid = element("div", undefined, "topic-grid");
  for (const topic of topics) {
    const button = element("button", undefined, "topic-card");
    button.type = "button";
    button.append(
      element("strong", topic.label),
      element("span", topic.description),
      element("small", t`${topic.questionCount} questions ↗`),
    );
    button.onclick = () => {
      $("modal").close();
      start("practice", puzzle?.day, topic.id);
    };
    grid.append(button);
  }
  content.append(grid);
};
$("offline-practice").hidden = !native;
$("offline-practice").onclick = () => start("offline");
$("play-again").onclick = () => {
  if (game?.chapter) return progression.openRoutes(game.chapter.route);
  start(game?.mode === "offline" ? "offline" : "practice", puzzle?.day, game?.topic || null);
};

function home() {
  show("home");
  updateFlight();
  updateDailyButton();
  window.scrollTo({ top: 0, behavior: "instant" });
}
$("back-home").onclick = $("result-home").onclick = home;

function render() {
  clearInterval(timer);
  if (game.done) return renderResults();
  if (game.awaitingStart) return renderReveal();
  show("play");
  updateFlight();
  $("mode-label").textContent =
    t(game.mode === "daily"
      ? "DAILY FLIGHT"
      : game.mode === "offline"
        ? "OFFLINE PRACTICE"
        : t(practiceLabel()).toLocaleUpperCase(language()));
  $("category").textContent = t(game.question.category);
  $("question").textContent = game.question.prompt;
  $("live-score").textContent = score().toLocaleString(language());
  answerComposing = false;
  $("answer").value = "";
  $("submit").replaceChildren(element("span", "Fly"), element("span", "↑"));
  renderTray("play-route");
  tick();
  timer = setInterval(tick, 150);
  if (!matchMedia("(pointer: coarse)").matches)
    $("answer").focus({ preventScroll: true });
}

function tick() {
  if (!game || game.done || game.awaitingStart || displayView !== "play")
    return;
  const remaining = game.deadline - (Date.now() + serverOffset);
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  $("timer").textContent = t(seconds);
  $("timer").parentElement.classList.toggle("urgent", seconds <= 8);
  $("time-fill").style.transform =
    `scaleX(${Math.max(0, Math.min(1, remaining / 30000))})`;
  if (remaining <= 0 && !busy) submit("");
}

async function submit(answer) {
  if (busy || !game || game.done || game.awaitingStart) return;
  setBusy(true);
  setError();
  try {
    acceptState(
      await api("answer", { id: game.id, round: game.round, answer }),
    );
    if (game.awaitingStart || game.done) renderReveal();
    else render();
  } catch (error) {
    if (error.name === "IdentityChangedError") return;
    clearInterval(timer);
    setError(`${t(error.message)} ${t("Submit again to sync your flight.")}`);
    $("submit").textContent = t("↻");
  } finally {
    setBusy(false);
  }
}
$("answer-form").onsubmit = (event) => {
  event.preventDefault();
  if (answerComposing) return;
  if (!$("answer").value.trim() && game.deadline > Date.now() + serverOffset)
    return $("answer").focus();
  submit($("answer").value.trim());
};
$("answer").addEventListener("compositionstart", () => { answerComposing = true; });
$("answer").addEventListener("compositionend", () => { answerComposing = false; });
$("skip").onclick = () => submit("");

function renderReveal(celebrate = true) {
  show("reveal");
  const answer = game.answers.at(-1);
  const tier = answer?.tier || 0;
  $("reveal").dataset.tier = tier;
  $("rarity-medal").textContent = raritySymbols[tier] || raritySymbols[0];
  updateFlight(celebrate);
  if (celebrate) { playSound(tier); haptic(tier); }
  $("reveal-kicker").textContent = t(answer?.correct
    ? "YOU CAUGHT AN UPDRAFT"
    : "STILL A GOOD DAY TO FLY");
  $("reveal-tier").textContent = t(tier
    ? rarityNames[tier]
    : answer?.timed_out
      ? "A passing breeze."
      : "Steady as you go.");
  $("reveal-answer").textContent = answer?.label
    ? `“${answer.label}”`
    : t(answer?.timed_out
      ? "The clock caught up with you."
      : "Another horizon is waiting.");
  const notes = [
    "No height gained this time. Your journey carries on.",
    "A familiar answer. A little closer to the clouds.",
    "A fresh thought. A lovely bit of lift.",
    "Now that’s thinking above the clouds.",
    "An extraordinary answer. Enjoy the view up here.",
  ];
  $("reveal-note").textContent = t(notes[tier]);
  $("reveal-points").textContent = t("+" + (answer?.points || 0).toLocaleString(language()));
  $("reveal-progress").textContent = t`STAGE ${game.round} OF 5`;
  $("reveal-next-note").textContent = t(game.done
    ? "Your flight is complete."
    : "The next question waits for you.");
  $("next").replaceChildren(
    element("span", game.done ? "View flight report" : "Climb higher"),
    element("span", "↑", "button-arrow"),
  );
  renderTray("reveal-route");
  window.scrollTo({ top: 0, behavior: "instant" });
}

async function launchRound() {
  const checkpoint = flightIdentity.checkpoint();
  show("launch");
  updateFlight();
  for (const count of [3, 2, 1]) {
    $("launch-count").textContent = t(count);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    flightIdentity.assertCurrent(checkpoint);
  }
  $("launch-count").textContent = t("↑");
  acceptState(await api("next", { id: game.id, round: game.round }));
}

$("next").onclick = async () => {
  if (busy || !game) return;
  if (game.done) {
    renderResults();
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  setBusy(true);
  try {
    await launchRound();
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  } catch (error) {
    if (error.name === "IdentityChangedError") return;
    renderReveal();
    setError(error.message);
  } finally {
    setBusy(false);
  }
};

function renderResults() {
  show("result");
  updateFlight();
  const total = score();
  $("play-again").textContent = t(game.chapter ? "Continue your route ↗" : "Take another flight ↗");
  $("result-heading").replaceChildren(
    element("span", total >= 2500 ? "A head for heights." : "Curiosity takes you places."),
  );
  $("result-subtitle").textContent =
    t`${game.mode === "daily" ? t`Daily flight · ${game.day}` : t(game.mode === "offline" ? "Offline practice" : practiceLabel())} · ${game.answers.filter((answer) => answer.correct).length} of 5 correct`;
  $("final-score").textContent = total.toLocaleString(language());
  const highestTier = Math.max(...game.answers.map((answer) => answer.tier));
  $("rarest-find").textContent = t(rarityNames[highestTier]);
  $("final-route").replaceChildren(
    ...game.answers.map((answer) => {
      const card = element("div", undefined, "final-stop");
      card.dataset.tier = answer.tier;
      card.append(
        flightMarker(answer.tier),
        element("span", rarityNames[answer.tier]),
        element("strong", "+" + answer.points + " m"),
      );
      card.setAttribute(
        "aria-label",
        t`${answer.label || t("No answer")}, ${t(rarityNames[answer.tier])}, ${answer.points} meters`,
      );
      return card;
    }),
  );
  $("result-rows").replaceChildren(
    ...game.answers.map((answer, index) => {
      const row = element("div", undefined, "result-row");
      const text = literalElement(
        "div",
        answer.correct
          ? answer.label
          : answer.timed_out
            ? t("Time’s up")
            : answer.label || t("Skipped"),
      );
      text.append(
        element(
          "small",
          `${t(game.review[index].category)} · ${t(rarityNames[answer.tier]).toLocaleUpperCase(language())}`,
        ),
      );
      row.append(
        element("span", String(index + 1).padStart(2, "0"), "round-n"),
        text,
        element("span", "+" + answer.points + " m", "points"),
      );
      return row;
    }),
  );
  $("review-content").replaceChildren(
    ...game.review.map((question) => {
      const section = element("div");
      const answers = question.answers
        .map(
          (answer) =>
            `${answer.label} (+${[0, 100, 250, 500, 1000][answer.tier].toLocaleString(language())} m)`,
        )
        .join(" · ");
      section.append(literalElement("h3", question.prompt), literalElement("p", answers));
      return section;
    }),
  );
  $("share-note").textContent = t("");
  if (game.mode === "offline") {
    const offlineHistory = storage.get("offline-history", []);
    offlineHistory.unshift({
      score: total,
      day: game.day,
      tiers: game.answers.map((answer) => answer.tier),
      id: game.id,
    });
    storage.set(
      "offline-history",
      offlineHistory
        .filter(
          (entry, index, all) =>
            all.findIndex((item) => item.id === entry.id) === index,
        )
        .slice(0, 30),
    );
  }
  if (game.mode === "daily") {
    const history = storage.get("history", {});
    history[game.day] = {
      score: total,
      day: game.day,
      tiers: game.answers.map((answer) => answer.tier),
    };
    storage.set("history", history);
  }
  if (game.mode === "offline") {
    $("board").textContent =
      t("Offline practice is saved on this device and has its own flight history.");
  } else loadLeaderboard(game.day);
  progression.recordCompletion(game);
}

async function loadLeaderboard(day) {
  $("board").textContent = t("Finding fellow flyers…");
  try {
    const data = await api("leaderboard?day=" + encodeURIComponent(day));
    $("board").replaceChildren(
      ...data.entries.map((entry, index) => {
        const row = element("div", undefined, "board-row");
        row.append(
          element("span", String(index + 1).padStart(2, "0")),
          element("span", entry.name),
          element("strong", entry.score.toLocaleString(language()) + " m"),
        );
        return row;
      }),
    );
    if (!data.entries.length)
      $("board").textContent =
        t("The sky is open. Be the first to complete today’s daily flight.");
  } catch {
    $("board").textContent =
      t("The leaderboard is unavailable. Your completed daily flight is saved in this browser.");
  }
}

$("share").onclick = async () => {
  if (!game) return;
  const symbols = ["⬛", "⬜", "🟩", "🟪", "🟨"];
  const text = formatFlightShare([
    t`RARE FLIGHT ↗ · ${game.mode === "daily" ? game.day : t(game.mode === "offline" ? "Offline practice" : practiceLabel())}`,
    game.answers.map((answer) => symbols[answer.tier]).join(""),
    t`${score().toLocaleString(language())} m above the everyday`,
    t`My best updraft: ${t(rarityNames[Math.max(...game.answers.map((answer) => answer.tier))])}`,
    t("How high can you go?"),
  ], (native ? publicOrigin : location.origin) + localizedPath("/", language()), sharePreference.includesLink());
  try {
    const outcome = await shareFlight(text);
    $("share-note").textContent = t(outcome === "cancelled"
      ? ""
      : outcome === "shared"
        ? "Flight shared. A little sky for a friend."
        : "Flight copied. Send a little sky to a friend.");
  } catch {
    $("share-note").textContent = text;
  }
};

async function initialize() {
  try {
    puzzle = await api("puzzle");
    const date = new Date(puzzle.day + "T12:00:00Z").toLocaleDateString(
      language(),
      { month: "short", day: "numeric", timeZone: "UTC" },
    );
    $("puzzle-label").textContent =
      t`DAILY FLIGHT ${String(puzzle.number).padStart(3, "0")} · ${date.toUpperCase()}`;
    $("bank-label").textContent =
      t`${puzzle.bankSize} questions. A new horizon every day.`;
    const remaining = Math.max(0, puzzle.reset - Date.now());
    $("reset-label").textContent =
      t`Next takeoff in ${Math.floor(remaining / 3600000)}h ${Math.floor((remaining % 3600000) / 60000)}m`;
    updateDailyButton();
    updateFlight();
  } catch (error) {
    if (native) {
      $("puzzle-label").textContent = t("OFFLINE PRACTICE IS READY");
      $("reset-label").textContent = t("Reconnect to take today’s daily flight.");
    } else setError(error.message);
  }
}

addEventListener("rare:resume", () => {
  if (displayView === "play") tick();
});
addEventListener("rare:network", (event) => {
  if (event.detail.connected && displayView === "home") initialize();
});

// Flight visuals load independently of the timed game and scoring requests.
import("/sky.js")
  .then((module) => {
    scene = module;
    scene.setFlight(sceneState);
  })
  .catch((error) => {
    console.info("Using the still-sky view.", error.message);
  });

const progression = initProgression({ request: api, openDialog, startChapter: chapter => start("practice", puzzle?.day, null, chapter) });
selectLanguage(initialLanguage());
if (!native) history.replaceState(null, "", localizedPath(location.pathname, language()) + location.search + location.hash);
createLanguageSelector(async (code) => {
  if (busy) return;
  const draft = $("answer").value;
  const previousView = displayView;
  setBusy(true);
  selectLanguage(code);
  if (!native) history.replaceState(null, "", localizedPath(location.pathname, code) + location.search + location.hash);
  try {
    if (game && displayView !== "home") {
      acceptState(await api("resume", { id: game.id }));
      if (previousView === "reveal") renderReveal(false);
      else if (game.done) renderResults();
      else if (game.awaitingStart) renderReveal(false);
      else {
        render();
        $("answer").value = draft;
      }
    } else await initialize();
  } catch (error) {
    if (error.name === "IdentityChangedError") return;
    setError(error.message);
  } finally {
    applyLanguage();
    $("sound").setAttribute("aria-label", t(soundEnabled ? "Disable sound" : "Enable sound"));
    $("sound-state").textContent = t(soundEnabled ? "on" : "off");
    setBusy(false);
  }
});
applyLanguage();
initialize();
const passport = initPassport({request:api,openDialog,native,publicOrigin,shareFlight});
initWardrobe({ request: api, openDialog, passport, progression });
addEventListener("rare:identity",()=>{ flightIdentity.reset(); clearInterval(timer); game=null; home(); initialize(); });
addEventListener("rare:history",()=>{ updateDailyButton(); updateFlight(); });
initRelay({ request: api, shareFlight, publicOrigin, passport, onFlight: (flight) => scene?.setFlight(flight || sceneState) });
