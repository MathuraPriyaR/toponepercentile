# Test file format (TOP Test Series)

> **Easier:** use the TOP question sheet (.xlsx) instead. See [question-sheet.md](question-sheet.md). This JSON format still works.

The usual way in is a TOP question sheet (.xlsx) on **Staff panel → Question bank**. This older `.json` format is still accepted on **Staff panel → Tests → Older way: import a test file (.json)**.
Answers and solutions are stored only in the database, never on the public website or in GitHub.
**Do not commit real test files to this repository** (it is public).

```json
{
  "slug": "mock-01",
  "title": "JEE Main Mock Test 1",
  "kind": "full",
  "duration_min": 180,
  "instructions": "Shown before the test starts. New lines are kept.",
  "opens_at": "2027-01-10T09:00:00+05:30",
  "closes_at": "2027-01-17T21:00:00+05:30",
  "sections": [
    { "name": "Physics – Section A", "subject": "Physics" },
    { "name": "Physics – Section B (numerical)", "subject": "Physics" }
  ],
  "questions": [
    {
      "section": 0,
      "type": "single",
      "body": "A car starts from rest with $a = 2\\,\\text{m/s}^2$. Distance in $5\\,\\text{s}$?",
      "options": ["10 m", "20 m", "25 m", "50 m"],
      "answer": 2,
      "topic": "Kinematics",
      "solution": "$s = \\tfrac12 at^2 = 25\\,\\text{m}$",
      "image": "q1.png"
    },
    { "section": 1, "type": "numerical", "body": "…", "answer": { "value": 2.5, "tol": 0.01 }, "topic": "…" },
    { "section": 0, "type": "multi", "body": "…", "options": ["…", "…", "…", "…"], "answer": [0, 2], "marks": [4, -2], "partial": "jee_adv" }
  ]
}
```

| Field | Notes |
|---|---|
| `slug` | Short name, lowercase letters, numbers and dashes. Unique within the series. |
| `kind` | `"full"` (default) or `"chapter"`. Students see a Full length / Chapter tests switch only once a chapter test exists. |
| `duration_min` | 1–600. The timer is kept by the server. |
| `opens_at`, `closes_at` | Optional. Before/after these times students cannot start the test. |
| `sections[].subject` | Used for the subject-wise report. A question can also set its own `subject`. |
| `type` | `single` (one correct option), `multi` (one or more), `numerical` (typed number). |
| `answer` | **Option numbers start at 0** (A = 0, B = 1, C = 2, D = 3). `multi` takes a list. `numerical` takes `{ "value": x, "tol": y }` (accepted if within ±tol). |
| `marks` | Optional `[correct, wrong]`. Defaults by series pattern: JEE Main +4/−1 (numerical +4/0); NEET +4/−1; JEE Advanced single +3/−1, multi +4/−2, numerical +4/0. |
| `partial` | `"jee_adv"`: multi-correct partial marks (+1 for each correct option chosen when no wrong option is chosen). Automatic for multi questions in a JEE Advanced series. |
| `topic` | Used for the "Topics to work on" report. Strongly recommended. |
| `body`, `options`, `solution` | Text with maths in `$…$` (inline) or `$$…$$` (display), LaTeX syntax. In JSON, every backslash is written twice: `\\frac`. |
| `image` | Optional file name. Upload the image on the Staff panel (**Add images** next to the test) after importing. |

A sample file is in `tests/fixtures/sample-test.json` (sample questions only).
New tests are **hidden from students** until you tick **Visible to students**.
Untick **Show answers after submit** to keep answers and solutions hidden until everyone has taken the test.
