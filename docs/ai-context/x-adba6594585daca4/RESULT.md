# 実行の記録

作業: w-ed3add25d1528936 / 実行: x-adba6594585daca4

状態: succeeded

## 要約

    Profile candidates for v0.2.0 goal C: v.profile (setting birthday, age and height, CS07) grows from 2 to 36 candidates, three dates in every month with V-setting ages and 140-190 cm heights, so birthdays and the setting-birthday event spread over the year; other V items draw exactly as before and runSetup.characterFacts follows the chosen candidate.

## 計画

    Replace the v.profile list in params/person.json keeping the first two candidates, test the candidates and the draws over 2,000 seeds against the two-candidate list, print 20 quick-start lives, and update PERSON.md and CHARACTER.md.

## 実装理由

    The profile is a keyed uniform draw ('vProfile'), so adding rows changes only that item; 36 rows with three per month give an even spread of months and no single date dominates. Ages and heights are plain setting values, not names, so the names ledger does not change.

## 確認したこと

    [
      "node --test passes 518 of 518 on the workspace head (base equals the current release head); node tools/check-names.js passes; git diff --check is clean; the commit shows this work id.",
      "test/person/profile.test.js: 36 unique ids and dates, valid MM-DD (02-29 included), three per month, ages within the 16-character limit, integer heights 140-190, weight 1.",
      "Over 2,000 seeds the person and every other runSetup field equal the two-candidate draw; only characterProfile.profile and characterFacts.birthday differ (in more than half of the seeds).",
      "Over 2,000 seeds birthdays cover all 12 months (each 4-14%) and all 36 dates, no date above 10%, characterFacts.birthday equals the chosen candidate, and validation passes on 200 setups.",
      "20 quick-start lives (masters 1-20) got 13 different birthdays, e.g. 07-07 100歳 150cm, 10-18 20歳 156cm, 11-22 24歳 167cm, 06-21 生まれて1年 140cm, 03-27 測定不能 183cm, 09-01 999歳 145cm."
    ]

## 確認していないこと

    [
      "Seed codes made before this change read as another version (the generator mark includes the person params), which is the intended behaviour; no old code was tried by hand."
    ]

## 変更したファイル

    [
      {
        "action": "modify",
        "path": "docs/design/CHARACTER.md"
      },
      {
        "action": "modify",
        "path": "docs/design/PERSON.md"
      },
      {
        "action": "modify",
        "path": "params/person.json"
      },
      {
        "action": "create",
        "path": "test/person/profile.test.js"
      }
    ]

## レビュー

    未実施

## 同じ内容のJSON記録

    {
      "content_hash": "056c98cafd14e8fe509a6a981e884a891b8efbaa17d350fec324a02f7ed28cee",
      "execution_id": "x-adba6594585daca4",
      "head_commit": "ae35acd4841172b26a6bfa3dcde36f7a8e4a7b90",
      "project_id": "vtuber-life",
      "record_version": 1,
      "report": {
        "changed_files": [
          {
            "action": "modify",
            "path": "docs/design/CHARACTER.md"
          },
          {
            "action": "modify",
            "path": "docs/design/PERSON.md"
          },
          {
            "action": "modify",
            "path": "params/person.json"
          },
          {
            "action": "create",
            "path": "test/person/profile.test.js"
          }
        ],
        "plan": "Replace the v.profile list in params/person.json keeping the first two candidates, test the candidates and the draws over 2,000 seeds against the two-candidate list, print 20 quick-start lives, and update PERSON.md and CHARACTER.md.",
        "rationale": "The profile is a keyed uniform draw ('vProfile'), so adding rows changes only that item; 36 rows with three per month give an even spread of months and no single date dominates. Ages and heights are plain setting values, not names, so the names ledger does not change.",
        "review": null,
        "summary": "Profile candidates for v0.2.0 goal C: v.profile (setting birthday, age and height, CS07) grows from 2 to 36 candidates, three dates in every month with V-setting ages and 140-190 cm heights, so birthdays and the setting-birthday event spread over the year; other V items draw exactly as before and runSetup.characterFacts follows the chosen candidate.",
        "unverified": [
          "Seed codes made before this change read as another version (the generator mark includes the person params), which is the intended behaviour; no old code was tried by hand."
        ],
        "usage": {
          "cost_usd": null,
          "models": {
            "claude-opus-5-5": {
              "cache_creation_input_tokens": 18482,
              "cache_read_input_tokens": 6329018,
              "cost_basis": null,
              "cost_usd": null,
              "input_tokens": 16,
              "output_tokens": 11988
            }
          },
          "reason": null,
          "scope": "session_window",
          "status": "reported"
        },
        "verified": [
          "node --test passes 518 of 518 on the workspace head (base equals the current release head); node tools/check-names.js passes; git diff --check is clean; the commit shows this work id.",
          "test/person/profile.test.js: 36 unique ids and dates, valid MM-DD (02-29 included), three per month, ages within the 16-character limit, integer heights 140-190, weight 1.",
          "Over 2,000 seeds the person and every other runSetup field equal the two-candidate draw; only characterProfile.profile and characterFacts.birthday differ (in more than half of the seeds).",
          "Over 2,000 seeds birthdays cover all 12 months (each 4-14%) and all 36 dates, no date above 10%, characterFacts.birthday equals the chosen candidate, and validation passes on 200 setups.",
          "20 quick-start lives (masters 1-20) got 13 different birthdays, e.g. 07-07 100歳 150cm, 10-18 20歳 156cm, 11-22 24歳 167cm, 06-21 生まれて1年 140cm, 03-27 測定不能 183cm, 09-01 999歳 145cm."
        ]
      },
      "state": "succeeded",
      "work_id": "w-ed3add25d1528936"
    }
