# Hyllyt kuntoon, Pori!

Selaimessa toimiva 3D-ajopeli: Hartwallin myynninedistäjän työpäivä Porissa. Huumorimielessä omaan käyttöön tehty prototyyppi, ei Hartwallin tai Volkswagenin tuote.

Pelaa selaimessa: https://moriest.fi/hyllytys/ (tietokone, tabletti tai puhelin vaakasuunnassa)

Jokainen vienti `main`-haaraan julkaisee sivun uudelleen (`.github/workflows/pages.yml`).

    pnpm install
    pnpm dev        # http://localhost:5188

Kartta on valmiiksi muunnettuna tiedostossa `public/pori.json`. Uudelleenhaku: `pnpm map:fetch && pnpm map:build`.

Kartta-aineisto © OpenStreetMapin tekijät, ODbL.

| Tiedosto | Sisältö |
|---|---|
| `scripts/build-map.mjs` | OSM-data pelin kartaksi, puuttuvien rakennuskorkeuksien arviot |
| `src/map.ts` | Törmäykset, tienhaku, reititys |
| `src/city.ts` | Kaupungin 3D-geometria |
| `src/car.ts` | Automalli, ajofysiikka, akku |
| `src/main.ts` | Pelin kulku, kello, kauppakäynnit, lataus, kamera |
| `src/shelf.ts` | Hyllytyspeli: tuotteet, päiväykset, hiiri ja näppäimet |
| `src/traffic.ts` | Muu liikenne: ajolinjat, väistäminen, kolarit |
| `src/audio.ts` | Syntetisoidut äänet ja kaupan taustamusiikki |
| `src/music.ts` | Oma metallibändi: riffit nuotteina, kitarat, basso ja rummut |
| `src/fighter.ts` | Tappelun nivelletyt hahmot, muay thai -otteluasento |
| `src/fight.ts` | Tappelupeli kolarin jälkeen: tekniikat, vastustajat, tekoäly |
| `src/surprises.ts` | Päivän yllätykset: arvonta, puhelut, vaikutus tähtiin |
| `src/customer.ts` | Hyllyllä kysyvä asiakas ja kysymykset |
| `src/touch.ts` | Kosketusohjaus puhelimelle ja tabletille |
| `src/hud.ts` | Mittarit ja kartat |

Tasapaino: `RATE`, `SHELF_RATE`, `CHARGE_SPEEDUP`, `wear` (`main.ts`) ja `DRAIN` (`car.ts`). Ajotuntuma: `ACCEL`, `POWER`, `BRAKE`, `GRIP`, `STEER_RATE` (`car.ts`).
