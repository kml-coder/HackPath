---
description: Check whether a design is buildable (GitHub/SO/HN) and find workarounds
argument-hint: <the design in one sentence>
---

The user wants to know whether this design is feasible:

**$ARGUMENTS**

Call the `check_feasibility` tool with `description="$ARGUMENTS"`.

When you get the result:
1. Show the tool's verdict (✅/⚠️/🔴/❓), evidence, and workarounds as-is.
2. Below that, summarize the key points in 2-3 lines:
   - The bottom line (doable / conditional / hard)
   - If the standard path is blocked, which workaround to use (with its label)
   - What to check next

Do not refuse workarounds — pass them through as information with their label (✅ legal / ⚠️ ToS-violation / 🔴 legal-risk). The call is the user's.
