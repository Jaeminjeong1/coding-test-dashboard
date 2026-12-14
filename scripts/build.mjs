// 노션 코테 DB를 읽어 site/data.json 으로 집계한다.
// 공개되는 파일이므로 메모성 텍스트(막힌 이유, 핵심 아이디어, 코드 링크)는 담지 않는다.
import { writeFile, mkdir } from "node:fs/promises";
import { CONFIG } from "./config.mjs";

const TOKEN = process.env.NOTION_TOKEN;
if (!TOKEN) {
  console.error("NOTION_TOKEN 환경변수가 없습니다.");
  process.exit(1);
}

const API = "https://api.notion.com/v1";
const HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  "Notion-Version": "2025-09-03",
  "Content-Type": "application/json",
};

async function queryAll(dataSourceId) {
  const rows = [];
  let cursor;
  do {
    const res = await fetch(`${API}/data_sources/${dataSourceId}/query`, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
    });
    if (!res.ok) throw new Error(`노션 조회 실패 ${res.status}: ${await res.text()}`);
    const body = await res.json();
    rows.push(...body.results);
    cursor = body.has_more ? body.next_cursor : undefined;
  } while (cursor);
  return rows;
}

// ---- 속성 읽기 도우미 (속성이 없거나 비어 있으면 null) ----
const prop = (row, name) => row.properties?.[name];
const text = (row, name) => {
  const p = prop(row, name);
  if (!p) return null;
  const arr = p[p.type];
  return Array.isArray(arr) ? arr.map((t) => t.plain_text).join("").trim() || null : null;
};
const select = (row, name) => {
  const p = prop(row, name);
  return p?.[p.type]?.name ?? null; // select, status
};
const multi = (row, name) => prop(row, name)?.multi_select?.map((o) => o.name) ?? [];
const num = (row, name) => prop(row, name)?.number ?? null;
const date = (row, name) => prop(row, name)?.date?.start?.slice(0, 10) ?? null;
const relIds = (row, name) => prop(row, name)?.relation?.map((r) => r.id) ?? [];
const formulaStr = (row, name) => {
  const f = prop(row, name)?.formula;
  return f ? (f[f.type] ?? null) : null;
};

// ---- 한국 시간 기준 날짜 ----
const KST_MS = 9 * 60 * 60 * 1000;
const todayKst = () => new Date(Date.now() + KST_MS).toISOString().slice(0, 10);
const addDays = (iso, d) => new Date(Date.parse(iso) + d * 86400000).toISOString().slice(0, 10);
const mondayOf = (iso) => {
  const day = new Date(iso).getUTCDay(); // 0=일
  return addDays(iso, -((day + 6) % 7));
};

async function main() {
  const P = CONFIG.props;
  const [bankRows, logRows] = await Promise.all([
    queryAll(CONFIG.dataSources.problems),
    queryAll(CONFIG.dataSources.logs),
  ]);

  const problems = bankRows.map((r) => ({
    id: r.id,
    title: text(r, P.problemTitle),
    algorithm: select(r, P.algorithm),
    level: select(r, P.level),
    commonLevel: formulaStr(r, P.commonLevel),
    platform: select(r, P.platform),
    week: select(r, P.week),
    status: select(r, P.status),
  }));
  const byId = new Map(problems.map((p) => [p.id, p]));

  // 문제와 연결되고 풀이 날짜가 있는 기록만 통계에 쓴다 (작성법 예시 행 제외)
  const logs = logRows
    .map((r) => ({
      problem: byId.get(relIds(r, P.logProblem)[0]) ?? null,
      date: date(r, P.logDate),
      result: select(r, P.logResult),
      minutes: num(r, P.logMinutes),
      retryDate: date(r, P.logRetryDate),
      blockers: multi(r, P.logBlockers),
    }))
    .filter((l) => l.problem && l.date);

  const today = todayKst();
  const isIndependent = (r) => CONFIG.independentResults.includes(r);
  const needsHelp = (r) => CONFIG.helpedResults.includes(r);

  // 요약 지표
  const done = problems.filter((p) => p.status === CONFIG.doneStatus).length;
  const inProgress = problems.filter((p) => p.status === CONFIG.inProgressStatus).length;
  const weekStart = mondayOf(today);
  const thisWeek = logs.filter((l) => l.date >= weekStart && l.date <= today).length;
  const graded = logs.filter((l) => l.result);
  const independentRate = graded.length
    ? Math.round((graded.filter((l) => isIndependent(l.result)).length / graded.length) * 100)
    : null;
  const timed = logs.filter((l) => typeof l.minutes === "number");
  const avgMinutes = timed.length
    ? Math.round(timed.reduce((s, l) => s + l.minutes, 0) / timed.length)
    : null;

  // 재풀이: 문제별 가장 최근 기록의 재풀이 예정일이 오늘 이전이면 대상
  const latestByProblem = new Map();
  for (const l of logs) {
    const prev = latestByProblem.get(l.problem.id);
    if (!prev || l.date > prev.date) latestByProblem.set(l.problem.id, l);
  }
  const retryDue = [...latestByProblem.values()]
    .filter((l) => l.retryDate && l.retryDate <= today)
    .sort((a, b) => a.retryDate.localeCompare(b.retryDate))
    .map((l) => ({ title: l.problem.title, algorithm: l.problem.algorithm, retryDate: l.retryDate }));

  // 알고리즘 그룹별 진척과 약점 (config 의 중요도 순서 유지)
  const groupOf = (algo) =>
    CONFIG.algorithmGroups.find((g) => g.members.includes(algo))?.name ?? CONFIG.otherGroup;
  const groups = [...CONFIG.algorithmGroups, { name: CONFIG.otherGroup, members: [] }];
  const byAlgorithm = groups
    .map((g, i) => {
      const ps = problems.filter((p) => p.algorithm && groupOf(p.algorithm) === g.name);
      const ls = graded.filter((l) => l.problem.algorithm && groupOf(l.problem.algorithm) === g.name);
      const helped = ls.filter((l) => needsHelp(l.result)).length;
      return {
        name: g.name,
        rank: i + 1,
        lowPriority: Boolean(g.lowPriority),
        members: [...new Set(ps.map((p) => p.algorithm))],
        total: ps.length,
        done: ps.filter((p) => p.status === CONFIG.doneStatus).length,
        attempts: ls.length,
        helped,
        helpedRate: ls.length ? Math.round((helped / ls.length) * 100) : null,
      };
    })
    .filter((g) => g.name !== CONFIG.otherGroup || g.total > 0);

  const blockerCounts = {};
  for (const l of logs) for (const b of l.blockers) blockerCounts[b] = (blockerCounts[b] ?? 0) + 1;
  const blockers = Object.entries(blockerCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // 최근 16주 일별 풀이 수 (월요일 시작)
  const start = addDays(mondayOf(today), -7 * 15);
  const perDay = {};
  for (const l of logs) if (l.date >= start) perDay[l.date] = (perDay[l.date] ?? 0) + 1;
  const heatmap = [];
  for (let d = start; d <= today; d = addDays(d, 1)) heatmap.push({ date: d, count: perDay[d] ?? 0 });

  const countBy = (key) => {
    const out = {};
    for (const p of problems) if (p[key]) out[p[key]] = (out[p[key]] ?? 0) + 1;
    return out;
  };
  const weeks = [...new Set(problems.map((p) => p.week).filter(Boolean))]
    .sort((a, b) => parseInt(a) - parseInt(b))
    .map((w) => {
      const ps = problems.filter((p) => p.week === w);
      return { name: w, total: ps.length, done: ps.filter((p) => p.status === CONFIG.doneStatus).length };
    });

  const data = {
    generatedAt: new Date().toISOString(),
    today,
    summary: {
      total: problems.length,
      done,
      inProgress,
      thisWeek,
      totalSolves: logs.length,
      independentRate,
      avgMinutes,
      retryDueCount: retryDue.length,
    },
    byAlgorithm,
    blockers,
    retryDue: retryDue.slice(0, 5),
    heatmap,
    byPlatform: countBy("platform"),
    byCommonLevel: countBy("commonLevel"),
    weeks,
  };

  await mkdir(new URL("../site/", import.meta.url), { recursive: true });
  await writeFile(new URL("../site/data.json", import.meta.url), JSON.stringify(data, null, 2) + "\n");
  console.log(
    `data.json 생성: 문제 ${problems.length}개, 풀이 기록 ${logs.length}건, 완료 ${done}개 (기준일 ${today})`,
  );
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
