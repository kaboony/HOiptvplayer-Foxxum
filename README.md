# HO IPTV PLAYER — Foxxum 0.0.2 Cloud Test
Hamza Omar Ali

Independent diagnostic derived from tested 0.0.1b. Tizen 2.2.9 remains the future UI reference; its source is not included. HTML5 native engine; CE-HTML controls removed from this test. All sample media copied unchanged from 0.0.1b, generated test patterns and tones only. No commercial channel URLs or subscription credentials included.

## GitHub Pages
Create a new empty public repository named `HOiptvplayer-Foxxum` (do not initialize with README). Extract this ZIP into its own folder, not the previous local test folder. From the extracted directory:

```sh
git init -b main
git add .
git commit -m "HOiptvplayer Foxxum 0.0.2 Cloud Test"
git remote add origin https://github.com/kaboony/HOiptvplayer-Foxxum.git
git push -u origin main
```

In repository Settings > Pages select Deploy from a branch, main, /(root), Save. Once GitHub reports the deployment successful, use the published HTTPS URL (expected: https://kaboony.github.io/HOiptvplayer-Foxxum/). Do not upload any private provider files or secrets. The page contains no remote libraries, telemetry, backend or proxy. GitHub Pages hosts only this diagnostic and small synthetic media files, not IPTV traffic. Its terms/limits apply.

## TV test
Open HTTPS page from Web App Tester. If it fails, test HTTP URL; it may redirect to HTTPS and is not guaranteed to work. If both fail, do not change firmware or disable security; test alternative hosting. If page opens, press Host test: marker + HTTP 200 verifies same-origin XHR. Then try MP4 720p, HLS (recorded VOD), TS (recorded file), MP3, AAC. Stop the laptop server and shut down laptop; repeat to verify independence. Pause/resume and seek +/-30 on MP4; Back exits full screen. Storage write/read: close and reopen exact same origin, then Read. Different protocol/domain has separate storage.

Optional direct URL: only use authorized streams. HTTPS page may block HTTP streams; try HTTPS provider first. Test API checks only authentication using provider player_api.php, not the channel catalogue. Credentials are not stored by the app, sent directly to entered provider, and fields cleared upon request; browser/network/provider can retain logs. On an HTTP page or provider, repeat Test API within 20 seconds only if accepting unencrypted transport risk; prefer HTTPS. HTTP status 0 is inconclusive (CORS, TLS, mixed content or network). No relay. Never share screenshots of credentials or private URLs. No bypass of browser security.

## Known limits
Chromium 39 user agent on the target TV; real cloud TLS and media behavior not tested here. HLS local sample is VOD, not live. TS/AAC may expose implausible duration; UI suppresses values over 24h, and disables seek for unknown/implausible duration. No full port yet. No deployment is performed by this ZIP.
