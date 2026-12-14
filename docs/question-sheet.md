# The TOP question sheet (.xlsx)

The easiest way to put questions online. Download the template from **Staff panel → Question bank → TOP question template**,
or let Claude turn any paper (PDF, Word, photos) into one with the `prepare-online-test` skill. Cells Claude couldn't fill are
**yellow**; its guesses (chapter, topic, difficulty) are **light orange**: check them.

## Sheets

| Sheet | What it holds |
|---|---|
| **Questions** | one row per question (columns below) |
| **Test** (optional) | Title, Test type, Duration (minutes), Opens at, Closes at, Instructions. With it, the upload also creates the test (hidden until published). Without it, questions only go into the bank. |
| **How to fill** | the help below, inside the file |

## Questions columns

| Column | Required | Example |
|---|---|---|
| Q ID | no | `JM-PHY-0412` (re-uploading the same Q ID updates the question) |
| Exam | yes | JEE Main · JEE Advanced · NEET · CBSE · ISC · ICSE |
| Class | yes | 9 · 10 · 11 · 12 · Repeater |
| Subject | yes | Physics |
| Chapter | yes | Laws of Motion |
| Topic | no | Friction |
| Difficulty | yes | 1 (easiest) to 5 (toughest) |
| Type | yes | Single · Multiple · Numerical |
| Question | yes | maths between `$…$`: `$v = u + at$` |
| Option A–E | Single/Multiple | at least A and B |
| Answer | yes | `C` · `A,C` · `2.5` |
| Tolerance | no | `0.01` (Numerical) |
| Marks + / Marks − | no | empty = the exam's usual marking |
| Solution | no | shown after the test when answers are released |
| Image | no | `q14.png`: upload pictures right after saving the sheet |
| Source | no | staff only, never shown to students |

## Upload

1. **Check sheet**: every row is checked; problems are listed by row and column and nothing is saved.
2. **Save**: questions go into the bank (and the test is created if the sheet has a Test sheet).
3. **Upload the pictures** named in the Image column (needs R2 image storage switched on).

## Building tests from the bank

Question bank → **Build a test**: choose the series, exam, class, subject and chapters, say how many questions you want at each
difficulty, press **Pick questions** (questions not yet used in that series come first), remove any you don't want, then
**Create test**. Tests made from the bank show students a **By difficulty** breakdown on their result and Analysis pages.

Regenerate the template after changing `lib/sheet-format.js`: `node scripts/make-template.mjs`.
