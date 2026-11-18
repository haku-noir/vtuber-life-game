# 実行の記録

作業: w-ffad6b3f6de9d8fb / 実行: x-cd0bea7f41ac144a

状態: succeeded

## 要約

    Headless full-life tests with the real person, activity and life areas: video-only and streaming lives to RESULT, AT03/AT14/AT20/AT26/AT75/AT91 and the AT72 hiatus/job-change part, answerKeyed plus fixed policies, and a gated 100-life measurement (run p50 0.21 s, max 1.98 s; save p50 1.34 MB, max 5.91 MB; 5.20 major choices per life). node --test 290/290.

## 計画

    Add test/integration/support.js (QS1 setup, seed search, policies, cached lives with timing), lives.test.js for the assigned acceptance items with the real areas, and batch.js for the 100-life measurement; profile the slowest life for core hotspots; record the measured values in ARCHITECTURE.md D12 and close the resolved open items.

## 実装理由

    Stage A (21.2) needs a video-only life and a streaming life to run headless to the end with the real areas; the user decided to keep the major-choice frequency, so it is measured and reported, not tuned. Seeds are chosen by searching the start setup so the tests do not depend on fixed numbers.

## 確認したこと

    [
      "node --test in the workspace root: 290 tests, 290 pass, 0 fail, 0 skipped, about 9.5 s; the 9 integration tests take about 7.7 s.",
      "AT26: the first video/off seed runs 180 months with the videoOnly policy, every week has null concurrent viewers, liveMode never changes, works and work comments keep coming; a streaming seed shows concurrent viewers only in streamed weeks.",
      "AT91 through src/api.js and the session at 4x reaches RESULT with only major-choice inputs and gives the same save text as the plain loop; AT14 replay from opLog and save/load at a pending choice and mid-week give the same state hash; AT03 shows only choice stops.",
      "AT20: a low-profile life (2,045 subscribers, 81 works) runs to the period limit, a salaried life has job income every full month, and a 4-week hiatus has no new works and fewer new subscribers (23.3 to 21.8 per week); AT72 part: core disposition and hash unchanged in a life with a hiatus and a job change and after save/load.",
      "100-life batch (VTL_BATCH=1, answerKeyed): run min 0.06 [local-path] p50 0.21 [local-path] p90 0.61 [local-path] max 1.98 s; save p50 1.34 [local-path] p90 2.47 [local-path] max 5.91 MB, write within 0.31 s; major choices mean 5.20 (0-11); 92 period_limit, 8 final_end. A profile of the slowest life (Shorts, 2,782 works) puts about 15% in core checks and hashing; the largest costs are in activity audience and attribution steps."
    ]

## 確認していないこと

    [
      "The AT20 hiatus drop is small (old works keep their views during a hiatus, as designed); a stronger shrink would be an activity tuning question, not tested here.",
      "Saving takes up to 0.31 s for the biggest life on this PC; whether that causes a visible stutter in the browser at 4x is for the UI work to observe."
    ]

## 変更したファイル

    [
      {
        "action": "modify",
        "path": "docs/design/ARCHITECTURE.md"
      },
      {
        "action": "create",
        "path": "test/integration/batch.js"
      },
      {
        "action": "create",
        "path": "test/integration/lives.test.js"
      },
      {
        "action": "create",
        "path": "test/integration/support.js"
      }
    ]

## レビュー

    未実施

## 同じ内容のJSON記録

    {
      "content_hash": "2b576b47671d72951f9a953ea7aae4e2be3b7bfbb1b0591cc5286b8770acf3a0",
      "execution_id": "x-cd0bea7f41ac144a",
      "head_commit": "46ff5f68d1985a57c148223f2bb67da5ad49c412",
      "project_id": "vtuber-life",
      "record_version": 1,
      "report": {
        "changed_files": [
          {
            "action": "modify",
            "path": "docs/design/ARCHITECTURE.md"
          },
          {
            "action": "create",
            "path": "test/integration/batch.js"
          },
          {
            "action": "create",
            "path": "test/integration/lives.test.js"
          },
          {
            "action": "create",
            "path": "test/integration/support.js"
          }
        ],
        "plan": "Add test/integration/support.js (QS1 setup, seed search, policies, cached lives with timing), lives.test.js for the assigned acceptance items with the real areas, and batch.js for the 100-life measurement; profile the slowest life for core hotspots; record the measured values in ARCHITECTURE.md D12 and close the resolved open items.",
        "rationale": "Stage A (21.2) needs a video-only life and a streaming life to run headless to the end with the real areas; the user decided to keep the major-choice frequency, so it is measured and reported, not tuned. Seeds are chosen by searching the start setup so the tests do not depend on fixed numbers.",
        "review": null,
        "summary": "Headless full-life tests with the real person, activity and life areas: video-only and streaming lives to RESULT, AT03/AT14/AT20/AT26/AT75/AT91 and the AT72 hiatus/job-change part, answerKeyed plus fixed policies, and a gated 100-life measurement (run p50 0.21 s, max 1.98 s; save p50 1.34 MB, max 5.91 MB; 5.20 major choices per life). node --test 290/290.",
        "unverified": [
          "The AT20 hiatus drop is small (old works keep their views during a hiatus, as designed); a stronger shrink would be an activity tuning question, not tested here.",
          "Saving takes up to 0.31 s for the biggest life on this PC; whether that causes a visible stutter in the browser at 4x is for the UI work to observe."
        ],
        "usage": {
          "cost_usd": null,
          "models": {
            "claude-opus-5-5": {
              "cache_creation_input_tokens": 41386,
              "cache_read_input_tokens": 12163739,
              "cost_basis": null,
              "cost_usd": null,
              "input_tokens": 32,
              "output_tokens": 30541
            }
          },
          "reason": null,
          "scope": "session_window",
          "status": "reported"
        },
        "verified": [
          "node --test in the workspace root: 290 tests, 290 pass, 0 fail, 0 skipped, about 9.5 s; the 9 integration tests take about 7.7 s.",
          "AT26: the first video/off seed runs 180 months with the videoOnly policy, every week has null concurrent viewers, liveMode never changes, works and work comments keep coming; a streaming seed shows concurrent viewers only in streamed weeks.",
          "AT91 through src/api.js and the session at 4x reaches RESULT with only major-choice inputs and gives the same save text as the plain loop; AT14 replay from opLog and save/load at a pending choice and mid-week give the same state hash; AT03 shows only choice stops.",
          "AT20: a low-profile life (2,045 subscribers, 81 works) runs to the period limit, a salaried life has job income every full month, and a 4-week hiatus has no new works and fewer new subscribers (23.3 to 21.8 per week); AT72 part: core disposition and hash unchanged in a life with a hiatus and a job change and after save/load.",
          "100-life batch (VTL_BATCH=1, answerKeyed): run min 0.06 [local-path] p50 0.21 [local-path] p90 0.61 [local-path] max 1.98 s; save p50 1.34 [local-path] p90 2.47 [local-path] max 5.91 MB, write within 0.31 s; major choices mean 5.20 (0-11); 92 period_limit, 8 final_end. A profile of the slowest life (Shorts, 2,782 works) puts about 15% in core checks and hashing; the largest costs are in activity audience and attribution steps."
        ]
      },
      "state": "succeeded",
      "work_id": "w-ffad6b3f6de9d8fb"
    }
