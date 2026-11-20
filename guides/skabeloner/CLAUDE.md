# CLAUDE.md

<!-- Skabelon. Følger reglerne i https://github.com/Thyxo/Thyxo (AGENTS.md og guides/). -->

**<Navn>**: <én sætning: hvad tilskueren ser, og hvad den hemmelige effekt er>. Dansk UI. Se README.md.

Basis og fælles regler: https://github.com/Thyxo/Thyxo (guides/magi.md, guides/webapps.md eller guides/iphone-apps.md).

## Byg og udgiv

- Webapp: statisk, ingen build. Lokalt kører den med `python3 -m http.server 8000`. Push til `main` udgiver på Vercel (<url>). **Bump cache-navnet i `sw.js` ved ændringer.**
- iOS: `cd ios && xcodegen generate`. Test: `swiftc ios/<App>/Model/*.swift ios/Tests/main.swift -o /tmp/t && /tmp/t`. CI (`.github/workflows/ios.yml`) bygger IPA → Release → `sidestore/apps.json`. **Hent `main` før du pusher.** Hæv `MARKETING_VERSION` ved større ændringer.

## Arkitektur

- <filer og ansvar>

## Hemmelig styring

- Menu: <5 tryk øverst til højre / hold 1 sek.>. Panik: <…>.

## Nemme at ødelægge

- <målte UI-tal, deterministik, ting der ikke må genereres osv.>
