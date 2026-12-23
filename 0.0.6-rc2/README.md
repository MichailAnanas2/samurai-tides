# Samurai Tides 0.0.6 Playgama release candidate 2
Not approved for moderation yet.

Baseline: published 0.0.5 commit 9d01a44334d22f2b548b64612671157fbcc89bd7.
The existing 0.0.5 release was NOT edited. This separate copy implements Playgama Bridge SDK 2.5.3, language selection via platform, Bridge-only storage (a separate save namespace), loading progress, ready event, pause/audio, natural interstitial calls, and custom route/weapon analytics.
English and Russian interfaces are included. No direct player persistence bypasses Bridge. Offline standalone testing uses the SDK's mock fallback.
Run with a local HTTP server from this directory (not file://). Controls: WASD/arrows, J fire, Space ability, P pause; on mobile Bridge identifies touch device.
Current media credits in AUDIO-CREDITS.md; SDK license/notice included.

Local QA: official SDK storage round-trip passed; 50/50 automated physics runs passed; 10/10 weapon regression checks passed; six mock-Bridge desktop/mobile/tablet viewport UI checks passed. Native platform QA, physical device/browser QA beyond Chromium emulation, human balancing, full commercial provenance and media quality review remain release gates.
