# Prompts for the agent (turaco-api)

One task, one new chat. Fill the `<...>` parts. The agent reads `AGENTS.md` by itself.

**A. Write the spec**

```
Use skill write-spec. Draft docs/specs/M<n>/<id>-<slug>.spec.md for: <one slice, one sentence>.
Read the milestone file first. Put unknowns under "Open questions" and ask me all of them together, each with your recommendation.
No tests or code. Add the slice to docs/PROGRESS.md.
```

Read it, answer the questions, and say "approved".

**B. Build it**

```
Build docs/specs/M<n>/<file>. Use skills tdd-cycle and new-nest-feature-module.
Test first. No new packages. Before you finish run npm run ci:local.
Update the documents as AGENTS.md says under "Documents", in both this repo and turaco-ventures-docs.
Reply with a 5-line summary, the endpoints now ready for the website, the tests, and what I must do by hand.
```

**C. Change or fix**

```
Read docs/specs/M<n>/<file>. Change: <one thing>. Update the spec first, then the tests, then the code.
```

**D. A step of the test flow failed**

```
Step <number> of turaco-ventures-docs/TEST-FLOW.md failed. I saw: <what>. Find the cause, write a test that shows it, then fix it.
```

**E. Close open specs**

```
I finished section <n> of turaco-ventures-docs/MY-CHECKLIST.md. Tick it with today's date, set the specs named in its section 8
to implemented, and update docs/PROGRESS.md.
```

The API is always built before the website: `docs/milestones/README.md`, "Which repo first".
