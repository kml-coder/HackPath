---
description: GitHub login (click Authorize in the browser). Search rate limit 10/min → 5000/hour
---

The user wants to log in to GitHub.

Call the `github_login` tool with no arguments.

The tool opens the browser (with the code pre-filled). The user just clicks the **Authorize** button.

- If the tool returns `✅ login complete`: login succeeded — tell the user authenticated search is now on.
- If the tool returns `⏳ Not authorized yet`: tell the user to click Authorize in the browser, then run `/hackpath-auth` again.
