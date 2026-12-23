"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { slot, src } from "@/lib/assets";
import { noiseLoop, pop, unlock } from "@/lib/audio";
import { useMusic } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import { Dream } from "./sky";
import { STATIONS, fx, ring } from "./sounds";
import { COUNT, Treasures, type Treasure } from "./Treasures";
import s from "./styles.module.css";

/**
 * Channel — Dreamcore.
 *
 * The soft kind: an all-night fuel stop in a field of lupins, and a farmhouse at the end of a
 * road above the clouds. Nearly everything in either picture answers if you press it, and what
 * the machine gives you is yours to put where you like.
 */

const A = "dreamcore";
const SHEETS = ["dm_stop_sky", "dm_stop_back", "dm_stop_front", "dm_stop_land", "dm_home_sky", "dm_home_back", "dm_home_front", "dm_home_land", "dm_stop_night", "dm_home_night", "dm_train", "dm_whale"];
const WORDS = ["you used to come here on the way home", "they left a light on for you"];
const CALLS = [
  "“hello? oh good. it's still summer here”",
  "“you left your coat. we've kept it on the hook”",
  "“take your time. dinner's not till six”",
  "“i was just about to ring you”",
  "“no, nothing's wrong. i only wanted to hear you”",
  "“the pool's open late tonight”",
  "“look up. are you looking? me too”",
];
/** left, top, width, height of every pane that can go dark, and its note */
const PANES = [
  [720, 274, 38, 50, 72],
  [782, 274, 36, 50, 74],
  [891, 268, 54, 57, 76],
  [903, 222, 27, 30, 84],
  [718, 346, 40, 50, 67],
  [824, 346, 25, 50, 69],
  [888, 349, 65, 54, 64],
];
const PUMPS = [[268, 520], [354, 520], [578, 520], [679, 520]];
const HARP = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88];

interface Bit {
  key: number;
  kind: "bubble" | "cloud" | "note" | "leaf" | "glint";
  x: number;
  y: number;
  n: number;
  /** a few random numbers, so no two go the same way */
  r: number[];
}

export default function Dreamcore() {
  const muted = useShell((st) => st.muted);
  const { toCanvasSpace } = useCanvas();
  const canvas = useRef<HTMLCanvasElement>(null);
  const dream = useRef<Dream | null>(null);
  const [ready, setReady] = useState(false);
  const [at, setAt] = useState(0);
  const [night, setNight] = useState(false);
  const [station, setStation] = useState(0);
  const [items, setItems] = useState<Treasure[]>([]);
  const [fresh, setFresh] = useState(-1);
  const [dark, setDark] = useState<number[]>([]);
  const [bits, setBits] = useState<Bit[]>([]);
  const [said, setSaid] = useState("");
  const [ringing, setRinging] = useState(false);
  const count = useRef({ key: 0, call: 0, cloud: 0, string: -1 });
  const timers = useRef<number[]>([]);
  const hush = useRef(0);

  useMusic(STATIONS[station].score, STATIONS[station].bpm, true, 4);

  useEffect(() => {
    if (muted) return;
    // wind through a lot of flowers
    return noiseLoop({ gain: 0.014, lowpass: 1100, highpass: 220, attack: 4 });
  }, [muted]);

  useEffect(() => {
    if (!canvas.current) return;
    const made = new Dream(canvas.current, SHEETS.map((n) => src(A, n, 1)), () => setReady(true));
    dream.current = made;
    const kept = sbGet<Treasure[]>(A, "treasures", []);
    if (Array.isArray(kept)) setItems(kept.filter((t) => t && t.id >= 0 && t.id < COUNT && Number.isFinite(t.x) && Number.isFinite(t.y)));
    if (sbGet<boolean>(A, "night", false)) {
      setNight(true);
      made.night = 1;
    }
    const waiting = timers.current;
    return () => {
      waiting.forEach((id) => window.clearTimeout(id));
      // the latest one, whenever that was set
      // eslint-disable-next-line react-hooks/exhaustive-deps
      window.clearTimeout(hush.current);
      made.dispose();
      dream.current = null;
    };
  }, []);

  const later = (ms: number, f: () => void) => {
    timers.current.push(window.setTimeout(f, ms));
  };
  const say = (words: string) => {
    window.clearTimeout(hush.current);
    setSaid(words);
    hush.current = window.setTimeout(() => setSaid(""), 8000);
  };
  const add = (kind: Bit["kind"], x: number, y: number, n = 0) => {
    const key = ++count.current.key;
    setBits((b) => [...b.slice(-70), { key, kind, x, y, n, r: [Math.random(), Math.random(), Math.random()] }]);
  };
  const gone = (key: number) => setBits((b) => b.filter((q) => q.key !== key));
  const keep = (next: Treasure[]) => {
    setItems(next);
    sbSet(A, "treasures", next);
  };

  const go = () => {
    const next = 1 - at;
    setAt(next);
    setSaid("");
    if (dream.current) dream.current.to = next;
    ring([60, 64, 67, 71, 76], 0.13, 0.035);
  };
  const dusk = () => {
    setNight(!night);
    sbSet(A, "night", !night);
    if (dream.current) dream.current.night = night ? 0 : 1;
    ring(night ? [64, 67, 71, 76, 79] : [79, 74, 71, 67, 59], 0.16, 0.032, 2.4);
  };
  const vend = () => {
    fx.machine();
    const left = Array.from({ length: COUNT }, (_, i) => i).filter((i) => !items.some((t) => t.id === i));
    if (!left.length) {
      // sold out: it blows bubbles instead
      for (let i = 0; i < 9; i++) add("bubble", 1340, 560, i);
      say("that was the last one. bring one back and it'll swap");
      return;
    }
    const id = left[Math.floor(Math.random() * left.length)];
    // a free patch of grass, left of the path and clear of anything that wants pressing
    const beds = Array.from({ length: COUNT }, (_, i) => [130 + (i % 6) * 122 + (i > 5 ? 50 : 0), i > 5 ? 766 : 688]);
    const [x, y] = beds.find(([bx, by]) => !items.some((t) => Math.hypot(t.x - bx, t.y - by) < 60)) ?? beds[0];
    setFresh(id);
    later(520, () => {
      setItems((now) => {
        if (now.some((t) => t.id === id)) return now;
        const next = [...now, { id, x, y }];
        sbSet(A, "treasures", next);
        return next;
      });
    });
  };
  const drop = (id: number) => {
    const it = items.find((t) => t.id === id);
    if (!it) return;
    if (!at && it.x > 1290 && it.x < 1390 && it.y > 520 && it.y < 690) {
      fx.machine();
      keep(items.filter((t) => t.id !== id));
    } else {
      fx.tap();
      keep([...items.filter((t) => t.id !== id), it]);
    }
  };
  const radio = () => {
    const next = (station + 1) % STATIONS.length;
    setStation(next);
    fx.tap();
    say(`now playing: ${STATIONS[next].name}`);
    if (!at) for (let i = 0; i < 6; i++) add("note", 1010 + i * 34, 450, i);
  };
  const call = () => {
    if (ringing) return;
    setRinging(true);
    fx.phone();
    setSaid("");
    later(1500, () => {
      setRinging(false);
      say(CALLS[count.current.call++ % CALLS.length]);
      ring([67, 72, 76, 74, 72], 0.24, 0.022);
    });
  };
  const pump = (i: number) => {
    for (let b = 0; b < 7; b++) {
      fx.bubble(b);
      add("bubble", PUMPS[i][0] + 22, PUMPS[i][1] + 40, b);
    }
  };
  const pane = (i: number) => {
    fx.tap();
    ring([PANES[i][4]], 0, 0.04);
    setDark(dark.includes(i) ? dark.filter((d) => d !== i) : [...dark, i]);
  };

  /** the parts that are sky or cloud, and so have no edges to press */
  const press = (e: PointerEvent) => {
    unlock();
    if ((e.target as HTMLElement).closest("button")) return;
    const { x, y } = toCanvasSpace(e.clientX, e.clientY);
    const d = dream.current;
    if (at && d?.onTrain(x / 1600, y / 900)) {
      fx.whistle();
      return;
    }
    if (at && y > 380 && (x < 400 || (x > 1235 && y < 630))) {
      if (d?.surface(x < 800 ? Math.min(0.2, Math.max(0.17, x / 1600)) : 0.86)) fx.whale();
      return;
    }
    const ground = at ? y > 345 || (x > 420 && x < 1000 && y > 170) : y > (x < 830 ? 345 : 410) || (x < 225 && y > 130);
    if (ground) return;
    if (night) {
      d?.wish(x / 1600, y / 900);
      ring([91, 88, 86, 83, 79], 0.06, 0.02);
    } else {
      add("cloud", x, Math.min(y, 235), count.current.cloud++ % 3);
      ring([72, 76, 83], 0.12, 0.022, 2.4);
    }
  };
  const over = (e: PointerEvent) => {
    const { x, y } = toCanvasSpace(e.clientX, e.clientY);
    if (dream.current) dream.current.pointer = [x / 1600, y / 900];
    // the rainbow is strung like a harp
    const r = Math.hypot(x - 576, y - 1170);
    const on = !at && x > 830 && y < 400 && r > 1000 && r < 1062;
    const string = on ? Math.min(HARP.length - 1, Math.floor((x - 830) / 36)) : -1;
    if (string >= 0 && string !== count.current.string) {
      ring([HARP[HARP.length - 1 - string]], 0, 0.045, 2.2);
      add("glint", x, y);
    }
    count.current.string = string;
  };

  const spark = (x: number, y: number, i: number) => <i key={`${x}-${y}`} className={s.spark} style={{ left: x, top: y, animationDelay: `${i * 1.7}s` }} />;

  return (
    <div className={s.root} data-night={night || undefined} onPointerDown={press} onPointerMove={over}>
      <img className={s.place} src={slot(A, at ? "dm_home" : "dm_stop")[0]?.thumb} alt={at ? "A farmhouse with every window lit, at the end of a winding road above a sea of pink clouds" : "An all-night fuel stop glowing in a field of purple flowers, under a huge pink and gold cloud and a rainbow"} draggable={false} />
      <canvas ref={canvas} className={s.place} data-ready={ready || undefined} width={1600} height={900} />

      <div key={`things-${at}`} className={s.things}>
        {at ? (
          <>
            {PANES.map(([left, top, width, height], i) => (
              <button key={left + top} type="button" className={s.pane} data-dark={dark.includes(i) || undefined} style={{ left, top, width, height }} onClick={() => pane(i)} aria-label="Window" aria-pressed={!dark.includes(i)} />
            ))}
            <button type="button" className={s.spot} style={{ left: 772, top: 350, width: 32, height: 70 }} onClick={() => { fx.knock(); say("it's open, come in, come in"); }} aria-label="Knock at the door" />
            <button type="button" className={s.spot} style={{ left: 366, top: 84, width: 66, height: 76, borderRadius: "50%" }} onClick={dusk} aria-label={night ? "Bring the pink hour back" : "Let it get dark"} />
            <button type="button" className={s.spot} style={{ left: 1096, top: 292, width: 106, height: 96, borderRadius: "50%" }} onClick={() => { for (let i = 0; i < 16; i++) add("leaf", 1110 + Math.random() * 80, 305 + Math.random() * 60, i); ring([88, 86, 84, 81, 79, 76], 0.08, 0.018); }} aria-label="Shake the blossom tree" />
            <button type="button" className={s.road} onClick={go} aria-label="Go back down the road" />
            {[[398, 90], [1150, 320], [916, 290], [738, 290], [250, 560]].map(([x, y], i) => spark(x, y, i))}
          </>
        ) : (
          <>
            <button type="button" className={s.spot} style={{ left: 760, top: 420, width: 545, height: 225 }} onClick={radio} aria-label="Change the shop radio" />
            {PUMPS.map(([x, y], i) => (
              <button key={x} type="button" className={s.spot} style={{ left: x, top: y, width: 46, height: 116 }} onClick={() => pump(i)} aria-label="Fuel pump" />
            ))}
            <button type="button" className={s.spot} style={{ left: 48, top: 138, width: 160, height: 212 }} onClick={dusk} aria-label={night ? "Bring the pink hour back" : "Let it get dark"} />
            <button type="button" className={s.spot} style={{ left: 1307, top: 544, width: 62, height: 116 }} onClick={vend} aria-label="Vending machine" />
            <button type="button" className={s.spot} style={{ left: 1412, top: 502, width: 110, height: 172 }} onClick={call} aria-label="Answer the phone box" />
            {ringing && <i className={s.ringing} />}
            <button type="button" className={s.path} onClick={go} aria-label="Follow the path" />
            {[[128, 160], [1338, 556], [292, 530], [1466, 512], [1000, 436], [702, 530]].map(([x, y], i) => spark(x, y, i))}
          </>
        )}
      </div>

      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} className={s.petal} style={{ top: 120 + ((i * 137) % 620), animationDuration: `${19 + ((i * 5) % 13)}s`, animationDelay: `${-i * 3.1}s`, "--s": 0.5 + ((i * 3) % 7) / 7, "--fall": `${120 + ((i * 53) % 190)}px` } as CSSProperties} />
      ))}
      {night && Array.from({ length: 26 }, (_, i) => <i key={i} className={s.firefly} style={{ left: 40 + ((i * 331) % 1520), top: 560 + ((i * 97) % 310), animationDuration: `${7 + ((i * 3) % 6)}s, ${2.3 + ((i * 7) % 5) * 0.4}s`, animationDelay: `${-i * 1.3}s, ${-i * 0.7}s` }} />)}

      {bits.map((b) => {
        const style = { left: b.x, top: b.y, "--a": b.r[0], "--b": b.r[1], "--c": b.r[2], "--n": b.n } as CSSProperties;
        if (b.kind === "bubble") return <button key={`bit-${b.key}`} type="button" tabIndex={-1} aria-label="Bubble" className={s.bubble} style={style} onPointerDown={(e) => { e.stopPropagation(); pop(0.8 + b.r[0]); add("glint", b.x, b.y); gone(b.key); }} onAnimationEnd={() => gone(b.key)} />;
        if (b.kind === "cloud") return <img key={`bit-${b.key}`} className={s.puff} style={style} src={slot(A, "dm_shape")[b.n]?.src} alt="" draggable={false} onAnimationEnd={() => gone(b.key)} />;
        return <i key={`bit-${b.key}`} className={s[b.kind]} style={style} onAnimationEnd={() => gone(b.key)}>{b.kind === "note" ? "♪" : null}</i>;
      })}

      <Treasures items={items} fresh={fresh} onMove={(id, x, y) => setItems((now) => now.map((t) => (t.id === id ? { ...t, x, y } : t)))} onDrop={drop} onRadio={radio} />

      <p key={`words-${said || at}`} className={s.words} aria-live="polite">{said || WORDS[at]}</p>
      <h1 className={s.name}>Dreamcore</h1>
    </div>
  );
}
