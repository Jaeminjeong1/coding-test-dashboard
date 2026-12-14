// 노션 DB와 속성 이름을 한곳에 모아 둔다.
// 노션에서 속성 이름을 바꾸면 여기만 고치면 된다.
export const CONFIG = {
  // 1주 차 월요일. 노션 "이번 주" 수식에도 같은 날짜가 들어 있으니 바꿀 때 함께 바꾼다.
  planStartDate: "2026-12-14",

  dataSources: {
    problems: "43647a32-d053-80a1-b7a3-000bdd8043ee", // 코테 문제 은행
    logs: "43647a32-d053-8018-aff7-000b6c881edc", // 풀이 기록
    algorithms: "43647a32-d053-802b-81b7-000bc8cd0f0c", // 알고리즘 대시보드
  },
  props: {
    // 코테 문제 은행
    problemTitle: "문제",
    algorithm: "대표 알고리즘", // 다중 선택, 문제당 최대 2개
    level: "난이도",
    commonLevel: "공통 난이도",
    platform: "플랫폼",
    week: "주차",
    status: "진행 상태",
    nextRetry: "다음 재풀이일", // 자동 기록: 가장 최근 풀이의 재풀이 기준일
    // 풀이 기록
    logProblem: "문제",
    logDate: "풀이 날짜",
    logResult: "풀이 결과",
    logMinutes: "소요 시간(분)",
    logRetryBase: "재풀이 기준일", // 재풀이 예정일이 있으면 그 날, 없으면 풀이 결과로 자동 계산
    logBlockers: "막힌 유형",
    // 알고리즘 대시보드
    algoTitle: "알고리즘",
    algoProblems: "문제 목록",
  },

  // 대시보드에 보여 줄 알고리즘 그룹. 배열 순서 = 중요도 순서.
  // members 는 노션 "대표 알고리즘" 선택지 이름. 어느 그룹에도 없는 선택지는 맨 끝 "기타"로 모인다.
  algorithmGroups: [
    { name: "구현·시뮬레이션", members: ["구현·시뮬레이션"] },
    { name: "DFS/BFS", members: ["그래프 탐색"] },
    { name: "완전탐색·백트래킹", members: ["완전탐색·백트래킹"] },
    { name: "이분 탐색", members: ["이분 탐색"] },
    { name: "자료구조", members: ["스택·큐", "힙·우선순위 큐"] },
    { name: "해시", members: ["해시"] },
    { name: "정렬", members: ["정렬"] },
    { name: "그리디", members: ["그리디"] },
    { name: "DP", members: ["동적 계획법"] },
    { name: "최단거리", members: ["그래프 최단경로·도달성"], lowPriority: true },
  ],
  otherGroup: "기타",

  statuses: { todo: "시작 전", doing: "진행 중", done: "완료" },
  // 풀이 결과 중 "혼자 풀었다"로 보는 값과 "도움을 받았다"로 보는 값
  independentResults: ["혼자 해결", "재풀이 통과"],
  helpedResults: ["힌트 후 해결", "해설 참고", "미해결"],

  // 갱신할 때 노션에 되돌려 쓰는 자동 정리
  sync: {
    // 풀이 기록이 있는 문제의 진행 상태: 가장 최근 결과가 혼자 해결·재풀이 통과면 완료, 아니면 진행 중
    status: true,
    // 알고리즘 대시보드의 문제 목록을 문제 은행의 대표 알고리즘과 맞춘다
    algorithmProblems: true,
    // 문제 은행의 다음 재풀이일을 가장 최근 풀이 기록의 재풀이 기준일로 맞춘다
    nextRetry: true,
  },
};
