import { useEffect, useMemo, useRef, useState } from "react";
import type { Hourly } from "./lib/conditions";
import { hourName, dayName } from "./format";

/** The week as one wave. Drag it to move every number and the whole map through time. */
export default function Week({ hourly, index, now, onChange }: { hourly: Hourly; index: number; now: number; onChange: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setWidth(e!.contentRect.width)); ro.observe(box.current!); return () => ro.disconnect(); }, []);

  const H = 122, base = 94, n = hourly.time.length, x = (i: number) => (i / (n - 1)) * width;
  const { wave, tide, days, top } = useMemo(() => {
    const heights = hourly.wave_height.map((v) => v ?? 0), top = Math.max(5, ...heights) * 1.12;
    const levels = hourly.sea_level_height_msl, real = levels.filter((v): v is number => v != null), lo = Math.min(...real), hi = Math.max(...real);
    const path = (ys: (number | null)[], f: (v: number) => number) => ys.map((v, i) => `${i ? "L" : "M"}${((i / (n - 1)) * width).toFixed(1)} ${f(v ?? 0).toFixed(1)}`).join("");
    const starts = hourly.time.flatMap((t, i) => (t.endsWith("T00:00") ? [i] : []));
    return {
      top, wave: path(heights, (v) => base - (v / top) * (base - 12)),
      tide: real.length === n && hi > lo ? path(levels, (v) => 117 - ((v - lo) / (hi - lo)) * 16) : "",
      days: starts.map((start) => ({ start, date: hourly.time[start]!.slice(0, 10), high: Math.max(...heights.slice(start, start + 24)) })),
    };
  }, [hourly, width, n]);
  const height = hourly.wave_height[index], cy = base - ((height ?? 0) / top) * (base - 12), cx = x(index), t = hourly.time[index]!;
  const label = `${dayName(t)} ${hourName(t)}`;
  return (
    <div className="week">
      <div className="days">{days.map((d) => <button key={d.date} style={{ width: `${(24 / (n - 1)) * 100}%` }} aria-pressed={d.date === t.slice(0, 10)} onClick={() => onChange(Math.min(n - 1, d.date === hourly.time[now]?.slice(0, 10) ? now : d.start + 9))}><span>{d.date === hourly.time[now]?.slice(0, 10) ? "Today" : dayName(d.date)}</span><b>{Math.round(d.high)} ft</b></button>)}</div>
      <div className="scrub" ref={box}>
        <svg width={width} height={H} aria-hidden="true">
          <defs><linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9cf0dd" /><stop offset="1" stopColor="#1b8f98" stopOpacity=".55" /></linearGradient></defs>
          {days.slice(1).map((d) => <path key={d.date} d={`M${x(d.start)} 0V${H}`} stroke="#fff" strokeOpacity=".16" />)}
          <path d={`${wave}L${width} ${base}L0 ${base}Z`} fill="url(#body)" /><path d={wave} fill="none" stroke="#f2fffb" strokeWidth="3" strokeLinejoin="round" />
          {tide && <path d={tide} fill="none" stroke="#ffd98a" strokeWidth="2" />}
          <path d={`M${cx} 0V${H}`} stroke="#ff5a3c" strokeWidth="2" /><circle cx={cx} cy={cy} r="9" fill="#ff5a3c" stroke="#fff" strokeWidth="3" />
        </svg>
        <input type="range" min={0} max={n - 1} value={index} onChange={(e) => onChange(Number(e.target.value))} aria-label="Forecast time" aria-valuetext={`${label}, ${height?.toFixed(1) ?? "no"} feet`} />
      </div>
      <p className="key"><span className="k-wave">Waves</span><span className="k-tide">Tide</span><span>Drag to see the week</span>{index !== now && <button onClick={() => onChange(now)}>Back to now</button>}</p>
    </div>
  );
}
