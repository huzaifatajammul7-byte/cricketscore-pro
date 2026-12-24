// CricketScore Pro scoring engine.
// Pure functions: every function takes a match object and returns a new one.
// Persistence (localStorage today, a database later) lives outside this file.

export const DISMISSALS = [
  "Bowled",
  "Caught",
  "LBW",
  "Run Out",
  "Stumped",
  "Hit Wicket",
  "Retired Out",
];

export const FORMATS = { T10: 10, T20: 20, ODI: 50, Test: 90, Custom: 20 };

const clone = (obj) => structuredClone(obj);
const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function teamOf(match, side) {
  return side === "A" ? match.teamA : match.teamB;
}
export function otherSide(side) {
  return side === "A" ? "B" : "A";
}
export function currentInnings(match) {
  return match.innings[match.currentInnings] || null;
}
export function oversText(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}
export function runRate(score, legalBalls) {
  if (!legalBalls) return "0.00";
  return (score / (legalBalls / 6)).toFixed(2);
}
export function requiredRate(match) {
  const inn = currentInnings(match);
  if (!inn || !inn.target) return null;
  const ballsLeft = match.overs * 6 - inn.legalBalls;
  const runsLeft = inn.target - inn.score;
  if (runsLeft <= 0) return "0.00";
  if (ballsLeft <= 0) return "—";
  return (runsLeft / (ballsLeft / 6)).toFixed(2);
}

function emptyBatter() {
  return { runs: 0, balls: 0, fours: 0, sixes: 0, out: false, dismissal: "", batted: false };
}
function emptyBowler() {
  return { legalBalls: 0, runs: 0, wickets: 0, maidens: 0, extras: 0 };
}

function newInnings(match, battingSide, target) {
  const batting = {};
  teamOf(match, battingSide).players.forEach((p) => (batting[p] = emptyBatter()));
  return {
    batting: battingSide,
    bowling: otherSide(battingSide),
    score: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0, penalty: 0, total: 0 },
    battingStats: batting,
    bowlingStats: {},
    striker: null,
    nonStriker: null,
    bowler: null,
    previousBowler: null,
    needBowler: false,
    partnership: { runs: 0, balls: 0 },
    freeHitNext: false,
    thisOver: [],
    overRunsCharged: 0,
    balls: [],
    target: target || null,
    completed: false,
  };
}

export function createMatch(input) {
  const battingFirst =
    input.tossDecision === "bat" ? input.tossWinner : otherSide(input.tossWinner);
  const match = {
    id: uid(),
    teamA: input.teamA,
    teamB: input.teamB,
    format: input.format,
    overs: Number(input.overs) || 20,
    venue: input.venue || "",
    date: input.date || "",
    tossWinner: input.tossWinner,
    tossDecision: input.tossDecision,
    freeHit: input.freeHit !== false,
    status: "upcoming", // upcoming | live | completed
    phase: "setup", // setup | playing | inningsBreak | completed
    innings: [],
    currentInnings: 0,
    battingFirst,
    result: null,
    motm: "",
    history: [],
    createdAt: Date.now(),
  };
  match.innings.push(newInnings(match, battingFirst, null));
  return match;
}

function pushHistory(match) {
  const snapshot = clone(match);
  snapshot.history = [];
  match.history = [...(match.history || []), snapshot].slice(-300);
}

export function undo(match) {
  if (!match.history || match.history.length === 0) return match;
  const prev = clone(match.history[match.history.length - 1]);
  prev.history = match.history.slice(0, -1);
  return prev;
}

export function startInnings(match, striker, nonStriker, bowler) {
  const m = clone(match);
  pushHistory(m);
  let inn = currentInnings(m);
  if (m.phase === "inningsBreak") {
    const first = m.innings[0];
    inn = newInnings(m, otherSide(first.batting), first.score + 1);
    m.innings.push(inn);
    m.currentInnings = m.innings.length - 1;
  }
  inn.striker = striker;
  inn.nonStriker = nonStriker;
  inn.bowler = bowler;
  inn.battingStats[striker].batted = true;
  inn.battingStats[nonStriker].batted = true;
  if (!inn.bowlingStats[bowler]) inn.bowlingStats[bowler] = emptyBowler();
  m.status = "live";
  m.phase = "playing";
  return m;
}

export function chooseBowler(match, bowler) {
  const m = clone(match);
  pushHistory(m);
  const inn = currentInnings(m);
  inn.bowler = bowler;
  inn.needBowler = false;
  inn.thisOver = [];
  inn.overRunsCharged = 0;
  if (!inn.bowlingStats[bowler]) inn.bowlingStats[bowler] = emptyBowler();
  return m;
}

export function setFreeHit(match, enabled) {
  const m = clone(match);
  pushHistory(m);
  m.freeHit = !!enabled;
  const inn = currentInnings(m);
  if (inn && !enabled) inn.freeHitNext = false;
  return m;
}

export function setMotm(match, name) {
  const m = clone(match);
  m.motm = name;
  return m;
}

export function manualCorrection(match, { score, wickets, legalBalls }) {
  const m = clone(match);
  pushHistory(m);
  const inn = currentInnings(m);
  if (!inn) return m;
  if (Number.isFinite(score)) inn.score = Math.max(0, score);
  if (Number.isFinite(wickets)) inn.wickets = Math.max(0, wickets);
  if (Number.isFinite(legalBalls)) inn.legalBalls = Math.max(0, legalBalls);
  inn.balls.push({
    label: "✎",
    commentary: `Score manually corrected to ${inn.score}/${inn.wickets} (${oversText(inn.legalBalls)} ov).`,
    over: oversText(inn.legalBalls),
  });
  return m;
}

function dismissalText(type, bowler, fielder) {
  switch (type) {
    case "Bowled": return `b ${bowler}`;
    case "Caught": return fielder ? `c ${fielder} b ${bowler}` : `c & b ${bowler}`;
    case "LBW": return `lbw b ${bowler}`;
    case "Run Out": return fielder ? `run out (${fielder})` : "run out";
    case "Stumped": return fielder ? `st ${fielder} b ${bowler}` : `st b ${bowler}`;
    case "Hit Wicket": return `hit wicket b ${bowler}`;
    case "Retired Out": return "retired out";
    default: return type.toLowerCase();
  }
}

function endInnings(m, inn) {
  inn.completed = true;
  inn.freeHitNext = false;
  if (m.innings.length < 2) {
    m.phase = "inningsBreak";
    return;
  }
  // Second innings finished: decide the result.
  const battingTeam = teamOf(m, inn.batting);
  const bowlingTeam = teamOf(m, inn.bowling);
  const maxWickets = battingTeam.players.length - 1;
  let result;
  if (inn.score >= inn.target) {
    const wktsLeft = maxWickets - inn.wickets;
    result = {
      winner: inn.batting,
      text: `${battingTeam.name} won by ${wktsLeft} wicket${wktsLeft === 1 ? "" : "s"}`,
    };
  } else if (inn.score === inn.target - 1) {
    result = { winner: null, text: "Match tied" };
  } else {
    const margin = inn.target - 1 - inn.score;
    result = {
      winner: inn.bowling,
      text: `${bowlingTeam.name} won by ${margin} run${margin === 1 ? "" : "s"}`,
    };
  }
  m.result = result;
  m.status = "completed";
  m.phase = "completed";
}

// event: { type, runs, dismissal, dismissed, nextBatter, delivery, fielder }
//  type: run | wide | noball | bye | legbye | penalty | wicket
//  runs: bat runs (run/noball/wicket), additional runs (wide), extra runs (bye/legbye/penalty)
//  delivery (wicket only): legal | wide | noball
export function applyBall(match, event) {
  const m = clone(match);
  const inn = currentInnings(m);
  if (!inn || m.phase !== "playing" || inn.needBowler) return match;
  if (!inn.striker || !inn.bowler) return match;

  const wasFreeHit = m.freeHit && inn.freeHitNext;
  if (
    event.type === "wicket" &&
    wasFreeHit &&
    event.dismissal !== "Run Out"
  ) {
    return match; // Only a run out can dismiss a batter on a free hit.
  }

  pushHistory(m);

  const strikerName = inn.striker;
  const bowlerName = inn.bowler;
  const bat = inn.battingStats[strikerName];
  const bowl = inn.bowlingStats[bowlerName] || (inn.bowlingStats[bowlerName] = emptyBowler());
  const ballLabel = `${Math.floor(inn.legalBalls / 6)}.${(inn.legalBalls % 6) + 1}`;

  let teamRuns = 0;
  let label = "";
  let commentary = "";
  let rotate = false;
  const legal = isLegal(event);

  function creditBatRuns(runs) {
    bat.runs += runs;
    if (runs === 4) bat.fours += 1;
    if (runs === 6) bat.sixes += 1;
  }

  switch (event.type) {
    case "run": {
      const r = event.runs || 0;
      teamRuns = r;
      bat.balls += 1;
      creditBatRuns(r);
      bowl.runs += r;
      inn.overRunsCharged += r;
      rotate = r % 2 === 1;
      label = String(r);
      commentary = `${bowlerName} to ${strikerName}, ${r === 0 ? "no run" : r === 4 ? "FOUR" : r === 6 ? "SIX" : `${r} run${r === 1 ? "" : "s"}`}.`;
      break;
    }
    case "wide": {
      const extra = event.runs || 0; // runs run in addition to the wide itself
      teamRuns = 1 + extra;
      inn.extras.wide += teamRuns;
      bowl.runs += teamRuns;
      bowl.extras += teamRuns;
      inn.overRunsCharged += teamRuns;
      rotate = extra % 2 === 1;
      label = extra ? `${teamRuns}wd` : "wd";
      commentary = `${bowlerName} to ${strikerName}, wide${extra ? `, ${extra} more run${extra === 1 ? "" : "s"}` : ""}.`;
      break;
    }
    case "noball": {
      const r = event.runs || 0; // runs off the bat
      teamRuns = 1 + r;
      inn.extras.noball += 1;
      bat.balls += 1;
      creditBatRuns(r);
      bowl.runs += teamRuns;
      bowl.extras += 1;
      inn.overRunsCharged += teamRuns;
      rotate = r % 2 === 1;
      label = r ? `${r}nb` : "nb";
      commentary = `${bowlerName} to ${strikerName}, no ball${r ? `, ${r} run${r === 1 ? "" : "s"} off the bat` : ""}.${m.freeHit ? " Free hit coming up!" : ""}`;
      break;
    }
    case "bye":
    case "legbye": {
      const r = event.runs || 1;
      teamRuns = r;
      inn.extras[event.type] += r;
      bat.balls += 1;
      rotate = r % 2 === 1;
      label = `${r}${event.type === "bye" ? "b" : "lb"}`;
      commentary = `${bowlerName} to ${strikerName}, ${r} ${event.type === "bye" ? "bye" : "leg bye"}${r === 1 ? "" : "s"}.`;
      break;
    }
    case "penalty": {
      const r = event.runs || 5;
      teamRuns = r;
      inn.extras.penalty += r;
      label = `${r}p`;
      commentary = `${r} penalty run${r === 1 ? "" : "s"} awarded to ${teamOf(m, inn.batting).name}.`;
      break;
    }
    case "wicket": {
      const delivery = event.delivery || "legal";
      const r = event.runs || 0; // completed runs
      const dismissedName = event.dismissed || strikerName;
      if (delivery === "wide") {
        teamRuns = 1 + r;
        inn.extras.wide += teamRuns;
        bowl.runs += teamRuns;
        bowl.extras += teamRuns;
        inn.overRunsCharged += teamRuns;
      } else if (delivery === "noball") {
        teamRuns = 1 + r;
        inn.extras.noball += 1;
        bat.balls += 1;
        creditBatRuns(r);
        bowl.runs += teamRuns;
        bowl.extras += 1;
        inn.overRunsCharged += teamRuns;
      } else {
        teamRuns = r;
        bat.balls += 1;
        creditBatRuns(r);
        bowl.runs += r;
        inn.overRunsCharged += r;
      }
      inn.wickets += 1;
      const outBat = inn.battingStats[dismissedName];
      outBat.out = true;
      outBat.dismissal = dismissalText(event.dismissal, bowlerName, event.fielder);
      if (!["Run Out", "Retired Out"].includes(event.dismissal)) bowl.wickets += 1;
      label = r ? `${r}W` : "W";
      commentary = `${bowlerName} to ${strikerName}, OUT! ${dismissedName} ${outBat.dismissal}.${r ? ` ${r} run${r === 1 ? "" : "s"} completed.` : ""}`;
      // Work out which end the dismissed batter is at after completed runs,
      // then bring the next batter to that end.
      let strikerEnd = inn.striker;
      let nonStrikerEnd = inn.nonStriker;
      if (r % 2 === 1) [strikerEnd, nonStrikerEnd] = [nonStrikerEnd, strikerEnd];
      const maxWickets = teamOf(m, inn.batting).players.length - 1;
      const inningsOverByWickets = inn.wickets >= maxWickets;
      if (!inningsOverByWickets && event.nextBatter) {
        inn.battingStats[event.nextBatter].batted = true;
        if (strikerEnd === dismissedName) strikerEnd = event.nextBatter;
        else nonStrikerEnd = event.nextBatter;
      }
      inn.striker = strikerEnd;
      inn.nonStriker = nonStrikerEnd;
      rotate = false; // already handled above
      break;
    }
    default:
      return match;
  }

  inn.score += teamRuns;
  inn.extras.total =
    inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye + inn.extras.penalty;

  if (legal) {
    inn.legalBalls += 1;
    bowl.legalBalls += 1;
  }
  if (event.type !== "penalty") {
    inn.partnership.runs += teamRuns;
    if (legal || event.type === "noball" || (event.type === "wicket" && event.delivery === "noball")) {
      inn.partnership.balls += 1;
    }
  }
  if (event.type === "wicket") inn.partnership = { runs: 0, balls: 0 };

  if (rotate) [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];

  // Free-hit bookkeeping.
  if (m.freeHit) {
    if (event.type === "noball" || (event.type === "wicket" && event.delivery === "noball")) {
      inn.freeHitNext = true;
    } else if (event.type === "wide" || event.type === "penalty" ||
               (event.type === "wicket" && event.delivery === "wide")) {
      inn.freeHitNext = wasFreeHit; // carries over
    } else {
      inn.freeHitNext = false; // legal delivery consumes it
    }
  } else {
    inn.freeHitNext = false;
  }
  if (wasFreeHit && m.freeHit) commentary += " (free hit)";

  inn.thisOver.push(label);
  inn.balls.push({ label, commentary, over: ballLabel });

  // Innings / match end checks.
  const maxWickets = teamOf(m, inn.batting).players.length - 1;
  const oversDone = inn.legalBalls >= m.overs * 6;
  const allOut = inn.wickets >= maxWickets;
  const targetReached = inn.target && inn.score >= inn.target;
  if (oversDone || allOut || targetReached) {
    endInnings(m, inn);
    return m;
  }

  // Over completion.
  if (legal && inn.legalBalls % 6 === 0) {
    if (inn.overRunsCharged === 0) bowl.maidens += 1;
    inn.previousBowler = bowlerName;
    inn.needBowler = true;
    [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
  }

  return m;
}

function isLegal(event) {
  if (event.type === "wide" || event.type === "noball" || event.type === "penalty") return false;
  if (event.type === "wicket") return (event.delivery || "legal") === "legal";
  return true;
}

export function yetToBat(match, inn) {
  return teamOf(match, inn.batting).players.filter(
    (p) => !inn.battingStats[p]?.batted
  );
}

export function matchSummary(match) {
  const inn = currentInnings(match);
  if (!inn) return "";
  const batting = teamOf(match, inn.batting);
  return `${batting.name} ${inn.score}/${inn.wickets} (${oversText(inn.legalBalls)} ov)`;
}
