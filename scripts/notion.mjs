// 노션 API 호출과 속성 읽기 도우미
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function notion(method, path, body) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(API + path, {
      method,
      headers: HEADERS,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 429 && attempt < 5) {
      await sleep(Number(res.headers.get("retry-after") ?? 1) * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`노션 ${method} ${path} 실패 ${res.status}: ${await res.text()}`);
    return res.json();
  }
}

export async function queryAll(dataSourceId) {
  const rows = [];
  let cursor;
  do {
    const body = await notion("POST", `/data_sources/${dataSourceId}/query`, {
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {}),
    });
    rows.push(...body.results);
    cursor = body.has_more ? body.next_cursor : undefined;
  } while (cursor);
  return rows;
}

// 쓰기 요청은 초당 3회 제한을 넘지 않게 천천히 보낸다
export async function updatePage(pageId, properties) {
  await notion("PATCH", `/pages/${pageId}`, { properties });
  await sleep(350);
}

// ---- 속성 읽기 (속성이 없거나 비어 있으면 null / 빈 배열) ----
const prop = (row, name) => row.properties?.[name];
export const text = (row, name) => {
  const p = prop(row, name);
  const arr = p?.[p.type];
  return Array.isArray(arr) ? arr.map((t) => t.plain_text).join("").trim() || null : null;
};
export const select = (row, name) => {
  const p = prop(row, name);
  return p?.[p.type]?.name ?? null; // select, status
};
export const multi = (row, name) => prop(row, name)?.multi_select?.map((o) => o.name) ?? [];
export const num = (row, name) => prop(row, name)?.number ?? null;
export const date = (row, name) => {
  const p = prop(row, name);
  const d = p?.type === "formula" ? p.formula.date : p?.date;
  return d?.start?.slice(0, 10) ?? null;
};
export const relIds = (row, name) => prop(row, name)?.relation?.map((r) => r.id) ?? [];
export const formulaStr = (row, name) => {
  const f = prop(row, name)?.formula;
  return f ? (f[f.type] ?? null) : null;
};
