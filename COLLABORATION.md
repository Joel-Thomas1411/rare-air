# Collaboration and current status

RARE Air is a free rare-answer trivia game at https://krillionunlimited.top/. Its backend uses Cloudflare Workers, D1 and SQLite Durable Objects. Source is at [glovenone/rare-air](https://github.com/glovenone/rare-air). Read [PROGRESS.md](PROGRESS.md) for dated implementation and release events.

## Verified delivery on November 29, 2026

| Platform | Actual state | Language coverage |
| --- | --- | --- |
| Website | Source `698fc95`, Cloudflare `3b720d96-01c3-44e6-a694-3e4d07daaaca`, deployed and publicly verified | Eleven languages, 604 prompts, 99 public pages |
| Android direct APK | Public 1.0.7, code 10, source `52d31be`, GitHub release `android-v1.0.7` | Eleven catalogs, 604 offline prompts |
| iOS prepared candidate | 1.0.7, build 10, same native source, archived and simulator-tested; distribution export/upload pending | Eleven declared and packaged languages, 604 offline prompts |
| Apple public store | Official Lookup verified 1.0.1 on November 29, released November 17 | Earlier build has ten in-app catalogs; storefront metadata reports English |
| Google Play | November 29: 1.0.6/code 9 plus listing/privacy remain three changes in review; managed publishing off, one tester, production eligibility pending | In-review build 9 contains eleven catalogs and 603 prompts; build 10 is a separate later candidate |
| WeChat | Separate Canvas test project | Requires its own localization and social acceptance |

Supported game languages are English, simplified Chinese, Spanish, French, Portuguese, German, Japanese, Korean, Russian, Arabic and Indonesian. First visits traverse browser/device preferences and fall back to English; manual choices persist. Machine translation and selected terminology corrections are not a complete native-speaker review. The rules now include Korean in their language enumeration in every locale.

One question inspired by a current UK mathematics trend covers the original seven Millennium Prize Problems, verified against Clay Mathematics Institute. It explicitly includes the solved Poincare conjecture. All seven answers, common aliases and ten contextual translations are included. The new batch first becomes eligible on November 30 UTC; practice can use it now. All eighteen earlier daily schedules and 150 chapter definitions remain unchanged. The November 23 film pack retains its first eligibility November 24 and four accepted actors. Published packs remain append-only.

## Gameplay and customization

The homepage separates the prominent daily launch, four game-mode cards, a gold Icons & rewards entry with balance, and the passport entry. Main titles are 22px on desktop and at least 20px on phones. Three icons are free; six cost 120-600 earned Sky points. D1 authoritatively stores balances, ownership and selection with retry/concurrency protection. Replays only add improvements to eligible daily/chapter rewards.

Cloudflare passports, passkeys/recovery, explicit guest import, cross-device online history, spoiler-gated friend comparisons, block/report controls, real 2/3/6/10-seat rooms and exactly-once Elo remain the baseline. Public queues contain real participants only. Nine topics, 150 chapters, nine environments and eight companions remain free. The separate WeChat project does not inherit web/native acceptance automatically.

## Release evidence

The [Android 1.0.7 release](https://github.com/glovenone/rare-air/releases/tag/android-v1.0.7) contains the signed APK and SHA256SUMS. Fresh anonymous download SHA-256 is `96450a7f6f5ce3fd69dcfd5f5921188cc060dac5169992e240b6d6b092f0fc16`, signed by the existing project key. Prepared AAB SHA-256 is `84eb2aaf52a67fbcd0e773b012bd7ac1719f1b5fc6fe43fc2b6b524803eb1102`. Earlier tags and uploaded Google build 9 remain immutable.

The complete bank/site/mobile pipeline, TypeScript, 69 tests and five real local D1/DO groups pass. New final-build acceptance on November 29 passes two Android 16/API 36 cases, three iPhone 17 Pro/iOS 26.5 cases and one Korean 13-inch iPad Pro (M5)/iOS 26.5 persistence/rotation case. Actual final screenshots were reviewed. Physical haptics and hardware-specific checks remain separate.

APK, AAB and iOS archive share verified JS/CSS, 604 prompts, eleven catalogs and 100 HTML files including licenses. Website analytics/ads are excluded. Actual bundled content checks all seven new answers and 179 accepted names. Strict AAB verification passes using the existing trusted project keystore, with timestamp/JAR-stream warnings retained. The iOS archive has a valid development signature; distribution cloud signing/export remains required. Artifacts: `release/artifacts/2026-11-29-build10/`. Private evidence: `release/private/daily-operations/2026-11-29/`.

All 99 live pages pass status/canonical/reciprocal hreflang/title/initial-visible-heading/noindex/analytics/ad-verification checks; JSON-LD is parsed where present. All 22 localized home/rules entries link the new APK and Apple listing. Public asset bytes match source; robots/ads.txt work and unknown routes return404. No ads are delivered. Technical checks do not guarantee indexing or growth. Actual GA4/GSC dated reports are private; GSC still has pages awaiting crawling/indexing and insufficient field CWV data.

## Resume order

1. Inspect branch, upstream and worktree; pull before code, commit/push related changes and verify remote. Preserve unrelated work and published packs.
2. Use final `release/artifacts/2026-11-29-build10/RARE-Air-1.0.7.xcarchive`; a verified copy is in the November29 Organizer folder. Never upload older local build9 archives as the latest candidate or replace a published/uploaded build.
3. Check current queues and uploaded numbers in the operational Chrome profile (currently displayed as happy). Google1.0.6/code9 remains in review. Preserve that queue and prepare build10 separately; submit the later candidate only when the platform/current queue permits. Managed publishing stays off; actual Play enrollment remains one of twelve needed for fourteen continuous days.
4. Apple public1.0.1 is available, but fresh November29 ASC navigation still returns authResult=FAILED. Actual November26 Xcode GUI showed an empty account list; owner restoration was requested and remains pending. Do not loop through the same export/login request without evidence of recovery. Once restored, check current uploaded codes, export the latest archive with existing cloud signing, associate the correct build and select automatic approval release.
5. Submitted Google build9 listing/privacy disclosures stay distinct from the later604-prompt draft. `googleDescription` and `androidReleaseNotes` retain exact submitted9 text; `nextAndroidReleaseNotes` and `nextCandidate` describe10. Update store screenshots using actual final native captures when preserving the current queue allows it. No new legal terms or security settings were accepted today.
6. Continue rolling GA4/GSC observation with actual windows. Sitemap was read successfully November29 and discovers99 URLs; no unchanged resubmission was needed. German-language query intent warrants monitoring existing localized pages, not thin new pages or keyword stuffing. Private subscription design keeps all existing languages, chapters and corrections free.
7. November29 anonymous browser inspection verified competitor party/settings/wardrobe and a last-movie-chapter one-time paywall. Full parity is not claimed: RARE uses five 30-second stages, curated aliases and a fixed relay timer. Next free UX candidate is an explicit lighter-animation preference alongside system reduced motion; validate timers/input, eleven languages and native layouts before packaging. Do not rebuild immutable10 for speculative work.

## Operational boundaries

Ads remain disabled, subscriptions/reminders remain private design, and existing free gameplay/social/cosmetics remain free. China stays deferred. Credentials, signing material, contacts, detailed analytics and raw account screenshots stay private. Use [README](README.md) and read [AGENTS.md](AGENTS.md) before further work.
