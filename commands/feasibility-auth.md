---
description: GitHub 로그인 (브라우저 Authorize 클릭). 검색 rate limit 10/분 → 5000/시간
---

사용자가 GitHub 로그인을 원한다.

`github_login` 툴을 인자 없이 호출하라.

툴이 브라우저를 (코드가 미리 채워진 채로) 열 것이다. 사용자는 브라우저에서 **Authorize** 버튼만 누르면 된다.

- 툴이 `✅ 로그인 완료` 를 반환하면: 로그인 성공, 이제 인증된 검색이 된다고 알려준다
- 툴이 `⏳ 아직 승인 안 됨` 을 반환하면: 브라우저에서 Authorize 누른 뒤 `/feasibility-auth` 를 다시 실행하라고 안내한다
