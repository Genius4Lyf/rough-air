# Where the maps come from

The six places in the flight simulator, and the airport on the opening screen, are built from open data. `tools/bake.py` reads the sources below
straight from their public files and writes one small file per place into `maps/` (550 to 850 KB each). The game loads only the place being flown,
and asks no map service for anything while it runs.

| What | Source | Licence |
| --- | --- | --- |
| Runways, taxiways, aprons, gates, terminal and hangar outlines, roads, railways, bridges, water, coast | [Overture Maps](https://overturemaps.org) release 2026-12-16.0, drawn from OpenStreetMap | [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/). © OpenStreetMap contributors |
| House outlines | The same release: OpenStreetMap, Microsoft Global ML Building Footprints (ODbL), Google Open Buildings (CC BY 4.0) | as named |
| Trees, crops, wetland and bare ground | The same release, from ESA WorldCover: © ESA WorldCover project 2020 / Contains modified Copernicus Sentinel data (2020) processed by ESA WorldCover consortium | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Heights | [Copernicus DEM GLO-30](https://copernicus-dem-30m.s3.amazonaws.com/readme.html): produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30 | Copernicus DEM licence, free for the general public |
| Published runway lengths, widths, positions and heights | [OurAirports](https://ourairports.com/data/) | Public domain |
| How far magnetic north lies from true north | World Magnetic Model, through `pygeomag` | Public domain |

**The files in `maps/` are a database derived from OpenStreetMap, so they are offered under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/).**
Anyone may use them on the same terms, with the credits above. The rest of the game is not affected by that licence.

The game shows "© OpenStreetMap contributors, Overture Maps" on its opening screens and links to the full list (`maps/credits.html`). Keep both.

## Runways, checked against a second source

The runway is drawn where OpenStreetMap has it and is as long and wide as the published list says. "Apart" is how far the two sources put its ends from each other.

| Airport | Runway | Published | Drawn on the map | Ends apart | Magnetic heading, map and list |
| --- | --- | --- | --- | --- | --- |
| Lagos DNMM | 18R/36L | 3,900 × 60 m | 3,892 m | 51 m, 5 m | 180.5°, 181.2° |
| Lagos DNMM | 18L/36R | 2,742 × 45 m | 2,728 m | 32 m, 9 m | 180.5°, 181.2° |
| Kano DNKN | 06/24 | 3,301 × 60 m | 3,478 m | 97 m, 80 m | 60.4°, 60.4° |
| Kano DNKN | 05/23 | 2,451 × 45 m | 2,635 m | 148 m, 41 m | 43.9°, 44.0° |
| Jos DNJO | 10/28 | 3,001 × 45 m | 2,989 m | 4 m, 9 m | 94.8°, 94.7° |
| Dar es Salaam HTDA | 05/23 | 3,000 × 46 m | 2,997 m | 13 m, 11 m | 47.6°, 47.7° |
| Zanzibar HTZA | 18/36 | 3,022 × 45 m | 3,018 m | 1 m, 562 m | 176.9°, 176.9° |
| Kilimanjaro HTKJ | 09/27 | 3,600 × 45 m | 3,603 m | 10 m, 11 m | 88.0°, 88.0° |
| Cape Town FACT | 01/19 | 3,201 × 61 m | 3,202 m | 6 m, 7 m | 12.1°, 12.0° |
| Cape Town FACT | 16/34 | 1,701 × 46 m | 1,701 m | 3 m, 5 m | 162.1°, 162.3° |

At Zanzibar the list's own length (3,022 m) agrees with the map; only its position for the south end is out of date. At Kano the map includes the paved ends beyond the runway.

## What is made up

- Runways are level. The real ones slope a little: 15 m from end to end on Lagos 18L/36R, 9 m at Kilimanjaro.
- Lights beside and before the runways are a standard set, not each airport's own.
- Most house heights are a guess, since the sources seldom give one. Outlines are simplified to boxes, and far from the airfields only large or tall buildings are drawn.
- Trees stand where the land cover says there are trees, not where each real tree is.
- Airlines, parked and moving planes, vehicles, people and air bridges are invented. They stand at the real gates.
- Nothing here is for real navigation.

## Making them again

    pip install numpy scipy pillow shapely pyarrow requests tifffile imagecodecs pygeomag
    python3 tools/bake.py lagos kano jos zanzibar kili cape

Downloads go into `geo-cache/` (about 3 GB for all six), which is not kept in the repo. Settings for each place are in `tools/places.json`.
