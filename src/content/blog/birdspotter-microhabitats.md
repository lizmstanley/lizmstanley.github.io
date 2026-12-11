---
title: "Mapping microhabitats for birding and the Christmas Bird Count"
pubDate: 2026-12-11
description: Pulling springs, wooded bluffs, conifer roosts, and wetlands out of public GIS data, keeping private land off the public map, and adding per-area scouting guides to bloomingtoncbc.org and CBC Circle Manager.
---

After finishing [CBC Forecast](/blog/cbc-forecast/) to estimate what we might find on count day, I kept running into the next question. Every December counters ask where to spend their time in an area, especially if they want to turn up the harder-to-find winter birds and owls that don't always sit next to the main park lot.

eBird hotspots help, because they show where birders already go. They miss a lot of smaller pockets inside a 15-mile circle (or any local birding patch): a groundwater seep, a sheltered wooded bluff, an old cemetery full of spruces where owls roost, an emergent marsh, or a warm-water outflow below a power plant.

I started building a CBC-only scouting graph for Bloomington (`MNBL`), then realized microhabitats aren't just a winter or CBC thing. Knowing where the springs, bluffs, conifer stands, and wetlands sit is useful for birding year-round, so it became [birdspotter-microhabitats](https://github.com/lizmstanley/birdspotter-microhabitats).

## Finding microhabitats from public GIS data

The pipeline started around Bloomington's 24 area outlines, and then I added a zero-config path so anyone can point it at a US Christmas Bird Count circle code:

```sh
uv run birdspotter-microhabitats build --circle MNBL
```

That looks up the circle's coordinates and count date, fetches public GIS layers for the location, pulls the live weather forecast from [Open-Meteo](https://open-meteo.com), and writes a scouting guide, an enriched GeoJSON file, KML files, and a local SQLite graph. If you have your own area polygons or an Audubon CBC data download, you can pass those in too.

The habitat spots come from layering four public datasets:

- 30-meter land cover from the [Annual NLCD](https://www.mrlc.gov/data) (evergreen cover, emergent wetlands, mixed forest, grass and brush edges, and how much of each area is developed)
- Terrain elevation, slope, and aspect from USGS 3DEP, which picks out south- and southwest-facing wooded bluffs
- OpenStreetMap parks, trails, cemeteries, waterways, wetlands, and roads
- Minnesota DNR groundwater springs when the circle sits in Minnesota

That groundwater springs dataset is especially valuable for winter birding here. In a normal Minnesota winter, almost all of our standing water freezes solid, while groundwater springs stay open and attract a surprising variety of birds even in the coldest weather.

Early on, before tying the target list to local count history, a draft suggested looking for Bohemian Waxwings in Bloomington. We aren't in the boreal forest (Cedar Waxwing is a different story), so that got fixed quickly. When an Audubon CBC download is present locally, the tool filters targets to species that have actually been recorded in the circle and uses regional history (Minnesota, Wisconsin, and Iowa for Bloomington) to score how each species responds to snow cover and cold. Without a local Audubon download, it falls back to a coarser ecological baseline.

## Access rules and keeping private land off the public map

A nice conifer stand or spring on a satellite map doesn't do much good if it's in somebody's backyard. You can't send counters onto private property, and some of the best winter spots in Bloomington have specific access rules.

Across Bloomington's 24 areas, the pipeline turned up 573 candidate spots and sorted them into five tiers:

- 253 in public parks or along trails
- 17 in public cemeteries
- 76 needing coordinated special access
- 54 roadside checks
- 173 on private land

The special-access zones have to be spelled out explicitly in config, because public GIS layers don't know local logistics. Black Dog Lake requires Xcel Energy access, Area 19 (MSP Airport) requires a MAC escort on the cargo roads, and parts of Lebanon Hills require checking in at the visitor center desk to get a gate opened. Every spot in those zones carries its access note right in the popup and the scouting guide.

The 173 private-land spots never go onto the public website or into the KML files handed out to counters. They go into a separate coordinator-only outreach list instead. As a compiler, I still want to know where those pockets are, since they're good places to think about asking a landowner for permission or recruiting a neighborhood feeder watcher.

## The graph and MCP server

All of the areas, spots, habitats, species, and weather scenarios load into a typed graph in SQLite, with an optional Neo4j Community loader if I want to inspect it in Neo4j Browser. For Bloomington that comes out to 24 areas, 573 spots, 12 microhabitat types, 35 species (including an owl guide with dawn and dusk windows), and 2 weather scenarios so you can compare the live forecast against a colder freeze-up.

A small read-only MCP server (`birdspotter-microhabitats-mcp`) sits on top of the SQLite graph with five queries: area scouting, species-to-habitat lookup, the owl guide, private outreach candidates, and weather scenario comparison. That lets me ask something like "where should we check for saw-whet owls in Area 7" against the built graph without touching raw GIS files again.

## Putting them on the maps

Markdown guides are fine for prep, but counters actually need to see these spots on a map alongside eBird data.

I wired GeoJSON import into [CBC Circle Manager](/birdspotter/cbc/manager/) first. Imported spots save per circle in PGlite alongside the area boundaries, carry through into backups and KML exports, and keep private outreach spots hidden behind a compiler toggle. The first time I tested it, importing a microhabitats file wiped out all the eBird sightings and hotspots I had just loaded. The circle reload hook was flipping the initial loading state back on, which unmounted the map and threw away the eBird state. Keeping the map mounted during a data refresh fixed it.

Next I published the 400 accessible Bloomington spots on [bloomingtoncbc.org/count-info/maps/](https://www.bloomingtoncbc.org/count-info/maps/), drawn underneath the live eBird sightings and hotspots (served through a small caching Cloudflare Worker that keeps my eBird API key off the browser and avoids hitting eBird on every page load) so eBird markers stay on top and clickable.

The first map version used plain colored dots, and next to eBird's green binoculars and amber/red bird circles they were hard to read at a glance. So I switched microhabitats in both apps to smaller rounded-square badges with habitat-specific icons inside: a water droplet for groundwater seeps, waves for warm-water outflows, a pine tree for conifer groves, a crescent moon for cemetery conifer roosts, a slope for south-facing bluffs, marsh reeds for emergent wetlands, a sprout for grass and brush edges, and stacked layers for landfill gull staging. Hovering gives a quick preview, clicking opens the habitat description, access note, weather influence, and birds to look for, and a collapsible list below the map mirrors the eBird sightings and hotspots tables.

Click any single area on the maps page (such as [Area 5](https://www.bloomingtoncbc.org/count-info/maps/#area-5) or [Area 17](https://www.bloomingtoncbc.org/count-info/maps/#area-17)) and you also get an Area Scouting Guide combining that area's eBird hotspots (with all-time species counts), recent 7-day sightings, mapped microhabitats, special-access notes, and target birds.

One catch showed up right away on the urban areas: 30-meter satellite data can't see backyard bird feeders. So for heavily residential areas (based on NLCD developed-land share), the scouting guide adds a reminder to slowly drive or walk quiet neighborhood streets checking feeders, berry-bearing crabapples, and yard evergreens. Except Area 19, which also came back heavily developed because it's MSP Airport, where nobody is cruising past backyard feeders.

## Adapting it to other regions with an agent skill

The national datasets (NLCD, USGS 3DEP, OpenStreetMap, and Open-Meteo) already work anywhere in the lower 48, so `build --circle` gets you a decent starting map right away. The part that actually makes a map shine is local: state spring inventories, Wildlife Management Areas, county park boundaries, thermal outflows, special-access rules, and biome-specific habitats that differ from state to state. Every state puts those in a different portal and format.

Rather than hardcoding adapters for 50 states, I bundled a cross-tool agent skill at `.agents/skills/adapt-region/SKILL.md` (with root `AGENTS.md` and `CLAUDE.md` wired so Claude Code, Codex, Gemini CLI, Cursor, and GitHub Copilot all pick it up). Point your AI assistant at it with a CBC circle code or a local birding patch and it walks through finding authoritative open-licensed state and county GIS feeds, writing local special-access zones, configuring an optional Audubon CBC download, and checking the built outputs.

Mechanical checks live in a small standard-library Python script (`check_inputs.py`) instead of asking the model to inspect raw files. One practical detail there: Audubon's full `Circle_Species_Report.csv` is over 1.2 GB, while `Effort_Summary_Report.csv` is around 24 MB and still has every circle code and count year. Checking the header of the species file and scanning the effort summary validates a 6,000-circle download in under a second, and the same script checks every generated counter KML afterward to verify zero private-land spots leaked into public files.

## Limits and what's next

This is still a first pass, and the input data has real limits. OpenStreetMap tags are uneven from park to park, 30-meter land cover misses narrow hedgerows and single yard spruces, and circles run without a local Audubon download get a rougher baseline species list.

Count day is December 19, so we'll see how useful these spots actually turn out to be in the field and tune the rules from there. The code is on [GitHub](https://github.com/lizmstanley/birdspotter-microhabitats) if you want to try it on your own CBC circle or a local birding patch.

CBC data assets are provided by the National Audubon Society and through the generous efforts of Birds Canada and countless volunteers across the Western Hemisphere. See [audubon.org](https://www.audubon.org) and [christmasbirdcount.org](https://www.christmasbirdcount.org).
