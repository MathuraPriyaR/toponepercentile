# Website tests

Run from the project folder. The tests build the site, serve it locally and check it in Chrome
(desktop and a phone-sized screen). Phone number, email, courses and results are read from
`content/*.json`, so the tests keep working after edits in the CMS.

| Command | What it runs | Time |
|---|---|---|
| `npm run test:smoke` | Smoke: every page opens, menu works, WhatsApp form opens WhatsApp with the details | ~20 s |
| `npm run test:regression` | Regression: every link on every page, old URLs, sitemap, form validation, carousel, email box, page content and wording rules, mobile layout | ~40 s |
| `npm test` | Both | ~50 s |
| `npm run test:unit` | Scoring engine and test-file checks | ~1 s |
| `npm run test:app` | Student accounts and the Test Series, on a throwaway local Cloudflare server and database | ~20 s |
| `CHECK_EXTERNAL=1 npm run test:regression` | Also opens outside links (Google Maps, YouTube…) | slower |

Run smoke after every change; run everything before a release.
On GitHub, `.github/workflows/test.yml` runs everything on each push and keeps a report when a test fails.

## What is covered

**Smoke** (`tests/smoke/`)
- Every page returns 200, has one heading, header and footer, and no script errors or missing files
- Every main menu item opens the right page; mobile menu opens and closes
- "Book a Free Demo" reaches the enquiry form
- Home enquiry form opens `wa.me/<number>` with parent name and class filled in
- Every WhatsApp button uses the right number

**Regression** (`tests/regression/`)
- `links`: every link on every page: internal pages open, `#anchors` exist, WhatsApp/phone/email
  links point at the details in `content/contact.json`, WhatsApp links carry a message, outside links open in a new tab
- `whatsapp`: form validation (empty, name only, spaces), full message text, optional fields,
  course preselected on each course page, course cards, Test Series "Notify me", mobile bottom bar
- `features`: review carousel (arrows, dots, wrap-around, auto-scroll, no pause button), email
  copy / Open in Gmail box, admissions and Test Series strips, hero course tags, proof line, alumni counts and result circles,
  Courses page order and Tests text, FAQ open/close, Our Method steps, Contact details, images and no sideways scrolling on phones
- `redirects-and-files`: old `.html` links forward, sitemap lists and opens every page, robots.txt, 404 page,
  CMS admin, structured data, unique titles and descriptions
- `content-rules`: no fees, guarantees, "100%", "No. 1", KVPY, old years, placeholder text or removed lines

**Test Series** (`tests/app/`, `tests/unit/`)
- Sign-up checks and parent consent, pending accounts, email verification, wrong passwords and rate limiting,
  password reset (logs out other devices), logout, cross-site requests blocked
- Admin only: approve, block (logs the student out), unlock / lock a series, import validation, hidden until published
- Test engine: no answers or solutions sent before submitting, exact score (JEE Main marking), resume instead of a second attempt,
  invalid answers refused, answers locked after submit and after the deadline, students cannot see each other's attempts,
  answers hidden until released
- Browser: login page, sign-up page, exam player (save, reload, sections, submit), result page with maths, staff approvals
- Scoring unit tests: JEE Main, NEET and JEE Advanced partial marking, numerical tolerance, blank tests
