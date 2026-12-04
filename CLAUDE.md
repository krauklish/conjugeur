# Workflow for every completed task

**Whenever a pull request is opened in this repo, by the owner's request or on your own initiative, steps 4-6 below are mandatory for that PR: Fo reviews it, you fix what Fo raises, then you squash-merge once Fo approves and CI is green. The owner has authorised this merge in advance; do not leave a PR you opened unreviewed or unmerged.**

Do this automatically after finishing each task, without waiting for a command:

1. Run `npm run sw` (if app files changed) and `npm test`; fix failures.
2. Commit and push to the session's development branch.
3. Open a pull request (mirror the PR template if one exists).
4. Ask Fo (the `mcp__Fo__ask_fo` tool) to review the PR; poll with
   `mcp__Fo__get_fo_reply` until it completes.
5. Address any issues Fo raises and push the fixes, then ask again.
6. When Fo approves and CI is green, merge the PR (squash).
7. Report the outcome to the user briefly.
