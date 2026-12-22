import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { compass, conditionsAt, honoluluHour, SHORES, SPOTS, tides, type Forecasts, type Now, type Spot } from "./lib/conditions";
import { account, loadForecasts, localFavorites, USE_API, type Account } from "./lib/data";
import { dayName, ft, hourName } from "./format";
import { at, ISLAND, LABELS, RIDGES, VALLEYS, VIEW } from "./map";
import Ocean from "./Ocean";
import Week from "./Week";

const fromHash = () => SPOTS.find((s) => s.id === location.hash.slice(1)) ?? null;
const score = (n: Now | null) => (n ? n.wave * (n.reaches ? 1 : 0.3) : -1);

export default function App() {
  const [data, setData] = useState<Forecasts | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [hour, setHour] = useState(honoluluHour);
  const [chosen, setChosen] = useState<number | null>(null);
  const [picked, setPicked] = useState<Spot | null>(fromHash);
  const [user, setUser] = useState<Account | null>(null);
  const [local, setLocal] = useState(localFavorites.read);
  const [notice, setNotice] = useState("");
  const map = useRef<SVGSVGElement>(null);
  const favorites = USE_API ? user?.favorites ?? [] : local;

  useEffect(() => {
    const stop = new AbortController();
    setError("");
    loadForecasts(stop.signal).then(setData).catch((e: Error) => { if (!stop.signal.aborted) setError(e.message); });
    return () => stop.abort();
  }, [attempt]);
  useEffect(() => { if (USE_API) account.me().then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => {
    const tick = setInterval(() => setHour(honoluluHour()), 60_000);
    const onHash = () => setPicked(fromHash());
    addEventListener("hashchange", onHash);
    return () => { clearInterval(tick); removeEventListener("hashchange", onHash); };
  }, []);

  const times = data?.[SPOTS[0]!.id]?.time;
  const nowIndex = Math.max(0, times?.indexOf(hour) ?? 0);
  const index = chosen ?? nowIndex, time = times?.[index] ?? hour;
  const all = useMemo(() => new Map(SPOTS.map((s) => [s.id, data?.[s.id] ? conditionsAt(s, data[s.id]!, time) : null])), [data, time]);
  // Open on the biggest spot that the current swell can actually reach.
  const biggest = useMemo(() => data && [...SPOTS].sort((a, b) => score(conditionsAt(b, data[b.id]!, hour)) - score(conditionsAt(a, data[a.id]!, hour)))[0]!, [data, hour]);
  const spot = picked ?? biggest ?? SPOTS[3]!, now = all.get(spot.id) ?? null;

  const toggle = useCallback(async (id: string) => {
    const on = !favorites.includes(id);
    if (!USE_API) {
      const next = on ? [...local, id] : local.filter((f) => f !== id);
      setLocal(next); localFavorites.write(next);
    } else if (!user) setNotice("Sign in to save favorite spots.");
    else await account.favorite(id, on).then(setUser).catch((e: Error) => setNotice(e.message));
  }, [favorites, local, user]);

  return (
    <>
      <section className="stage" aria-label="Surf map">
        <Ocean map={map} from={now?.swellFrom ?? 320} period={now?.period ?? 12} height={now?.swell ?? 4} />
        <header><h1>Oahu Surf</h1>{USE_API && <Session user={user} onChange={(u) => { setUser(u); setNotice(""); }} />}</header>
        {notice && <p className="notice" role="status">{notice}</p>}
        <IslandMap map={map} all={all} current={spot.id} favorites={favorites} onPick={setPicked} />
        <aside className="panel" aria-live="polite">
          {error ? <><h2>The forecast didn’t load</h2><p>{error}</p><button onClick={() => setAttempt((n) => n + 1)}>Try again</button></>
            : !data ? <h2 role="status">Checking the swell…</h2>
            : <Panel spot={spot} now={now} time={time} live={index === nowIndex} tideText={tides(data[spot.id]!, time.slice(0, 10)).map((t) => `${t.type} ${hourName(t.time)}`).join(", ")} favorite={favorites.includes(spot.id)} onFavorite={() => toggle(spot.id)} />}
        </aside>
        {data && <Week hourly={data[spot.id]!} index={index} now={nowIndex} onChange={setChosen} />}
      </section>
      {data && <Lineup all={all} favorites={favorites} current={spot.id} heading={index === nowIndex ? "Every spot right now" : `Every spot, ${dayName(time, "long")} ${hourName(time)}`} />}
      <footer>
        <p>Heights come from an open-ocean model, so waves at the beach will differ. Don’t use this to decide whether it’s safe to go in. Check official warnings and ask a lifeguard.</p>
        <p>Forecast by <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0). Coastline from GSHHG. Built by <a href="https://jonyalmeida.github.io">Jony Almeida</a>. <a href="https://github.com/jonyalmeida/Oahu-Surf-Flask-React-Redux-Surf-Report">Source code</a></p>
      </footer>
    </>
  );
}

function IslandMap({ map, all, current, favorites, onPick }: { map: React.RefObject<SVGSVGElement | null>; all: Map<string, Now | null>; current: string; favorites: string[]; onPick: (s: Spot) => void }) {
  const order = [...SPOTS].sort((a, b) => Number(a.id === current) - Number(b.id === current));
  return (
    <svg ref={map} className="island" viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} role="group" aria-label="Map of Oahu with surf spots">
      <defs>
        <radialGradient id="land" cx=".45" cy=".4" r=".75"><stop offset="0" stopColor="#8fb35d" /><stop offset=".6" stopColor="#5f9150" /><stop offset="1" stopColor="#3f7748" /></radialGradient>
        <filter id="fine"><feGaussianBlur stdDeviation="1.6" /></filter><filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter><filter id="wide" x="-60%" y="-30%" width="220%" height="160%"><feGaussianBlur stdDeviation="17" /></filter>
        <clipPath id="coast"><path d={ISLAND} /></clipPath>
      </defs>
      <g fill="none" strokeLinejoin="round" aria-hidden="true"><path d={ISLAND} stroke="#1ea7a8" strokeOpacity=".55" strokeWidth="62" filter="url(#wide)" /><path d={ISLAND} stroke="#5fe0cc" strokeOpacity=".75" strokeWidth="19" filter="url(#soft)" /></g>
      <path d={ISLAND} fill="url(#land)" />
      <g clipPath="url(#coast)" fill="none" aria-hidden="true">
        {RIDGES.map((d, i) => <g key={i} strokeLinecap="round"><path d={d} stroke="#1d4a35" strokeOpacity=".75" strokeWidth="58" filter="url(#wide)" transform="translate(12 10)" /><path d={d} stroke="#c9dc8d" strokeOpacity=".55" strokeWidth="13" filter="url(#soft)" transform="translate(-6 -6)" /></g>)}
        <g filter="url(#fine)" strokeLinecap="round" strokeLinejoin="round"><path d={VALLEYS} stroke="#17402c" strokeOpacity=".42" strokeWidth="5" transform="translate(2 2)" /><path d={VALLEYS} stroke="#d6e69a" strokeOpacity=".34" strokeWidth="2.6" transform="translate(-2 -2)" /></g>
        <path d={ISLAND} stroke="#f7e3b0" strokeWidth="9" />
      </g>
      {order.map((s) => { const [x, y] = at(s), [dx, dy, anchor] = LABELS[s.id]!, n = all.get(s.id), on = s.id === current; return (
        <a key={s.id} href={`#${s.id}`} className={on ? "spot on" : "spot"} aria-label={`${s.name}${n ? `, ${ft(n.wave)} feet${n.reaches ? "" : ", sheltered"}` : ""}`} aria-current={on || undefined} onClick={() => onPick(s)}>
          <circle cx={x} cy={y} r="24" fill="transparent" />
          <circle className="dot" cx={x} cy={y} r={on ? 13 : 8} fill={on ? "#ff5a3c" : n && !n.reaches ? "#0b5368" : "#fff"} stroke={on ? "#fff" : n && !n.reaches ? "#d5f5ee" : "#06384a"} strokeWidth={on ? 5 : 3.5} />
          <text x={x + dx} y={y + dy} textAnchor={anchor}>{favorites.includes(s.id) ? "★ " : ""}{s.name}{n && <tspan className="num" dx="7">{ft(n.wave)}</tspan>}</text>
        </a>); })}
    </svg>
  );
}

function Panel({ spot, now, time, live, tideText, favorite, onFavorite }: { spot: Spot; now: Now | null; time: string; live: boolean; tideText: string; favorite: boolean; onFavorite: () => void }) {
  return <>
    <h2>{spot.name}</h2>
    <p className="when">{live ? `Now, ${hourName(time)} in Honolulu` : `${dayName(time, "long")} ${hourName(time)}`}</p>
    {now ? <>
      <p className="big">{ft(now.wave)}<span>ft</span></p>
      <p className="verdict">{now.reaches ? "The swell reaches this beach." : "The island blocks most of this swell."}{now.wind && ` ${{ Light: "Light wind, so expect clean faces.", Offshore: "Offshore wind is holding the faces up.", "Cross-shore": "Cross-shore wind, so a bit of texture.", Onshore: "Onshore wind, so expect chop." }[now.wind.type]}`}</p>
      <dl>
        <div><dt>Swell</dt><dd>{ft(now.swell)} ft every {Math.round(now.period)} s<Arrow from={now.swellFrom} />{compass(now.swellFrom)}</dd></div>
        <div><dt>Wind</dt><dd>{now.wind ? <>{Math.round(now.wind.mph)} mph<Arrow from={now.wind.from} />{compass(now.wind.from)}</> : "Unavailable right now"}</dd></div>
        <div><dt>Tide</dt><dd>{now.tide ?? "Unknown"}{tideText && <small>{tideText}</small>}</dd></div>
      </dl>
    </> : <p className="verdict">No reading for this hour.</p>}
    <button className="fav" aria-pressed={favorite} onClick={onFavorite}>{favorite ? "Saved" : "Save this spot"}</button>
  </>;
}

function Lineup({ all, favorites, current, heading }: { all: Map<string, Now | null>; favorites: string[]; current: string; heading: string }) {
  const top = Math.max(6, ...[...all.values()].map((n) => n?.wave ?? 0));
  return (
    <section className="lineup"><h2>{heading}</h2><div className="shores">
      {SHORES.map((shore) => <div key={shore}><h3>{shore} Shore</h3><ul>{SPOTS.filter((s) => s.shore === shore).map((s) => { const n = all.get(s.id); return (
        <li key={s.id}><a href={`#${s.id}`} aria-current={s.id === current || undefined} onClick={() => scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
          <span className="name">{favorites.includes(s.id) && <span aria-label="Saved">★ </span>}{s.name}</span><b>{n ? ft(n.wave) : "–"}<i> ft</i></b>
          <span className={n?.reaches ? "bar" : "bar low"}><i style={{ width: `${((n?.wave ?? 0) / top) * 100}%` }} /></span>
          <small>{n ? [n.reaches ? "" : "Sheltered", n.wind ? `${n.wind.type} wind` : ""].filter(Boolean).join(", ").replace(", O", ", o").replace(", L", ", l").replace(", C", ", c") : "No data"}</small></a></li>); })}</ul></div>)}
    </div></section>
  );
}

/** Points the way the swell or wind is travelling. */
const Arrow = ({ from }: { from: number }) => <svg className="arrow" viewBox="0 0 20 20" style={{ rotate: `${from + 180}deg` }} aria-hidden="true"><path d="M10 1 17 18 10 14 3 18Z" /></svg>;

function Session({ user, onChange }: { user: Account | null; onChange: (u: Account | null) => void }) {
  const [mode, setMode] = useState<"login" | "signup" | null>(null);
  const [error, setError] = useState("");
  if (user) return <span className="session">{user.username} <button onClick={() => account.logout().then(() => onChange(null))}>Sign out</button></span>;
  if (!mode) return <span className="session"><button onClick={() => setMode("login")}>Sign in</button><button onClick={() => setMode("signup")}>Create account</button></span>;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    account.enter(mode, String(form.get("username")), String(form.get("password"))).then((u) => { onChange(u); setMode(null); }).catch((err: Error) => setError(err.message));
  };
  return (
    <form className="session" onSubmit={submit}>
      <label>Username <input name="username" autoComplete="username" required /></label>
      <label>Password <input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "signup" ? 10 : undefined} required /></label>
      <button>{mode === "login" ? "Sign in" : "Create account"}</button><button type="button" onClick={() => { setMode(null); setError(""); }}>Cancel</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
