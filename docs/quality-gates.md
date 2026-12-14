# Quality gates for online tests

What protects students from a wrong paper or a wrong key, and how staff use it on the Staff panel.

## 1. Release checklist (before students can see a test)

**Test series → "Checklist: n of 7 done"**, or tick "Visible to students" on a test whose checklist isn't done yet.
The server refuses to make a test visible until all seven are recorded:

1. Answer key recomputed from the worked solutions, question by question
2. A second teacher solved the paper without the key, and every difference is settled
3. Checked for repeats (no question copied unchanged from a paper these students have already seen)
4. Dry run on a phone and a laptop (questions, pictures, formulas, timer, marks)
5. Target difficulty (1–5)
6. Graded difficulty (1–5), from the difficulty grader skill run on the finished paper
7. Name of the person signing it off

The name, the date and the staff account that saved the checklist are stored with it. Re-importing a test
(the "replace" option) hides it again and clears the checklist.

## 2. Students report a problem

Students can use **Report a problem** in the exam, and under each question on their result page.
They choose a reason: answer key, question, options, picture/formula, or something else.
Each student can make one report per question. Reports go to **Staff panel → Reports**, grouped by
question, oldest waiting first. There are two ways to settle a report:

- **Fix the key…** (see below). This closes the open reports on that question as "Key corrected", and the
  reason you give becomes the reply.
- **The key is right**. Write a short reply; every student who reported that question sees it on their result page.

## 3. Fixing an answer key

Open it from **Reports → Fix the key…** or from **Results → (choose a test) → Question analysis → Fix key**.
You can:

- **Change the correct option(s).** For a single-correct question, tick two options to accept either one.
- **Change the numerical answer or its tolerance.**
- **Change the marks.**
- **Drop the question.** Everyone gets full marks for it.

A reason is required, and students see it. When you save:

- every submitted attempt is re-marked;
- the bank copy is corrected too, if you leave that box ticked, so later tests get the right key;
- every student who took the test sees "Corrections after the test" on their result page.

While answers are hidden, that notice only says the question was re-marked, so no answer is given away.

Re-marking runs in batches of 40. If the page is closed part-way, any attempt still marked against the old key is
re-marked the next time it is opened, and the next correction continues the batches.

## 4. Question analysis (Results tab)

Choose a test. For each question the table shows:

- **Right**: the share who got it right.
- **Left out**: the share who skipped it.
- **Answers given**: the options chosen, or the most common numbers for a numerical question. The key is shown in green.
- **Avg time**: average time spent on the question.
- **Top ⅓ / bottom ⅓**: how the strongest third and the weakest third of students did on it.
- **Level**: the tagged level, next to the level the results suggest.

Students' attempts count; staff previews do not. Flags appear once at least 5 students have submitted:

| Flag | When |
|---|---|
| Check the key | A wrong option (or number) was more popular than the key with at least 30% of students, or most of the top third chose the same wrong option |
| Almost nobody right | Under 10% got it right |
| Mostly left out | 60% or more skipped it |
| Weaker students did better | The bottom third scored at least 10 points higher than the top third (needs 9+ students) |
| Level off | The tagged level and the level the results suggest differ by 2 or more |

A flag means "look again", not "wrong". With small classes, read the numbers together with the reports.
The suggested level is a rough guide: 85%+ right ≈ 1, 65%+ ≈ 2, 45%+ ≈ 3, 25%+ ≈ 4, below that ≈ 5.
