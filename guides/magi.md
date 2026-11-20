# Magi: workflow og tankegang

Gælder alle mentalisme- og magi-apps, både iPhone og web. Teknikken står i [`iphone-apps.md`](iphone-apps.md) og [`webapps.md`](webapps.md). Her handler det om **hvorfor** og **hvordan man tænker**.

## Grundprincippet

> **Appen er et rekvisit, ikke et trick-værktøj.** For tilskueren skal den være en kedelig, almindelig app, de har set tusind gange.

1. **Efterlign en app, alle kender.** Lommeregner, Ur, Noter, Fotos, Kamera, Google, låseskærm. Jo mere hverdagsagtig, desto stærkere.
2. **Pixel-præcis klon.** Tag screenshots af den rigtige app på en rigtig iPhone (iOS 26, dansk, mørk tilstand). Læg dem i `ref/`, og mål afstande, radier og skriftstørrelser. Tallene er målt, ikke gættet. Skriv det i `CLAUDE.md`.
3. **Appen må aldrig afsløre sig selv.** Ingen ukendte knapper, ingen "Indstillinger" synligt, ingen engelske tekster i en dansk app. Visningsnavn og ikon er den ægte apps.
4. **Lokkeindhold.** Noter-listen, fotobiblioteket og historikken skal ligne en rigtig persons. Så er intet mistænkeligt, hvis en tilskuer selv åbner appen.

## Hemmelig styring

- **Hemmelig menu** åbnes med N hurtige tryk i et hjørne eller ved at holde fingeren. Det skal kunne konfigureres (antal tryk, hjørne, størrelse) og have en øve-tilstand, der viser zonen.
- **Panik:** hold 1 sek. i zonen, så går appen tilbage til helt neutral tilstand.
- **Input uden at det ses:** tal via swipes på en falsk hjemmeskærm (fakehome.js), et falsk søgefelt der fanger cifre, hvor fingeren rammer (T9), eller relæet fra en anden telefon.
- **Forced værdier** (tal, ord, kort) vælges før showet. Gør dem **deterministiske**, så de samme valg altid giver det samme resultat, også efter genindlæsning (seeded PRNG som i Notes).
- **Tilstand går aldrig selv tilbage** til "forklædt". Kun når performeren beder om det.

## Workflow for en ny magi-app

1. **Effekt først:** beskriv i én sætning, hvad tilskueren oplever ("Billederne i Fotos danner det ord, du tænkte på").
2. **Metode:** hvordan kommer informationen ind (relæ, swipe, kamera, forudvalgt), og hvordan afsløres den?
3. **Vælg platform:**
   - **Webapp** når det er hurtigt at bygge og dele, og ingen hardware-API'er mangler.
   - **iPhone-app** når det kræver kamera, Metal eller sensorer med lav latens, når den skal ligne systemappen 100 % (ingen Safari-kant), eller når tilskueren selv skal røre telefonen.
   - Begge findes for Penge Trick og Number Reader: webappen til at prøve af og den native til shows.
4. **Klon UI'en** fra screenshots (i `ref/`).
5. **Ren logik med tests** (forced liste, sporing, fysik) i en separat fil eller mappe.
6. **Hemmelig menu + panik + øve-tilstand.**
7. **Prøv det på en rigtig telefon** som hjemmeskærm-app eller SideStore-app, ikke kun i browseren. Gennemfør hele rutinen 3 gange i træk uden at genstarte.
8. **README** til performeren: opsætning, rutine, nulstilling. **CLAUDE.md** til agenten.
9. **Tilføj til `projects.json`** og oversigten.

## Tjek før et show

- Flytilstand eller dårligt net: virker appen offline? (Service worker / alt bundtet.)
- Lysstyrke, Lydløs, Fokus "Forstyr ikke" (ingen notifikationer midt i effekten).
- Er statuslinjen ægte, med rigtigt klokkeslæt og batteri? Falske statuslinjer afsløres.
- Kan appen nulstilles hurtigt mellem to tilskuere?
- Er der en "outs"-plan, hvis noget fejler (et alternativt slutpunkt)?
