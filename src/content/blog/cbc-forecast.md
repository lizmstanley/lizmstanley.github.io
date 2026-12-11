---
title: "CBC Forecast: what will a Christmas Bird Count find on count day?"
pubDate: 2026-12-09
description: I built a forecast tool for Christmas Bird Count circles from Audubon's count history and the weather, and ran it on my own count. Cold drives gulls away, one circle is too few counts to measure the weather, and 187 circles turned out to be enough.
---

Every December, somebody asks me what we're going to get on the count. I usually say something about open water and whatever's been reported lately. This year I wanted a better answer, so I built one: [CBC Forecast](https://github.com/lizmstanley/cbc-forecast), a tool that can be run for any count circle. I ran it for my own circle, Bloomington, MN, to produce the [forecast page](https://bloomingtoncbc.org/cbc-forecast/) on our website. That page updates every morning for the two weeks before count day, through count day itself (December 19). The results below are Bloomington's.

The forecast answers three questions. Which species will we likely find? How many of each? And what's the species total? Underneath that is the question I actually wanted answered: how much does the weather matter?

## The data

The count history comes from Audubon's CBC data. Anyone can request the raw data from [Audubon](https://www.audubon.org/community-science/christmas-bird-count/explore-christmas-bird-count-data): every count with its date, each species with the number found, count week species, the number of counters and party hours (on foot, by car, at feeders, and owling), and the weather counters recorded on count day. For Bloomington that goes back to 1945. When a regional group publishes counts newer than the download, those can be added as a supplement. For Bloomington, that's the 2025 count, from the MOU's published CBC results.

Then the weather and everything around it, all public:

- Airport weather for each past count day, and daily snow depth, from the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/)
- Snow depth up north, at Duluth, Grand Rapids, and International Falls
- Flow on the Minnesota and Mississippi Rivers, from USGS gauges
- Ice-in dates for metro and northern Minnesota lakes, from the Minnesota DNR
- Land cover inside the circle for 41 years, from the [Annual NLCD](https://www.mrlc.gov/data)
- For the forecast itself: the National Weather Service within a week of the count, [Open-Meteo](https://open-meteo.com) out to 16 days, recent eBird sightings inside the circle, and the [Finch Research Network](https://finchnetwork.org)'s winter outlook

It all goes into PostGIS. The circle is a real shape there, so land cover and eBird sightings get clipped to it.

## How it's tested

Each species gets two predictions: the chance it's found, and how many will be found. I originally only had the first one, which was a mistake. Whether a species shows up and how many show up are different questions, and the weather turns out to matter a lot more for the second.

The important part is the testing. Every score comes from years the model never saw. Each past count gets predicted by a version fitted on all the other counts, and then compared to what we actually found. With only 60 counts, it's really easy to fit the past beautifully and predict nothing.

My first approach to picking inputs was species by species: add snow depth for a species if it helped that species. That fell apart. Each candidate input helped about a quarter of the species and hurt the other three quarters, which is exactly what an input with no real effect does when you try it on 75 species.

So now inputs are tested by species group (waterfowl, gulls, ground feeders, and so on). An input stays only if it beats the same input shuffled across years, thousands of times over, with a correction for testing dozens of combinations at once. For each new input I wrote down which way I expected it to go before running the test.

## One circle isn't enough

Even with the group tests, weather on Bloomington's counts alone made the found-or-not predictions slightly worse. 60 counts just isn't enough to measure half a dozen weather effects per species. And in one circle, every species gets the same weather in the same year, so a cold winter and a bad year up north look the same.

The fix was more circles. Audubon's download has every circle, with the weather and effort their counters recorded. So the forecast now learns weather and effort effects from 187 circles in Minnesota, Wisconsin, and Iowa (6,557 counts), then lets Bloomington's own counts pull those effects toward what happens here. Each circle gets its own baseline and its own turnout effect, and water birds get a separate effect for circles with open rivers, like ours.

To keep the scores fair, when a Bloomington year is held out, that year is left out for every circle. Otherwise the neighbors would tell the model what kind of winter it was. On Bloomington's 50 held-out counts with full data:

| | Found or not (lower is better) | How many (lower is better) |
|---|---|---|
| Bloomington alone, with weather | 0.151 | 0.794 |
| Without weather | 0.150 | 0.754 |
| Learned from 187 circles | 0.148 | 0.723 |

Not a huge gain, but it's the first version where the weather helps on both instead of hurting. The live forecast has to feed it forecast weather in place of what counters wrote down, and scored that way it still beats the version without weather (0.147 and 0.739). For water ice, the forecast reads an average year for now. It's [learning count-day ice from the weather before the count](https://github.com/lizmstanley/cbc-forecast/issues/106), across every circle.

Would more circles help even more? I tried adding Michigan (264 circles, 9,156 counts), then Michigan plus the Illinois circles north of 40.7° N (297 circles, 10,309 counts), then Michigan plus all of Illinois (333 circles, 11,446 counts). Each one scored slightly better than the three states. The best scored 0.736 for numbers when fed forecast weather, compared with 0.739 for the three states. But year to year the difference swung both ways, and the rule I set before the runs needed the whole range to stay below zero. So the forecast stays with Minnesota, Wisconsin, and Iowa. More circles did make more effects clear, though: with Michigan and northern Illinois, 131 went to 207 for chances and 267 to 335 for numbers.

## What 187 circles show

Every effect here is clear in the 187-circle fit: adjusted for testing over a thousand effects at once (Benjamini-Hochberg, at most 0.05), with standard errors from leaving each year out. And every one is about birds found. Weather that makes birds harder to find changes what the count finds, which is the whole reason the forecast looks at it.

**Wind.** Fewer of 4 owls found (Barred, Eastern Screech, Great Horned, Snowy), all 4 regular woodpeckers (Downy, Hairy, Pileated, Red-bellied), and 5 ground feeders (American Tree Sparrow, Song Sparrow, Mourning Dove, Ring-necked Pheasant, European Starling). Also fewer Black-capped Chickadees, White-breasted and Red-breasted Nuthatches, Blue Jays, Belted Kingfishers, American Kestrels, and Red-tailed Hawks. Bald Eagles go the other way: more found in wind.

**Rain.** Fewer of 5 raptors found (American Kestrel, Bald Eagle, and Red-tailed, Rough-legged, and Sharp-shinned Hawks), Downy and Red-bellied Woodpeckers, American Crows, Northern Shrikes, White-breasted Nuthatches, Mallards, House Sparrows, and House Finches.

**Fog.** Bald Eagles, Red-tailed Hawks, Trumpeter Swans, American Robins, Belted Kingfishers, and American Goldfinches all get found in smaller numbers in fog.

**Snow falling.** While it's snowing, counters find fewer American Crows, Black-capped Chickadees, White-breasted Nuthatches, Belted Kingfishers, Bald Eagles, Red-tailed Hawks, Peregrine Falcons, Pileated Woodpeckers, and Red-winged Blackbirds. But more Dark-eyed Juncos, Northern Cardinals, American Goldfinches, and Purple Finches.

**Frozen water and deep snow, for the water birds.** Frozen lakes and ponds go with fewer of 8 water birds found (American Coot, Bufflehead, Canada Goose, Double-crested Cormorant, Hooded Merganser, Lesser Scaup, Snow Goose, Trumpeter Swan). Frozen rivers go with fewer of 10 (coot, Bufflehead, cormorant, Common Goldeneye, Gadwall, Green-winged Teal, Lesser Scaup, Northern Pintail, Northern Shoveler, Ring-necked Duck) and fewer Great Blue Herons. Deep snow goes with fewer of 7 (American Black Duck, Bufflehead, Canada Goose, Common Merganser, Mallard, Northern Pintail, Snow Goose). For gulls, fewer Herring and Ring-billed with frozen water and deep snow, fewer Glaucous with deep snow, and more Herring and Iceland Gulls when the low is milder.

**Frozen water and deep snow, for the ground feeders.** The opposite. Frozen lakes go with more Mourning Doves, Northern Cardinals, Ring-necked Pheasants, and Wild Turkeys found, and deep snow with more doves, cardinals, pheasants, Horned Larks, and Snow Buntings. My guess is that cold and snow bring them to feeders and roadsides, where counters find them. The effort numbers fit that: more feeder hours go with more doves and cardinals found, and more car hours with more of all six.

**Raptors, snow, and cold.** Deep snow goes with fewer Northern Harriers, Rough-legged Hawks, American Kestrels, Bald Eagles, and Merlins found, and more Cooper's Hawks. Frozen lakes go with fewer kestrels found and more Rough-legged Hawks. And a milder low goes with fewer Great Horned Owls and Red-tailed Hawks found.

## What I found

**Cold sends the gulls away.** Bloomington's gull totals rose sharply from 1992 to 2012 (a median of 712 a count, compared with 2 before 1992) and fell after (24 from 2013). A plain split of mild counts and cold counts mixes the decades in. Instead I compared each count's gull total with its own average over the 10 counts before it. I sorted the counts by how cold the two weeks before were (freezing degree-days: how far each day's mean fell below 32 °F, added up). On the mildest third, the median count's gull total was 0.83 times its recent average, 0.71 on the middle third, and 0.04 on the coldest. So mild and middle counts find a bit fewer gulls than usual, and cold counts find almost none compared with recent years. When the water freezes up, water birds either crowd onto the last open water or leave. For gulls, the answer is leave. Canada Geese mostly leave too. Mallards and Common Mergansers stay put on the open river.

**Eagles didn't do what I expected.** In my experience, more Bald Eagles turn up on our rivers when everything else around has frozen. So I tested it: the share of lakes frozen across central and northern Minnesota, and ice on the rivers upstream. After allowing for the long-term rise in eagles (from single digits to around 200) and turnout, there's no effect, and it leans slightly the other way. Across 187 circles, though, eagles do respond to count-day weather: rain, fog, falling snow, and deep snow each go with fewer Bald Eagles found, and wind with more. Common Goldeneyes do lean toward more after a wider freeze-up, once their long-term drop (hundreds a count through the 1980s, mostly under 30 since 1990) is allowed for, but not enough to rule out chance.

**Frozen lakes and the ground feeders.** Bloomington's own test uses the share of DNR-tracked metro lakes frozen the day before the count. When more of them have frozen, we find fewer ground feeders: 12 of 17 come in lower in numbers, led by Snow Bunting, Red-winged Blackbird, Dark-eyed Junco, American Tree Sparrow, and Mourning Dove. That passes the test for which ground feeders get found. The regional fit finds the opposite for doves, cardinals, pheasants, and turkeys: more found with frozen lakes. It uses the counters' own entry for lakes and ponds, alongside temperature and snow depth. A possible explanation, which the model files support: Bloomington's ground feeder model has no weather inputs, so lake ice there also carries the cold and the snow, and the regional fit separates them. The two ice measures also often disagree, since the counters' entry covers ponds and backwaters that freeze first.

**One circle can't measure the count-day weather.** On Bloomington's counts alone, wind, gusts, wind chill, freezing rain, fog, and snow falling during the count all failed for every species group. 60 counts just can't measure them. Across 187 circles, wind, rain, fog, and falling snow clearly matter, as above. How the parties traveled mostly didn't pass on Bloomington's counts either, with two exceptions: more party hours goes with more woodpeckers, and more miles driven goes with more owls. Walking more, for the same number of counters, goes with more Downy Woodpeckers and White-breasted Nuthatches.

**Snow Bunting.** Across the region, more car hours and deeper snow each go with more found. Those are its two strongest effects. Bloomington doesn't show the snow part: it's found more often with no snow on the ground, on 5 of 15 counts, than with some, on 6 of 43. One possible reason: farm circles find them on plowed roadsides in deep snow, while Bloomington, mostly developed, finds them on bare open ground in snowless years. The next test [adds each circle's open country to the snow effect](https://github.com/lizmstanley/cbc-forecast/issues/108).

**Eastern Bluebird.** First found at Bloomington in 1991, then one to three at a time, scattered through 2007. Since 2008 it's been found on 12 of 18 counts, peaking at 21 in 2023. Across the region, a warmer high goes with more found, and so do more car hours. Its two highest Bloomington counts came in mild years.

**The species total.** A plain average of the last 10 counts used to predict the total about as well as the forecast did. With the regional fit, the forecast now beats it: off by 5.8 species on average over 50 held-out counts, compared with 6.6 for the average. The page still shows both.

## Turnout matters

How many counters show up is built into every species' prediction, and it matters more than any single weather input. More counters means more of almost everything found: 61 of 64 regularly found species go up with turnout, and 20 of them clearly, from woodpeckers and nuthatches to hawks and Canada Geese.

Does the weather keep people home? Not much. Rain or snow falling on count day goes with about a fifth fewer counters than the trend would expect, but that's 15 counts and could be chance. Cold and snow cover lean a few percent lower, and wind shows nothing. Most counters sign up well before anyone knows the weather.

We have 75 to 80 registered counters and companions this year, more than any past count (the most was 72), so the forecast uses 78. Past counts averaged 43. At 78 counters, the expected total is about 2.6 species higher than at an average turnout, and every 10 more counters find about half a species more and close to 900 more birds.

## On the page

The forecast page explains the results in non-technical terms, and links to the [full method](https://github.com/lizmstanley/cbc-forecast/blob/main/docs/method.md) for anyone who wants the details. It also says outright when there's no snow on the ground. Right now there isn't any.

## This year's forecast

The live forecast is at [bloomingtoncbc.org/cbc-forecast](https://bloomingtoncbc.org/cbc-forecast/), updated every morning.

As of December 10, 9 days out: an expected total of 60 species, with an 80% range of 52 to 70. The long-range weather looks mild, with a low around 29 and a high around 33, milder than 53 of the 60 past counts. The two weeks before the count look milder than all but 4 past counts, and none of the tracked lakes have frozen yet. If the gulls and the ground feeders behave the way they have in the past, that's good news for both.

Forecasts this far out are rough, and the page says so. It switches to the National Weather Service forecast once we're within a week.

## What's next

After December 19, I'll see how it did. The code is on [GitHub](https://github.com/lizmstanley/cbc-forecast). A compiler with an Audubon data download can set up their own circle and run the forecast with one command, or point a coding assistant at the repo's `adapt-circle` agent skill (`.agents/skills/adapt-circle/SKILL.md`) to validate the download, tune local river/lake/supplement settings, fill in regional species groups, and pick neighboring regions for the pooled fit.

Black Dog power plant sits inside our circle on the Minnesota River, and its warm water keeps the river open. That might be the open water the eagle test couldn't see. Next up are public records on that, on wastewater plants and lake aerators, on bird disease outbreaks (West Nile virus, bird flu), and on landfills for the gulls.

CBC data assets are provided by the National Audubon Society and through the generous efforts of Birds Canada and countless volunteers across the Western Hemisphere. See [audubon.org](https://www.audubon.org) and [christmasbirdcount.org](https://www.christmasbirdcount.org).
