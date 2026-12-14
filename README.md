# 코테 대시보드

노션 "코테 공부" 페이지의 문제 은행·풀이 기록을 읽어 차트로 보여 주는 정적 페이지예요.
GitHub Actions가 매일 13시·18시·23시(KST)에 노션을 읽어 `site/data.json`을 만들고 GitHub Pages로 배포해요.

- 노션 속성 이름이 바뀌면 `scripts/config.mjs`만 고치면 돼요.
- 공개 파일에는 집계 숫자와 문제 이름만 들어가요. 막힌 이유·핵심 아이디어·코드 링크는 담지 않아요.
- 바로 갱신하려면 Actions 탭 → "대시보드 갱신" → Run workflow.
- 노션 열마다 일부만 임베드하려면 `?only=kpi`, `?only=donut,progress`, `?only=weak,heat` 처럼 붙여요. `?theme=light|dark`로 테마를 고정할 수 있어요.

로컬 실행: `.env`에 `NOTION_TOKEN=` 을 넣고 `node --env-file=.env scripts/build.mjs`
