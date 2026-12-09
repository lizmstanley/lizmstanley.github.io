---
title: "A forecast for count day: what will the Bloomington CBC find?"
pubDate: 2026-12-09
description: I built a forecast for my Christmas Bird Count from 60 years of results and the weather. Cold drives gulls away, weather barely changes which species get found, and a plain average is hard to beat.
---

Every December, somebody asks me what we're going to get on the count. I usually say something about open water and whatever's been reported lately. This year I wanted a better answer, so I built one: the [CBC Forecast](https://bloomingtoncbc.org/cbc-forecast/) for the Bloomington, MN Christmas Bird Count. It updates every morning for the two weeks before count day, through count day itself (December 19).

It answers three questions. Which species will we likely find? How many of each? And what's the species total? Underneath that is the question I actually wanted answered: how much does the weather matter?

## The data

The count history comes from the MOU's published CBC results: 60 counts for our circle, with each species, the number seen, and whether it was only seen during count week. The number of participants each year was harder to find. It's not in the results tables. It turns up on a per-species chart, as a second line on the right axis. Since every species chart has the same participant line, I pull it from a species found every year.

Then the weather and everything around it, all public:

- Airport weather for each past count day, and daily snow depth, from the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/)
- Snow depth up north, at Duluth, Grand Rapids, and International Falls
- Flow on the Minnesota and Mississippi Rivers, from USGS gauges
- Ice-in dates for 9 metro lakes, from the Minnesota DNR
- Land cover inside the circle for 41 years, from the [Annual NLCD](https://www.mrlc.gov/data)
- For the forecast itself: the National Weather Service within a week of the count, [Open-Meteo](https://open-meteo.com) out to 16 days, recent eBird sightings inside the circle, and the [Finch Research Network](https://finchnetwork.org)'s winter outlook

It all goes into PostGIS. The circle is a real shape there, so land cover and eBird sightings get clipped to it.

## How it's tested

Each species gets two predictions: the chance it's found, and how many will be seen. I originally only had the first one, which was a mistake. Whether a species shows up and how many show up are different questions, and the weather turns out to matter a lot more for the second.

The important part is the testing. Every score comes from years the model never saw. Each past count gets predicted by a version fitted on all the other counts, and then compared to what we actually found. With only 60 counts, it's really easy to fit the past beautifully and predict nothing.

My first approach to picking inputs was species by species: add snow depth for a species if it helped that species. That fell apart. Each candidate input helped about a quarter of the species and hurt the other three quarters, which is exactly what an input with no real effect does when you try it on 75 species. Weather made the predictions worse overall, and still "helped" 23 of them.

So now inputs are tested by species group (waterfowl, gulls, ground feeders, and so on). An input stays only if it beats the same input shuffled across years, many times over, with a correction for testing 40 combinations at once.

## What I found

**Cold sends the gulls away.** The median gull total is 405 on the mildest third of counts, 21 on the middle third, and 6 on the coldest. When the water freezes up, water birds either crowd onto the last open water or leave. For gulls, the answer is leave. Freezing degree-days before the count carry most of it. Waterfowl numbers, on the other hand, don't follow the local weather. Snow depth up north does a little better for them.

**Weather barely changes which species get found.** For found or not found, weather passed for no species group. Turnout matters much more (more on that below).

**Open lakes might keep ground feeders around.** In the 8 counts where some metro lakes were still open, we found about 2 more ground-feeding species than when everything was frozen, with more lingering blackbirds and sparrows, and about twice the juncos. That held after accounting for the cold. But 8 counts is not much, so it's a lead to keep checking.

**The species total is hard to beat.** A plain average of the last 10 counts predicts the total about as well as the full forecast does (off by 6.3 species on average, against 6.7). So the page shows both, with how far off each one has been.

The how-many predictions do better: they beat the species' own 10-count average for 71 of 80 species, and the 80% range held the real number in 77% of held-out years. A bit short of 80, and the method document says so.

## Turnout matters

How many counters show up turns out to be one of the biggest drivers of what the count finds, more than the weather. Most of what the forecast knows comes from turnout, the long-term trend, and each species' recent history.

We have 75 to 80 registered counters and companions this year, more than any past count (the most was 72), so the forecast uses 78. Past counts averaged 44. At 78 counters, the expected total is about 4 species higher than at an average turnout, and going by past counts, every 10 more counters find about 1 more species and close to 3,000 more birds.

## On the page

The forecast page explains the results in non-technical terms, and links to the [full method](https://github.com/lizmstanley/cbc-forecast/blob/main/docs/method.md) for anyone who wants the details. It also says outright when there's no snow on the ground. Right now there isn't any, and the forecast only calls for about an inch by count day.

## This year's forecast

As of today, 10 days out: an expected total of 60 species, with an 80% range of 51 to 71. The long-range weather looks mild, with a low around 28 and a high around 35, which is milder than 52 of the 59 past counts with weather. And none of the tracked metro lakes have frozen yet. If the gulls and the ground feeders behave the way they have in the past, that's good news for both.

Forecasts this far out are rough, and the page says so. It switches to the National Weather Service forecast once we're within a week.

## What's next

After December 19, I'll see how it did. I'm also reworking it to run from Audubon's CBC raw data, so any circle can use it, including ones without published MOU results. The code is on [GitHub](https://github.com/lizmstanley/cbc-forecast).
