# Mobile release preparation

Current direct Android release is **1.0.12 (15)**, with 606 offline prompts in eleven languages and a free device-local choice to include the game link in solo scorecards. Seven actual Android 16/API 36 cases, signature/content checks and an anonymous download verify. Native source: `341b891`. APK SHA-256: `eff3905dc485a39158d01db2307e380d1f59e6e4977f316517ab71d1fad6d4bb`. Artifacts are preserved in `artifacts/2026-12-08-build15`; a [real feature capture](screenshots/android-build15/README.md) is prepared. Website source `7c3d50d`, Cloudflare `2a9b0836-f7d5-474c-8ec5-f718116fa6b5`, serves the feature and APK15 link across 22 localized download entries. [Handoff](../COLLABORATION.md) · [Daily evidence](mobile-daily.md).

Last actual Google observation on December7:13 published to closed Alpha;14 and the606 listing submitted with automated prechecks pending. No fresh console read is available while the owner's browser takeover remains pending. AAB15 is prepared, not uploaded. Apple public remains1.0.1; iOS14 was uploaded December7, with processing/review association unverified. iOS15 source/resources are prepared, but archive/simulator builds stalled before SwiftPM manifest execution. No15 archive, native acceptance or upload is claimed. Xcode cloud signing recovered; do not infer another login requirement. Preserve immutable14 and exact submitted text. Apple automatic release and Google managed publishing off remain required.

## Historical delivery — December 3, 2026

Website source `06d7960`, Cloudflare `2378ed03-61b4-4626-9a60-b796518e4347`, and direct Android 12/native source `61f562a` remain deployed. Fresh bank/site/mobile builds, TypeScript, 76 tests,five local integration groups and all 99public pages/22download entries pass. Immutable12hashes/runtime/signatures match. Reuse actual December 1 Android 4/iPhone 4/iPad 1 acceptance; no new native device run or binary today. Earlier Google 9 publishedDecember 1;12 is inreview, not production. Production still requires12 real continuous 14-day participants.

The development-signed iOS 1.0.9/build12 archive is in theDecember 1 Organizer folder. Fresh ASC still requires sign-in, and the earlier actual Xcode account/export dependency remains. No repeat export/login attempt without recovery. Apple Lookup and directpublicHTTP 200 were freshly verifiedDecember 3. Keep public 1.0.1 separate from prepared 12.

[Current Android captures](screenshots/android-current/README.md) show actual final12 home/icons/Calmer sky and are included in the submitted Play gallery with three older question/report/flight images. Actual iPhone 1206×2622 and Korean iPad 2752×2064 feature captures remain prepared, not uploaded to Apple. Exact submitted 12 text and preserved 9 text are in [submission records](store-submissions/android-1.0.9-12.json). Older sections below remain dated historical evidence.

## Product configuration

- Name `RARE Air: Daily Trivia`
- Language English (U.S.)
- Identifier `com.letuzhixing.rareair`
- Current source/direct Android version 1.0.12, build/code 15; iOS15 not archived,uploaded iOS14 preserved
- Minimum iOS 15.4, matching the game’s dialog, array and structured-clone APIs. [WebKit release notes](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/)
- Games, Trivia and Word on Apple
- Free to play
- New Apple versions use automatic release after approval, and Google managed publishing stays off
- iPhone and iPad distribution, with 174 overseas regions selected for the release draft

English store text is in [store-metadata.en-US.json](store-metadata.en-US.json). The privacy and support URLs use the purchased domain `krillionunlimited.top`. The website's 99 localized public pages across eleven languages are live over verified HTTPS. Set `SITE_URL` to override the build origin. Daily development, testing and publication follow [the mobile release workflow](mobile-daily.md).

## Build

```sh
npm ci
npm run check
npm test
npm run mobile:sync
```

For a custom origin, run the site and mobile build commands with `SITE_URL` set to that HTTPS origin. The mobile build bundles the question bank available at build time. Store version 1.0 packages 400 offline practice prompts. Third-party license texts are bundled under `/licenses/` and linked from About & privacy.

### Android

Use JDK 21 and Android SDK 36. Set `JAVA_HOME` and `ANDROID_HOME` to those installations.

```sh
./android/gradlew -p android assembleDebug
RARE_ANDROID_SIGNING_PROPERTIES=/absolute/private/android.properties \
  ./android/gradlew -p android bundleRelease
```

The external signing properties file contains `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. Restrict it and its keystore to the owner. Keep a secure backup of the upload key for future app updates.

The bundle is produced at `android/app/build/outputs/bundle/release/app-release.aab`. Verify its signature with JDK `jarsigner -verify`. The debug APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.

On November 15, a signed release APK was built with the existing project key and published as the `RARE-Air-1.0.apk` asset of GitHub release `android-v1.0.0`. The direct download is configured in `src/site-config.js` for the homepage and rules page. Its package is `com.letuzhixing.rareair`, version 1.0 (1), minimum Android 7.0, size 5,968,576 bytes. APK v2 signature verification passed, and a fresh public download matched SHA-256 `8ee9f29f64b0a6a6e546d8634a1439abbd2c4737bd49aedc7d162e1f2782f16b`. Physical Android device validation remains pending.

Apple approval was verified on November 15. Version 1.0 build 1 was released to its existing 174 selected regions, and App Store Connect changed to Ready for Distribution. The generic public URL initially showed page-not-found, then became available and redirected to the US product page during the same session. The website now links directly to the verified US listing at `https://apps.apple.com/us/app/rare-air-daily-trivia/id6834294339`. The verified listing shows the correct app, publisher, free price, screenshots and iPhone/iPad support. The website's Apple availability flag is now enabled. Version 1.0.1 build 3 was submitted on November 16 with automatic release after approval. See `mobile-daily.md` for the current submission record.

The website GA4 integration was activated on November 15, 2026, with public measurement ID `G-XQLKBWY0SS` in `src/site-config.js`. The independent RARE Air property `564365601` belongs to the owner’s existing MovieWord account `377206389`, and its website stream is `16343085364`. Reports use Asia/Shanghai time, the Games category and the small-business size setting. The live consent flow was exercised in the owner-designated Chrome profile. Google Analytics Realtime showed one active test user, page views, first_visit, session_start, user_engagement and an Android app_download_click. A one-time visit to the privacy page recorded one page view after globally disabling automatic startup page views before tag initialization. Initial verification data includes test visits recorded while correcting duplicate page views. The controlled Chrome APK download attempt reached a client-blocked GitHub release-asset page. The app_download_click event was received successfully. Website collection follows visitor consent and sanitizes page addresses and referrers. Enhanced measurement is disabled, and the site sends explicit page_view and app_download_click events. Packaged mobile and WeChat gameplay retain their native-build exclusion. The property dashboard is https://analytics.google.com/analytics/web/#/a377206389p564365601/reports/intelligenthome and the realtime report is https://analytics.google.com/analytics/web/#/a377206389p564365601/realtime/overview. Project maintenance requirements are in `AGENTS.md`.

Cloudflare version `e74df229-e407-439a-99b2-e1437d3c6be0` publishes the homepage and rules-page app links. The deployment passed TypeScript checks and all 21 tests. Public HTTPS checks confirmed both download entries and the Apple coming-soon label. Future browser work uses the owner's `happycoin` Chrome profile.

### iOS

Open `ios/App/App.xcodeproj` in Xcode. Use the configured Apple team, register the bundle identifier, and select a distribution provisioning profile. Build and archive the App scheme for a generic iOS device. `export-options.plist` configures an App Store Connect export with manual version numbering.

The simulator can build with `CODE_SIGNING_ALLOWED=NO`. A device archive built that way requires distribution signing before upload. Check Xcode Settings → Accounts for the existing developer account and team before requesting another login. On November 17, CLI export returned `No Accounts` while the GUI account remained valid. Organizer successfully exported build 5 using its existing cloud-managed distribution certificate. With no local Apple Distribution private key, use Organizer → Distribute App → Custom → App Store Connect → Export → Automatically manage signing, keeping version/build management disabled. See [signing verification](mobile-daily.md#november-17-xcode-signing-verification).

## Store assets

- `google-play-icon.png` is 512 × 512
- `google-play-feature.png` is 1024 × 500
- `feature-graphic.html` is the source composition for that graphic
- `screenshots/ios-6.9/01-updraft.png` is a captured iPhone 17 Pro Max screen at 1320 × 2868
- `screenshots/ios-6.3/` contains three captured iPhone 17 Pro screens at 1206 × 2622
- `screenshots/ipad-13/` contains captured iPad Pro screens in portrait at 2064 × 2752 and landscape at 2752 × 2064
- `screenshots/android-phone/` contains four API 36 emulator captures at 1080 × 2400
- The iOS app icon is 1024 × 1024

The medium-display iPhone and iPad 13-inch sets have been uploaded to App Store Connect, with three screenshots assigned to each device family. Google Play has the icon, feature graphic and four Android screenshots assigned and saved in the complete English listing. JPEG upload copies are converted from the captured PNGs without changing their dimensions. The current App Store form treats the 6.1/6.3-inch set as required and the captured 6.9-inch set as optional. The feature graphic reuses the project's generated sky, balloon, cloud art and locally licensed fonts.

## Privacy preparation

Online gameplay sends a randomly assigned player identifier, chosen answers, scores and timing information to the Cloudflare service. Local offline practice and its history stay on the device. Cloudflare service observability processes technical request information. Native sharing sends a score only through a destination chosen by the player.

The Apple privacy draft declares User ID, Gameplay Content, Product Interaction and Other Diagnostic Data for App Functionality. It conservatively marks these categories linked to the player identity because online sessions use the persistent anonymous identifier and request diagnostics may be correlatable. Tracking is false for each category. The app's privacy manifest matches this draft. The publisher should verify the final labels against deployed infrastructure before publishing them. [Apple privacy definitions](https://developer.apple.com/app-store/app-privacy-details/)

The Google Data safety form has been saved for review, with its source record in [google-data-safety-draft.json](google-data-safety-draft.json). Cloudflare is the hosting processor. The connected launch screen requests the daily summary automatically, so anonymous identifiers, app interactions and diagnostics are marked required. Typed answers are optional because players can choose offline practice. The previously saved form declares HTTPS transport and the hosting service-provider sharing exception. The build 9 account creation, working account-deletion URL, optional User IDs and chosen nickname Name declarations were saved in Play Console and submitted on November 26. The console explicitly defines Name to include nicknames. Diagnostics include the Analytics purpose for service monitoring and error diagnosis. [Google Data safety definitions](https://support.google.com/googleplay/android-developer/answer/10787469)

The Apple age questionnaire calculated 13+ for most regions. It records frequent contests because daily leaderboard rankings are part of play, infrequent fantasy violence and weapon references from a small number of curated book and board-game prompts, infrequent alcohol references from cocktail and whisky knowledge questions, and the absence of the other listed mature themes. Regional ratings are calculated by Apple. Alcohol references make the app unavailable in Afghanistan and Morocco. New daily question packs need to preserve this content scope. Review the calculation when adding new content categories.

## Verification on November 13, 2026

- Eleven unit tests passed, including five-round offline scoring, hidden prompt state, idempotency and stale-session handling, a complete WeChat-shaped keyboard and touch flight, and long-term wrapping across all 400 prompts
- Local Worker/D1 integration tests passed, including concurrent answers, ownership, timeout and historical-session compatibility
- Seven crawlable routes passed metadata, heading and internal-link checks, with an unknown URL returning HTTP 404
- A browser practice flight completed through the normal entry point with four correct answers and an expired final round, producing a 3,500-meter report and accepted-answer review
- iPhone simulator online practice accepted two consecutive answers, confirming native transport and cookie ownership across requests
- iOS simulator build and unsigned device archive succeeded
- Android debug APK and signed release AAB builds succeeded, and the app launched in an API 36 emulator
- The refreshed Android bundle packages the custom-domain origin and passes JAR signature verification
- iPhone offline practice completed five rounds through its UI, producing a 4,000-meter report, saving history and opening the native share sheet
- Medium iPhone offline input accepted Dark blue for 1,000 meters and advanced to the next prompt
- iPad rotation passed in both orientations, and offline input accepted New Jersey for 100 meters
- The custom-domain website completed a five-stage daily flight through its UI, with three correct answers, two expired rounds and a 3,000-meter report
- All seven HTTPS pages, robots.txt and sitemap.xml returned HTTP 200, an unknown URL returned 404, and HTTP redirects to HTTPS with 301
- Google and Cloudflare public resolvers returned the new Cloudflare nameservers and DS record, with authenticated A responses confirming the DNSSEC chain
- Android emulator touch input accepted Wisdom and Gold for 500 meters each, completed a five-round 1,000-meter flight, saved the result in history and opened the native share sheet with the custom-domain link
- WeChat DevTools completed a five-round offline flight with three correct answers, two skips and a 1,600-meter report, verified native keyboard confirmation, balloon dragging and saved history
- WeChat Canvas wrapping now measures and renders long hyphenated terms consistently within the question card
- Physical-phone validation remains pending for Android and WeChat

## Publication handoff

The website's AdSense ownership verification and review request were completed on November 15, 2026. Ad delivery and automatic optimization are disabled. The reserved responsive ad unit and current review status are recorded in [AdSense preparation](adsense.md).

The Apple app record has its English description, keywords, category, subtitle, free price schedule and overseas availability saved. The supplied review contacts and 400-prompt review notes have been saved. Xcode's native Archive and Distribute workflow successfully cloud-signed and uploaded version 1.0 build 1. App Store Connect processed the build and attached it to the version. The exported `artifacts/RARE-Air-1.0-domain/App.ipa` passes strict code-signature verification and packages the custom-domain API origin. Apple support, marketing and privacy-policy URLs use the owned domain. The publisher approved the privacy-label accuracy declaration on November 13, 2026, and App Store Connect confirmed those labels as published. On November 14, 2026 at 09:13 Asia/Shanghai, version 1.0 build 1 was submitted for review under submission ID `46be5a4a-1adc-4acf-9bb6-fd36554af79b`. Its approval was verified and the initial manual release completed on November 15. The next 1.0.1 draft uses automatic release after approval. See [daily mobile releases](mobile-daily.md) for the current rollout and submission state.

The Google app record has been created under happycoin after the publisher approved its developer-policy and U.S. export declarations. The dashboard requires at least 12 opted-in closed-test participants for 14 continuous days before a production-access application. IARC terms and the inherited trader status were approved by the publisher. The trader setting, IARC questionnaire and Data safety form have been saved. IARC assigned ESRB Everyone, PEGI 3, USK 6, Korea 15+ and Taiwan parental guidance 15, with textual violence and alcohol references declared. The complete English listing is ready for review, with its icon, feature graphic and four screenshots saved. The support website and privacy policy use the custom domain. The Advertising ID declaration records no usage, matching the merged manifest and dependencies.

Google accepted the signed version 1 (1.0) AAB with target SDK 36 and minimum SDK 24. The Alpha closed-test release and notes passed release validation with no errors. Minification is disabled in this build. The optional Google Play Games on PC enrollment was removed while preparing the phone release. After the owner resumed tester recruitment, the Alpha audience was configured with the self-join RARE Air Android Testers group and expanded to all countries and regions offered by Play Console. Google approved and published the closed-test release on November 15, 2026. The enrollment page now offers Become a tester. The latest dashboard check shows zero opted-in testers. The 12-tester, 14-continuous-day requirement and production-access review remain outstanding. See [the Android testing record](android-testing.md) for enrollment instructions and verified outreach. The publisher approved Apple's content-rights declaration and supplied the review contact details. The content-rights declaration has been saved.

The publisher approved and completed the website publication at `https://krillionunlimited.top` on Cloudflare Free. Spaceship now delegates to `raquel.ns.cloudflare.com` and `will.ns.cloudflare.com`. The previous DNSSEC DS record was removed before migration, and the new Cloudflare DS record was added after delegation changed. Both public resolvers authenticate the resulting A records. Universal SSL is active and HTTP redirects to HTTPS. The original Workers endpoint remains enabled for existing clients. The daily content automation validates the custom-domain endpoint and starts from merged `origin/main`. On November 16 the owner replaced its fixed question quota with trend-led additions when suitable verified material exists. Domain research, account screenshots and binary artifacts are stored in ignored local release folders.

## WeChat game

The native Canvas project is in `wechat/`, with `npm run wechat:build` producing `dist/wechat`. The 1.3 MB build packages the released offline bank, shared scoring, native keyboard input, touch controls, updraft effects, local flight history and WeChat sharing. Its offline controls and complete flight flow have been exercised in WeChat DevTools. Daily mode correctly reports a connection failure because `krillionunlimited.top` is absent from the test account's legal request domains. The publisher selected the supplied official test AppID for local development on November 13, 2026. The local handoff archive is `artifacts/RARE-Air-WeChat-Test.zip`. Online phone testing and formal submission remain deferred until a formal game AppID, upload rights and the custom-domain request whitelist are available. See [WeChat setup](../wechat/README.md).
