---
title: Raise the glyph lib version pin
created: 2026-12-29
severity: low
source: .planning/audits/drift-2026-12-29.md (D9)
---

README says to raise `?v=` with the lib version. The page asks for 1.8.0 and the server now answers with 1.13.0. All 35 fallback ids exist in 1.13.0, so no icon is missing.

**Evidence:** `README.md:21`; `index.html:447`; served `VERSION = "1.13.0"`

**Fix:** Raise the pin, and add a check that compares it with the served version.

**Done when:** The pin equals the served version and a test guards it.
