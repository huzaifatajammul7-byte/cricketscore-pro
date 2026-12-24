"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DISMISSALS, FORMATS, MAX_WICKETS, createMatch, startInnings, chooseBowler, applyBall,
  undo, setFreeHit, setMotm, manualCorrection, currentInnings, teamOf,
  otherSide, oversText, runRate, requiredRate,
} from "../lib/engine";

const MATCH_KEY = "cricketscore-pro-matches";
const PLAYER_KEY = "cricketscore-pro-players";

function initials(name) {
  return (name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}
function ballChipClass(label) {
  if (label.includes("W")) return "ball-chip wicket";
  if (label === "4") return "ball-chip four";
  if (label === "6") return "ball-chip six";
  if (/wd|nb|b|lb|p/.test(label)) return "ball-chip extra";
  return "ball-chip";
}
function statusChip(match) {
  if (match.status === "live") return <span className="chip live"><span className="live-dot" /> Live</span>;
  if (match.status === "completed") return <span className="chip done">Completed</span>;
  return <span className="chip">Upcoming</span>;
}

export default function Home() {
  const [matches, setMatches] = useState([]);
  const [players, setPlayers] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState({ name: "dashboard" });
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);

  useEffect(() => {
    try {
      setMatches(JSON.parse(localStorage.getItem(MATCH_KEY) || "[]"));
      setPlayers(JSON.parse(localStorage.getItem(PLAYER_KEY) || "[]"));
    } catch { /* start empty */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(MATCH_KEY, JSON.stringify(matches));
  }, [matches, loaded]);
  useEffect(() => {
    if (loaded) localStorage.setItem(PLAYER_KEY, JSON.stringify(players));
  }, [players, loaded]);

  function showToast(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }
  function updateMatch(next) {
    setMatches((ms) => ms.map((m) => (m.id === next.id ? next : m)));
  }
  function addMatch(match) {
    setMatches((ms) => [match, ...ms]);
    setView({ name: "match", id: match.id });
    showToast("Match created");
  }
  function deleteMatch(id) {
    setMatches((ms) => ms.filter((m) => m.id !== id));
    setView({ name: "dashboard" });
    showToast("Match deleted");
  }

  const activeMatch = view.name === "match" ? matches.find((m) => m.id === view.id) : null;

  return (
    <>
      <header className="top">
        <div className="top-inner">
          <div className="logo"><div className="logo-badge">🏏</div>CricketScore <span>Pro</span></div>
          <nav className="main">
            {[["dashboard", "Dashboard"], ["history", "Matches"], ["players", "Players"], ["create", "＋ New Match"]].map(([name, label]) => (
              <button key={name} className={view.name === name ? "active" : ""} onClick={() => setView({ name })}>{label}</button>
            ))}
          </nav>
        </div>
      </header>

      <main className="wrap">
        {!loaded && <div className="empty">Loading…</div>}
        {loaded && view.name === "dashboard" && (
          <Dashboard matches={matches} open={(id) => setView({ name: "match", id })} create={() => setView({ name: "create" })} />
        )}
        {loaded && view.name === "create" && <CreateMatch onCreate={addMatch} />}
        {loaded && view.name === "history" && (
          <History matches={matches} open={(id) => setView({ name: "match", id })} onDelete={deleteMatch} />
        )}
        {loaded && view.name === "players" && (
          <Players players={players} setPlayers={setPlayers} matches={matches} showToast={showToast} />
        )}
        {loaded && view.name === "match" && activeMatch && (
          <MatchView match={activeMatch} update={updateMatch} onDelete={deleteMatch} showToast={showToast} />
        )}
        {loaded && view.name === "match" && !activeMatch && (
          <div className="empty">Match not found. <button className="btn small" onClick={() => setView({ name: "dashboard" })}>Back to dashboard</button></div>
        )}
      </main>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}

function MatchCard({ match, open }) {
  const inn = currentInnings(match);
  const batting = inn ? teamOf(match, inn.batting) : null;
  return (
    <div className="card match-card" onClick={() => open(match.id)}>
      <div className="row">
        {statusChip(match)}
        <span className="chip">{match.format} · {match.overs} ov</span>
        <span className={`chip ${match.freeHit ? "amber" : ""}`}>{match.freeHit ? "Free hit" : "No free hit"}</span>
        <span className="spacer" />
        <span className="muted small">{match.date}</span>
      </div>
      <div className="teams-row">
        <div className="team-badge" style={{ background: match.teamA.color }}>{initials(match.teamA.name)}</div>
        <div>
          <strong>{match.teamA.name}</strong> <span className="muted">vs</span> <strong>{match.teamB.name}</strong>
          <div className="muted small">{match.venue || "Venue TBC"}</div>
        </div>
        <div className="team-badge" style={{ background: match.teamB.color, marginLeft: "auto" }}>{initials(match.teamB.name)}</div>
      </div>
      {inn && match.status !== "upcoming" && (
        <div className="row">
          <strong>{batting.name} {inn.score}/{inn.wickets}</strong>
          <span className="muted">({oversText(inn.legalBalls)} ov)</span>
          {inn.target && match.status === "live" && <span className="muted">· Target {inn.target}</span>}
        </div>
      )}
      {match.result && <div className="mt" style={{ color: "var(--emerald2)", fontWeight: 800 }}>🏆 {match.result.text}</div>}
    </div>
  );
}

function Dashboard({ matches, open, create }) {
  const counts = {
    total: matches.length,
    live: matches.filter((m) => m.status === "live").length,
    completed: matches.filter((m) => m.status === "completed").length,
    upcoming: matches.filter((m) => m.status === "upcoming").length,
  };
  const live = matches.filter((m) => m.status === "live");
  const recent = matches.filter((m) => m.status === "completed").slice(0, 4);
  const upcoming = matches.filter((m) => m.status === "upcoming").slice(0, 4);
  return (
    <>
      <section className="hero">
        <h1>Live cricket scoring, made simple.</h1>
        <p>Create a match, type the openers' and bowler's names, then score ball by ball with big easy buttons. New batters and bowlers are named as they come in — no playing XI needed upfront.</p>
        <div className="mt"><button className="btn" onClick={create}>＋ Create New Match</button></div>
      </section>

      <div className="grid stats">
        {[["🏏", counts.total, "Total Matches"], ["🔴", counts.live, "Live Matches"], ["✅", counts.completed, "Completed"], ["📅", counts.upcoming, "Upcoming"]].map(([icon, num, label]) => (
          <div className="card" key={label}>
            <div className="stat-icon">{icon}</div>
            <div className="stat-num">{num}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      {matches.length === 0 && (
        <div className="card empty mt">
          <div style={{ fontSize: 44 }}>🏟️</div>
          <h3>No matches yet</h3>
          <p>Create your first match to start scoring.</p>
          <button className="btn" onClick={create}>＋ Create New Match</button>
        </div>
      )}

      {live.length > 0 && (<>
        <h2 className="mt">Live now</h2>
        <div className="grid two">{live.map((m) => <MatchCard key={m.id} match={m} open={open} />)}</div>
      </>)}
      {upcoming.length > 0 && (<>
        <h2 className="mt">Upcoming</h2>
        <div className="grid two">{upcoming.map((m) => <MatchCard key={m.id} match={m} open={open} />)}</div>
      </>)}
      {recent.length > 0 && (<>
        <h2 className="mt">Recent results</h2>
        <div className="grid two">{recent.map((m) => <MatchCard key={m.id} match={m} open={open} />)}</div>
      </>)}
    </>
  );
}

function History({ matches, open, onDelete }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const list = matches.filter((m) => {
    const hay = `${m.teamA.name} ${m.teamB.name} ${m.venue} ${m.format}`.toLowerCase();
    return hay.includes(query.toLowerCase()) && (filter === "all" || m.status === filter);
  });
  return (
    <>
      <h1 className="mt">Match History</h1>
      <div className="row mb">
        <div style={{ flex: "1 1 240px" }}><input placeholder="Search teams, venue, format…" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        <div style={{ flex: "0 1 190px" }}>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All matches</option>
            <option value="live">Live</option>
            <option value="completed">Completed</option>
            <option value="upcoming">Upcoming</option>
          </select>
        </div>
      </div>
      {list.length === 0
        ? <div className="card empty">No matches found.</div>
        : <div className="grid two">{list.map((m) => (
            <div key={m.id}>
              <MatchCard match={m} open={open} />
              <div className="row" style={{ marginTop: 6, justifyContent: "flex-end" }}>
                <button className="btn danger small" onClick={() => { if (confirm(`Delete ${m.teamA.name} vs ${m.teamB.name}?`)) onDelete(m.id); }}>Delete</button>
              </div>
            </div>
          ))}</div>}
    </>
  );
}

function CreateMatch({ onCreate }) {
  const [form, setForm] = useState({
    teamA: "", teamB: "", colorA: "#059669", colorB: "#2563eb",
    format: "T20", overs: 20, venue: "", date: new Date().toISOString().slice(0, 10),
    tossWinner: "A", tossDecision: "bat", freeHit: true,
  });
  const [error, setError] = useState("");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function submit() {
    if (!form.teamA.trim() || !form.teamB.trim()) return setError("Please enter both team names.");
    if (!Number(form.overs) || Number(form.overs) < 1) return setError("Overs must be at least 1.");
    onCreate(createMatch({
      teamA: { name: form.teamA.trim(), color: form.colorA },
      teamB: { name: form.teamB.trim(), color: form.colorB },
      format: form.format, overs: Number(form.overs), venue: form.venue.trim(),
      date: form.date, tossWinner: form.tossWinner, tossDecision: form.tossDecision,
      freeHit: form.freeHit,
    }));
  }

  return (
    <>
      <h1 className="mt">Create Match</h1>
      <div className="card">
        <div className="form-grid">
          <div className="field"><label>Team A name</label><input placeholder="e.g. Lahore Lions" value={form.teamA} onChange={(e) => set("teamA", e.target.value)} /></div>
          <div className="field"><label>Team A colour</label><input type="color" value={form.colorA} onChange={(e) => set("colorA", e.target.value)} style={{ height: 44, padding: 4 }} /></div>
          <div className="field"><label>Team B name</label><input placeholder="e.g. Karachi Kings" value={form.teamB} onChange={(e) => set("teamB", e.target.value)} /></div>
          <div className="field"><label>Team B colour</label><input type="color" value={form.colorB} onChange={(e) => set("colorB", e.target.value)} style={{ height: 44, padding: 4 }} /></div>
          <div className="field"><label>Match format</label>
            <select value={form.format} onChange={(e) => { set("format", e.target.value); set("overs", FORMATS[e.target.value]); }}>
              {Object.keys(FORMATS).map((f) => <option key={f}>{f}</option>)}
            </select>
          </div>
          <div className="field"><label>Overs per innings</label><input type="number" min="1" max="200" value={form.overs} onChange={(e) => set("overs", e.target.value)} /></div>
          <div className="field"><label>Ground / venue</label><input placeholder="e.g. City Cricket Ground" value={form.venue} onChange={(e) => set("venue", e.target.value)} /></div>
          <div className="field"><label>Match date</label><input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} /></div>
          <div className="field"><label>Toss winner</label>
            <select value={form.tossWinner} onChange={(e) => set("tossWinner", e.target.value)}>
              <option value="A">{form.teamA || "Team A"}</option>
              <option value="B">{form.teamB || "Team B"}</option>
            </select>
          </div>
          <div className="field"><label>Toss decision</label>
            <select value={form.tossDecision} onChange={(e) => set("tossDecision", e.target.value)}>
              <option value="bat">Bat first</option>
              <option value="bowl">Bowl first</option>
            </select>
          </div>
        </div>

        <div className="switch-row mt">
          <div className="switch">
            <input type="checkbox" checked={form.freeHit} onChange={(e) => set("freeHit", e.target.checked)} aria-label="Free hit" />
            <div className="track" />
          </div>
          <div>
            <strong>{form.freeHit ? "Free hit ON" : "No free hit"}</strong>
            <div className="muted small">
              {form.freeHit
                ? "A no-ball gives a free hit next ball — only a run out can dismiss the batter."
                : "No-ball is just 1 extra run. The next ball is normal and every dismissal counts."}
            </div>
          </div>
        </div>

        <p className="muted small mt">No playing XI needed — you will type the openers' and opening bowler's names when the innings starts, each new batter's name when someone gets out, and each new bowler's name when the bowler changes.</p>

        {error && <p style={{ color: "#fca5a5", fontWeight: 700 }}>{error}</p>}
        <div className="mt"><button className="btn" onClick={submit}>Create Match →</button></div>
      </div>
    </>
  );
}

function aggregateStats(matches) {
  const stats = {};
  const ensure = (name) => (stats[name] ||= { name, matches: 0, runs: 0, balls: 0, fours: 0, sixes: 0, wickets: 0, conceded: 0, bowledBalls: 0 });
  matches.forEach((m) => {
    const seen = new Set();
    m.innings.forEach((inn) => {
      Object.entries(inn.battingStats).forEach(([name, s]) => {
        if (!s.batted) return;
        const p = ensure(name);
        p.runs += s.runs; p.balls += s.balls; p.fours += s.fours; p.sixes += s.sixes;
        if (!seen.has(name)) { p.matches += 1; seen.add(name); }
      });
      Object.entries(inn.bowlingStats).forEach(([name, s]) => {
        if (!s.legalBalls && !s.runs) return;
        const p = ensure(name);
        p.wickets += s.wickets; p.conceded += s.runs; p.bowledBalls += s.legalBalls;
        if (!seen.has(name)) { p.matches += 1; seen.add(name); }
      });
    });
  });
  return stats;
}

function Players({ players, setPlayers, matches, showToast }) {
  const [form, setForm] = useState({ name: "", team: "", role: "Batter" });
  const [editingId, setEditingId] = useState(null);
  const stats = useMemo(() => aggregateStats(matches), [matches]);

  function save() {
    if (!form.name.trim()) return;
    if (editingId) {
      setPlayers((ps) => ps.map((p) => (p.id === editingId ? { ...p, ...form, name: form.name.trim() } : p)));
      showToast("Player updated");
    } else {
      setPlayers((ps) => [...ps, { id: Date.now().toString(36), ...form, name: form.name.trim() }]);
      showToast("Player added");
    }
    setForm({ name: "", team: "", role: "Batter" });
    setEditingId(null);
  }

  const allNames = [...new Set([...players.map((p) => p.name), ...Object.keys(stats)])];
  return (
    <>
      <h1 className="mt">Players</h1>
      <div className="card mb">
        <h3>{editingId ? "Edit player" : "Add player"}</h3>
        <div className="form-grid">
          <div className="field"><label>Name</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Player name" /></div>
          <div className="field"><label>Team</label><input value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} placeholder="Team name" /></div>
          <div className="field"><label>Role</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {["Batter", "Bowler", "All-rounder", "Wicket-keeper"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
        </div>
        <div className="row mt">
          <button className="btn" onClick={save}>{editingId ? "Save changes" : "Add player"}</button>
          {editingId && <button className="btn secondary" onClick={() => { setEditingId(null); setForm({ name: "", team: "", role: "Batter" }); }}>Cancel</button>}
        </div>
        <p className="muted small">Tip: type a player's name the same way when they bat or bowl in a match and their match statistics will appear here automatically.</p>
      </div>

      <div className="card">
        <h3>Player statistics</h3>
        {allNames.length === 0 ? <div className="empty">No players yet. Add players above, or score a match.</div> : (
          <div className="table-scroll"><table>
            <thead><tr><th>Player</th><th>Team</th><th>Role</th><th>Matches</th><th>Runs</th><th>SR</th><th>4s</th><th>6s</th><th>Wkts</th><th>Econ</th><th></th></tr></thead>
            <tbody>
              {allNames.map((name) => {
                const profile = players.find((p) => p.name === name);
                const s = stats[name] || { matches: 0, runs: 0, balls: 0, fours: 0, sixes: 0, wickets: 0, conceded: 0, bowledBalls: 0 };
                return (
                  <tr key={name}>
                    <td><strong>{name}</strong></td>
                    <td style={{ textAlign: "left" }}>{profile?.team || "—"}</td>
                    <td style={{ textAlign: "left" }}>{profile?.role || "—"}</td>
                    <td>{s.matches}</td><td>{s.runs}</td>
                    <td>{s.balls ? ((s.runs / s.balls) * 100).toFixed(1) : "—"}</td>
                    <td>{s.fours}</td><td>{s.sixes}</td><td>{s.wickets}</td>
                    <td>{s.bowledBalls ? (s.conceded / (s.bowledBalls / 6)).toFixed(2) : "—"}</td>
                    <td>
                      {profile && (
                        <span className="row" style={{ justifyContent: "flex-end" }}>
                          <button className="btn secondary small" onClick={() => { setEditingId(profile.id); setForm({ name: profile.name, team: profile.team, role: profile.role }); }}>Edit</button>
                          <button className="btn danger small" onClick={() => { if (confirm(`Delete ${name}?`)) setPlayers((ps) => ps.filter((p) => p.id !== profile.id)); }}>Delete</button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </div>
    </>
  );
}

function InningsSetup({ match, update, showToast }) {
  const isSecond = match.phase === "inningsBreak";
  const battingSide = isSecond ? otherSide(match.innings[0].batting) : match.battingFirst;
  const battingTeam = teamOf(match, battingSide);
  const bowlingTeam = teamOf(match, otherSide(battingSide));
  const [striker, setStriker] = useState("");
  const [nonStriker, setNonStriker] = useState("");
  const [bowler, setBowler] = useState("");
  const [error, setError] = useState("");
  const target = isSecond ? match.innings[0].score + 1 : null;

  function submit() {
    const s = striker.trim(), ns = nonStriker.trim(), b = bowler.trim();
    if (!s || !ns) return setError("Please type both opening batters' names.");
    if (s.toLowerCase() === ns.toLowerCase()) return setError("Striker and non-striker must be different players.");
    if (!b) return setError("Please type the opening bowler's name.");
    update(startInnings(match, s, ns, b));
    showToast("Innings started");
  }

  return (
    <div className="card mt">
      <h3>{isSecond ? "Second innings" : "Start the match"}</h3>
      <p className="muted">
        {teamOf(match, match.tossWinner).name} won the toss and chose to {match.tossDecision === "bat" ? "bat" : "bowl"} first.
        {" "}<strong>{battingTeam.name}</strong> to bat{target ? <> — target <strong>{target}</strong></> : ""}.
        {" "}Just type the names of the players coming in now.
      </p>
      <div className="form-grid">
        <div className="field"><label>Opening striker ({battingTeam.name})</label>
          <input value={striker} onChange={(e) => setStriker(e.target.value)} placeholder="Type opener's name" autoFocus />
        </div>
        <div className="field"><label>Non-striker ({battingTeam.name})</label>
          <input value={nonStriker} onChange={(e) => setNonStriker(e.target.value)} placeholder="Type opener's name" />
        </div>
        <div className="field"><label>Opening bowler ({bowlingTeam.name})</label>
          <input value={bowler} onChange={(e) => setBowler(e.target.value)} placeholder="Type bowler's name"
            onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
        </div>
      </div>
      {error && <p style={{ color: "#fca5a5", fontWeight: 700 }}>{error}</p>}
      <div className="mt">
        <button className="btn" onClick={submit}>▶ Start innings</button>
      </div>
    </div>
  );
}

function Scorecard({ match, inn, title }) {
  const battingTeam = teamOf(match, inn.batting);
  const bowlingTeam = teamOf(match, inn.bowling);
  // Only batters who have come in are known; future batters are named later.
  const batted = Object.entries(inn.battingStats).filter(([, st]) => st.batted).map(([name]) => name);
  const bowlers = Object.entries(inn.bowlingStats).filter(([, s]) => s.legalBalls || s.runs || s.extras);
  return (
    <div className="card mt">
      <h3>{title || `${battingTeam.name} innings`} — {inn.score}/{inn.wickets} <span className="muted">({oversText(inn.legalBalls)} ov)</span></h3>
      <div className="table-scroll"><table>
        <thead><tr><th>Batter</th><th></th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
        <tbody>
          {batted.map((name) => {
            const s = inn.battingStats[name];
            const isStriker = !inn.completed && inn.striker === name;
            const isNon = !inn.completed && inn.nonStriker === name;
            return (
              <tr key={name}>
                <td><strong>{name}{isStriker ? " *" : ""}</strong>{isNon ? <span className="muted"> (non-striker)</span> : ""}</td>
                <td style={{ textAlign: "left" }} className="muted">{s.out ? s.dismissal : "not out"}</td>
                <td><strong>{s.runs}</strong></td><td>{s.balls}</td><td>{s.fours}</td><td>{s.sixes}</td>
                <td>{s.balls ? ((s.runs / s.balls) * 100).toFixed(1) : "0.0"}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <p className="muted small">
        Extras: {inn.extras.total} (wd {inn.extras.wide}, nb {inn.extras.noball}, b {inn.extras.bye}, lb {inn.extras.legbye}, pen {inn.extras.penalty})
      </p>
      <h3 className="mt">{bowlingTeam.name} bowling</h3>
      <div className="table-scroll"><table>
        <thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th><th>Extras</th></tr></thead>
        <tbody>
          {bowlers.length === 0 && <tr><td className="muted">No balls bowled yet.</td></tr>}
          {bowlers.map(([name, s]) => (
            <tr key={name}>
              <td><strong>{name}</strong>{!inn.completed && inn.bowler === name && !inn.needBowler ? " *" : ""}</td>
              <td>{oversText(s.legalBalls)}</td><td>{s.maidens}</td><td>{s.runs}</td><td><strong>{s.wickets}</strong></td>
              <td>{s.legalBalls ? (s.runs / (s.legalBalls / 6)).toFixed(2) : "—"}</td><td>{s.extras}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  );
}

function ResultSummary({ match, update }) {
  let fours = 0, sixes = 0, wickets = 0, topScorer = null, bestBowler = null;
  match.innings.forEach((inn) => {
    wickets += inn.wickets;
    Object.entries(inn.battingStats).forEach(([name, s]) => {
      fours += s.fours; sixes += s.sixes;
      if (s.batted && (!topScorer || s.runs > topScorer.runs)) topScorer = { name, runs: s.runs, balls: s.balls };
    });
    Object.entries(inn.bowlingStats).forEach(([name, s]) => {
      if (!bestBowler || s.wickets > bestBowler.wickets || (s.wickets === bestBowler.wickets && s.runs < bestBowler.runs)) {
        bestBowler = { name, wickets: s.wickets, runs: s.runs };
      }
    });
  });
  const allPlayers = [...new Set([
    ...match.innings.flatMap((inn) => [
      ...Object.entries(inn.battingStats).filter(([, st]) => st.batted).map(([name]) => name),
      ...Object.keys(inn.bowlingStats),
    ]),
    ...(match.motm ? [match.motm] : []),
  ])];
  return (
    <div className="card mt">
      {match.result
        ? <h2>🏆 {match.result.text}</h2>
        : <h3>Match summary</h3>}
      <div className="tiles">
        <div className="tile"><div className="k">Top scorer</div><div className="v">{topScorer ? `${topScorer.name} ${topScorer.runs} (${topScorer.balls})` : "—"}</div></div>
        <div className="tile"><div className="k">Best bowler</div><div className="v">{bestBowler ? `${bestBowler.name} ${bestBowler.wickets}/${bestBowler.runs}` : "—"}</div></div>
        <div className="tile"><div className="k">Fours</div><div className="v">{fours}</div></div>
        <div className="tile"><div className="k">Sixes</div><div className="v">{sixes}</div></div>
        <div className="tile"><div className="k">Wickets</div><div className="v">{wickets}</div></div>
      </div>
      <div className="field mt" style={{ maxWidth: 360 }}>
        <label>Man of the Match</label>
        <select value={match.motm || ""} onChange={(e) => update(setMotm(match, e.target.value))}>
          <option value="">Select player…</option>
          {allPlayers.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>
      {match.motm && <p style={{ color: "var(--amber)", fontWeight: 800 }}>⭐ Man of the Match: {match.motm}</p>}
    </div>
  );
}

function WicketModal({ match, inn, onSubmit, onClose }) {
  const freeHit = match.freeHit && inn.freeHitNext;
  const [delivery, setDelivery] = useState("legal");
  const [dismissal, setDismissal] = useState(freeHit ? "Run Out" : "Bowled");
  const [dismissed, setDismissed] = useState(inn.striker);
  const [runs, setRuns] = useState(0);
  const [fielder, setFielder] = useState("");
  const [nextBatter, setNextBatter] = useState("");
  const [error, setError] = useState("");

  const allOut = inn.wickets + 1 >= MAX_WICKETS;
  const oversEnd = delivery === "legal" && inn.legalBalls + 1 >= match.overs * 6;
  const teamRuns = delivery === "legal" ? runs : 1 + runs;
  const targetReached = inn.target && inn.score + teamRuns >= inn.target;
  const needNext = !allOut && !oversEnd && !targetReached;

  function submit() {
    const next = nextBatter.trim();
    if (needNext) {
      if (!next) return setError("Please type the new batter's name.");
      const lower = next.toLowerCase();
      const alreadyOut = Object.entries(inn.battingStats)
        .some(([name, st]) => st.out && name.toLowerCase() === lower);
      if (alreadyOut || lower === (dismissal === "Run Out" ? dismissed : inn.striker).toLowerCase()) {
        return setError(`${next} is already out — type the new batter coming in.`);
      }
      if (lower === inn.striker.toLowerCase() || lower === inn.nonStriker.toLowerCase()) {
        return setError(`${next} is already batting — type the new batter coming in.`);
      }
    }
    onSubmit({ type: "wicket", delivery, dismissal, dismissed: dismissal === "Run Out" ? dismissed : inn.striker, runs, nextBatter: needNext ? next : "", fielder: fielder.trim() });
  }

  let allowed = DISMISSALS;
  if (freeHit || delivery === "noball") allowed = ["Run Out"];
  else if (delivery === "wide") allowed = ["Stumped", "Run Out"];

  function changeDelivery(d) {
    setDelivery(d);
    if (freeHit || d === "noball") setDismissal("Run Out");
    else if (d === "wide") setDismissal("Stumped");
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>🔴 Wicket{freeHit ? " — free hit: run out only" : ""}</h3>
        <label>Delivery</label>
        <div className="choice-row">
          {[["legal", "Legal ball"], ["wide", "Wide"], ["noball", "No ball"]].map(([v, l]) => (
            <button key={v} className={delivery === v ? "selected" : ""} onClick={() => changeDelivery(v)}>{l}</button>
          ))}
        </div>
        <label>Dismissal type</label>
        <div className="choice-row">
          {allowed.map((d) => (
            <button key={d} className={dismissal === d ? "selected" : ""} onClick={() => setDismissal(d)}>{d}</button>
          ))}
        </div>
        <div className="form-grid">
          <div className="field"><label>Dismissed batter</label>
            <select value={dismissed} onChange={(e) => setDismissed(e.target.value)} disabled={dismissal !== "Run Out"}>
              <option>{inn.striker}</option>
              <option>{inn.nonStriker}</option>
            </select>
          </div>
          <div className="field"><label>Fielder / keeper (optional)</label>
            <input value={fielder} onChange={(e) => setFielder(e.target.value)} placeholder="e.g. Ali" />
          </div>
        </div>
        <label className="mt">Runs completed</label>
        <div className="choice-row">
          {[0, 1, 2, 3].map((r) => (
            <button key={r} className={runs === r ? "selected" : ""} onClick={() => setRuns(r)}>{r}</button>
          ))}
        </div>
        {needNext && (
          <div className="field"><label>New batter coming in — type their name</label>
            <input value={nextBatter} onChange={(e) => setNextBatter(e.target.value)}
              placeholder="Type new batter's name" autoFocus
              onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
          </div>
        )}
        {allOut && <p className="muted">That is the last wicket — innings will end.</p>}
        {error && <p style={{ color: "#fca5a5", fontWeight: 700 }}>{error}</p>}
        <div className="row mt">
          <button className="btn danger" onClick={submit}>
            Confirm wicket
          </button>
          <button className="btn secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

function CorrectionModal({ match, inn, onSubmit, onClose }) {
  const [score, setScore] = useState(inn.score);
  const [wickets, setWickets] = useState(inn.wickets);
  const [overs, setOvers] = useState(Math.floor(inn.legalBalls / 6));
  const [balls, setBalls] = useState(inn.legalBalls % 6);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>✎ Manual correction</h3>
        <p className="muted small">Adjust the innings total if a ball was scored wrongly. You can undo this afterwards.</p>
        <div className="form-grid">
          <div className="field"><label>Score</label><input type="number" min="0" value={score} onChange={(e) => setScore(e.target.value)} /></div>
          <div className="field"><label>Wickets</label><input type="number" min="0" value={wickets} onChange={(e) => setWickets(e.target.value)} /></div>
          <div className="field"><label>Overs completed</label><input type="number" min="0" value={overs} onChange={(e) => setOvers(e.target.value)} /></div>
          <div className="field"><label>Balls in current over (0–5)</label><input type="number" min="0" max="5" value={balls} onChange={(e) => setBalls(e.target.value)} /></div>
        </div>
        <div className="row mt">
          <button className="btn" onClick={() => onSubmit({ score: Number(score), wickets: Number(wickets), legalBalls: Number(overs) * 6 + Math.min(5, Math.max(0, Number(balls))) })}>Apply correction</button>
          <button className="btn secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

const EXTRA_OPTIONS = {
  wide: { title: "Wide — additional runs run?", options: [0, 1, 2, 3, 4], note: "The wide itself adds 1. Pick any extra runs the batters ran." },
  noball: { title: "No ball — runs off the bat?", options: [0, 1, 2, 3, 4, 6], note: "The no-ball adds 1 extra. Pick runs scored off the bat." },
  bye: { title: "Bye — how many runs?", options: [1, 2, 3, 4], note: "Counts as a legal delivery." },
  legbye: { title: "Leg bye — how many runs?", options: [1, 2, 3, 4], note: "Counts as a legal delivery." },
  penalty: { title: "Penalty runs", options: [1, 5], note: "Awarded to the batting team. Not a delivery." },
};

function MatchView({ match, update, onDelete, showToast }) {
  const [tab, setTab] = useState("live");
  const [publicView, setPublicView] = useState(false);
  const [pendingExtra, setPendingExtra] = useState(null);
  const [wicketOpen, setWicketOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [newBowler, setNewBowler] = useState("");

  const inn = currentInnings(match);
  const battingTeam = inn ? teamOf(match, inn.batting) : null;
  const bowlingTeam = inn ? teamOf(match, inn.bowling) : null;
  const playing = match.phase === "playing";
  const freeHit = playing && match.freeHit && inn?.freeHitNext;
  const strikerStats = inn?.striker ? inn.battingStats[inn.striker] : null;
  const nonStats = inn?.nonStriker ? inn.battingStats[inn.nonStriker] : null;
  const bowlerStats = inn?.bowler ? inn.bowlingStats[inn.bowler] : null;
  const runsNeeded = inn?.target ? Math.max(0, inn.target - inn.score) : null;
  const ballsLeft = inn ? match.overs * 6 - inn.legalBalls : 0;

  function ball(event) {
    update(applyBall(match, event));
    setPendingExtra(null);
    setWicketOpen(false);
  }

  return (
    <>
      <div className="row mt">
        <h1 style={{ margin: 0 }}>{match.teamA.name} vs {match.teamB.name}</h1>
        {statusChip(match)}
        <span className={`chip ${match.freeHit ? "amber" : ""}`}>{match.freeHit ? "Free hit" : "No free hit"}</span>
      </div>
      <p className="muted">{match.format} · {match.overs} overs{match.venue ? ` · ${match.venue}` : ""}{match.date ? ` · ${match.date}` : ""} · {teamOf(match, match.tossWinner).name} won the toss, chose to {match.tossDecision === "bat" ? "bat" : "bowl"}</p>

      <div className="tabs">
        {[["live", "Live"], ["scorecard", "Scorecard"], ["result", "Result"], ["settings", "Settings"]].map(([t, label]) => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{label}</button>
        ))}
        <span className="spacer" />
        <button className={publicView ? "active" : ""} onClick={() => setPublicView(!publicView)}>
          {publicView ? "👁 Public view ON" : "👁 Public view"}
        </button>
      </div>

      {(match.phase === "setup" || match.phase === "inningsBreak") && !publicView && (
        <InningsSetup match={match} update={update} showToast={showToast} />
      )}
      {match.phase === "inningsBreak" && (
        <div className="card mt"><strong>Innings break.</strong> {teamOf(match, match.innings[0].batting).name} scored {match.innings[0].score}/{match.innings[0].wickets}. Target: {match.innings[0].score + 1}.</div>
      )}

      {tab === "live" && inn && match.status !== "upcoming" && (
        <>
          <section className="scorebug">
            <div className="row">
              <div className="team-badge" style={{ background: battingTeam.color }}>{initials(battingTeam.name)}</div>
              <div>
                <div className="muted" style={{ fontWeight: 700 }}>{battingTeam.name} batting</div>
                <div className="big-score">{inn.score}/{inn.wickets} <span style={{ fontSize: "1.2rem", color: "var(--muted)" }}>({oversText(inn.legalBalls)} / {match.overs} ov)</span></div>
              </div>
              {match.result && <div className="spacer" />}
              {match.result && <div style={{ fontWeight: 900, color: "var(--emerald2)", fontSize: "1.15rem" }}>🏆 {match.result.text}</div>}
            </div>
            <div className="tiles">
              <div className="tile"><div className="k">Run rate</div><div className="v">{runRate(inn.score, inn.legalBalls)}</div></div>
              {inn.target && <div className="tile"><div className="k">Target</div><div className="v">{inn.target}</div></div>}
              {inn.target && playing && <div className="tile"><div className="k">Need</div><div className="v">{runsNeeded} off {ballsLeft}</div></div>}
              {inn.target && playing && <div className="tile"><div className="k">Req. rate</div><div className="v">{requiredRate(match)}</div></div>}
              <div className="tile"><div className="k">Partnership</div><div className="v">{inn.partnership.runs} ({inn.partnership.balls})</div></div>
              <div className="tile"><div className="k">Extras</div><div className="v">{inn.extras.total}</div></div>
            </div>
            {playing && inn.striker && (
              <div className="row mt">
                <span>🏏 <strong>{inn.striker}*</strong> {strikerStats.runs} ({strikerStats.balls})</span>
                <span className="muted">{inn.nonStriker} {nonStats.runs} ({nonStats.balls})</span>
                <span className="spacer" />
                <span>🎯 <strong>{inn.bowler}</strong> {bowlerStats ? `${oversText(bowlerStats.legalBalls)}-${bowlerStats.maidens}-${bowlerStats.runs}-${bowlerStats.wickets}` : ""}</span>
              </div>
            )}
            <div className="row mt">
              <span className="muted small" style={{ fontWeight: 700 }}>THIS OVER</span>
              <span className="ball-chips">
                {inn.thisOver.length === 0 && <span className="muted small">—</span>}
                {inn.thisOver.map((l, i) => <span key={i} className={ballChipClass(l)}>{l}</span>)}
              </span>
              <span className="spacer" />
              <span className="muted small" style={{ fontWeight: 700 }}>LAST BALLS</span>
              <span className="ball-chips">
                {inn.balls.slice(-12).map((b, i) => <span key={i} className={ballChipClass(b.label)}>{b.label}</span>)}
              </span>
            </div>
          </section>

          {freeHit && <div className="freehit-banner">⚡ FREE HIT — only a run out counts ⚡</div>}

          {playing && !publicView && inn.needBowler && (
            <div className="card mb">
              <h3>Over complete — who bowls next?</h3>
              <div className="row">
                <div style={{ flex: "1 1 220px" }}>
                  <input value={newBowler} onChange={(e) => setNewBowler(e.target.value)}
                    placeholder={`Type new bowler's name (${bowlingTeam.name})`} autoFocus
                    onKeyDown={(e) => { if (e.key === "Enter" && newBowler.trim()) { update(chooseBowler(match, newBowler)); setNewBowler(""); } }} />
                </div>
                <button className="btn" disabled={!newBowler.trim()} onClick={() => { update(chooseBowler(match, newBowler)); setNewBowler(""); }}>Start over</button>
                <button className="btn secondary" onClick={() => update(chooseBowler(match, inn.previousBowler))}>Same bowler again ({inn.previousBowler})</button>
              </div>
              {Object.keys(inn.bowlingStats).filter((name) => name !== inn.previousBowler).length > 0 && (
                <div className="choice-row mt">
                  <span className="muted small" style={{ alignSelf: "center" }}>Bowled earlier:</span>
                  {Object.keys(inn.bowlingStats).filter((name) => name !== inn.previousBowler).map((name) => (
                    <button key={name} className={newBowler === name ? "selected" : ""} onClick={() => setNewBowler(name)}>{name}</button>
                  ))}
                </div>
              )}
            </div>
          )}

          {playing && !publicView && !inn.needBowler && (
            <div className="card mb">
              <div className="row mb">
                <strong>{inn.bowler} bowling to {inn.striker}</strong>
                <span className="spacer" />
                <button className="btn secondary small" onClick={() => { update(undo(match)); showToast("Last ball undone"); }} disabled={!match.history?.length}>↩ Undo last ball</button>
                <button className="btn secondary small" onClick={() => setCorrectionOpen(true)}>✎ Correct score</button>
              </div>
              <div className="pad">
                {[0, 1, 2, 3].map((r) => <button key={r} onClick={() => ball({ type: "run", runs: r })}>{r}</button>)}
                <button className="boundary" onClick={() => ball({ type: "run", runs: 4 })}>4</button>
                <button onClick={() => ball({ type: "run", runs: 5 })}>5</button>
                <button className="six" onClick={() => ball({ type: "run", runs: 6 })}>6</button>
                <button className="wicket-btn" onClick={() => setWicketOpen(true)}>{freeHit ? "Wicket (run out)" : "🔴 Wicket"}</button>
                <button className="extra" onClick={() => setPendingExtra("wide")}>Wide</button>
                <button className="extra" onClick={() => setPendingExtra("noball")}>No Ball</button>
                <button className="extra" onClick={() => setPendingExtra("bye")}>Bye</button>
                <button className="extra" onClick={() => setPendingExtra("legbye")}>Leg Bye</button>
                <button className="extra" onClick={() => setPendingExtra("penalty")}>Penalty</button>
              </div>
              {pendingExtra && (
                <div className="mt" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                  <strong>{EXTRA_OPTIONS[pendingExtra].title}</strong>
                  <div className="muted small">{EXTRA_OPTIONS[pendingExtra].note}</div>
                  <div className="choice-row mt">
                    {EXTRA_OPTIONS[pendingExtra].options.map((r) => (
                      <button key={r} onClick={() => ball({ type: pendingExtra, runs: r })}>{r}</button>
                    ))}
                    <button onClick={() => setPendingExtra(null)}>Cancel</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {playing && publicView && <p className="muted">Public live view — scoring controls are hidden. Turn public view off to score.</p>}

          <div className="card">
            <h3>Commentary</h3>
            {inn.balls.length === 0 ? <p className="muted">No balls bowled yet.</p> : (
              <ul className="commentary">
                {[...inn.balls].reverse().map((b, i) => (
                  <li key={i}><span className="ov">{b.over}</span>{b.commentary}</li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {tab === "live" && match.status === "upcoming" && (
        <div className="card mt empty">Match has not started yet. Type the opening batters and bowler above to begin.</div>
      )}

      {tab === "scorecard" && (
        match.innings.map((innings, i) => (
          <Scorecard key={i} match={match} inn={innings} title={`Innings ${i + 1} — ${teamOf(match, innings.batting).name}`} />
        ))
      )}

      {tab === "result" && <ResultSummary match={match} update={update} />}

      {tab === "settings" && (
        <div className="card mt">
          <h3>Match settings</h3>
          <div className="switch-row">
            <div className="switch">
              <input type="checkbox" checked={match.freeHit} disabled={publicView}
                onChange={(e) => { update(setFreeHit(match, e.target.checked)); showToast(e.target.checked ? "Free hit ON" : "No free hit"); }} aria-label="Free hit" />
              <div className="track" />
            </div>
            <div>
              <strong>{match.freeHit ? "Free hit ON" : "No free hit"}</strong>
              <div className="muted small">
                {match.freeHit
                  ? "No-ball gives a free hit next ball; only a run out dismisses the batter; a wide carries the free hit over."
                  : "No-ball is just 1 extra run; the next ball is normal and every dismissal counts."}
              </div>
            </div>
          </div>
          <div className="row mt">
            <button className="btn secondary" onClick={() => { update(undo(match)); showToast("Last ball undone"); }} disabled={!match.history?.length}>↩ Undo last ball</button>
            {inn && playing && <button className="btn secondary" onClick={() => setCorrectionOpen(true)}>✎ Manual correction</button>}
            <span className="spacer" />
            <button className="btn danger" onClick={() => { if (confirm("Delete this match permanently?")) onDelete(match.id); }}>Delete match</button>
          </div>
          <p className="muted small mt">Scores are saved automatically in this browser as you score.</p>
        </div>
      )}

      {wicketOpen && inn && <WicketModal match={match} inn={inn} onSubmit={ball} onClose={() => setWicketOpen(false)} />}
      {correctionOpen && inn && (
        <CorrectionModal match={match} inn={inn} onClose={() => setCorrectionOpen(false)}
          onSubmit={(vals) => { update(manualCorrection(match, vals)); setCorrectionOpen(false); showToast("Score corrected"); }} />
      )}
    </>
  );
}
