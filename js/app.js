/* Daily WikiRace — static, no backend.
 * Articles are fetched from the Wikipedia action API (CORS-enabled) and
 * rendered locally so link clicks can be intercepted and counted.
 */

const CLICK_PENALTY_SECONDS = 20;

// Namespaced links (File:, Help:, Category:, …) are not part of the race.
const BLOCKED_PREFIXES = [
  "File:", "Image:", "Media:", "Special:", "Help:", "Category:", "Portal:",
  "Talk:", "Template:", "Template talk:", "Wikipedia:", "Wikipedia talk:",
  "User:", "User talk:", "Draft:", "Book:", "Module:", "TimedText:",
];

const $ = (id) => document.getElementById(id);

// ---------- Daily puzzle selection ----------

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function puzzleNumber() {
  const [y, m, d] = LAUNCH_DATE.split("-").map(Number);
  const launch = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today - launch) / 86400000);
  return Math.max(1, days + 1);
}

function todaysPuzzle() {
  return PUZZLES[(puzzleNumber() - 1) % PUZZLES.length];
}

// ---------- State ----------

const state = {
  puzzle: todaysPuzzle(),
  number: puzzleNumber(),
  path: [],            // canonical titles visited, in order
  clicks: 0,
  startTime: null,
  timerInterval: null,
  finished: false,
};

const storageKey = `wikirace-result-${state.number}`;

// ---------- Helpers ----------

function normalizeTitle(t) {
  return t.replace(/_/g, " ").trim().toLowerCase();
}

function isTarget(title) {
  return normalizeTitle(title) === normalizeTitle(state.puzzle.target);
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function elapsedSeconds() {
  return Math.floor((Date.now() - state.startTime) / 1000);
}

// ---------- Wikipedia API ----------

async function fetchArticle(title) {
  const url =
    "https://en.wikipedia.org/w/api.php" +
    `?action=parse&page=${encodeURIComponent(title)}` +
    "&format=json&formatversion=2&origin=*&redirects=1&prop=text";
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Wikipedia API error (${res.status})`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.info || "Article not found");
  return { title: data.parse.title, html: data.parse.text };
}

async function fetchSummary(title) {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
    );
    if (!res.ok) return "";
    const data = await res.json();
    return data.description || "";
  } catch {
    return "";
  }
}

// ---------- Article rendering ----------

function sanitizeArticle(container) {
  // Strip navigation link-farms and chrome that would trivialize or clutter the race.
  const remove = [
    ".mw-editsection", ".navbox", ".vertical-navbox", ".navbox-styles",
    ".metadata", ".catlinks", ".mw-jump-link", ".sistersitebox",
    ".mw-hidden-catlinks", "#coordinates", ".printfooter", ".portalbox",
  ];
  container.querySelectorAll(remove.join(",")).forEach((el) => el.remove());
}

async function navigateTo(title, { countsAsClick } = { countsAsClick: true }) {
  const loading = $("article-loading");
  const article = $("article");
  loading.classList.remove("hidden");
  article.classList.add("hidden");

  let page;
  try {
    page = await fetchArticle(title);
  } catch (err) {
    loading.classList.add("hidden");
    article.classList.remove("hidden");
    alert(`Couldn't load "${title}": ${err.message}`);
    return;
  }

  if (countsAsClick && state.path.length > 0) {
    state.clicks++;
    updateHud();
  }
  state.path.push(page.title);

  article.innerHTML = page.html;
  sanitizeArticle(article);
  article.scrollTop = 0;
  window.scrollTo(0, 0);

  $("current-article").textContent = page.title;
  $("btn-back").disabled = state.path.length < 2;

  loading.classList.add("hidden");
  article.classList.remove("hidden");

  if (isTarget(page.title)) finishGame(true);
}

function goBack() {
  if (state.path.length < 2 || state.finished) return;
  state.path.pop();
  const previous = state.path.pop(); // navigateTo re-pushes it
  state.clicks++;
  updateHud();
  navigateTo(previous, { countsAsClick: false });
}

function onArticleClick(e) {
  const a = e.target.closest("a");
  if (!a || !$("article").contains(a)) return;
  e.preventDefault();
  if (state.finished) return;

  const href = a.getAttribute("href") || "";

  // Same-page anchors (citations, footnotes): jump, don't count.
  if (href.startsWith("#")) {
    const el = document.getElementById(decodeURIComponent(href.slice(1)));
    if (el) el.scrollIntoView({ behavior: "smooth" });
    return;
  }

  if (!href.startsWith("/wiki/")) return; // external links are dead ends
  if (a.classList.contains("new")) return; // red links go nowhere

  const title = decodeURIComponent(href.slice("/wiki/".length)).replace(/_/g, " ");
  if (BLOCKED_PREFIXES.some((p) => title.startsWith(p))) return;

  navigateTo(title.split("#")[0]);
}

// ---------- Timer / HUD ----------

function updateHud() {
  $("hud-timer").textContent = formatTime(elapsedSeconds());
  $("hud-clicks").textContent = `${state.clicks} click${state.clicks === 1 ? "" : "s"}`;
}

function startTimer() {
  state.startTime = Date.now();
  state.timerInterval = setInterval(updateHud, 1000);
}

// ---------- Game flow ----------

async function startGame() {
  $("screen-start").classList.add("hidden");
  $("screen-game").classList.remove("hidden");
  $("hud").classList.remove("hidden");
  startTimer();
  await navigateTo(state.puzzle.start, { countsAsClick: false });
}

function finishGame(won) {
  state.finished = true;
  clearInterval(state.timerInterval);
  const result = {
    won,
    number: state.number,
    date: todayKey(),
    start: state.puzzle.start,
    target: state.puzzle.target,
    seconds: elapsedSeconds(),
    clicks: state.clicks,
    path: state.path,
  };
  result.score = result.seconds + result.clicks * CLICK_PENALTY_SECONDS;
  localStorage.setItem(storageKey, JSON.stringify(result));
  showResult(result);
}

function showResult(result) {
  $("screen-start").classList.add("hidden");
  $("screen-game").classList.add("hidden");
  $("hud").classList.add("hidden");
  $("screen-result").classList.remove("hidden");

  $("result-heading").textContent = result.won
    ? `You made it! 🎉`
    : `Better luck tomorrow 😅`;

  $("result-stats").innerHTML = result.won
    ? `<div class="stat"><div class="stat-value">${formatTime(result.seconds)}</div><div class="stat-label">time</div></div>
       <div class="stat"><div class="stat-value">${result.clicks}</div><div class="stat-label">clicks</div></div>
       <div class="stat"><div class="stat-value">${formatTime(result.score)}</div><div class="stat-label">score</div></div>`
    : `<div class="stat"><div class="stat-value">DNF</div><div class="stat-label">gave up after ${formatTime(result.seconds)}</div></div>`;

  $("result-path").innerHTML =
    "<h3>Your path</h3>" +
    `<ol>${result.path.map((t) => `<li>${t}</li>`).join("")}</ol>`;

  $("btn-share").onclick = () => copyShareText(result, false);
  $("btn-share-path").onclick = () => copyShareText(result, true);
  $("btn-share-path").classList.toggle("hidden", !result.won);
}

function shareText(result, withPath) {
  const lines = [
    `Daily WikiRace #${result.number} 🏁`,
    `${result.start} → ${result.target}`,
    result.won
      ? `⏱ ${formatTime(result.seconds)} · ${result.clicks} clicks · score ${formatTime(result.score)}`
      : `❌ DNF after ${formatTime(result.seconds)}`,
  ];
  if (withPath && result.won) lines.push(`🗺 ${result.path.join(" → ")}`);
  lines.push(location.href.split("#")[0].split("?")[0]);
  return lines.join("\n");
}

async function copyShareText(result, withPath) {
  const text = shareText(result, withPath);
  try {
    await navigator.clipboard.writeText(text);
    $("share-feedback").textContent = "Copied — paste it in the group chat!";
  } catch {
    $("share-feedback").textContent = "Couldn't copy automatically — here it is:";
    const pre = document.createElement("pre");
    pre.textContent = text;
    $("share-feedback").appendChild(pre);
  }
}

// ---------- Init ----------

async function init() {
  $("puzzle-number").textContent = `#${state.number}`;
  $("start-title").textContent = state.puzzle.start;
  $("target-title").textContent = state.puzzle.target;
  $("hud-target-title").textContent = state.puzzle.target;

  fetchSummary(state.puzzle.target).then((desc) => {
    if (desc) $("target-desc").textContent = desc;
  });

  const saved = localStorage.getItem(storageKey);
  if (saved) {
    showResult(JSON.parse(saved));
    return;
  }

  $("btn-start").addEventListener("click", startGame);
  $("btn-back").addEventListener("click", goBack);
  $("btn-giveup").addEventListener("click", () => {
    if (confirm("Give up on today's race?")) finishGame(false);
  });
  $("article").addEventListener("click", onArticleClick);
}

init();
