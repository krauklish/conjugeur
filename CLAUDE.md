# Workflow for every completed task

Do this automatically after finishing each task, without waiting for a command:

1. Run `npm run sw` (if app files changed) and `npm test`; fix failures.
2. Commit and push to the session's development branch.
3. Open a pull request (mirror the PR template if one exists).
4. Ask Fo (the `mcp__Fo__ask_fo` tool) to review the PR; poll with
   `mcp__Fo__get_fo_reply` until it completes.
5. Address any issues Fo raises and push the fixes, then ask again.
6. When Fo approves and CI is green, merge the PR (squash).
7. Report the outcome to the user briefly.
