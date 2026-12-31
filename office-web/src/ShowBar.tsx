// The bar over a slideshow played in the editor, at the foot of the slide where it starts to read: the slide before, the
// number of the one on, which lists them all to go to one, the one after, and the show's menu — the laser pointer and the pen, the whole screen, the show
// going on by itself (showRun.ts), a black or a white screen, all the slides, the zoom and the show's end. It comes as
// the pointer moves by the foot and goes once it rests (barRests.ts). The engine draws a bar of its own, in English, past the stage's edge
// (showRoom.ts), where its pen and its laser pointer are taken up (showTools.ts).
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaretLeftIcon, CaretRightIcon, MoreVerticalIcon } from "@leafen/shared-web/icons";
import { sidesOf } from "@leafen/shared-web/readingSides";
import { bringsBar, restsFor } from "./barRests";
import { showSet, type ShowSet } from "./deckSlides";
import { t } from "./i18n";
import { nowhere } from "./menus/here";
import { pressed } from "./menus/keys";
import { Lines } from "./menus/Lines";
import type { Do, Line, Page } from "./menus/types";
import { onShow, shownNow, type Showing } from "./showPlaying";
import { roomFor } from "./showRoom";
import { everySeconds, runShow, showFromFirst, type ShowControl } from "./showRun";
import { takeTool, type Pointed, type ShowTool } from "./showTools";
import "./show-bar.css";

type Slide = { title?: string };
const line = (label: Extract<Line, object>["label"], act: () => void, more: Partial<Extract<Line, object>> = {}): Line => ({ label, do: act as unknown as Do, ...more });
/** A slide's line in the list of them, ticked where it is the one on. */
const slideLine = ({ title }: Slide, at: number, act: () => void, on: boolean): Line =>
  line("show.slide", act, { text: title?.trim() ? t("show.slideTitled", { number: at + 1, title: title.trim() }) : t("show.slide", { number: at + 1 }), on: () => on });

export function ShowBar({ control, bytes }: { control: ShowControl; bytes: () => Uint8Array | null }) {
  const [showing, setShowing] = useState<Showing | null>(shownNow);
  const [awake, setAwake] = useState(true);
  const [menu, setMenu] = useState<{ start: number; top: number; slides?: Slide[] } | null>(null);
  const [tool, setTool] = useState<ShowTool | null>(null);
  const [run, setRun] = useState({ on: false, seconds: 2, repeats: false });
  const set = useRef<ShowSet>({ loop: false, timings: true });
  const slideShape = useRef(16 / 9);
  const before = useRef<HTMLElement | null>(null);
  const taking = useRef<Promise<ShowTool | null>>(Promise.resolve(null));
  const pointed = useRef<Pointed | null>(null);
  const stage = document.querySelector<HTMLElement>(".office-stage");
  const playing = showing !== null;
  useEffect(() => onShow(setShowing), []);

  // As a show starts: what the file has of it, no pen in hand, and not going on by itself.
  useEffect(() => {
    if (!playing) return;
    const file = bytes();
    if (file) void showSet(file).then((now) => (set.current = now, setRun((was) => ({ ...was, repeats: was.repeats || now.loop }))), () => undefined);
    return () => (setTool(null), (taking.current = Promise.resolve(null)), setMenu(null), setRun((was) => ({ ...was, on: false })));
  }, [playing]);

  // The engine's canvas, larger than the stage while one plays: before the page draws, so that the engine's bar isn't seen.
  const room = !stage || !showing ? null : `${Boolean(showing.ended)} ${Boolean(showing.grid)}`;
  useLayoutEffect(() => {
    if (!stage || !room) return;
    let live = true;
    const fit = () => {
      const now = shownNow();
      if (live && now) stage.dataset.show = roomFor(now, slideShape.current, stage.clientWidth / Math.max(1, stage.clientHeight));
    };
    fit();
    void control.execute("document.inspect").then((told) => {
      const [width, height] = (told as { slideSize?: [number, number] }).slideSize ?? [];
      if (width && height) slideShape.current = width / height;
      fit();
    }, () => undefined);
    const sized = new ResizeObserver(fit);
    sized.observe(stage);
    return () => {
      live = false;
      sized.disconnect();
      delete stage.dataset.show;
    };
  }, [stage, room]);

  useEffect(() => {
    if (!stage || !playing) return;
    let timer = 0;
    const wake = (event?: PointerEvent) => {
      // Not the presses the page makes for the pen and the laser pointer (showTools.ts).
      if (event && !(event.isTrusted && event.target instanceof Node && stage.contains(event.target))) return;
      if (event) pointed.current = { x: event.clientX, y: event.clientY };
      if (event && !bringsBar(event, stage)) return;
      setAwake(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAwake(false), restsFor);
    };
    // As the show starts, and as a menu of the bar's closes, which kept it.
    wake();
    // Heard before the moves are kept from the engine while a tool is taken up; and a finger moves nothing till it presses.
    window.addEventListener("pointermove", wake, true);
    window.addEventListener("pointerdown", wake, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake, true);
      window.removeEventListener("pointerdown", wake, true);
    };
  }, [stage, playing, menu]);

  const key = (name: string) => void control.request?.("ui.key", { key: name }).catch(() => undefined);
  const take = (one: ShowTool) => {
    const canvas = stage?.querySelector<HTMLCanvasElement>(":scope > canvas:not([hidden])");
    if (!canvas) return;
    // One after another, each by what the one before left in hand.
    taking.current = taking.current.then(async (held) => {
      const now = await takeTool(control, canvas, one, held, pointed.current).catch(() => held);
      setTool(now);
      return now;
    });
  };
  // Begun again, the engine has nothing in hand: what the person had is taken up anew.
  const again = async (still: () => boolean) => {
    const held = await taking.current;
    if (!await showFromFirst(control, still)) return;
    taking.current = Promise.resolve(null);
    if (held) take(held);
  };
  useEffect(() => (playing && run.on ? runShow(control, set.current, run, again, () => setRun((was) => ({ ...was, on: false }))) : undefined),
    [playing, run.on, run.seconds, run.repeats]);
  // The engine's own key for the laser pointer comes this way too, so that the menu knows it is taken up.
  useEffect(() => {
    if (!playing || menu) return;
    const heard = (event: KeyboardEvent) => {
      const one = pressed("Shift+L", event) ? "pen" : ["L", "Ctrl+L", "Mod+L"].some((keys) => pressed(keys, event)) ? "laser" : null;
      if (!one || shownNow()?.ended) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) take(one);
    };
    window.addEventListener("keydown", heard, true);
    return () => window.removeEventListener("keydown", heard, true);
  });

  if (!stage || !showing) return null;
  if (showing.ended) return createPortal(<p className="show-ended" role="status">{t("show.ended")}</p>, stage);
  const close = () => {
    setMenu(null);
    before.current?.focus({ preventScroll: true });
  };
  const open = (button: HTMLElement, slides?: Slide[]) => {
    before.current = document.activeElement as HTMLElement | null;
    const box = button.parentElement!.getBoundingClientRect();
    setMenu({ start: sidesOf(box).start, top: box.top - 6, slides });
  };
  // Every slide of the file by its number and title, those a show passes over too.
  const list = (button: HTMLElement) => void control.execute("document.inspect").then((told) => shownNow() && open(button, (told as { slides?: Slide[] }).slides ?? []), () => undefined);
  // As one is gone to by its number and Enter, with what is in the hand kept: a number half typed is let go of first.
  const goTo = (at: number) => [...(showing.goto ? ["Escape"] : []), ...String(at + 1), "Enter"].forEach(key);
  const lines: Line[] = [
    line("show.laser", () => take("laser"), { on: () => tool === "laser", keys: "L" }),
    line("show.pen", () => take("pen"), { on: () => tool === "pen", keys: "Shift+L" }),
    ...(document.fullscreenElement ? [] : [line("show.wholeScreen", () => void stage.requestFullscreen?.().catch(() => undefined))]),
    "line",
    { label: "show.byItself", sub: [
      line("show.goOn", () => setRun({ ...run, on: !run.on }), { on: () => run.on }),
      "line",
      ...everySeconds.map((seconds) => line(seconds === 60 ? "show.everyMinute" : "show.every", () => setRun({ ...run, seconds }), {
        textAt: () => (seconds === 60 ? t("show.everyMinute") : t("show.every", { seconds, count: seconds })), on: () => run.seconds === seconds,
      })),
      "line",
      line("show.repeat", () => setRun({ ...run, repeats: !run.repeats }), { on: () => run.repeats }),
    ] },
    "line",
    line("show.black", () => key("B"), { on: () => showing.blank === "black", keys: "B" }),
    line("show.white", () => key("W"), { on: () => showing.blank === "white", keys: "W" }),
    line("show.allSlides", () => key("G"), { keys: "G" }),
    line("show.zoom", () => key(showing.zoom ? "Escape" : "Z"), { on: () => Boolean(showing.zoom || showing.zoomArm), keys: "Z" }),
    "line",
    line("show.end", () => void control.execute("show.end").catch(() => undefined), { keys: "Esc" }),
  ];
  // All the slides at once are there to press, one in the bar's place too: one of them, G or Escape goes back.
  if (showing.grid) return null;
  const up = awake || menu || showing.goto;
  return createPortal(
    <>
      {menu && <div className="show-scrim" onPointerDown={(event) => (event.preventDefault(), close())} />}
      <div className={`show-bar${up ? "" : " resting"}`} role="toolbar" aria-label={t("show.bar")}
        onPointerDown={(event) => event.preventDefault()} onContextMenu={(event) => event.preventDefault()}>
        <button type="button" aria-label={t("show.past")} title={t("show.past")} onClick={() => key("PageUp")}><CaretLeftIcon size={18} /></button>
        <button type="button" className="count" aria-label={t("show.slides")} title={t("show.slides")} aria-haspopup="menu" aria-expanded={Boolean(menu?.slides)}
          onClick={(event) => (menu ? close() : list(event.currentTarget))}>
          {showing.goto ? t("show.goTo", { number: showing.goto }) : showing.slide + 1}
        </button>
        <button type="button" aria-label={t("show.next")} title={t("show.next")} onClick={() => key("PageDown")}><CaretRightIcon size={18} /></button>
        <button type="button" aria-label={t("show.more")} title={t("show.more")} aria-haspopup="menu" aria-expanded={Boolean(menu && !menu.slides)}
          onClick={(event) => (menu ? close() : open(event.currentTarget))}>
          <MoreVerticalIcon size={18} />
        </button>
      </div>
      {menu && (
        <div className={menu.slides && "show-slides"}>
          <Lines lines={menu.slides?.map((slide, at) => slideLine(slide, at, () => goTo(at), at === showing.slide)) ?? lines} here={nowhere} page={{} as Page} at={menu}
            raised={menu.slides && true} label={t(menu.slides ? "show.slides" : "show.more")} onClose={close}
            onDo={(act) => {
              close();
              (act as unknown as () => void)();
            }} />
        </div>
      )}
    </>,
    stage,
  );
}
