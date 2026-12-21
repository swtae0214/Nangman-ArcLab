# Bluprif 홈페이지 리디자인 핸드오프

| 경로 | 내용 |
|---|---|
| `PROMPT.md` | Claude Code에 붙여넣을 프롬프트 |
| `reference/home-mockup.html` | 동작하는 목업(브라우저로 열어 스크롤해 보세요). 구현이 아니라 **참고용** |
| `reference/screens/` | 데스크톱(1440)·모바일(390) 기준 화면 캡처 |
| `tokens/design-tokens.css` | Tailwind v4 `@theme` 토큰(색·폰트·반경) |
| `assets/logo-mark.svg`, `favicon.svg` | B 마크(청사진 B) |
| `assets/editor-screenshot.jpg` | **임시** 에디터 캡처(760px, 구 브랜딩). 교체 필요 |
| `data/rules.json` | 검증 규칙 14개 목업 데이터. **설명 문구는 임시 요약**이라 실제 규칙 정의를 우선 사용 |

## 사용 순서
1. 이 폴더를 레포의 `docs/home-redesign/`로 복사
2. 새 스크린샷을 `assets/editor-screenshot.jpg` 자리에 교체(가능하면 2x 해상도)
3. `PROMPT.md`의 `---` 사이 내용을 Claude Code에 붙여넣기

## 아직 확정되지 않은 것
- 최종 제품 이름(Bluprif 가정). 코드에서는 상수 한 곳만 바꾸면 되게 요청해 두었어요.
- 에디터 강조색(현재 인디고 #364FC7)을 홈의 블루(#5B9DFF 계열)와 맞출지
- `bluprif.nangman.cloud` 사용에 대한 팀 확인과 DNS/인증서, 기존 `archlab.nangman.cloud` 리다이렉트
