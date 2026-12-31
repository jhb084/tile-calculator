# 타일 견적·로스율 자동 계산기

## 목표
작업자(B2B)용 웹 계산기. 정적 사이트로 배포한다.

## 스택
Vite + React + TypeScript, CSS Modules, Vitest. 백엔드 없음. 의존성은 최소로.

## 문서
- docs/SPEC.md : 화면과 기능
- docs/CALC_LOGIC.md : 계산식
- reference/calc.mjs : 검증된 기준 구현 (`node --test reference/calc.test.mjs`)
- data/defaults.json : 기본 계수

## 규칙
- 계산은 src/lib/calc.ts의 순수 함수로만 하고 UI와 분리한다.
- reference의 테스트 T1~T8을 Vitest로 옮겨 모두 통과시킨다. 기대값을 바꿔 통과시키지 않는다.
- reference/는 수정하지 않는다. 로직 오류를 발견하면 먼저 알려 달라.
- 계수는 data/defaults.json에서 읽고 화면에서 수정할 수 있게 한다.
- 화면 문구는 한국어. 결과에 "추정치" 안내를 표시한다.

## 완료 기준
`npm run test`, `npm run build` 성공, 360px 화면에서 가로 스크롤 없음, 인쇄 미리보기에서 견적서만 출력.
