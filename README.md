# dbwebb-webapp.github.io

Kurswebbplatsen för **WEBAPP** (Webbapplikationer för mobila enheter, DV1706, BTH): https://dbwebb-webapp.github.io

Byggd med [Astro](https://astro.build) och [Starlight](https://starlight.astro.build). Allt kursinnehåll är skrivet på svenska i `.mdx`.

## Struktur

```
src/content/docs/
├── index.mdx          Kursöversikt, betygsättning, Ladok
├── kmom/              kmom01-kmom06 och kmom10 (kmom07-09 finns inte)
├── kunskap/           Artiklar och övningar som kursmomenten länkar till
└── uppgift/           Uppgiften "Lager appen" del 1-6
src/assets/            Bilder som används i artiklarna
public/                Statiska filer (favicon, bilder för PR-mallen i webapp-lager)
astro.config.mjs       Sidomenyn här styr ordningen på kursmomenten
```

## Kommandon

Kräver Node 22.12 eller senare.

| Kommando          | Gör                                      |
| :---------------- | :--------------------------------------- |
| `npm install`     | Installerar beroenden                    |
| `npm run dev`     | Startar lokal utvecklingsserver          |
| `npm run build`   | Bygger sidan till `./dist/`              |
| `npm run preview` | Förhandsgranskar bygget                  |

Om `sharp` försöker bygga från källkod (systemets libvips): `SHARP_IGNORE_GLOBAL_LIBVIPS=1 npm install`.

## Publicering

Varje push till `main` bygger och publicerar sidan med GitHub Actions (`.github/workflows/deploy.yml`, GitHub Pages).

## Lägga till ett kursmoment

1. Skapa `src/content/docs/kmom/kmomNN.mdx`.
1. Lägg till `'kmom/kmomNN'` i sidomenyn i `astro.config.mjs`.
1. Lägg till ett kort på `index.mdx`.

## Kodexempel

Kodexempel i artiklarna ska klara lintningen i startrepot [webapp-lager](https://github.com/dbwebb-webapp/webapp-lager): inga semikolon och två blanksteg som indrag.
