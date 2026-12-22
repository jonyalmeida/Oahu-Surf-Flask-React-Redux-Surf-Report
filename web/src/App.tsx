import { useCallback, useEffect, useState, type FormEvent } from "react";
import { compass, conditionsAt, days, honoluluHour, SHORES, SPOTS, tides, type Forecasts, type Now, type Spot } from "./lib/conditions";
import { account, loadForecasts, localFavorites, USE_API, type Account } from "./lib/data";

const ft = (n: number) => n.toFixed(1);
const dayName = (date: string, style: "short" | "long" = "short") => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" });
const clock = (time: string) => { const h = Number(time.slice(11, 13)); return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`; };
const fromHash = () => SPOTS.find((s) => s.id === location.hash.slice(1)) ?? null;

export default function App() {
  const [data, setData] = useState<Forecasts | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [hour, setHour] = useState(honoluluHour);
  const [picked, setPicked] = useState<Spot | null>(fromHash);
  const [user, setUser] = useState<Account | null>(null);
  const [local, setLocal] = useState(localFavorites.read);
  const [notice, setNotice] = useState("");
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

  const toggle = useCallback(async (id: string) => {
    const on = !favorites.includes(id);
    if (!USE_API) {
      const next = on ? [...local, id] : local.filter((f) => f !== id);
      setLocal(next); localFavorites.write(next);
    } else if (!user) setNotice("Sign in to save favorite spots.");
    else await account.favorite(id, on).then(setUser).catch((e: Error) => setNotice(e.message));
  }, [favorites, local, user]);

  const now = (spot: Spot) => (data?.[spot.id] ? conditionsAt(spot, data[spot.id]!, hour) : null);
  // Start on the biggest spot that the current swell can actually reach.
  const biggest = data ? [...SPOTS].sort((a, b) => score(now(b)) - score(now(a)))[0]! : null;
  const spot = picked ?? biggest;

  return (
    <>
      <header>
        <div className="wrap bar">
          <a className="logo" href="#top">Oahu Surf</a>
          <span>Honolulu, {dayName(hour.slice(0, 10), "long")} {clock(hour)}</span>
          {USE_API && <Session user={user} onChange={(u) => { setUser(u); setNotice(""); }} />}
        </div>
      </header>
      {notice && <p className="notice wrap" role="status">{notice}</p>}
      <main id="top">
        {error ? <div className="state wrap"><h1>The forecast didn’t load</h1><p>{error}</p><button onClick={() => setAttempt((n) => n + 1)}>Try again</button></div>
          : !data || !spot ? <div className="state wrap" role="status"><h1>Checking the swell…</h1></div>
          : <>
              <Detail spot={spot} now={now(spot)} data={data} today={hour.slice(0, 10)} favorite={favorites.includes(spot.id)} onFavorite={() => toggle(spot.id)} />
              <section className="wrap spots" aria-label="All surf spots">
                {favorites.length > 0 && <Group mine title="Your spots" spots={SPOTS.filter((s) => favorites.includes(s.id))} now={now} current={spot.id} />}
                {SHORES.map((shore) => <Group key={shore} title={`${shore} Shore`} spots={SPOTS.filter((s) => s.shore === shore)} now={now} current={spot.id} />)}
              </section>
            </>}
      </main>
      <footer><div className="wrap">
        <p>Heights come from an open-ocean model, so waves at the beach will differ. Don’t use this to decide whether it’s safe to go in. Check official warnings and ask a lifeguard.</p>
        <p>Forecast data by <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0). Built by <a href="https://jonyalmeida.github.io">Jony Almeida</a>. <a href="https://github.com/jonyalmeida/Oahu-Surf-Flask-React-Redux-Surf-Report">Source code</a></p>
      </div></footer>
    </>
  );
}

const score = (n: Now | null) => (n ? n.wave * (n.reaches ? 1 : 0.3) : -1);

function Group({ title, spots, now, current, mine }: { mine?: boolean; title: string; spots: Spot[]; now: (s: Spot) => Now | null; current: string }) {
  return (
    <div className={mine ? "group mine" : "group"}><h2>{title}</h2><ul>{spots.map((s) => {
      const n = now(s);
      return <li key={s.id}><a href={`#${s.id}`} aria-current={s.id === current || undefined}>
        <span>{s.name}<small>{n ? [n.wind && `${n.wind.type} wind`, !n.reaches && "Sheltered"].filter(Boolean).join(", ").replace(", S", ", s") || "Wind unknown" : "No data"}</small></span>
        <b>{n ? <>{ft(n.wave)}<i> ft</i></> : "–"}</b>
      </a></li>;
    })}</ul></div>
  );
}

function Detail({ spot, now, data, today, favorite, onFavorite }: { spot: Spot; now: Now | null; data: Forecasts; today: string; favorite: boolean; onFavorite: () => void }) {
  const hourly = data[spot.id]!;
  const week = days(spot, hourly);
  const top = Math.max(4, ...week.map((d) => d.high));
  return (
    <section className="detail" aria-live="polite"><div className="wrap grid">
      <div>
        <p className="shore">{spot.shore} Shore</p>
        <h1>{spot.name}</h1>
        <button className="fav" aria-pressed={favorite} onClick={onFavorite}>{favorite ? "Saved to your spots" : "Save to your spots"}</button>
        {now ? <>
          <p className="big">{ft(now.wave)}<span> ft waves now</span></p>
          <dl>
            <div><dt>Swell</dt><dd>{ft(now.swell)} ft at {Math.round(now.period)} s</dd></div>
            <div><dt>From</dt><dd><Arrow from={now.swellFrom} />{compass(now.swellFrom)}{now.reaches ? "" : ", mostly blocked here"}</dd></div>
            <div><dt>Wind</dt><dd>{now.wind ? <><Arrow from={now.wind.from} />{Math.round(now.wind.mph)} mph {compass(now.wind.from)}, {now.wind.type.toLowerCase()}</> : "Unavailable right now"}</dd></div>
            <div><dt>Tide</dt><dd>{now.tide ?? "Unknown"}</dd></div>
          </dl>
        </> : <p className="big"><span>No reading for this hour</span></p>}
      </div>
      <div className="week">
        <h2>Next 7 days</h2>
        <ol>{week.map((d) => (
          <li key={d.date}><span>{d.date === today ? "Today" : dayName(d.date)}</span>
            <div className="track"><i style={{ left: `${(d.low / top) * 100}%`, right: `${100 - (d.high / top) * 100}%` }} /></div>
            <b>{ft(d.low)}–{ft(d.high)} ft</b><small>{Math.round(d.period)} s{d.wind ? `, ${d.wind.toLowerCase()} at 9 am` : ""}</small></li>
        ))}</ol>
        <p className="tides"><strong>Today’s tides:</strong> {tides(hourly, today).map((t) => `${t.type} ${clock(t.time)}`).join(", ") || "not available"}</p>
      </div>
    </div></section>
  );
}

/** Points the way the swell or wind is travelling. */
const Arrow = ({ from }: { from: number }) => <svg className="arrow" viewBox="0 0 20 20" style={{ rotate: `${from + 180}deg` }} aria-hidden="true"><path d="M10 1 16 18 10 14 4 18Z" /></svg>;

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
