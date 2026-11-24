# 実行の記録

作業: w-59abf9632ca0bc8e / 実行: x-f7a91a90fa57ae74

状態: succeeded

## 要約

    Release v0.2.0 verified at the release branch head 358682f without changing any file: node --test 527/527 (514 tests + 13 helper files, 0 fail, 0 skip), check-names and lifepos --check pass, the v0.2.0 screens checked in a browser from one tap to RESULT, 123 acceptance items in scope with passing tests (19 in part; AT70 by the batch), 24 out of scope, outcome-goal lines met, usage docs need no fix, tag text drafted. Open: the five outcome goals are still committed in GR.

## 計画

    Prepare the workspace at the release head; run node --test (TAP and spec kept outside Git), check-names, lifepos --check and the 100-life batch; check setup, seed code, dream, life position, share and compare in the built-in browser with tools/serve.js on a free port; build the AT table from the spec list, ARCHITECTURE D12 and the TAP names; map the six goals' lines; read README, AGENTS.md and versioning.md; draft the tag text outside Git; report and record.

## 実装理由

    The release procedure for a non-platform project and docs/versioning.md ask for the full tests, the browser check from one tap, the AT table and the goal lines at the release branch head; nothing is fixed in this work, and doc points found are named here for the coordinator.

## 確認したこと

    [
      "node --test at 358682f: 527 entries passed, 0 failed, 0 skipped, about 33 s; 13 entries are helper or batch files, so 514 tests ran. node tools/check-names.js passes (153 names, test IDs as drafts); --release refuses with 153 errors while names are test IDs, as documented. lifepos-build.js --check ok.",
      "Browser (pane hidden, so the same UI modules were booted again with a script-driven frame clock and forced visibility): setup lock, random change and one step back, dream field, seed code; one tap to card, digest, observation at 4x; dream screen and life position open without stopping; 21 choices; period limit to RESULT without a score.",
      "Browser on RESULT: life position with the 1,000-life distribution and marks; share dialog (read-only text, copy, save, focus back); same person in 2024, observer end, compare screen without a score; start from the result seed code gave the same person with a held card. 375x812: no horizontal scroll, text 14 px min. No console errors.",
      "AT table (spec AT01-AT147, D12 v0.1.0 and v0.2.0 tables): 123 in scope (104 full, 19 in part), each with passing tests named for it except AT70 (dream batch: 10.99 choices with and without a dream); 24 out of scope; 197 tests carry AT numbers.",
      "Batch at the head (100 lives, answerKeyed, run during the browser check): 10.99 major choices (heavy 4.70, offers 0.59, other 5.70 incl. life.rel.crisis 0.20 from the tuning); run p50 0.42 s, max 2.87 s; save p50 1.27 MB, max 5.24 MB. Goal lines of the five outcome goals map to named tests, the batch and the browser.",
      "Usage docs: README, AGENTS.md and versioning.md describe the current state (matches the screens seen), with no dates or history; git grep finds no PC path, user name or personal name in tracked files. No fix needed."
    ]

## 確認していないこと

    [
      "Release goal line 1 is not yet true in GR: the five outcome goals are committed although all their works are done; lines 2-3 (main integration, tag) follow the user's approval.",
      "Real-time pacing, the visibility pause and the 4x feel were not observed (hidden pane); copy and save of the share text, file export/import, a final end with the afterword, reload and continue, and non-Chromium engines were not checked.",
      "Doc points for the coordinator (not edited): ARCHITECTURE D12 lists AT79 in the activity allocation and inside the out-of-scope range AT76-AT86 without a note; the AT68 test name in test/dream/projects.test.js does not start with the AT number. The longest batch life took 2.87 s (target 2 s, limit 10 s)."
    ]

## 変更したファイル

    []

## レビュー

    未実施

## 同じ内容のJSON記録

    {
      "content_hash": "4ad9a5b5abeb2b3644c61907ce220e923765536db0921321215c9e7506cef6ee",
      "execution_id": "x-f7a91a90fa57ae74",
      "head_commit": "358682f896117ec284daf4a314cfd5df214df8c2",
      "project_id": "vtuber-life",
      "record_version": 1,
      "report": {
        "changed_files": [],
        "plan": "Prepare the workspace at the release head; run node --test (TAP and spec kept outside Git), check-names, lifepos --check and the 100-life batch; check setup, seed code, dream, life position, share and compare in the built-in browser with tools/serve.js on a free port; build the AT table from the spec list, ARCHITECTURE D12 and the TAP names; map the six goals' lines; read README, AGENTS.md and versioning.md; draft the tag text outside Git; report and record.",
        "rationale": "The release procedure for a non-platform project and docs/versioning.md ask for the full tests, the browser check from one tap, the AT table and the goal lines at the release branch head; nothing is fixed in this work, and doc points found are named here for the coordinator.",
        "review": null,
        "summary": "Release v0.2.0 verified at the release branch head 358682f without changing any file: node --test 527/527 (514 tests + 13 helper files, 0 fail, 0 skip), check-names and lifepos --check pass, the v0.2.0 screens checked in a browser from one tap to RESULT, 123 acceptance items in scope with passing tests (19 in part; AT70 by the batch), 24 out of scope, outcome-goal lines met, usage docs need no fix, tag text drafted. Open: the five outcome goals are still committed in GR.",
        "unverified": [
          "Release goal line 1 is not yet true in GR: the five outcome goals are committed although all their works are done; lines 2-3 (main integration, tag) follow the user's approval.",
          "Real-time pacing, the visibility pause and the 4x feel were not observed (hidden pane); copy and save of the share text, file export/import, a final end with the afterword, reload and continue, and non-Chromium engines were not checked.",
          "Doc points for the coordinator (not edited): ARCHITECTURE D12 lists AT79 in the activity allocation and inside the out-of-scope range AT76-AT86 without a note; the AT68 test name in test/dream/projects.test.js does not start with the AT number. The longest batch life took 2.87 s (target 2 s, limit 10 s)."
        ],
        "usage": {
          "cost_usd": null,
          "models": {
            "claude-opus-5-5": {
              "cache_creation_input_tokens": 90848,
              "cache_read_input_tokens": 15069536,
              "cost_basis": null,
              "cost_usd": null,
              "input_tokens": 146,
              "output_tokens": 42814
            }
          },
          "reason": null,
          "scope": "session_window",
          "status": "reported"
        },
        "verified": [
          "node --test at 358682f: 527 entries passed, 0 failed, 0 skipped, about 33 s; 13 entries are helper or batch files, so 514 tests ran. node tools/check-names.js passes (153 names, test IDs as drafts); --release refuses with 153 errors while names are test IDs, as documented. lifepos-build.js --check ok.",
          "Browser (pane hidden, so the same UI modules were booted again with a script-driven frame clock and forced visibility): setup lock, random change and one step back, dream field, seed code; one tap to card, digest, observation at 4x; dream screen and life position open without stopping; 21 choices; period limit to RESULT without a score.",
          "Browser on RESULT: life position with the 1,000-life distribution and marks; share dialog (read-only text, copy, save, focus back); same person in 2024, observer end, compare screen without a score; start from the result seed code gave the same person with a held card. 375x812: no horizontal scroll, text 14 px min. No console errors.",
          "AT table (spec AT01-AT147, D12 v0.1.0 and v0.2.0 tables): 123 in scope (104 full, 19 in part), each with passing tests named for it except AT70 (dream batch: 10.99 choices with and without a dream); 24 out of scope; 197 tests carry AT numbers.",
          "Batch at the head (100 lives, answerKeyed, run during the browser check): 10.99 major choices (heavy 4.70, offers 0.59, other 5.70 incl. life.rel.crisis 0.20 from the tuning); run p50 0.42 s, max 2.87 s; save p50 1.27 MB, max 5.24 MB. Goal lines of the five outcome goals map to named tests, the batch and the browser.",
          "Usage docs: README, AGENTS.md and versioning.md describe the current state (matches the screens seen), with no dates or history; git grep finds no PC path, user name or personal name in tracked files. No fix needed."
        ]
      },
      "state": "succeeded",
      "work_id": "w-59abf9632ca0bc8e"
    }
