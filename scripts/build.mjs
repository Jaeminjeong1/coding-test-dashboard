// 노션 코테 DB를 읽어 (1) 진행 상태·문제 목록을 자동 정리하고 (2) site/data.json 으로 집계한다.
// 공개되는 파일이므로 메모성 텍스트(막힌 이유, 핵심 아이디어, 코드 링크)는 담지 않는다.
import { writeFile, mkdir } from "node:fs/promises";
import { CONFIG } from "./config.mjs";
import { queryAll, updatePage, text, select, multi, num, date, relIds, formulaStr } from "./notion.mjs";

const P = CONFIG.props;
const S = CONFIG.statuses;
const DRY = process.argv.includes("--dry-run"); // 노션에 쓰지 않고 바뀔 내용만 출력

// ---- 한국 시간 기준 날짜 ----
const KST_MS = 9 * 60 * 60 * 1000;
const todayKst = () => new Date(Date.now() + KST_MS).toISOString().slice(0, 10);
const addDays = (iso, d) => new Date(Date.parse(iso) + d * 86400000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const mondayOf = (iso) => addDays(iso, -((new Date(iso).getUTCDay() + 6) % 7));
const weekNo = (w) => parseInt(w, 10) || 0;

const isIndependent = (r) => CONFIG.independentResults.includes(r);
const needsHelp = (r) => CONFIG.helpedResults.includes(r);

async function main() {
  const [bankRows, logRows, algoRows] = await Promise.all([
    queryAll(CONFIG.dataSources.problems),
    queryAll(CONFIG.dataSources.logs),
    queryAll(CONFIG.dataSources.algorithms),
  ]);

  const problems = bankRows.map((r) => ({
    id: r.id,
    title: text(r, P.problemTitle),
    algorithms: multi(r, P.algorithm),
    level: select(r, P.level),
    commonLevel: formulaStr(r, P.commonLevel),
    platform: select(r, P.platform),
    week: select(r, P.week),
    status: select(r, P.status),
    nextRetry: date(r, P.nextRetry),
  }));
  const byId = new Map(problems.map((p) => [p.id, p]));

  // 문제와 연결되고 풀이 날짜가 있는 기록만 쓴다 (작성법 예시 행 제외)
  const logs = logRows
    .map((r) => ({
      problem: byId.get(relIds(r, P.logProblem)[0]) ?? null,
      date: date(r, P.logDate),
      edited: r.last_edited_time,
      result: select(r, P.logResult),
      minutes: num(r, P.logMinutes),
      retryDate: date(r, P.logRetryBase),
      blockers: multi(r, P.logBlockers),
    }))
    .filter((l) => l.problem && l.date);

  // 문제별 가장 최근 기록 (같은 날이면 나중에 고친 기록)
  const latestByProblem = new Map();
  for (const l of logs) {
    const prev = latestByProblem.get(l.problem.id);
    if (!prev || l.date > prev.date || (l.date === prev.date && l.edited > prev.edited)) {
      latestByProblem.set(l.problem.id, l);
    }
  }

  // ---- 1. 노션 자동 정리 ----
  let writes = 0;
  if (CONFIG.sync.status) {
    for (const [pid, l] of latestByProblem) {
      const p = byId.get(pid);
      const want = l.result && isIndependent(l.result) ? S.done : S.doing;
      if (p.status !== want) {
        console.log(`진행 상태: ${p.title} ${p.status} → ${want}`);
        if (!DRY) await updatePage(pid, { [P.status]: { status: { name: want } } });
        p.status = want;
        writes++;
      }
    }
  }
  if (CONFIG.sync.nextRetry) {
    for (const [pid, l] of latestByProblem) {
      const p = byId.get(pid);
      if (p.nextRetry !== l.retryDate) {
        console.log(`다음 재풀이일: ${p.title} ${p.nextRetry ?? "없음"} → ${l.retryDate ?? "없음"}`);
        if (!DRY) await updatePage(pid, { [P.nextRetry]: { date: l.retryDate ? { start: l.retryDate } : null } });
        p.nextRetry = l.retryDate;
        writes++;
      }
    }
  }
  if (CONFIG.sync.algorithmProblems) {
    for (const a of algoRows) {
      const name = text(a, P.algoTitle);
      const want = problems.filter((p) => p.algorithms.includes(name)).map((p) => p.id);
      const have = relIds(a, P.algoProblems);
      const same = want.length === have.length && want.every((id) => have.includes(id));
      if (!same) {
        console.log(`문제 목록: ${name} ${have.length}개 → ${want.length}개`);
        if (!DRY) await updatePage(a.id, { [P.algoProblems]: { relation: want.map((id) => ({ id })) } });
        writes++;
      }
    }
  }

  // ---- 2. 집계 ----
  const today = todayKst();
  const isDone = (p) => p.status === S.done;
  const graded = logs.filter((l) => l.result);

  // 주차별 계획
  const currentWeek = Math.floor(daysBetween(CONFIG.planStartDate, today) / 7) + 1;
  const weeks = [...new Set(problems.map((p) => p.week).filter(Boolean))]
    .sort((a, b) => weekNo(a) - weekNo(b))
    .map((w) => {
      const ps = problems.filter((p) => p.week === w);
      return {
        name: w,
        no: weekNo(w),
        total: ps.length,
        done: ps.filter(isDone).length,
        doing: ps.filter((p) => p.status === S.doing).length,
      };
    });
  const thisWeekPlan = weeks.find((w) => w.no === currentWeek) ?? null;
  const overdue = problems.filter((p) => weekNo(p.week) < currentWeek && !isDone(p)).length;

  // 재풀이: 문제별 가장 최근 기록의 재풀이 기준일이 오늘 이전이면 대상
  const retryDue = [...latestByProblem.values()]
    .filter((l) => l.retryDate && l.retryDate <= today)
    .sort((a, b) => a.retryDate.localeCompare(b.retryDate))
    .map((l) => ({ title: l.problem.title, retryDate: l.retryDate, result: l.result }));

  // 알고리즘 그룹 (한 문제가 두 그룹에 속하면 양쪽에 모두 센다)
  const groupOf = (algo) =>
    CONFIG.algorithmGroups.find((g) => g.members.includes(algo))?.name ?? CONFIG.otherGroup;
  const groupsOf = (p) => [...new Set(p.algorithms.map(groupOf))];
  const groups = [...CONFIG.algorithmGroups, { name: CONFIG.otherGroup, members: [] }];
  const byAlgorithm = groups
    .map((g, i) => {
      const ps = problems.filter((p) => groupsOf(p).includes(g.name));
      const ls = graded.filter((l) => groupsOf(l.problem).includes(g.name));
      const helped = ls.filter((l) => needsHelp(l.result)).length;
      return {
        name: g.name,
        rank: i + 1,
        lowPriority: Boolean(g.lowPriority),
        members: [...new Set(ps.flatMap((p) => p.algorithms).filter((a) => groupOf(a) === g.name))],
        total: ps.length,
        done: ps.filter(isDone).length,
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

  const weekStart = mondayOf(today);
  const timed = logs.filter((l) => typeof l.minutes === "number");
  const data = {
    generatedAt: new Date().toISOString(),
    today,
    summary: {
      total: problems.length,
      done: problems.filter(isDone).length,
      inProgress: problems.filter((p) => p.status === S.doing).length,
      currentWeek,
      thisWeekPlan,
      overdue,
      solvesThisWeek: logs.filter((l) => l.date >= weekStart && l.date <= today).length,
      totalSolves: logs.length,
      independentRate: graded.length
        ? Math.round((graded.filter((l) => isIndependent(l.result)).length / graded.length) * 100)
        : null,
      avgMinutes: timed.length ? Math.round(timed.reduce((s, l) => s + l.minutes, 0) / timed.length) : null,
      retryDueCount: retryDue.length,
    },
    weeks,
    byAlgorithm,
    blockers,
    retryDue: retryDue.slice(0, 5),
    heatmap,
  };

  await mkdir(new URL("../site/", import.meta.url), { recursive: true });
  await writeFile(new URL("../site/data.json", import.meta.url), JSON.stringify(data, null, 2) + "\n");
  console.log(
    `data.json 생성: 문제 ${problems.length}개, 풀이 기록 ${logs.length}건, 완료 ${data.summary.done}개, ` +
      `${currentWeek}주 차, 노션 정리 ${writes}건${DRY ? "(미적용)" : ""} (기준일 ${today})`,
  );
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
