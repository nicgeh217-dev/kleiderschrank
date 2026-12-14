# SDD ledger — plan: C:/Semester 5/Audit/docs/superpowers/plans/2026-12-15-wardrobe-packing.md
Ruling: Projekt liegt in C:/Semester 5/Audit/kleiderschrank (Audit-Ordner enthaelt andere Projekte) — kostet nichts, nur Pfadpraefix
Ruling: Branch feature/wardrobe-packing in neuem Repo kleiderschrank — Regel never-on-main
Pre-flight: T3->T1 (Item,Suitcase,Category), T4->T3 (parsePlan,buildPlanPrompt), T5->T4 (downscale), T6/7/8->T2: Typen passen
Task 1: complete (tests: vitest run -> 7/7)
Task 2: complete (vitest run -> 11/11)
Task 3: complete (vitest run -> 17/17)
Task 4: Ruling: downscale wird von der UI vor analyzeGarment/planPacking aufgerufen (Canvas nicht in Node testbar); Funktionen nehmen optionalen settings-Parameter statt localStorage-Zwang — Kosten: UI muss downscale nicht vergessen
Task 4: complete (vitest run -> 23/23)
Task 5: Ruling: makeCutout wirft bei Fehler (kein stiller Fallback); die UI faengt ab und nutzt das Originalfoto mit Hinweis — Plantext war widerspruechlich
Task 5-8: code complete, tsc clean, vitest 23/23; browser check pending
Task 9: complete (build ok, vitest 23/23). Final review: self-review (no agent spawned, user did not ask)
