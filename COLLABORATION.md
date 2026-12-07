# Collaboration and current status

RARE Air is a free daily trivia game at https://krillionunlimited.top/. Source: [glovenone/rare-air](https://github.com/glovenone/rare-air). Read [AGENTS.md](AGENTS.md), [PROGRESS.md](PROGRESS.md) and [mobile release state](release/mobile-daily.md). The backend remains Cloudflare Workers, D1 and SQLite Durable Objects.

## Verified December 8, 2026

| Channel | Actual state | Language/content coverage |
| --- | --- | --- |
| Website | Source `7c3d50de8b61e15abe9b0f7e98c31f4cec404251`, Cloudflare `2a9b0836-f7d5-474c-8ec5-f718116fa6b5`; optional scorecard link and APK15 entry deployed | Eleven languages,606 prompts,99 public pages,latest `2026-12-06-daily` |
| Direct Android APK | Public1.0.12/code15, native source `341b891`, release `android-v1.0.12`; anonymous download/certificate/hash verified | Eleven catalogs,606 offline prompts |
| Google Play | Last actual December7:13 published closed Alpha;14 and606 English description submitted with automated prechecks pending | Published13:605 prompts; submitted14:606; eleven catalogs,managed publishingOFF |
| Next Play candidate | Signed AAB1.0.12/code15 prepared and tested, not uploaded | Eleven catalogs,606 prompts,optional scorecard link |
| Apple public | Fresh official Lookup remains1.0.1,releasedNovember17 | Earlier ten in-app catalogs; storefront metadataEnglish |
| iOS uploaded |1.0.11/build14 already uploadedDecember7; processing/association/review not verified | Eleven packaged languages,606 prompts |
| Next iOS candidate |1.0.12/build15 source/resources prepared; repeated SwiftPM manifest pre-execution stalls prevent a successful archive or simulator acceptance | Eleven source catalogs,606 prompts; no15 native delivery claimed |
| WeChat | Separate Canvas test project | Independent localization/social/formal-account acceptance required |

Supported languages: English, simplified Chinese, Spanish, French, Portuguese, German, Japanese, Korean, Russian, Arabic and Indonesian. Browser/device language matching, English fallback and persistent manual selection remain. Spot-checks do not replace a full native-speaker review.

## Delivery and validation

How to fly now offers **Include game link** for solo scorecards. It defaults to on, preserves the choice on this device, works offline and falls back to the current session if storage is denied. Website tabs synchronize the choice. Only the final homepage line changes; score, tier symbols, date/mode, active clocks and friend/table invitations remain intact. No reminder collection, payment, paid gate or analytics event was added.

The bank, site and mobile builds, TypeScript, 80 tests and five real local D1/DO integration groups pass. Seven actual Android 16/API 36 cases pass, with a final full seven-test rerun on the identity-verified dedicated QA emulator: English preference/input/clock/persistence, Arabic at 320px, home/icons/offline report/system chooser, online background/resume, motion persistence, localized non-color progress/history and exact native ACTION_SEND text with the link off/on. The text check intercepted and cancelled the QA intent without sending to anyone; the normal system chooser passed separately. The installed APK hash matches the release. Cleanup caught an earlier emulator-serial labeling mistake; prior test evidence was retained, the density change was restored, and the full suite was repeated on the verified owned device before cleanup. Other emulators were left running.

Initial private fixture failures remain recorded: an already-expired clock and a premature asynchronous language assertion were corrected using the existing Calmer sky setting and awaited labels, without changing the APK. Actual captures were inspected. An initial Arabic report capture includes a picker-dismissal transition; the final dedicated-device settled Arabic report was also inspected. Recheck the language control at the narrow English result-header edge. Physical haptics, hardware passkeys and full native-speaker review remain pending.

APK SHA-256: `eff3905dc485a39158d01db2307e380d1f59e6e4977f316517ab71d1fad6d4bb`. AAB SHA-256: `a09ac904e1895465fc7b0cf0c9711fcd02a5ddbe7947e77fed0a87f44dba06ee`. The existing release certificate and strict AAB verification pass. Actual build15 packages contain 30 legacy plus 576 expansion prompts, 606 translated entries, eleven catalogs, 100 HTML files and seven matching runtime assets. Website analytics and advertising are excluded. Preserve artifacts in `release/artifacts/2026-12-08-build15/` and all immutable uploaded14 binaries. A [new Android screenshot](release/screenshots/android-build15/README.md) is prepared, not uploaded to stores.

Live audits pass 99 URLs, 22 localized home/rules APK15 and Apple entries, runtime hashes including sharing.js, canonical/hreflang/title checks, structured data where present, robots/ads.txt, unknown404 and Apple HTTP200. Advertising stays off; website analytics requires consent. Twenty fresh US/GB trend signals qualified zero additions. The bank remains606 and no empty pack was created.

## Evidence limits and recovery

The owner's App Store Connect authentication takeover from December7 has not returned control. No CUA calls were made today, including other tabs or native apps. Do not repeat the login request or emit browser completion while waiting. GA4, Search Console and store queues were therefore not freshly read. Historical December7 analytics retain their original different windows. No new approval, tester, review or production state is claimed. Recruitment issue2 is open with zero comments; this does not establish absence of private feedback.

Twelve official competitor static snapshots match December7. Dynamic settings, wardrobe, party, packs and the $5 movie unlock were last observed December7; static equality does not verify unchanged dynamic offers or full parity. Conservative correction preview remains a scoped candidate. Preserve five 30-second questions, UTC reset, 150 free chapters, earned cosmetics and real opponents. Private subscription design separates the local sharing choice from paid/reminder/analytics consent and future payment changes. Public billing and reminder collection remain out of scope.

1. Inspect branch, upstream and worktree, then pull before code. Commit and push related source and records, verify the remote SHA and integrate main normally. Preserve unrelated worktrees.
2. After the owner explicitly returns browser control, inspect the current Google14 queue before any15 upload. Last actual state: one real opted-in tester and a disabled production application pending twelve continuously opted-in participants for fourteen days. Direct APK installs do not count.
3. Xcode account and cloud signing recovered December7; do not request another login based on old errors. Browser authentication is separate. Verify processed14 and the current draft, associate the correct build, use the build14 description/iosReleaseNotes (nextIosDescription/nextIosReleaseNotes belong to15), update the606 captures, choose automatic release and submit without uploading14 again. Keep Google managed publishing off.
4. iOS15 builds stalled before manifest execution, before signing. Preserve logs and stop only owned processes. Retry after the launch environment changes, then complete actual iPhone/iPad acceptance before distribution. No15 archive, export or upload is claimed.
5. Read main `release/private/daily-operations/2026-12-08.md`,delivery.json,native-acceptance.json,artifacts.json,live-verification.json,store-observation.json,analytics-observation.json,trend-decisions.json,run-state.md and cleanup.json. Private credentials,contacts,reports and designs remain ignored.

The daily07:00 Asia/Shanghai task continues. China remains deferred; WeChat is separate.
