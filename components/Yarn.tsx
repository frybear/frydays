"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./Yarn.module.css";

/** What the header's yarn button can do. */
export type YarnHandle = {
  /** Toss out a new ball from a spot on screen (e.g. the button). */
  spawn: (from: DOMRect) => void;
};

/** Soft yarn colors: the ball, and the darker strands wound around it. */
const COLORS = [
  { base: "#f4a7b9", dark: "#d26f8a" },
  { base: "#a9c8f0", dark: "#6c95cf" },
  { base: "#f6d77c", dark: "#d4a83e" },
  { base: "#c7b3ec", dark: "#9478c9" },
  { base: "#a8dcc0", dark: "#62ad85" },
  { base: "#f7b28f", dark: "#d7794d" },
];

const MAX_BALLS = 6;
// Seen from above, as if the planner lay on a table: no falling, just
// rolling, slowing down, and bouncing off the screen's edges.
const BOUNCE = 0.7; // speed kept after hitting an edge
const ROLL_FRICTION = 0.9; // rolling slows by this share per second...
const ROLL_DRAG = 60; // ...and by this many px/s every second, so it stops
const HIT_SPEED = 950; // px/s from a bat
const STRAND_DRAG = 0.86; // the strand slides on the table and soon lies still
const STRAND_POINTS = 16;
const STRAND_GAP = 7; // px between strand points
const STRAND_SETTLE_MS = 2500; // strands keep moving this long after the balls stop

type Point = { x: number; y: number; px: number; py: number };
type Ball = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Turned this far (radians), and turning this fast in the air. */
  angle: number;
  spin: number;
  r: number;
  color: (typeof COLORS)[number];
  strand: Point[];
  /** The element drawn for it, moved directly each frame. */
  el: HTMLDivElement | null;
};

/**
 * Balls of yarn to bat around, seen from above as if the planner lay on a
 * table: they roll, slow down, bounce off the screen's edges and knock into
 * each other, each trailing a loose strand. Click or tap a ball (or press
 * Enter on it) to bat it; Escape puts them all away.
 */
export default function Yarn({ ref }: { ref: React.Ref<YarnHandle> }) {
  const balls = useRef<Ball[]>([]);
  const [shown, setShown] = useState<{ id: number; color: Ball["color"]; r: number }[]>([]);
  const strands = useRef<SVGSVGElement | null>(null);
  const frame = useRef<number | null>(null);
  const last = useRef(0);
  // Since when every ball has been resting (strands may still settle a moment).
  const restSince = useRef(0);
  const nextId = useRef(1);

  const draw = useCallback(() => {
    const paths = strands.current?.querySelectorAll("path");
    balls.current.forEach((b, i) => {
      if (b.el) {
        b.el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
        const turn = b.el.firstElementChild as HTMLElement | null;
        if (turn) turn.style.transform = `rotate(${b.angle}rad)`;
      }
      const path = paths?.[i];
      if (path) path.setAttribute("d", smoothPath(b.strand));
    });
  }, []);

  const tick = useCallback(
    (now: number) => {
      const dt = Math.min((now - last.current) / 1000, 1 / 30);
      last.current = now;
      const moving = step(balls.current, dt, window.innerWidth, window.innerHeight);
      draw();
      if (moving.balls) restSince.current = now;
      const settling = moving.strands && now - restSince.current < STRAND_SETTLE_MS;
      frame.current = moving.balls || settling ? requestAnimationFrame(tick) : null;
    },
    [draw],
  );

  /** Starts the animation if it's resting. */
  const wake = useCallback(() => {
    if (frame.current !== null) return;
    last.current = restSince.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  }, [tick]);

  useImperativeHandle(
    ref,
    () => ({
      spawn(from) {
        const r = window.innerWidth < 700 ? 19 : 22;
        const x = Math.min(Math.max(from.left + from.width / 2, r), window.innerWidth - r);
        const y = from.bottom + r + 4;
        const ball: Ball = {
          id: nextId.current++,
          x,
          y,
          // Onto the table, toward the middle of the page.
          vx: (x > window.innerWidth / 2 ? -1 : 1) * (250 + Math.random() * 400),
          vy: 250 + Math.random() * 350,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 12,
          r,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          strand: Array.from({ length: STRAND_POINTS }, () => ({ x, y, px: x, py: y })),
          el: null,
        };
        balls.current = [...balls.current, ball].slice(-MAX_BALLS);
        setShown(balls.current.map(({ id, color, r }) => ({ id, color, r })));
        wake();
      },
    }),
    [wake],
  );

  // Escape puts them away; a resized window keeps them inside it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !balls.current.length) return;
      balls.current = [];
      setShown([]);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", wake);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", wake);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [wake]);

  // New elements get their place before they're painted.
  useEffect(draw, [shown, draw]);

  /** Bats a ball away from the point it was hit at (dead center or by keyboard: any way). */
  function bat(id: number, at?: { x: number; y: number }) {
    const b = balls.current.find((x) => x.id === id);
    if (!b) return;
    const any = Math.random() * Math.PI * 2;
    let nx = Math.cos(any);
    let ny = Math.sin(any);
    if (at) {
      const dx = b.x - at.x;
      const dy = b.y - at.y;
      const len = Math.hypot(dx, dy);
      if (len > b.r * 0.2) {
        nx = dx / len;
        ny = dy / len;
      }
    }
    b.vx = b.vx * 0.3 + nx * HIT_SPEED;
    b.vy = b.vy * 0.3 + ny * HIT_SPEED;
    // A little squish.
    const look = b.el?.firstElementChild?.firstElementChild as HTMLElement | null | undefined;
    if (look) {
      look.classList.remove(styles.hit);
      void look.offsetWidth;
      look.classList.add(styles.hit);
    }
    wake();
  }

  if (!shown.length) return null;
  return createPortal(
    <div className={styles.layer} aria-live="off">
      <svg ref={strands} className={styles.strands} aria-hidden>
        {shown.map((b) => (
          <path key={b.id} stroke={b.color.dark} />
        ))}
      </svg>
      {shown.map((b) => (
        <div
          key={b.id}
          ref={(el) => {
            const ball = balls.current.find((x) => x.id === b.id);
            if (ball) ball.el = el;
          }}
          className={styles.ball}
          style={{ width: b.r * 2, height: b.r * 2 }}
          role="button"
          tabIndex={0}
          aria-label="Ball of yarn (press to bat it)"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            bat(b.id, { x: e.clientX, y: e.clientY });
          }}
          onTouchStart={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              bat(b.id);
            }
          }}
        >
          <div className={styles.turn}>
            <div className={styles.look}>
              <YarnBall base={b.color.base} dark={b.color.dark} />
            </div>
          </div>
          <span className={styles.shine} aria-hidden />
        </div>
      ))}
    </div>,
    document.body,
  );
}

/** A wound ball: bands of strands going different ways, clipped to the ball. */
function YarnBall({ base, dark }: { base: string; dark: string }) {
  const id = `yarn-${base.slice(1)}`;
  return (
    <svg viewBox="-24 -24 48 48" width="100%" height="100%" aria-hidden>
      <defs>
        <clipPath id={id}>
          <circle r="21" />
        </clipPath>
      </defs>
      <circle r="21" fill={base} />
      <g clipPath={`url(#${id})`} fill="none" stroke={dark} strokeWidth="1.7" strokeLinecap="round" opacity="0.75">
        {/* Across, curving down. */}
        <path d="M-24 -9Q0 -1 24 -9M-24 -3Q0 5 24 -3M-24 3Q0 11 24 3" />
        {/* Up and over, tilted one way... */}
        <path d="M-12 -24Q-3 0 -12 24M-6 -24Q3 0 -6 24" transform="rotate(35)" />
        {/* ...and the other, on top. */}
        <path d="M6 -24Q15 0 6 24M12 -24Q21 0 12 24" transform="rotate(-25)" />
      </g>
      <circle r="21" fill="none" stroke={dark} strokeWidth="1.6" />
    </svg>
  );
}

/** Moves every ball and strand on by dt seconds. Returns what still moves. */
function step(balls: Ball[], dt: number, w: number, h: number) {
  let moving = false;
  let strandsMoving = false;
  for (const b of balls) {
    // Rolling slows it down until it stops.
    const speed = Math.hypot(b.vx, b.vy);
    const slower = Math.max(0, speed * Math.exp(-ROLL_FRICTION * dt) - ROLL_DRAG * dt);
    if (slower < 8) {
      b.vx = 0;
      b.vy = 0;
    } else {
      b.vx *= slower / speed;
      b.vy *= slower / speed;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.x < b.r) {
      b.x = b.r;
      b.vx = Math.abs(b.vx) * BOUNCE;
    } else if (b.x > w - b.r) {
      b.x = w - b.r;
      b.vx = -Math.abs(b.vx) * BOUNCE;
    }
    if (b.y < b.r) {
      b.y = b.r;
      b.vy = Math.abs(b.vy) * BOUNCE;
    } else if (b.y > h - b.r) {
      b.y = h - b.r;
      b.vy = -Math.abs(b.vy) * BOUNCE;
    }
    // It turns as far as it rolls (one way when heading right, the other left).
    b.spin = ((b.vx >= 0 ? 1 : -1) * Math.hypot(b.vx, b.vy)) / b.r;
    b.angle += b.spin * dt;
    if (b.vx !== 0 || b.vy !== 0) moving = true;
  }

  // Balls knock into each other (same weight, a bit soft).
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i];
      const b = balls[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = a.r + b.r;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = (min - dist) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing > 0) {
        const k = closing * (1 + BOUNCE) * 0.5;
        a.vx -= k * nx;
        a.vy -= k * ny;
        b.vx += k * nx;
        b.vy += k * ny;
        if (closing > 30) moving = true;
      }
    }
  }

  // Each strand: loose points dragged along behind the ball, sliding a little.
  for (const b of balls) {
    const s = b.strand;
    s[0].x = b.x;
    s[0].y = b.y;
    for (let i = 1; i < s.length; i++) {
      const p = s[i];
      const vx = (p.x - p.px) * STRAND_DRAG;
      const vy = (p.y - p.py) * STRAND_DRAG;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy;
      if (Math.abs(vx) > 0.05 || Math.abs(vy) > 0.05) strandsMoving = true;
    }
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < s.length - 1; i++) {
        const a = s[i];
        const c = s[i + 1];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        // Yarn pulls but doesn't push: when it isn't taut, it bunches up.
        if (d <= STRAND_GAP) continue;
        const diff = (d - STRAND_GAP) / d;
        if (i === 0) {
          c.x -= dx * diff;
          c.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          c.x -= dx * diff * 0.5;
          c.y -= dy * diff * 0.5;
        }
      }
      for (let i = 1; i < s.length; i++) {
        const p = s[i];
        p.y = Math.min(Math.max(p.y, 1), h - 1);
        p.x = Math.min(Math.max(p.x, 1), w - 1);
      }
    }
  }
  return { balls: moving, strands: strandsMoving };
}

/** A smooth curve through the strand's points, with yarn's slight wave. */
function smoothPath(strand: Point[]): string {
  const pts = strand.map((p, i) => {
    const prev = strand[Math.max(0, i - 1)];
    const next = strand[Math.min(strand.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (!len || i === 0) return p;
    const wave = Math.sin(i * 1.3) * 1.6;
    return { ...p, x: p.x - (dy / len) * wave, y: p.y + (dx / len) * wave };
  });
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    d += `Q${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const end = pts[pts.length - 1];
  return `${d}L${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}
