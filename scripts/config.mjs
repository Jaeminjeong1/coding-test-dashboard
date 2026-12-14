// 노션 DB와 속성 이름을 한곳에 모아 둔다.
// 노션에서 속성 이름을 바꾸면 여기만 고치면 된다.
export const CONFIG = {
  dataSources: {
    problems: "43647a32-d053-80a1-b7a3-000bdd8043ee", // 코테 문제 은행
    logs: "43647a32-d053-8018-aff7-000b6c881edc", // 풀이 기록
  },
  props: {
    // 코테 문제 은행
    problemTitle: "문제",
    algorithm: "대표 알고리즘",
    level: "난이도",
    commonLevel: "공통 난이도",
    platform: "플랫폼",
    week: "주차",
    status: "진행 상태",
    // 풀이 기록
    logProblem: "문제",
    logDate: "풀이 날짜",
    logResult: "풀이 결과",
    logMinutes: "소요 시간(분)",
    logRetryDate: "재풀이 예정일",
    logBlockers: "막힌 유형",
  },
  doneStatus: "완료",
  inProgressStatus: "진행 중",
  // 풀이 결과 중 "혼자 풀었다"로 보는 값과 "도움을 받았다"로 보는 값
  independentResults: ["혼자 해결", "재풀이 통과"],
  helpedResults: ["힌트 후 해결", "해설 참고", "미해결"],
};
