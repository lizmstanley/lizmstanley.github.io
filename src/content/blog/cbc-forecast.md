---
title: "CBC Forecast: what will a Christmas Bird Count find on count day?"
pubDate: 2026-12-09
description: I built a forecast tool for Christmas Bird Count circles from Audubon's count history and the weather, and ran it on my own count. Cold drives gulls away, one circle is too few counts to measure the weather, and 187 circles turned out to be enough.
---

Every December, somebody asks me what we're going to get on the count. I usually say something about open water and whatever's been reported lately. This year I wanted a better answer, so I built one: [CBC Forecast](https://github.com/lizmstanley/cbc-forecast), a tool that can be run for any count circle. I ran it against my own circle, Bloomington, MN, to produce the [forecast page](https://bloomingtoncbc.org/cbc-forecast/) on our website. That page updates every morning for the two weeks before count day, through count day itself (December 19). The results below are Bloomington's.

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

Not a huge gain, but it's the first version where the weather helps on both instead of hurting. The live forecast has to feed it forecast weather in place of what counters wrote down, and scored that way it still beats the version without weather (0.147 and 0.739). Water ice is left out, since nothing known before count day predicts it well enough.

## What I found

**Cold sends the gulls away.** The median gull total is 405 on the mildest third of counts, 21 on the middle third, and 6 on the coldest. When the water freezes up, water birds either crowd onto the last open water or leave. For gulls, the answer is leave. Canada Geese mostly leave too. Mallards and Common Mergansers stay put on the open river.

**Eagles didn't do what I expected.** In my experience, more Bald Eagles turn up on our rivers when everything else around has frozen. So I tested it: the share of lakes frozen across central and northern Minnesota, and ice on the rivers upstream. After allowing for the long-term rise in eagles (from single digits to around 200) and turnout, there's no effect, and it leans slightly the other way. Common Goldeneyes do lean toward more after a wider freeze-up (6 on the mildest third of counts, 50 on the coldest), but not enough to rule out chance.

**Frozen lakes and the ground feeders.** When more of the metro lakes have frozen, we find fewer of the ground-feeding species: lingering blackbirds, sparrows, and the like. That now passes the test for which ground feeders get found.

**A lot of things didn't matter.** Wind, gusts, wind chill, freezing rain, fog, snow falling during the count: none of them passed for any species group. Neither did how the parties traveled, with two exceptions: more party hours goes with more woodpeckers, and more miles driven goes with more owls. Walking more, for the same number of counters, goes with more Downy Woodpeckers and White-breasted Nuthatches.

**The species total.** A plain average of the last 10 counts used to predict the total about as well as the forecast did. With the regional fit, the forecast now beats it: off by 5.8 species on average over 50 held-out counts, against 6.6 for the average. The page still shows both.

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

After December 19, I'll see how it did. The code is on [GitHub](https://github.com/lizmstanley/cbc-forecast). A compiler with an Audubon data download can set up their own circle and run the forecast with one command.

Black Dog power plant sits inside our circle on the Minnesota River, and its warm water keeps the river open. That might be the open water the eagle test couldn't see. Next up are public records on that, on wastewater plants and lake aerators, on bird disease outbreaks (West Nile virus, bird flu), and on landfills for the gulls.

CBC data assets are provided by the National Audubon Society and through the generous efforts of Birds Canada and countless volunteers across the Western Hemisphere. See [audubon.org](https://www.audubon.org) and [christmasbirdcount.org](https://www.christmasbirdcount.org).
