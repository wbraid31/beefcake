# Beefcake

An offline-first public land hunting map and hunt log for Illinois, Interstate 80 and south. Built for iPhone first and tested at Android sizes too.

## Change something

| To change | Open |
| --- | --- |
| Season dates, animals, weapons | `data/seasons.json` |
| A site's rules, by hand | `data/overrides.json` |
| How official wording is read | `scripts/build_data.py` |
| Boundaries | `scripts/fetch_state.py`, then `scripts/boundaries.py` (site matching is in `scripts/match.py`) |
| Colors and sizes | `src/style.css` |
| Screens and buttons | `src/main.js` |
| Open, permit, closed or unverified logic | `src/rules.js` |

## Commands

    npm install          first time only
    npm run dev          try it on a computer
    npm run data         rebuild rules after editing the data files
    npm run boundaries   download boundaries again
    npm test             run every check

## Each season

1. Download the site pages again and run `scripts/parse_sites.py`.
2. Update `data/seasons.json` from the new state season card, including `checked`.
3. Run `npm run data`, then `npm test`. The tests check date order, 60-day duck seasons and hand-checked answers for eight sites.

A site shows as Open only when its official page clearly says so. Anything unclear shows as Unverified. Posted signs and site staff overrule the app.

Hunts, pins and photos stay on the phone. Nothing is sent to a server.

## Terrain, 3D and stats: where to change things

- `src/terrain.js`: contour lines, hill colors and 3D. Change `LOOK` for line spacing and colors, `EYE_FT` for how high "Stand here" is.
- `src/scout.js`: steepness, saddles, line of sight and sun. Change `STEEP`, `SADDLE` or `SIGHT` to make them stricter or looser.
- `src/stats.js`: hunt totals and stats by location. `ENOUGH` in `src/main.js` is how many hunts a location needs before it is ranked.
- Ground heights come from the public Terrain Tiles set on AWS (USGS 3DEP in Illinois) and are saved with each offline area.

## Property lines and owners
- The county list is in `scripts/parcels.py`. To add a county, add one line, then run `python3 scripts/parcels.py`.
- Names come live from each county when you look at the land. They are never stored in this project. The phone keeps squares you have looked at for 60 days so they work with no signal.
- Only the shape and owner name are requested. Mailing addresses are never asked for, and a test checks that.
- DuPage, Effingham and Will do not allow outside use without permission, so they are left out. Peoria's terms are unclear, so its land is never kept on the phone.
- Lines are tax maps, not surveys.

## The how-to guide
The words are in `src/guide.js`, one block per topic. It opens from Map settings and from the bottom of My hunts. New people also see a small "New here?" note once.

## Roads and parking
- State parking lots, check stations and boat ramps come live from the Illinois DNR hunter map and are refreshed once a month.
- Everyday roads come live from the US Census road map, only near hunting land. Roads it marks as private are left out.
- Shawnee and refuge roads, trailheads and lots are packed in `public/data/access.json`. Once a year, run `python3 scripts/access.py` to refresh them, because the Forest Service updates its opening dates.
- Saddles are only marked where hunting is allowed on public land.

## Hunting spots: where to change things

- `src/spots.js`: how a hunt is matched to a stand or drawn area. Change `NEAR` for how close counts as the same stand and `SAT` for how long counts as sitting.
- A spot is a pin. A drawn area is a pin of type `zone` with a `ring` of corners. Each hunt keeps the pin's id in `spot`.
- `src/stats.js`: `totals` adds up hunts for each spot. Spots and locations are ranked after 3 hunts (`ENOUGH` in `src/main.js`).
