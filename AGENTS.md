# AGENTS.md: start her

Denne repo er **referencebasen** for alle Thyxo-projekter. Link til den (`https://github.com/Thyxo/Thyxo`), når en agent skal bygge en ny app. Læs den, før du skriver kode.

## Rækkefølge

1. **`projects.json`**: kataloget over alle apps (kategori, platform, repo, live-URL, SideStore-source). Find den app, der ligner det nye projekt mest, og brug dens repo som skabelon.
2. **Guiden for platformen:**
   - iPhone-app (IPA, SideStore): [`guides/iphone-apps.md`](guides/iphone-apps.md)
   - Webapp (PWA, Vercel): [`guides/webapps.md`](guides/webapps.md)
3. **Guiden for kategorien:**
   - Magi/mentalisme: [`guides/magi.md`](guides/magi.md)
4. **Skabeloner** i [`guides/skabeloner/`](guides/skabeloner/): GitHub Actions-workflow, SideStore-source, viewport-fix og CLAUDE.md til nye repos.

## Faste regler for alle projekter

- **Dansk UI**, medmindre andet er sagt. Svar ejeren kort og på dansk.
- **Ingen unødig tooling.** Webapps er statiske (vanilla HTML/CSS/JS, ingen build), medmindre projektet kræver React. iOS-apps er XcodeGen uden `.xcodeproj` i git.
- **Hvert nyt repo får en `CLAUDE.md`** med: hvad appen er, hvordan den bygges og deployes, og en sektion "Nemme at ødelægge". Brug [`guides/skabeloner/CLAUDE.md`](guides/skabeloner/CLAUDE.md).
- **Push til `main` = udgivelse.** Vercel deployer webapps, og GitHub Actions bygger IPA'er. Hent `main` før du pusher, for CI committer selv (SideStore-source).
- **Rigtige ikoner.** App-ikonet ligger i repoet (`icons/icon-512.png` for webapps, `Assets.xcassets/AppIcon.appiconset/icon-1024.png` for iOS). Generér det aldrig på ny uden at blive bedt om det.
- **Når en ny app er færdig:** tilføj den i `projects.json` og læg ikonet i `viewer/icons/apps/<repo>.webp` (120 px). Så kommer den med i oversigten.
- **Forklaring og screenshots:** hver app i `projects.json` kan have `effect` (effekten i et par sætninger), `steps` (trin til rutinen) og `screenshots`. Screenshots lægges i `viewer/shots/<repo>/1.webp, 2.webp …` (webp, ca. 600 px brede, iPhone-format) og skrives som `"screenshots": ["shots/<repo>/1.webp"]`. Bundle-id skrives i `bundle`. Versionen hentes live fra SideStore-sourcen.

## Oversigten (viewer)

`viewer/` er en installérbar PWA, der viser `projects.json` med ikoner. Vercel-projektet `thyxo-apps` (https://thyxo-apps.vercel.app) er koblet til denne repo og deployer ved push til `main`. Kør den lokalt sådan her:

```bash
cp projects.json viewer/ && python3 -m http.server -d viewer 8000
```
