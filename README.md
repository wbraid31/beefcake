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
