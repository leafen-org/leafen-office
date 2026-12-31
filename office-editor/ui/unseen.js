// An engine whose page isn't seen — its tab was closed and only its page is there still, another tab is shown, the window
// was put away — answers what it is asked, by a timer, and does no more: a key, a letter and a press it takes as it draws,
// and it draws for a page that is seen. What was typed last stayed with it, an Enter that ends a cell was never taken,
// and whoever waited for that before the page went — Leafen's own save, as the app closes a tab — waited till its time
// was up, and the page went without it.
//
// So while something is done that needs the engine's drawing, it is had draw as if its page were seen: it is told so, and
// what asks for the browser's next picture, which doesn't come, is given one of its own. Nothing else on the page hears of
// it: what it reads of the page is so only while it draws.
const engineHears = [];
/** Pieces of work it goes on for. */
let works = 0;
const names = { hidden: false, visibilityState: "visible" };
/** The page is only said to be seen now. */
let said = false;

/** Does `run`, to which the page is seen whether it is or not. */
export function asSeen(run) {
  if (!document.hidden) return run();
  const own = Object.keys(names).map((name) => [name, Object.getOwnPropertyDescriptor(document, name)]);
  said = true;
  for (const [name, value] of Object.entries(names)) Object.defineProperty(document, name, { configurable: true, get: () => value });
  try {
    return run();
  } finally {
    said = false;
    for (const [name, before] of own) {
      if (before) Object.defineProperty(document, name, before);
      else Reflect.deleteProperty(document, name);
    }
  }
}

/** Tells the engine that whether its page is seen has changed, as the browser would. */
const tellEngine = () => engineHears.forEach((hear) => hear.call(document, new Event("visibilitychange")));

/** Asks for pictures of the page's own, a moment later: not by a timer, which a browser has wait a second on a page not seen. */
let askOwn = () => undefined;
/** Takes back what was asked of the browser, and of it alone: whoever asked waits for its picture still, and may draw it sooner (late-keys.js). */
let unask = () => undefined;
/** What waits for the browser's next picture, with since when, and what is given one of the page's own instead, each by its number; and what is being given them now. */
const waits = new Map(), due = new Map();
let giving = new Map();
/** A picture is waited for no longer than this while something is done: a browser may stop drawing a page a while before it says that it isn't seen. */
const comesIn = 250;
/**
 * Shown, an engine asks for one picture after another for good, though it has nothing to draw: given each at once, it
 * would do nothing else. So it has this many after what it was last told or asked, and as many as it takes till that is
 * answered; then one now and again.
 */
const inARow = 60;
let left = 0;
/** What it was asked and hasn't answered. */
let asked = 0;
let last = 0;
/**
 * An engine takes the size it draws at from its canvas, which it gives the size of the canvas' place as the browser tells of
 * that: nothing is told of a page not seen, and one that started there drew its windows on 300 by 150, off its canvas.
 */
const sized = () => {
  for (const canvas of document.querySelectorAll('canvas[data-host="page"]')) {
    const [width, height] = [canvas.clientWidth, canvas.clientHeight].map((side) => Math.round(side * devicePixelRatio));
    if (width && height && (Math.abs(canvas.width - width) > 1 || Math.abs(canvas.height - height) > 1)) Object.assign(canvas, { width, height });
  }
};
const giveOwn = () => {
  if (document.hidden) sized();
  giving = new Map(due);
  due.clear();
  // Drawn at once by one before it (drawAtOnce), one isn't given again.
  for (const draw of giving.values()) asSeen(() => draw(performance.now()));
};
const giveOne = (id, draw) => {
  if (!due.size) askOwn();
  due.set(id, draw);
};

let ready = false;
/** Has any engine started in the page from now on draw so where it is needed (drawUnseen). Before anything else asks for the browser's pictures in its stead (late-keys.js). */
export function drawsUnseen() {
  if (ready) return;
  ready = true;
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = giveOwn;
  askOwn = () => port2.postMessage(0);
  const ask = window.requestAnimationFrame.bind(window), drop = window.cancelAnimationFrame.bind(window);
  unask = drop;
  window.requestAnimationFrame = (draw) => {
    if (works && (left > 0 || asked) && (said || document.hidden)) {
      left -= 1;
      giveOne((last -= 1), draw);
      return last;
    }
    const id = ask((time) => {
      waits.delete(id);
      draw(time);
    });
    waits.set(id, { draw, since: performance.now() });
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    for (const kept of [waits, due, giving]) kept.delete(id);
    drop(id);
  };
  const listen = document.addEventListener.bind(document);
  document.addEventListener = (kind, hear, ...how) => {
    // The engine's own are the ones its WebAssembly made.
    if (kind === "visibilitychange" && typeof hear === "function" && "_wbg_cb_unref" in hear) engineHears.push(hear);
    return listen(kind, hear, ...how);
  };
}

/** What waits for a picture that doesn't come has one of the page's own. */
function giveWaiting() {
  for (const [id, { draw, since }] of waits) {
    if (!document.hidden && performance.now() - since < comesIn) continue;
    waits.delete(id);
    unask(id);
    giveOne(id, draw);
  }
}

/** Something was told to the engine, or waits for its next picture: it goes on drawing. */
export function drawsOn() {
  if (!works) return;
  left = inARow;
  giveWaiting();
}

/** Has the engine draw on for what it is asked, till it has answered and a while after. */
export function drawsWhileAsked(control) {
  const answered = () => {
    asked -= 1;
    drawsOn();
  };
  for (const name of ["execute", "request", "uiInspect", "docInspect"]) {
    const ask = control[name];
    if (typeof ask !== "function") continue;
    control[name] = (...what) => {
      const answer = ask.apply(control, what);
      asked += 1;
      drawsOn();
      void Promise.resolve(answer).then(answered, answered);
      return answer;
    };
  }
}

/** The page gone out of sight, what waited for a picture has it, and the engine takes up its drawing where it left it to its timer. */
function takeUp() {
  if (!document.hidden) return;
  drawsOn();
  asSeen(tellEngine);
}

/** Does `work`, answering it, with the engine drawing all the while, its page seen or not. */
export async function drawUnseen(work) {
  works += 1;
  document.addEventListener("visibilitychange", takeUp);
  const looks = window.setInterval(giveWaiting, comesIn);
  takeUp();
  try {
    return await work();
  } finally {
    works -= 1;
    window.clearInterval(looks);
    document.removeEventListener("visibilitychange", takeUp);
    // Its timer is enough from here on.
    if (!works && document.hidden) tellEngine();
  }
}
