# Feasibility Checker MCP

설계·아키텍처가 실제로 **가능한지** 코딩 시작 전에 확인해주는 Claude Code용 MCP 서버.

## 뭘 하나

설계를 한 줄 넣으면 → GitHub·이슈·웹을 뒤져서 → **가능 / 조건부 / 불가능** 판정 + 근거 + 우회법을 돌려줌.

```
입력:  "Notion API로 특정 블록 실시간 구독하고 싶다"
출력:  판정: 조건부
       근거: 공식 realtime 없음. 폴링 우회 repo 3개, 이슈 2개("no native webhook")
       우회: [repo 링크], [폴링 패턴]  (라벨: ✅ 합법)
```

## 왜 만드나

Claude Code는 "공식·합법 경로"는 잘 알지만, 개발자들이 실제로 쓰는 **비공식 API·우회법**은 잘 모름. 문서에 없고 커뮤니티에 흩어져 있어서. 이 툴이 그 갭을 메움.

## 우회법 라벨 (거부 안 함, 정보만 줌)

| 라벨 | 예 | 동작 |
|---|---|---|
| ✅ 합법 | 헤더 스푸핑, 공개 스크래핑, undocumented 공개 API | 그냥 제공 |
| ⚠️ ToS위반 | ToS 금지 스크래핑, 자동화 금지 우회 | 제공 + "밴 리스크" 고지 |
| 🔴 법적위험 | 인증 우회, DRM, 비공개 데이터 | 제공 + "CFAA/DMCA 소지" 고지 |

툴은 정보 제공자지 검열자 아님. 판단은 유저 몫.

## 검색 소스 (병렬)

| 소스 | 기본 | 무엇 |
|---|---|---|
| 🐙 GitHub repos | ON | 유사 구현 (별점순 + 최신순) |
| 🐙 GitHub issues | ON | 제약·우회 언급 ("no webhook", "use X instead") |
| 📚 Stack Overflow | ON | 우회법·가능성 Q&A |
| 🟡 Hacker News | ON | 런칭·폐기 뉴스 |
| ▶️ YouTube | **OFF** | 튜토리얼 (opt-in, yt-dlp 필요) |
| 🌐 Web (Brave) | key 있으면 | 블로그·문서 |

**YouTube 켜기:** 플러그인 `.env`에 `ENABLE_YOUTUBE=1` (yt-dlp가 PATH에 있어야 함). 끄려면 지우거나 `0`.

깊은 코드 분석은 안 함 - **힌트 + 링크만** 준다. 실제 구현은 호스트 Claude가 링크를 따라가 확인한다.

## 상태

- [ ] Phase 0 - 반증 인터뷰 5명 (건너뜀)
- [x] Phase 1 - v1 신호 수집기 (GitHub repo/code/issues + web 라이브 검색)
- [x] Phase 2 - 데이터셋 캐시 레이어 (SQLite, 시드 5개, self-growing)
- [x] Phase 3 - LLM 판정 via MCP sampling (호스트 모델, 키 불필요, 규칙 fallback)
- [ ] Phase 3+ - 유저 "됐다/안됐다" 피드백 루프

전체 설계: [docs/DESIGN.md](docs/DESIGN.md)

## 동작 확인됨

- `npm test` → 14/14 통과 (verdict/classify/extract)
- 라이브 GitHub 검색 작동 (GITHUB_TOKEN 필요)
- 시드 캐시 영구 저장 + 즉답
- MCP sampling으로 LLM 판정, 미지원/타임아웃 시 규칙 fallback

## 알려진 개선점 (다음)

- extract 휴리스틱 → LLM 추출로 교체하면 엔티티/의도 정확도 ↑
- 이슈 검색 노이즈 필터 (관련성 스코어링)
- 시드 데이터셋 확장 (자주 묻는 API 프리로드)

## 빠른 시작

```bash
npm install
npm run build
npm run dev               # MCP inspector로 로컬 테스트
```

## GitHub 인증 (셋 중 하나, 안 해도 됨)

| 방법 | 설정 | rate limit |
|---|---|---|
| **없음 (기본)** | 아무것도 안 함 | 10 검색/분 (캐시 있어 실사용 충분) |
| **OAuth (권장)** | `npm run auth` → 브라우저 authorize 클릭 | 5000/시간 |
| PAT (fallback) | `.env` 에 `GITHUB_TOKEN=` | 5000/시간 |

**OAuth 방식 (토큰 복붙 없음):**
1. 1회: [github.com/settings/developers](https://github.com/settings/developers) → OAuth Apps → New → **Enable Device Flow** 체크 → Client ID 복사
2. `.env` 에 `GITHUB_CLIENT_ID=<복사한값>` (비밀 아님)
3. `npm run auth` → 뜨는 코드 입력하고 authorize 클릭 → 끝
4. 토큰은 `~/.feasibility-mcp/token.json` 에 저장, 이후 자동 사용

Claude Code에 붙이기 (`.mcp.json`):
```json
{
  "mcpServers": {
    "feasibility": { "command": "node", "args": ["/절대경로/feasibility-checker-mcp/dist/index.js"] }
  }
}
```

## 라이선스

MIT
