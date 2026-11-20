# iPhone-apps (IPA via SideStore)

Sådan bygges alle native apps (Mosaik, KameraPlus, MindTrace, Penge Trick, Number Reader). Der bruges ingen Mac lokalt. **GitHub Actions bygger en usigneret IPA, og SideStore signerer den på telefonen.**

## Opbygning

```
ios/
  project.yml          XcodeGen (der ligger ingen .xcodeproj i git)
  <App>/Model/         ren Swift (kun Foundation): logik, der kan testes uden simulator
  <App>/App/           AppState, sensorer, kamera, UIKit-broer
  <App>/Views/         SwiftUI
  <App>/Resources/     Assets.xcassets (AppIcon/icon-1024.png), billeder som folder-ressource
  Tests/main.swift     hurtig selvtest af Model/, køres med swiftc i CI
sidestore/apps.json    SideStore-source (CI opdaterer den)
.github/workflows/ios.yml
CLAUDE.md
```

- Bundle-id: `dk.thyxo.<navn>`. Source-id: `dk.thyxo.<navn>.source`.
- `CFBundleDisplayName` er det navn, tilskueren ser. En magi-app bruger den rigtige apps navn (fx "Fotos" eller "Kamera").
- `MARKETING_VERSION` står i `project.yml`. **Hæv den ved større ændringer.** Build-nummeret er `github.run_number`, så SideStore altid ser en ny version.
- iPhone only, kun portræt: `TARGETED_DEVICE_FAMILY: "1"`, `UIRequiresFullScreen: true`.
- Signering slås fra i projektet: `CODE_SIGN_STYLE: Manual`, `DEVELOPMENT_TEAM: ""`.

## GitHub Actions: hurtigt build

Skabelonen er [`skabeloner/ios.yml`](skabeloner/ios.yml), kopieret fra Mosaik. Et build tager ca. 5–8 min. Det holdes hurtigt sådan her:

| Gør | Gør ikke |
|---|---|
| Én hurtig test: `swiftc Model/*.swift Tests/main.swift && ./t` (sekunder) | UI-tests i simulatoren (+10–15 min, ofte flaky) |
| `paths: ["ios/**", ".github/workflows/ios.yml"]`: kun iOS-ændringer bygger | Bygge på hver push til README/web |
| `HOMEBREW_NO_AUTO_UPDATE=1` + cache af Homebrew før `brew install xcodegen` | `brew update` |
| `xcodebuild archive … CODE_SIGNING_ALLOWED=NO` og log til fil | Fuld xcodebuild-log i konsollen (GitHub bliver langsom) |
| Ved fejl: `grep -B2 -A6 "error:"` fra loggen | Lint, SwiftFormat, matrix-builds, flere jobs |
| `timeout-minutes: 30` og `concurrency` pr. branch | Parallelle builds, der skriver til samme `apps.json` |
| Vælg nyeste Xcode med `xcode-select` (runner-image skifter) | Hårdkode `Xcode_16.x.app` |

Pak IPA'en manuelt: `mkdir Payload && cp -R <App>.app Payload/ && zip -qry <App>.ipa Payload`.

**Udgivelse i samme job:**
1. `gh release create v<version>-<build>` med IPA'en vedhæftet.
2. Opdatér `sidestore/apps.json` med Python. Den nye version lægges forrest, og der beholdes højst 10 versioner.
3. Commit som `github-actions[bot]`, og push med `git pull --rebase` i en retry-løkke (3 forsøg).

> **Fordi CI committer `apps.json` selv: kør altid `git pull` før du pusher.** Ellers bliver dit push afvist.

## SideStore: altid en source

Hver app har en **source** (`sidestore/apps.json`) med en stabil raw-URL:

```
https://raw.githubusercontent.com/Thyxo/<Repo>/main/sidestore/apps.json
```

Brugeren tilføjer den én gang i SideStore (Sources → +). Derefter kommer opdateringer automatisk. Skabelonen ligger i [`skabeloner/sidestore-apps.json`](skabeloner/sidestore-apps.json).

Tjekliste:

- `bundleIdentifier` skal være præcis den samme som `PRODUCT_BUNDLE_IDENTIFIER`.
- `appPermissions.privacy` skal indeholde **alle** `NS…UsageDescription` fra Info.plist, med samme tekst. Ellers advarer SideStore eller afviser installationen.
- `iconURL` peger på `icons/icon-512.png` i repoet (raw).
- `minOSVersion` skal være lig med `deploymentTarget`.
- Både `versions[]` (ny) og de gamle topfelter (`version`, `downloadURL`, `size`, `versionDate`) udfyldes, for kompatibilitet.
- Repoet skal være **offentligt**, ellers kan SideStore ikke hente source og release.

Installation på telefonen: SideStore → Sources → + → indsæt URL → app → Installér. Oversigten (viewer) har en knap, der kopierer source-URL'en.

## Tips og faldgruber

- **Test logikken på Linux.** Hold `Model/` fri for UIKit og SwiftUI, så `swiftc`-testen kan køre overalt, også i agentens container.
- **MainActor:** Arbejde fra andre køer sendes tilbage med `DispatchQueue.main.async { MainActor.assumeIsolated { … } }`. Brug `SWIFT_STRICT_CONCURRENCY: minimal` for at undgå støj.
- **Store gitre** (tusindvis af celler) laves i UIKit (`UICollectionView`) og resten i SwiftUI. Det gjorde Mosaik.
- **Pixel-kloner måles op.** Læg screenshots i `ref/`, og skriv målene ind i en `enum L` (pt). Ret kun tallene efter nye målinger.
- **Ressourcer i mapper** (billedpuljer, kort) tilføjes som `type: folder` i `project.yml`, så filnavnene bevares.
- **Fejl i CI:** se `build/xcodebuild.log` som artifact, eller grep efter `error:`. Mangler `.app`, er buildet fejlet, selv om `xcodebuild` returnerede 0 (det er grunden til `|| true` + `test -d`).
- **Ikon:** 1024×1024 PNG uden alfa, i `AppIcon.appiconset/icon-1024.png`. Den samme fil (512 px) bruges til `icons/icon-512.png` til source og oversigt.
