# Claude Code에 붙여넣을 프롬프트

> 이 폴더(`bluprif-home/`)를 레포 루트의 `docs/home-redesign/`에 복사한 뒤, 아래 `---` 사이의 내용을 그대로 붙여넣으세요.

---

## 목표
랜딩(홈) 페이지를 `docs/home-redesign/reference/home-mockup.html` 목업과 같은 모습과 동작으로 Next.js(App Router) + Tailwind v4 코드로 옮겨 주세요.
목업은 **시각·동작 참고용**이에요. HTML을 그대로 붙여넣지 말고, 이 레포의 구조와 컨벤션에 맞는 컴포넌트로 다시 만들어 주세요.

## 0단계: 코드를 쓰기 전에 먼저 조사하고 보고해 주세요
아래를 확인해서 짧게 보고한 뒤 구현을 시작하세요. (보고 후 멈추지 않아도 돼요. 단, 아래 ⚠️ 항목에서 막히면 멈추고 물어봐 주세요.)
1. 현재 홈 페이지 파일 위치, 라우팅 구조, 전역 스타일(`globals.css`) 위치, Tailwind v4 설정 방식
2. 검증 규칙 14개가 정의된 곳이 있는지. **있다면 `data/rules.json`을 복사하지 말고 실제 정의를 import해서 쓰세요.** (rules.json의 설명 문구는 제가 규칙 이름만 보고 쓴 임시 요약이에요.)
3. 제품 이름 "ArchLab"이 쓰이는 모든 위치(UI 문구, metadata, README, 패키지명 등) 목록
4. 에디터 화면(캔버스)이 홈과 같은 앱 안에 있는지, 별도 라우트인지, "시작하기"가 이동할 경로

## 디자인 기준
- 참고 파일: `reference/home-mockup.html` (브라우저로 열면 스크롤 애니메이션까지 볼 수 있어요), `reference/screens/*.png` (데스크톱 1440px / 모바일 390px 기준 화면)
- 토큰: `tokens/design-tokens.css`를 Tailwind v4 `@theme`에 합쳐 주세요. 색을 하드코딩하지 말고 토큰(`bg-bg`, `text-accent` 등)으로 쓰세요.
- 강조색은 청사진 블루 `--color-accent`(#5B9DFF) **하나**예요. 주황(`--color-team`)은 "Nangman Infra" 글자에만 써요. 그 외 곳에 쓰지 마세요.
- 폰트: `next/font/google`로 Noto Sans KR + JetBrains Mono (CSS 변수로 연결). 외부 `<link>` 금지.
- 이모지·그라디언트 텍스트·유리 효과·보라/인디고 계열은 쓰지 않아요. (목업에 없는 장식 추가 금지)

## 페이지 구성 (위에서 아래로)
1. **Header** (sticky): 상단 진행 바, 로고(`assets/logo-mark.svg` + 제품명 + 그 아래 작은 글씨 `by Seongwoo · Nangman Infra`), 내비(사용 방법 / 검증 규칙 / 계산 기준 / GitHub 아이콘 / 시작하기 버튼). 모바일(≤980px)에서는 시작하기 버튼과 로고만 남겨요.
2. **Hero**: 터미널풍 한 줄(`$ <제품명 소문자> --learn aws`, 깜빡이는 커서), H1 "AWS 구성도를 그리면 **비용**과 **약점**이 바로 보여요", 설명, 버튼 2개, 작은 안내문, 오른쪽에 애니메이션 SVG 다이어그램(요청 점이 경로를 따라 이동) + 떠 있는 칩 2개("월 $1,892.10 이상" 카운트업 / "확인할 점 1").
3. **Scrollytelling (`#how`)**: 왼쪽에 4개 단계 글, 오른쪽에 sticky 창(샘플 3-Tier 아키텍처). 단계마다 창 안의 다이어그램 강조와 오른쪽 패널(컴포넌트 팔레트 → 비용 → 시뮬레이션 → 정적 검증)이 바뀌어요.
4. **EditorShowcase**: 실제 에디터 스크린샷이 스크롤에 따라 기울어진 상태(rotateX 16°, scale .9)에서 정면으로 펴지는 효과.
5. **VoyageBand**: "그대의 항해 위에 **낭만**의 돛을 올리며" — 스크롤에 따라 단어가 하나씩 밝아지고 "낭만"만 주황색. 아래에 물결 SVG가 천천히 흘러요.
6. **RulesSection (`#rules`)**: 심각도 칩(전체/심각/경고/정보), 카테고리 칩, 검색, 그룹별 카드(클릭하면 펼침, 등장 시 순차 reveal).
7. **NoticeSection (`#notice`)**: "숫자는 이렇게 계산해요" 카드 3개(하한값 / 가격 기준 / 무료 제공량).
8. **FinalCta**: "내 설계도 점검해 볼까요?" + 버튼. 푸터는 **없어요**(의도적으로 뺐어요).

## 꼭 지켜야 하는 동작
- **Scrollytelling 단계 선택은 IntersectionObserver를 쓰지 마세요.** 이전 버전에서 위→아래로 스크롤할 때 창과 글이 어긋나는 버그가 있었어요. 규칙은 이거예요: *각 단계의 `h3` 중심 y ≤ `viewportHeight × 0.72`를 만족하는 마지막 단계가 활성.* (`.sc-grid`가 화면에 보일 때만 계산, rAF로 스로틀.) 모바일(≤980px)에서는 창이 상단에 sticky로 붙고 글이 그 아래로 지나가므로, 기준선을 `stageBottom + (vh - stageBottom) × 0.8`로 바꿔요. 목업 JS의 `pickStep()`을 그대로 참고하세요.
- 아래→위, 위→아래 **양방향 단계 일치**가 성공 기준이에요. (아래 검증 참고)
- `prefers-reduced-motion: reduce`이면 모든 애니메이션(요청 점, 카운트업, 커서, 틸트, 단어 reveal, 물결)을 끄고 최종 상태로 보여 주세요.
- 인터랙션이 필요한 부분만 `"use client"`로 분리하고, 나머지(Header 정적 부분, Notice, FinalCta)는 서버 컴포넌트로 두세요. SSR/hydration 불일치(예: `window` 접근, 랜덤값) 없게 해 주세요.
- 접근성: 규칙 카드는 `<button aria-expanded aria-controls>`, 칩은 `aria-pressed`, 검색창은 `label`, 장식 SVG는 `aria-hidden`, 포커스 링 유지. 본문 대비 4.5:1 이상.
- Hero 다이어그램과 Scrolly 다이어그램은 `NODES`/`EDGES` 데이터 배열로 렌더링하는 컴포넌트 하나를 공유하세요(목업에서는 복붙되어 있어요).

## 제품 이름 처리
- 이름은 `siteConfig`(예: `src/config/site.ts`)의 **상수 한 곳**에서만 정의하세요: `name`, `nameLower`, `tagline`, `author`, `team`, `githubUrl`, `appUrl`. 컴포넌트에서 문자열로 직접 쓰지 마세요.
- 목업은 임시로 **Bluprif**를 써요. 최종 이름은 아직 확정 전이라, 상수만 바꾸면 되도록 해 주세요.
- 0단계에서 찾은 다른 "ArchLab" 위치는 **보고만** 하고, 엔진/시뮬레이션/검증 로직과 저장 데이터 키·API 경로는 **건드리지 마세요.**
- `metadata`(title, description, openGraph), `app/icon.svg`(= `assets/favicon.svg`)도 설정해 주세요.

## 이미지·자산
- `assets/editor-screenshot.jpg`는 **임시 저수해상도(760px) 캡처**이고 예전 브랜딩이 보여요. 레이아웃 확인용으로만 쓰고, `public/`에 넣을 때 파일명을 `editor-screenshot.png`로 두고 **교체 필요**라고 TODO 주석을 남겨 주세요. `next/image`로 `width/height/alt`를 지정하세요.
- 이미지/폰트 외 외부 리소스 로드 금지.

## 하지 말 것
- 목업에 없는 섹션 추가(푸터, "만든 사람", 팀원 목록, 후기, 가격 등) 금지
- 새 UI 라이브러리/애니메이션 라이브러리(framer-motion 등) 추가 금지. 필요하면 먼저 이유를 설명하고 물어보세요. (CSS + 작은 훅으로 충분해요)
- 임의로 문구를 바꾸지 마세요. 문구는 목업 그대로예요.
- 비용·시뮬레이션 숫자는 목업의 값이 **예시**예요. "예시 값" 표기를 유지하세요.

## ⚠️ 막히면 멈추고 물어볼 것
- 규칙 14개의 실제 정의가 있는데 ID/심각도/카테고리가 `rules.json`과 다를 때 (어느 쪽이 맞는지)
- "시작하기"가 갈 경로를 찾지 못했을 때
- Tailwind 설정이 v4 CSS-first가 아닐 때

## 검증 (완료 조건)
1. `typecheck`, `lint`, `build`가 통과.
2. Playwright로 1440×900과 390×844에서 스크린샷을 찍어 `reference/screens/`의 해당 이미지와 나란히 비교하고, 눈에 띄는 차이를 목록으로 보고해 주세요.
3. 스크롤 동기화 테스트: 1440×900에서 `#how` 구간을 150px 단위로 아래로 → 위로 스크롤하면서 활성 단계 번호를 기록해, **같은 스크롤 위치에서 방향과 관계없이 같은 단계**인지 표로 보여 주세요.
4. 390px 폭에서 가로 스크롤이 생기지 않는지(`document.documentElement.scrollWidth === 390`) 확인.
5. `prefers-reduced-motion` 에뮬레이션에서 움직임이 없는지 확인.
6. 마지막에 **"실제 값으로 교체해야 하는 자리표시자" 목록**을 정리해 주세요: 작성자 링크, 규칙 설명 문구, 에디터 스크린샷, 시뮬레이션 예시 값, 도메인/OG 이미지, GitHub URL.

작업은 한 번에 끝내지 말고 (1) 토큰·레이아웃·Header/Hero → (2) Scrolly·EditorShowcase → (3) Voyage·Rules·Notice·CTA → (4) 검증, 이 순서로 커밋을 나눠 주세요.

---
