/* ------------------------------------------------------------------
   app.js — page behaviour, bilingual copy, intro sequence.
   ------------------------------------------------------------------ */

import { FlowField } from "./flow.js";

const params = new URLSearchParams(location.search);
const STILL = params.has("still");
const STILL_T = parseFloat(params.get("t") || "12");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------------------------------------------------------- */
/* Copy                                                              */
/* ---------------------------------------------------------------- */
const I18N = {
  "loader.hint": ["正在点亮光场", "IGNITING THE LIGHT FIELD"],
  "nav.works": ["作品", "Works"],
  "nav.ethos": ["理念", "Ethos"],
  "nav.contact": ["联系", "Contact"],

  "hero.tag": ["实时生成光场", "GENERATIVE LIGHT"],
  "hero.eyebrow": ["流明工作室 · 第 001 号实验", "LUMEN STUDIO · EXPERIMENT 001"],
  "hero.title": ["让光，<br>成为语言。", "Let light<br>become language."],
  "hero.lede": [
    "以粒子、光与时间的实时计算，构筑可以被感知的空间。",
    "Particles, light and time — computed live, to build spaces you can feel.",
  ],
  "hero.cta": ["看看我们做了什么", "See what we make"],
  "hero.stats": ["粒子 · 实时渲染", "PARTICLES · REAL-TIME"],
  "hero.scroll": ["向下探索", "SCROLL"],

  "ethos.label": ["理念 / ETHOS", "ETHOS"],
  "ethos.statement": [
    '光不是照明的工具，<br>而是空间的语言。<span class="em">我们用代码，让它在屏幕上流动、呼吸、回应。</span>',
    'Light is not a tool for illumination.<br>It is the language of space.<span class="em">We write it in code — flowing, breathing, answering.</span>',
  ],
  "ethos.p1.title": ["实时", "Real-time"],
  "ethos.p1.body": [
    "画面从未被预渲染，也没有两次完全相同的帧。每一秒，六十次重新诞生。",
    "Nothing is pre-rendered. No two frames are ever the same — sixty rebirths every second.",
  ],
  "ethos.p2.title": ["回应", "Responsive"],
  "ethos.p2.body": [
    "光标、滚动与时间，都是这场光的输入。你动，它才动。",
    "Cursor, scroll and time are all inputs to the light. It moves because you do.",
  ],
  "ethos.p3.title": ["克制", "Restraint"],
  "ethos.p3.body": [
    "少即是多。我们只留下必要的光，其余的交给黑暗。",
    "Less is more. We keep only the light that is necessary and give the rest to the dark.",
  ],

  "works.label": ["作品 / SELECTED WORKS", "SELECTED WORKS"],
  "works.title": ["几件<br>会发光的东西。", "Things that<br>glow."],
  "works.note": ["2019 — 2026 · 装置 / 影像 / 交互", "2019 — 2026 · INSTALLATION / FILM / INTERACTION"],
  "works.c1": ["十万粒子沿同一条河流下，每一次相遇都不重复。", "A hundred thousand particles running down one river. No encounter repeats."],
  "works.c2": ["声音被翻译成光，光又退回成声音的形状。", "Sound translated into light, light dissolving back into the shape of sound."],
  "works.c3": ["一场不会熄灭的火，只在记忆里燃烧。", "A fire that never goes out, burning only in memory."],

  "contact.label": ["联系 / CONTACT", "CONTACT"],
  "contact.kicker": ["有一个需要发光的想法？", "SOMETHING IN MIND THAT NEEDS LIGHT?"],
  "contact.title": ["一起，<br>做点发光的东西。", "Let’s make<br>something that glows."],
  "contact.ig": ["INSTAGRAM", "INSTAGRAM"],
  "contact.bh": ["BEHANCE", "BEHANCE"],
  "contact.gh": ["GITHUB", "GITHUB"],
  "footer.note": ["由 WebGL 在浏览器中实时生成", "REAL-TIME WEBGL, IN YOUR BROWSER"],
};

let lang = params.get("lang") || localStorage.getItem("lumen-lang") || "zh";

function applyLang(next) {
  lang = next === "en" ? "en" : "zh";
  localStorage.setItem("lumen-lang", lang);
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const pair = I18N[el.dataset.i18n];
    if (pair) el.textContent = pair[lang === "en" ? 1 : 0];
  });
  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const pair = I18N[el.dataset.i18nHtml];
    if (pair) el.innerHTML = pair[lang === "en" ? 1 : 0];
  });

  const btn = document.getElementById("lang");
  if (btn) btn.dataset.active = lang;
}

/* ---------------------------------------------------------------- */
/* Engine                                                            */
/* ---------------------------------------------------------------- */
const canvas = document.getElementById("flow");
const mobile = window.innerWidth < 820;
const coreCount = navigator.hardwareConcurrency || 8;

const flow = new FlowField(canvas, {
  count: mobile ? 42000 : 95000,
  dprCap: coreCount <= 4 ? 1.5 : 1.9,
  onStats: ({ fps, count }) => {
    const el = document.getElementById("statFps");
    if (el) el.textContent = fps + " FPS";
    const c = document.getElementById("statCount");
    if (c) c.textContent = count.toLocaleString("en-US");
  },
});

const webgl = flow.init();
window.__lumen = flow;

{
  const c = document.getElementById("statCount");
  if (c) c.textContent = (flow.drawCount || flow.count || 0).toLocaleString("en-US");
}

if (params.has("only")) {
  const only = params.get("only").split(",");
  for (const k of Object.keys(flow.layers)) flow.layers[k] = only.includes(k);
}
if (params.has("nobloom")) flow.layers.bloom = false;
if (params.has("nobokeh")) flow.layers.bokeh = false;
if (params.has("noband")) flow.layers.band = false;
if (params.has("noparticles")) flow.layers.particles = false;
if (params.has("dbg")) flow.debugView = parseFloat(params.get("dbg"));
if (params.has("px")) {
  flow.testPointer = {
    x: parseFloat(params.get("px")),
    y: parseFloat(params.get("py") || "0.5"),
  };
}

if (params.has("sections")) {
  document.documentElement.classList.add("no-flow");
  document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-in"));
}

if (params.has("debug")) {
  const box = document.createElement("pre");
  box.style.cssText =
    "position:fixed;left:0;right:0;bottom:0;z-index:9999;margin:0;padding:14px;" +
    "background:rgba(60,0,0,.92);color:#ffd9d9;font:11px/1.5 ui-monospace,monospace;" +
    "white-space:pre-wrap;max-height:40vh;overflow:auto";
  box.textContent =
    "webgl2: " + webgl +
    "\nfallback: " + flow.fallback +
    "\nhdr: " + flow.hdr +
    "\nsize: " + flow.w + "×" + flow.h +
    "\nerror: " + (flow.error || "none");
  document.body.appendChild(box);

  if (params.has("rawscene")) flow.debugView = 1;
  if (params.has("testdraw")) flow.testDraw = true;
  setTimeout(() => {
    try {
      box.textContent += "\nprobe: " + JSON.stringify(flow.probe && flow.probe());
    } catch (e) {
      box.textContent += "\nprobe failed: " + e.message;
    }
  }, 400);
}

/* ---------------------------------------------------------------- */
/* Intro                                                             */
/* ---------------------------------------------------------------- */
const loader = document.getElementById("loader");
const fill = document.getElementById("loaderFill");

function done() {
  document.body.classList.add("is-ready");
  document.body.classList.remove("is-locked");
  if (loader) loader.classList.add("is-done");
}

async function boot() {
  if (STILL) {
    document.body.classList.add("is-ready");
    if (loader) loader.classList.add("is-done");
    flow.time = STILL_T;
    flow.freeze = true;
    flow.start();
    return;
  }

  document.body.classList.add("is-locked");

  if (reduceMotion) {
    flow.time = 9.5;
    flow.freeze = true;
    flow.start();
    done();
    return;
  }

  let p = 4;
  if (fill) fill.style.width = "4%";
  const timer = setInterval(() => {
    p = Math.min(90, p + 4 + Math.random() * 9);
    if (fill) fill.style.width = p + "%";
  }, 90);

  try {
    await Promise.race([
      document.fonts ? document.fonts.ready : Promise.resolve(),
      new Promise((r) => setTimeout(r, 1200)),
    ]);
  } catch (e) {
    /* ignore */
  }

  clearInterval(timer);
  if (fill) fill.style.width = "100%";

  await new Promise((r) => setTimeout(r, 320));
  done();
  flow.start();
}

/* ---------------------------------------------------------------- */
/* Chrome: nav, scroll, reveal, language                             */
/* ---------------------------------------------------------------- */
const nav = document.getElementById("nav");

let heroInView = true;
function onScroll() {
  const y = window.scrollY || 0;
  const h = window.innerHeight;

  if (nav) nav.classList.toggle("is-scrolled", y > 24);

  const vis = y < h * 1.15;
  if (vis !== heroInView) {
    heroInView = vis;
    flow.setVisible(vis);
  }

  // fade the field out as the first section slides over it
  const k = 1 - Math.max(0, Math.min(1, (y - h * 0.55) / (h * 0.4)));
  flow.setOpacity(k);
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

const io = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add("is-in");
        io.unobserve(e.target);
      }
    }
  },
  { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
);
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

const langBtn = document.getElementById("lang");
if (langBtn) {
  langBtn.addEventListener("click", () => {
    applyLang(lang === "zh" ? "en" : "zh");
  });
}
applyLang(lang);

document.addEventListener("visibilitychange", () => {
  if (STILL) return;
  flow.setPaused(document.hidden || !heroInView);
});

/* Subtle parallax on the hero copy, very small. */
if (!reduceMotion && !STILL) {
  const heroContent = document.querySelector(".hero__content");
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!heroContent || window.scrollY > window.innerHeight) return;
      const x = (e.clientX / window.innerWidth - 0.5) * 6;
      const y = (e.clientY / window.innerHeight - 0.5) * 4;
      heroContent.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    },
    { passive: true }
  );
}

boot();
// Safety net: never leave the page hidden behind the intro.
setTimeout(done, 5000);
