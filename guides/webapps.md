# Webapps (PWA på Vercel)

Sådan bygges Clock+, Calc+, Stopwatch+, Noter+, Notes, Card Detector, Magix Dices, eReolen m.fl. De er beregnet til at blive **føjet til hjemmeskærmen på iPhone** og ligne native apps.

## Grundopsætning

- **Statisk, ingen build:** `index.html`, `styles.css`, `app.js`, `sw.js`, `manifest.webmanifest`, `icons/`. React/Vite kun når det giver mening (MemdeckPlus).
- **Vercel:** repoet kobles til et Vercel-projekt, og push til `main` udgiver. `vercel.json` med `{"cleanUrls": true}` er nok.
- **Lokalt:** `python3 -m http.server 8000`.
- **Tilstand** ligger i ét `state`-objekt, som gemmes i `localStorage` under en versioneret nøgle (`<app>:v1`). Mønstret er `applyState()` + `saveState()` efter hver ændring.

## `<head>` til hjemmeskærm-app

```html
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="theme-color" content="#000000">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Navn">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="manifest" href="manifest.webmanifest">
```

Manifest: `"display": "standalone"` (eller `fullscreen`), `"orientation": "portrait"`, ikoner 192 og 512 samt `maskable-512.png`.

## Fix: den sorte bar i bunden

**Symptom:** som hjemmeskærm-app på iOS 26 er der en sort stribe på ca. 60 pt i bunden. Fanebjælken eller knapperne bliver skåret af, selv om alt ser rigtigt ud i Safari.

**Årsag:** i standalone-tilstand melder iOS et layout-vindue (`innerHeight`, `100%`, `100vh`), der slutter for tidligt. Typisk mangler der netop statuslinjens højde. `body { position: fixed; overflow: hidden }` klipper så resten væk.

**Fix (fra Notes/Noter+):** mål selv højden, og læg den i `--app-h`. Den færdige kode ligger i [`skabeloner/viewport-fix.js`](skabeloner/viewport-fix.js).

```css
html, body { height: var(--app-h, 100%); margin: 0; overflow: hidden; overscroll-behavior: none; background: var(--bg); }
```

```js
// Den største højde browseren kender (innerHeight, clientHeight, visualViewport, 100lvh).
// I standalone + portræt: mangler der 20–90 px op til skærm minus statuslinje, så brug den fulde højde.
```

En alternativ, simplere variant (fra Stopwatch+ og Card Detector): i standalone + portræt sættes `html`, `body` og hovedcontaineren til `screen.height + 'px'` med `bottom: auto`.

Uanset fix:

- **`background` på `html` og `body`** skal have samme farve som appen. Så bliver en eventuel stribe usynlig i stedet for sort.
- **Safe areas:** definér `--safe-top/bottom/left/right: env(safe-area-inset-*, 0px)` i `:root`, og læg dem til padding (fx bundbjælke: `padding-bottom: calc(22px + var(--safe-bottom))`).
- **Kør fixet** ved `resize`, `orientationchange`, `pageshow`, `visibilitychange` og `visualViewport.resize` (med en lille `setTimeout`).
- **Diagnose-linje** nederst i den hemmelige menu: `skærm W×H · vindue W×H · safe … · hjemmeskærm/browser`. Ejeren kan sende et screenshot, hvis noget ser forkert ud.

## Menuer: sådan er de bygget

Alle apps har en **hemmelig indstillingsmenu**, der åbnes usynligt, og et **bundark i iOS-stil**.

**Åbning,** samlet i en config øverst i `app.js` (fra Card Detector):

```js
const MENU_OPEN = {
  method: 'taps',      // 'taps' eller 'longpress'
  taps: 5, tapWindowMs: 2500,
  holdMs: 1500,
  corner: 'top-right', // top-right | top-left | bottom-right
  size: 90,            // px + safe-area
};
```

- Zonen er en usynlig `div` i et hjørne (`.menu-zone`, ca. 90–96 px + safe-area). Den kan vises med "Vis zone (øvelse)".
- Alternativt kan man trykke 3 gange på navigationsbjælken (Notes) eller holde fingeren 2 sek. på en usynlig hotspot.
- "Færdig" ignoreres det første sekund, så et dobbelttryk ikke lukker menuen med det samme.

**Bundarket** (`.menu > .scrim + .sheet`):

- `.sheet` er `position: absolute`, starter `56px + safe-top` fra toppen og har `bottom: -200px; padding-bottom: 200px`, så der ikke kommer et hul ved overscroll.
- Det glider ind med `transform: translateY(100%)` → `0` og `transition: .38s cubic-bezier(.2,.9,.25,1)`. Det kan trækkes ned med en grabber (`.dragging { transition: none }`).
- Hovedet er et grid `1fr auto 1fr`: tom | titel | "Færdig" (blå `#0a84ff`).
- iOS-farver (mørk): ark `#1c1c1e`, rækker `#2c2c2e`, separator `#38383a`, dæmpet tekst `#8e8e93`, grøn `#30d158`, rød `#ff3b30`.
- Grupperede rækker har 10–12 px radius, og der er segment-kontroller til valg (fx Valør/Rutine).
- Kun `.sheet-scroll` scroller (`overflow-y: auto; overscroll-behavior: contain`).

## Nemme at ødelægge

- **Bump cache-navnet i `sw.js`** (fx `app-v12`), hver gang assets ændres. Ellers ser installerede telefoner den gamle version. Service workeren er **network-first** med cache som offline-fallback.
- **Sæt aldrig `touch-action: none` på `html`/`body`,** hvis noget skal kunne scrolle. Det arves og dræber al scroll. Sæt det kun på scene/zone.
- **Undgå `requestAnimationFrame` til opstart og layout.** Den kører ikke, når siden ikke tegnes (skjult fane, preview), så initialiseringen kan stå stille. Brug direkte kode eller `setTimeout`.
- **Tastaturet:** flyt bundbjælken med `--kb` fra `visualViewport` (Notes), så felter forbliver synlige.
- **iOS-bevægelse** (`DeviceMotionEvent.requestPermission()`) skal kaldes fra et tryk. Lav en "Kalibrér"-knap i menuen.
- **Ingen tekst-markering eller callout:** `-webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent`.

## Genbrugelige moduler

- **`fakehome.js`** (Notes/Noter+/Stopwatch+): falsk hjemmeskærm med tal-input via swipes, se `Notes-app/FAKEHOME.md`. Det er selvstændigt (injicerer egen DOM og CSS). Kopiér filen, og kald `FakeHome.init({...})`.
- **Lommeregneren** `src/calc/*` fra Calcplus kopieres uændret (Number Reader). Ret i Calcplus og kopiér.
- **Relæet** (Railway-projektet `magic-relay`, `https://relay-production-03f5.up.railway.app`) bruges, når én enhed skal sende til en anden (Fake Google → Noter+, Mosaik).
- **`liquid-glass.js`** (`viewer/liquid-glass.js` + `viewer/vendor/html2canvas-pro.min.js`): ægte iOS 26 Liquid Glass via WebGPU (shader fra arya3d/liquid-glass-webgpu, MIT). Glasset bryder, spreder og spejler indholdet bag knapperne. Kopiér begge filer, og kald:
  ```js
  LiquidGlass.init({ html2canvas: 'vendor/html2canvas-pro.min.js' }).then(ok => {
    if (!ok) return;                         // ingen WebGPU: CSS-glasset bliver stående
    const src = () => document.querySelector('.wrap');   // det indhold, der scroller bag glasset
    LiquidGlass.attach(document.getElementById('tabbar'), { source: src });
  });
  ```
  - Elementet skal have et almindeligt CSS-glas (`backdrop-filter`) som fallback. Modulet slår det fra, når WebGPU kører (`html.lg-on`).
  - `source` skal være scroll-indholdet, ikke `body`. Modulet tager et snapshot af det og følger scroll-positionen.
  - Skift ikke `ignoreElements` i `capture()`: kloner html2canvas WebGPU-canvasserne, dør GPU-enheden.
  - Brug ikke inline `onload`/`onerror` i HTML'en. html2canvas kloner dem uden for siden, og så fejler de.
  - Kræver iOS 26 / Safari 26 eller Chrome. Look justeres i `opts` (`tint`, `frost`, `lensRefraction`, `dispersion`).
