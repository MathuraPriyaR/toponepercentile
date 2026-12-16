# Pilot: original questions written with Claude

A script on the office Mac writes a chapter test of **original** JEE Main Physics questions, checks them, and saves a normal TOP question sheet. The coach reviews the sheet and uploads it on the Staff panel. Nothing on the website changes.

## What it does
1. **Blueprint.** Decides how many questions, which topics, Single or Numerical (20 + 5 per 25), and a 1–5 level for each. This step is free. It is saved as `blueprint.json`, and the coach can edit it.
2. **Write.** Claude writes new questions in the coach's house style, taken from the coach's own paper skill (kept privately, not in this repo). It is told not to copy or rework anyone else's questions. The pilot is text only, with no figures.
3. **Originality.** Each question is compared with past questions, after numbers and formatting are removed.
   - If one looks close, Claude judges "same question?". If yes, the question is rewritten once; if it is still too close, it is dropped.
   - This needs the past-question files from the office PC (`--index <folder>`). Without them, the Review sheet says "index not loaded", and the coach checks novelty.
4. **Correctness.** Every question is solved blind, without the key.
   - If the answers differ, a second solve runs. Anything still unsettled is marked orange.
5. **Difficulty.** Each question is graded with the coach's difficulty rubric. If it is more than one level off the target, it is marked.

## Running it
- **One-time:** sign in to Claude in Terminal with `ant auth login`, or set `ANTHROPIC_API_KEY`.
- **Free blueprint:** `npm run pilot`, or `npm run pilot -- --chapter "Work, Energy and Power" --topics "Work; Power; …"`.
- **Paid run:** `npm run pilot -- --blueprint "<path printed above>" --yes`. It costs about $5–8 for 25 questions on Claude Opus 5.5, and the real cost is written to `run-log.json`.
- **Output:** `~/Documents/TOP pilot/<date>-<chapter>/`. It is kept outside this repo because the sheet holds answers.
  - The sheet has `Questions`, `Test` and `Review` tabs.
  - `questions.json` holds the full record.
  - `run-log.json` holds the cost per call.

## Coach's part
1. Open the sheet. Orange cells need a look: the answer, the difficulty, or "close to a past question". The Review tab says why.
2. Fix what is needed. In Review, mark each question **OK / edited / dropped** and note the minutes spent.
3. Upload on **Staff panel → Question bank** into a "Pilot" series. The test is created hidden.
4. Complete the release checklist, then do a dry run as the demo student.

The pilot's go/no-go comes from the Review tab and `run-log.json`: the share of questions accepted unchanged, the coach's minutes per question, and the cost per question.
