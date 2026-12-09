---
title: "CBC Forecast: what will a Christmas Bird Count find on count day?"
pubDate: 2026-12-09
description: I built a forecast tool for Christmas Bird Count circles from Audubon's count history and the weather, and ran it on my own count. Cold drives gulls away, weather barely changes which species get found, and a plain average is hard to beat.
---

Every December, somebody asks me what we're going to get on the count. I usually say something about open water and whatever's been reported lately. This year I wanted a better answer, so I built one: [CBC Forecast](https://github.com/lizmstanley/cbc-forecast), a tool that can be run for any count circle. I ran it against my own circle, Bloomington, MN, to produce the [forecast page](https://bloomingtoncbc.org/cbc-forecast/) on our website. That page updates every morning for the two weeks before count day, through count day itself (December 19). The results below are Bloomington's.

The forecast answers three questions. Which species will we likely find? How many of each? And what's the species total? Underneath that is the question I actually wanted answered: how much does the weather matter?

## The data

The count history comes from Audubon's CBC data. Anyone can request the raw data from [Audubon](https://www.audubon.org/community-science/christmas-bird-count/explore-christmas-bird-count-data): every count with its date, each species with the number found, count week species, the number of counters and party hours, and the weather counters recorded on count day. The tool loads one circle from that download. When a regional group publishes counts newer than the download, those can be added as a supplement. For Bloomington, that's the 2025 count, from the MOU's published CBC results.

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

**Cold sends the gulls away.** The median gull total is 405 on the mildest third of counts, 21 on the middle third, and 6 on the coldest. When the water freezes up, water birds either crowd onto the last open water or leave. For gulls, the answer is leave, and freezing degree-days before the count carry most of it. Canada Geese mostly leave too, at less than half the number found after a cold stretch. Mallards and Common Mergansers stay put on the open river. Common Goldeneyes go the other way: 6 on the mildest third of counts, 50 on the coldest. That one looks like crowding onto the last open water, and it's next on my list to test properly.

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

The live forecast is at [bloomingtoncbc.org/cbc-forecast](https://bloomingtoncbc.org/cbc-forecast/), updated every morning.

As of December 9, 10 days out: an expected total of 60 species, with an 80% range of 51 to 71. The long-range weather looks mild, with a low around 28 and a high around 35, which is milder than 52 of the 59 past counts with weather. And none of the tracked metro lakes have frozen yet. If the gulls and the ground feeders behave the way they have in the past, that's good news for both.

Forecasts this far out are rough, and the page says so. It switches to the National Weather Service forecast once we're within a week.

## What's next

After December 19, I'll see how it did. The code is on [GitHub](https://github.com/lizmstanley/cbc-forecast), and it's getting a setup command that takes a circle code and an Audubon data download and finds the nearby public weather, river, and lake ice sources for that circle.

CBC data assets are provided by the National Audubon Society and through the generous efforts of Birds Canada and countless volunteers across the Western Hemisphere. See [audubon.org](https://www.audubon.org) and [christmasbirdcount.org](https://www.christmasbirdcount.org).
