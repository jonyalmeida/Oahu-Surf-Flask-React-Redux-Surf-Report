import { useEffect, useRef, type RefObject } from "react";
import { ISLAND } from "./map";

interface Props { map: RefObject<SVGSVGElement | null>; from: number; period: number; height: number }

/**
 * Draws swell lines moving the way the forecast says. Longer periods give wider, faster lines,
 * bigger swell gives stronger ones, and the island leaves calm water behind it.
 */
export default function Ocean({ map, from, period, height }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const swell = useRef({ from, period, height });
  swell.current = { from, period, height };

  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext("2d")!, land = new Path2D(ISLAND);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shade = document.createElement("canvas");
    let ratio = 1, width = 0, height_ = 0, shadeKey = "", phase = 0, last = 0, frame = 0, visible = true;
    const now = { ...swell.current };

    const size = () => {
      const box = el.getBoundingClientRect();
      ratio = Math.min(devicePixelRatio, 1.5); width = box.width; height_ = box.height;
      el.width = shade.width = Math.round(width * ratio); el.height = shade.height = Math.round(height_ * ratio);
      shadeKey = "";
      draw();
    };
    /** Smears the island along the swell to make a soft wave shadow. Only redrawn when the direction changes. */
    const makeShade = (travel: number) => {
      const key = `${Math.round(travel / 6)}`;
      if (key === shadeKey) return;
      shadeKey = key;
      const s = shade.getContext("2d")!, m = map.current?.getScreenCTM(), box = el.getBoundingClientRect();
      s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, shade.width, shade.height);
      if (!m) return;
      const dx = Math.sin((travel * Math.PI) / 180), dy = -Math.cos((travel * Math.PI) / 180), steps = 34;
      for (let i = 0; i < steps; i++) {
        s.setTransform(m.a * ratio, 0, 0, m.d * ratio, (m.e - box.left) * ratio, (m.f - box.top) * ratio);
        s.translate(dx * i * 11, dy * i * 11);
        s.fillStyle = `rgb(0 0 0 / ${0.13 * (1 - i / steps)})`;
        s.fill(land);
      }
    };
    const draw = () => {
      const travel = now.from + 180, gap = Math.max(20, now.period * 3.1), strength = Math.min(1, 0.3 + now.height / 9);
      makeShade(travel);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height_);
      ctx.globalCompositeOperation = "source-over";
      ctx.translate(width / 2, height_ / 2); ctx.rotate(((travel - 90) * Math.PI) / 180);
      const reach = Math.hypot(width, height_) / 2 + gap;
      ctx.lineCap = "butt";
      const first = Math.floor((-reach - phase) / gap), end = Math.ceil((reach - phase) / gap);
      const crest = (n: number, y: number) => n * gap + phase + Math.sin(y / 210 + n * 0.35) * 15 + Math.sin(y / 88 + n * 0.8) * 5 + Math.sin(y / 31 + n * 2) * 1.2;
      for (let n = first; n <= end; n++) {
        const set = 0.5 + 0.5 * Math.sin(n * 1.05); // waves arrive in sets
        // A faint line for the whole crest, then brighter stretches where it catches the light.
        ctx.lineWidth = 1; ctx.strokeStyle = `rgb(150 232 222 / ${(0.12 + 0.14 * set) * strength})`; ctx.beginPath();
        for (let y = -reach; y <= reach; y += 16) ctx.lineTo(crest(n, y), y);
        ctx.stroke();
        for (let y = -reach; y <= reach; y += 16) {
          const glow = Math.max(0, Math.sin(y / 173 + n * 2.1) * 0.6 + Math.sin(y / 71 + n * 0.7) * 0.4);
          if (glow < 0.06) continue;
          ctx.lineWidth = 0.8 + 3.4 * glow * (0.4 + 0.6 * set) * strength; ctx.strokeStyle = `rgb(222 252 244 / ${glow * (0.25 + 0.5 * set) * strength})`;
          ctx.beginPath(); ctx.moveTo(crest(n, y), y); ctx.lineTo(crest(n, y + 16.5), y + 16.5); ctx.stroke();
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "destination-out"; ctx.drawImage(shade, 0, 0);
    };
    const tick = (t: number) => {
      frame = visible ? requestAnimationFrame(tick) : 0;
      if (t - last < 30) return;
      const dt = Math.min(0.1, (t - last) / 1000), target = swell.current, ease = Math.min(1, dt * 5); last = t;
      now.from += (((target.from - now.from + 540) % 360) - 180) * ease;
      now.period += (target.period - now.period) * ease; now.height += (target.height - now.height) * ease;
      phase += dt * now.period * 1.2;
      draw();
    };
    const resize = new ResizeObserver(size), seen = new IntersectionObserver(([e]) => { visible = e!.isIntersecting; if (visible && !frame && !still) frame = requestAnimationFrame(tick); });
    resize.observe(el); seen.observe(el);
    const redraw = still ? setInterval(() => { Object.assign(now, swell.current); draw(); }, 250) : 0;
    return () => { cancelAnimationFrame(frame); clearInterval(redraw); resize.disconnect(); seen.disconnect(); };
  }, [map]);

  return <canvas ref={canvas} className="ocean" aria-hidden="true" />;
}
