# HOiptvplayer Foxxum 0.2.7 Beta
Port of the supplied HOiptvplayer Tizen 2.2.9 RC9 source, not a final release. Native HTML5 default; CE-HTML/OIPF and Smart Auto available; 1280 x 720; Chromium 39 target. Original HTML, icons, splash artwork, theme palettes, catalogs, source management, remote control, audio modules adapted for browser hosting (written Mushaf removed in 0.1.3). English default, Arabic selectable. Classic and Modern layouts use precompiled static CSS and flex fallbacks. CSS custom property-driven opacity controls, Samsung AVPlay, Stalker, backup/restore and YouTube are deferred. Original fonts and third-party player bundles are not distributed in this port. Quran recitations and radio retained; written Mushaf no longer included. The source notice from RC9 is retained for provenance. `compile-foxxum.cjs` optionally regenerates CSS with Node + postcss from the root directory; no build required to deploy.

## 0.2.7 Beta — Touch controls

Open the same player URL on a phone or tablet. Tap a field to type or paste, tap a category or video, and swipe vertically to browse. The on-screen remote sits below the picture in portrait. In landscape tap ☰ to show or hide it. Touch operates the player on the current device. Its subscriptions belong to that browser profile.

## 0.2.6 Beta — First playlist and home controls

When no personal playlist is available, the QR opens after startup or removal of the last source. Press Back for manual entry. The source menu omits bundled samples. Home keeps account details above the cards and remote controls at the bottom.

## 0.2.5 Beta — Add from phone

Open Sources menu → Add from phone or press Red in the source form. Scan the QR to open https://kaboony.github.io/ho-iptv/ with a one-time pairing fragment. Send Xtream or M3U, review on TV and choose Save & verify, then session or permanent storage. Back cancels pairing. Codes expire after ten minutes. The original Firebase project relays AES-GCM encrypted messages. TVs without Web Crypto can use manual entry. Permanent TV storage remains unencrypted.

## 0.2.4 Beta — Auto Smart buffering and reconnects

Slow startup, waiting, stalls and network timeouts use the current engine and the existing retry budget. Auto may try the other engine on an unsupported format or startup decoder error. Explicit selection stays available. Hardware validation should cover both HTML5 and CE, a slow first frame, disconnection and recovery during live and VOD, and sound after recovery.

## 0.2.3 Beta — source storage and theme build

For a persistent Xtream account, choose Add source → Xtream → Save & verify → Save on this TV. The confirmation appears after a durable localStorage write or a completed IndexedDB transaction. A failed save keeps the entries in the form. Session only keeps new subscriptions in memory until reload. Saved credentials are unencrypted and tied to this TV browser profile and hosting origin. Clearing site data removes them.

New localStorage installations use the HOiptvplayer prefix. Existing storage namespaces, IndexedDB mirrors, parental PINs and older backup identifiers remain compatible. Erase all data also clears cached radio stations and last-played radio and recitation entries. The optional PostCSS build regenerates all 18 themes using only the distributed CSS sources.

## Test the release on GitHub Pages

Publish from the root of `main` with `git push origin main`. Keep `index.html`, `.nojekyll`, the CSS, scripts, images and sample media in their original paths to serve the release at the existing GitHub Pages address.

On the TV, check the splash screen for 0.2.7 Beta. Use an authorized source to compare HTML5, CE-HTML and Auto Smart.

## Important limitations
GitHub Pages hosts only static files; no proxy or backend is included. Direct Xtream and M3U catalog requests need provider CORS permission and compatible HTTPS. HTTP sources may be blocked when the page is HTTPS; do not disable security or send credentials to an unknown relay. Data saved to localStorage/IndexedDB on the television is not encrypted; never use a shared device for sensitive credentials and never commit them to GitHub. HLS/TS video support already established on this TV for test assets; the actual provider streams and catalog are not verified. Some settings/visual effects and actual device performance remain untested. Browser automation was attempted but navigation was blocked by environment policy (ERR_BLOCKED_BY_ADMINISTRATOR). JavaScript was parsed against ES5 and package references checked; neither real television nor end-to-end browser execution was verified. Test demo, remote, source API, radio, Quran, storage, and laptop-off use before adoption. The source is not modified outside this package.

## 0.1.1 Alpha changes
- Modern: explicit 5 primary horizontal cards + 2 secondary cards, independent of CSS Grid and wrapping. Classic is unchanged.
- Native live: a fresh video element per tune, one progress-based timeout owner, no concurrent bitrate request for live, longer genuine-stall timeout (25s minimum) and connection grace (30s minimum), finite recorded demo closes normally instead of reconnecting forever. Repeated failures are capped by the selected retry count. This is a targeted fix, not verified on real TV.
- Source privacy: choosing Session only on save keeps new source records and app JSON/IndexedDB writes in memory until page reload; previously saved sources remain on disk, and some non-sensitive UI preferences (including last-source ID) can still be written. Save on TV is explicitly unencrypted. HTTP warning; mask URL/user/password; yellow key reveals keyboard text if needed. Raw network persistent cache disabled; raw playback errors removed from console and display; automated third-party metadata searches disabled. Provider-supplied artwork, streams, and EPG can still make external requests; old Chromium does not guarantee modern referrer protections. No encryption or complete security audit. Use disposable credentials while testing. Settings > Data > Erase all data clears app storage, including the app IndexedDB, then reloads on confirmed transaction. Other sites on the same origin can still read persistent data; avoid sharing origin with untrusted projects. Do not upload personal lists or keys to GitHub.
- Verified ES5 syntax for app JS and inline scripts; isolated simulated live progress/stall and session JSON tests; all index asset references exist. Browser automation attempted but blocked by environment policy. No device or external Xtream test performed. The included diagnostic remains the original 0.0.2 for comparison.

## 0.1.2 Alpha – Modern readability
User confirmed TS and HLS playback on TV in 0.1.1. No playback or source/privacy logic changed. Modern hub uses a fixed 720p canvas (350px primary cards, 98px secondary cards, 26px titles, 18px subtitles); increased Modern list and settings row sizes. Classic unaffected. Actual television layout and full app regression still require testing.

## 0.1.3 Alpha
See RELEASE-0.1.3.txt. After extracting, explicitly remove old `mushaf/` and `js/app/mushaf-bridge.js` from the existing checkout using `git rm -r --ignore-unmatch mushaf js/app/mushaf-bridge.js`. This does not remove personal TV data.

## 0.1.4 Alpha – episode compatibility
Normalize additional Xtream episode metadata shapes and IDs, retry provider-declared same-origin alternate URLs or refreshed container metadata once on episode errors, recognize explicit season/episode names in M3U series groups, and show redacted episode diagnostics. No codec conversion or relay. Existing native player, live watchdog, layout and source storage unchanged. Actual provider and TV tests required.

## 0.2.0 Beta
Modern movie and series poster grid: four columns, two rows, mirrored RTL. Fixed settings viewport, scroll selected row and category into view, and cap repeated direction events in browsing/hub/settings. Third-party provider artwork is off by default (Settings > Security > Third-party artwork); provider/same-origin images allowed, HTTPS only for opt-in third-party art. This filters the app's direct artwork URLs, not redirects or all network requests. Existing sources and unencrypted local storage retained. URL-shaped errors redacted; fatal playback overlay has no spinner. No codec conversion, relay, or changes to native media engine. Local Chromium isolated layout checks passed; full app navigation blocked by environment policy. Actual TV, provider and Chromium 39 require regression testing.

## 0.2.1 Beta — selectable player experiment
Settings > Playback > Player engine: Native HTML5 (default), CE-HTML (experimental), MSE fMP4 (experimental), Auto (experimental: native first, then suitable alternatives on unsupported-source errors). Explicit selection does not silently fall back to a different engine. Quick menu > Choose player switches an active stream without persisting the global setting. Quran/Radio remain on Native HTML5. No external player library, proxy, transcoding service or new credential storage. Existing source data is preserved.

Source Menu > Engine test source adds HO Engine Test 021 (synthetic MP4, MKV with the same H.264/AAC tracks, TS, recorded HLS/TS, fragmented MP4 and recorded HLS/fMP4). It does not replace existing sources. Test each engine separately, selecting it in Settings before playback. CE uses the OIPF A/V object; API presence, progress, audio and picture must be verified on the real TV. CE seek/aspect/audio-track/subtitle support may be limited. MSE is a bounded experimental AVC/AAC fragmented-MP4 reader, with a basic unencrypted single-rendition fMP4 HLS VOD path; no TS demux, MKV remux, master playlist, live HLS, DRM, or arbitrary seek outside the buffered range. It starts from zero; cross-origin requests require provider CORS and HTTPS compatibility. Ordinary non-fragmented MP4 and MKV should be tested on HTML5 or CE, not MSE. The test assets are derived from the bundled synthetic test-360.mp4, not third-party video.

HLS.js 1.7.3 in the supplied Tizen source is not redistributed: old-device runtime compatibility and exact dependency license notices could not be verified, and fetching a pinned legacy bundle failed. No fake entries for HLS.js, MPEGTS.js, DASH, VLC, MPV or MKV remux. Full app browser navigation is blocked by environment policy. Isolated modern Chromium playback of both fMP4 paths succeeded; CE controls/lifecycle tested against a simulated A/V object only. No real Tornado playback proof. Do not adopt experimental engines until TV tests pass. The next 0.2.2 Beta should remove failing engines, then 1.0.0 after regression testing.

## 0.2.2 Beta — compatible engines and smart selection
User reported CE-HTML/OIPF very good and MSE fMP4 not working on Tornado. Removed the MSE adapter and menu option; old MSE preference normalizes to HTML5. Native HTML5 is the existing/default fixed choice; select Auto (Smart) in Settings > Playback to remember the successful engine per stream. Both manual settings remain fixed; quick menu permits an explicit one-stream override. Auto uses remembered engine first, otherwise HTML5; switches at most once per playback attempt on unsupported format or startup timeout/decode failure. Temporary buffering does not switch engines; post-start network errors/timeouts use the existing retry path. Smart memory saves after 5 seconds with advancing playback, not mere API detection; sound still requires human confirmation. Local bounded hashed stream keys (600 entries, 30 days); no new persistent engine memory in Session only mode. No claim that all MKV/codecs work. Previous test clips retained for compatibility with saved test sources. Quran/radio still native. Remove old js/fox-mse.js from checkout when updating. No hardware verification of new Auto behavior.
