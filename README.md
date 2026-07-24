# Feasibility Checker MCP

> 코딩을 시작하기 **전에**, 그 설계가 실제로 구현 가능한지 GitHub·Stack Overflow·Hacker News를 병렬로 뒤져 판정하고, 정석 경로가 막혔을 때 **다른 사람들이 쓴 우회법**을 (지금도 되는지까지 체크해서) 찾아주는 Claude Code 플러그인.

AI 코딩 에이전트는 공식·합법 경로는 잘 알지만, 개발자들이 실제로 쓰는 비공식 API·우회·꼼수는 잘 모른다. 문서에 없고 커뮤니티에 흩어져 있기 때문이다. 이 플러그인이 그 갭을 메운다.

---

## 무엇을 하나

```
/feasibility Notion API로 블록 실시간 구독

🔎 feasibility · "Notion API로 블록 실시간 구독"

⚠️ 판정: conditional (신뢰도 72%)
공식 realtime 없음. 폴링/webhook 브릿지 우회가 흔함.

🕒 최근 실사용 신호: 🟢 아직 작동 (2026-06)
  https://github.com/.../issues/441

우회법 (판단은 사용자 몫):
- ✅ 폴링: blocks.children.list 주기 조회 후 diff
  https://developers.notion.com/reference/get-block-children

이런 데서 이렇게 하더라 (링크 따라가서 확인):
- 🐙 [GitHub repo] ⭐1200 🟢활성 코드CI✅ someone/notion-sync — ...
- 📚 [StackOverflow] Notion realtime webhook? [answered, score 45]
- 🟡 [HackerNews] Show HN: Notion change feed via polling

힌트만 제공함. 🟢활성 우선, 🔴방치는 안 될 확률 높음.

---
✅ 모든 소스 검색 완료!
├─ 🐙 GitHub repo: 7
├─ 📚 StackOverflow: 4
├─ 🐙 GitHub issue: 3
└─ 🟡 HackerNews: 6
---
```

**핵심 철학:** 코드를 정독해 갖다주지 않는다. **힌트 + 링크**만 준다. 실제 구현은 호스트 Claude가 링크를 따라가 확인한다.

---

## 판정 4단계

| 판정 | 뜻 |
|---|---|
| ✅ possible | 살아있는 구현 사례가 여럿, 차단 신호 없음 |
| ⚠️ conditional | 되지만 우회 필요 (우회법 목록 참고) |
| 🔴 unlikely | 정석 경로로는 어려움 |
| ❓ unknown | 신호 부족, 수동 확인 권장 |

---

## "지금도 되는지" 검증 (실행 없이)

우회는 자주 깨진다. 클론·설치·실행 없이, 간접 신호로 생사를 판정한다:

| 신호 | 강도 | 무엇 |
|---|---|---|
| 🕒 최근 실사용 신호 | **강** | 날짜 붙은 사람 후기 ("아직 됨" / "지난주부터 깨짐") |
| 🟢활성 / 🟡오래됨 / 🔴방치 | 중 | repo 최근 커밋 + archived 여부 |
| 코드CI✅/❌ | 약 | GitHub Actions 결과 (repo 코드 문법 수준, 우회 작동은 아님) |
| ⚠️ 작동 경고 | 중 | 이슈의 "no longer works / deprecated / all requests failing" |

**한계 (정직하게):** 이것들은 전부 **간접 증거**다. 실제로 그 코드를 돌려 확인한 게 아니라 "아마 될 것 같다"의 프록시다. 확실한 검증은 링크를 열어 직접 봐야 한다 — 그게 "힌트만 준다"는 설계 취지다.

---

## 우회법 라벨 (거부하지 않음, 정보만 제공)

| 라벨 | 예 | 동작 |
|---|---|---|
| ✅ 합법 | 헤더 스푸핑, 공개 스크래핑, undocumented 공개 엔드포인트 | 그냥 제공 |
| ⚠️ ToS위반 | ToS 금지 스크래핑, 자동화 금지 우회 | 제공 + "밴 리스크(민사, 형사 아님)" 고지 |
| 🔴 법적위험 | 인증 우회, DRM, 비공개 데이터 | 제공 + "CFAA/DMCA 소지" 고지 |

툴은 정보 제공자지 검열자가 아니다. 판단은 사용자 몫이다.

---

## 검색 소스 (병렬)

| 소스 | 기본 | 무엇 |
|---|---|---|
| 🐙 GitHub repos | ON | 유사 구현 (별점순 + 최신순) |
| 🐙 GitHub issues | ON | 제약·우회 언급 ("no webhook", "use X instead") |
| 📚 Stack Overflow | ON | 우회법·가능성 Q&A |
| 🟡 Hacker News | ON | 런칭·폐기 뉴스 |
| ▶️ YouTube | OFF | 튜토리얼 (opt-in, `ENABLE_YOUTUBE=1`, yt-dlp 필요) |
| 🌐 Web (Brave) | key 있으면 | 블로그·문서 |

---

## 동작 원리 (파이프라인)

```
설계 문장
   │
   ▼ extract     LLM(호스트 sampling) 또는 휴리스틱으로 엔티티·키워드·의도 추출
   ▼ collect     6개 소스 병렬 fanout → dedupe → 관련성 필터
   ▼ enrich      상위 repo에 CI 상태 붙이기 (실행 없는 생사 체크)
   ▼ verdict     LLM 판정 또는 규칙 기반 (살아있는 선행 사례 요구)
   ▼ render      판정 + 실사용 신호 + 우회법 + 랭킹 힌트 + 소스 트리
```

판정은 우선 **호스트 Claude 모델**(MCP sampling, API 키 불필요)로 하고, 안 되면 규칙 기반으로 자동 폴백한다.

---

## 설치

Claude Code 플러그인으로:

```bash
git clone <this-repo> feasibility-checker-mcp
cd feasibility-checker-mcp
npm install        # 네이티브 컴파일 없음 (순수 JS)
npm run build
```

로컬 마켓플레이스로 등록:
```bash
claude plugin marketplace add /절대경로/feasibility-checker-mcp
claude plugin install feasibility-checker@<marketplace-name>
```

또는 MCP 서버로 직접 (`.mcp.json`):
```json
{
  "mcpServers": {
    "feasibility": { "command": "node", "args": ["/절대경로/dist/index.js"] }
  }
}
```

**요구:** Node 20+ (25까지 확인). 그 외 의존성 없음.

---

## 사용

```
/feasibility <하려는 설계 한 문장>
/feasibility-auth              # GitHub 로그인 (선택, 검색 빨라짐)
```

`refresh: true` 로 캐시 무시하고 새로 검색할 수 있다.

---

## GitHub 인증 (셋 중 하나, 안 해도 됨)

| 방법 | 설정 | rate limit |
|---|---|---|
| **없음 (기본)** | 아무것도 안 함 | 10 검색/분 (캐시 있어 실사용 충분) |
| **OAuth (권장)** | `/feasibility-auth` → 브라우저 authorize 클릭 | 5000/시간 |
| PAT | `.env` 에 `GITHUB_TOKEN=` | 5000/시간 |

OAuth는 gh CLI처럼 동작한다 — 명령어 → 브라우저가 코드 미리 채워진 채로 열림 → **Authorize 클릭** → 끝. 토큰 복붙도, OAuth App 등록도 없다 (플러그인에 공개 client id가 내장됨). 토큰은 `~/.feasibility-mcp/token.json` 에 저장된다.

---

## 설정 (`.env`, 전부 선택)

```
GITHUB_CLIENT_ID=      # OAuth App client id (내장 기본값 있음, 비밀 아님)
GITHUB_TOKEN=          # PAT fallback
BRAVE_API_KEY=         # 웹 검색 소스 (선택)
ENABLE_YOUTUBE=        # "1" = YouTube 소스 켜기 (yt-dlp 필요)
DISABLE_LLM=           # "1" = LLM 판정 끄고 규칙만
CACHE_DB=              # 캐시 파일 경로 (기본 ~/.feasibility-mcp/cache.json)
```

`.env` 는 절대 커밋되지 않는다 (`.gitignore`). 토큰·키는 로그·출력에 남기지 않는다.

---

## Security & Permissions

**하는 것:**
- GitHub REST API (repo·issue·Actions 검색), Stack Exchange API, Hacker News Algolia API, (선택) Brave Search, (선택) yt-dlp 로컬 실행 — 전부 공개 데이터 읽기
- 판정 결과를 로컬 JSON 파일에 캐시 (`~/.feasibility-mcp/cache.json`)
- OAuth device flow 토큰을 로컬에 저장 (`~/.feasibility-mcp/token.json`, 권한 0600)

**하지 않는 것:**
- 어떤 플랫폼에도 글을 쓰거나 수정하지 않음 (읽기 전용)
- 남의 코드를 클론·설치·실행하지 않음 (링크 + 힌트만)
- 토큰·키를 출력·로그·캐시에 남기지 않음
- 우회법을 "실행"하지 않음 — 정보로만 제시하고 라벨을 붙임

**권한 경계:** `legal` 우회는 그대로 제공. `tos_violation` 은 밴 리스크 고지. `legal_risk`(인증 우회·DRM·비공개 데이터)는 CFAA/DMCA 소지를 고지한다. 어느 것도 거부하지 않으며, 실행 판단은 사용자에게 있다.

---

## 상태

- [x] 다중 소스 병렬 검색 (GitHub·SO·HN + 선택 YouTube/Web)
- [x] LLM 판정 (호스트 sampling) + 규칙 폴백
- [x] 실행 없는 생사 체크 (활성/CI/실사용 신호/작동 경고)
- [x] 우회법 라벨 (합법/ToS/법적위험)
- [x] OAuth device flow 로그인 (`/feasibility-auth`)
- [x] 자가 성장 JSON 캐시 (시드 + 학습)
- [ ] 엔드포인트 직접 핑 (비공식 API 실제 생사 확인)
- [ ] npm/PyPI 레지스트리 생사 체크
- [ ] 유저 "됐다/안됐다" 피드백 루프

---

## 라이선스

MIT
