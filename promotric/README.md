# Mock Exam Practice

Static website with **30 mock exams x 50 multiple-choice questions** (1,500 unique questions), built only from the 4 source PDFs.
After submitting, every question is shown with your answer and the correct answer, plus score, pass/fail and time taken.

## Publish on GitHub Pages
1. Create a new GitHub repository and upload everything in this folder (keep `index.html` in the root).
2. Repo **Settings > Pages > Build and deployment**: Source = *Deploy from a branch*, Branch = `main`, folder = `/ (root)`.
3. Open `https://<your-username>.github.io/<repo-name>/` after a minute.

You can also just double-click `index.html` to try it locally.

## Features
Timer (off / 30-120 min, auto-submit), question navigator, keyboard shortcuts (A-D, arrows), resume unfinished attempt,
per-question review with filters (wrong / unanswered / correct), retake, random new exam, best score history (saved in the browser only).

## How the questions were made
- Questions and options are copied exactly as written in the PDFs (typos included). The correct answer is the red underlined option, or the "Answer: X" line in the EMS PDF.
- Excluded: questions with images/figures, fill-in-the-blank/written-answer items, items without a clear single answer, duplicates across PDFs, and questions where two PDFs disagree on the answer.
- Remaining 1,507 unique questions were shuffled (fixed seed) into 30 exams; 7 left over are unused.
- `tools/` has the scripts used, and `tools/question_bank.json` is the full clean bank.
