---
title: "Building a phone app for iPhone when I don't own an iPhone"
pubDate: 2026-12-14
description: What it took to make CBC Scout work as an installed web app on both iPhone and Android, how the Bloomington habitat spots got into each counter's area, and the tradeoffs I chose along the way.
---

[CBC Scout](/birdspotter/cbc/scout/) is the phone side of the tools I wrote about in [Building tools for my bird count](/blog/circle-scout-with-claude-code/). Counters open it on count day, load their area from a link or QR code, and get a map with their area outline, eBird sightings and hotspots, and a record of their party's hours and miles. Count day is December 19, so it has to work on whatever phone each of our 60+ counters shows up with.

I have a Pixel 8 Pro, and I have to assume many of our counters use iPhones. So most of this post is about building for a phone I don't own, and the choices that came out of that.

## Why a web app

The first decision was the biggest one. CBC Scout is a web app you add to your home screen (a PWA), not a native app from the App Store or Play Store. One codebase, served from GitHub Pages, no store review, no developer accounts, and an update is a deploy.

Before building any features, I put a hidden test page on the live site and ran a phone checklist against it: does it install and open full screen, does live location follow you, does the screen stay on, can it read a QR code with the camera, does the eBird key survive closing the app, does it get persistent storage. These had to run on real HTTPS, because phones won't install a page or give it location or the camera without it. The Pixel passed nearly everything, with one surprise: Chrome only grants persistent storage once the page is installed. In a plain browser tab it's denied.

Even the QR library came out of that check. Chrome has a built-in `BarcodeDetector`, and Safari doesn't, so the scanner uses `jsqr` on camera frames instead. Every browser feature I wanted got the same question: does Safari have it?

The cost of going with a web app showed up in battery testing. On November 30 I walked for 25 minutes with CBC Scout recording a count, plus eBird and Merlin open, since that's how counters will actually use their phones. The battery went from 100% to 93%. That's about 17% an hour, or roughly 6 hours from full, and a dawn-to-dusk count runs 9 to 10.

A web app also stops recording when the screen locks. A native build could record with the screen off, so I had to decide whether that was worth it. I decided no (for now). Counters switch to eBird and Merlin all day anyway, which already leaves gaps in CBC Scout's route, and the eBird app's checklist track records hours and miles with the screen off. So CBC Scout's help says a locked screen pauses its recording and points counters to the eBird track, and counters can type their effort in by hand. A native app is a second codebase and two store reviews to maintain for one feature that another app already covers.

## The iPhone problems

Every one of these came from a real difference in how iOS treats installed web apps, and none of them show up in a desktop browser.

**Location never asked.** CBC Scout installed from the Home Screen never prompted for location on iOS. It turns out that in that mode, the browser's permissions query answers "denied" before the person has ever been asked (there are open WebKit bugs on this). MapLibre, the map library, reads that answer as "this device has no geolocation" and disables the location button for good. So the location watch never starts, iOS never shows its prompt, and my own startup check trusted the same wrong answer and told people "Location is off." The fix skips the permissions query on iPhone and iPad and lets the tap on the location button ask iOS directly. A real denial still shows up after the tap. I scoped it to Apple mobile only, so Android and desktop behave exactly as before, where a "denied" answer can be trusted.

**The installed app starts empty.** On Android, the installed app shares storage with Chrome. Load an area in a browser tab, install, and the area is there. On iOS, a Home Screen app gets its own storage, separate from Safari. So a counter taps the area link I sent them, installs the app as the page tells them to, opens it, and sees "No area loaded." Not a great first impression on count day.

The only thing iOS copies into a new Home Screen app is the site's cookies. So on iPhone and iPad, CBC Scout keeps the active area in a cookie in the browser tab, and the installed app reads it on first launch, checks it the same way it checks any area link, saves it, and deletes the cookie. Android and desktop never write it.

That one had a real tradeoff. Cookies go to the server with every page request, and an area link can include the area leader's name, phone, or email. So that information now goes to GitHub Pages with page requests on iPhone. I decided carrying the area over was worth it, and updated the privacy page, Help, and the README, including correcting the places that said area data never leaves the phone. A privacy page that's wrong is worse than one that says something you'd rather not have to say.

**Finding Add to Home Screen.** The install hint said "tap Share, then Add to Home Screen." Current Safari hides Share behind a ••• button, and hides Add to Home Screen behind View More. So the steps are now four numbered lines written to work on both Safari layouts and in Chrome on iOS, with no iOS version named, since that would go stale.

**No vibration.** CBC Scout buzzes when a counter crosses their area's edge, so they don't have to watch the screen (once walking in, twice walking out). Android has the Vibration API. iPhone doesn't, so it plays a short tone instead, which iOS only allows after the person has tapped something on the page. It also follows the ringer switch, so a silenced iPhone plays nothing. Help says so.

**The small stuff.** An installed app opened on iOS to a blank white screen, because iOS wants a separate launch image for every screen size. That's now 40 generated pictures per app (20 iPhone and iPad screens, portrait and landscape), drawn by a script from each app's icon, along with an opaque 180 px Home Screen icon that iOS wants and a proper maskable icon for Android. And on a 390 px iPhone screen, the setup and warning messages took up a third of the map, so they're now one line each, with a close button.

## Testing on a borrowed iPhone

This is the part a desktop browser can't do. My day-to-day setup is headless Chrome with an iPhone user agent and screen size, plus unit tests that run each fix through iPhone, iPad, Mac, and Android cases. That catches layout and logic. It can't tell me whether iOS actually shows the location prompt, or whether the area cookie really survives Add to Home Screen.

For that I borrowed a real one. Someone I know has an iPhone, so I stepped through the app on it and took pictures of each screen. Most of the location problems above came straight from those photos. I turned each one into an issue, and that list became the work: the location button that never asked, the "Location is off." message for a person who had never said no, and the setup steps that filled a third of the map. All of it looked fine in Chrome pretending to be an iPhone.

Since I can't pick up that phone whenever I want, every pull request for these fixes ends with a "Not verified" list: the exact thing that only a real iPhone can settle, and how to settle it. That list becomes the checklist for the next time I have the phone in hand. I'd rather have it in writing than a pull request that claims it works.

## A simpler eBird key signup

The live eBird sightings and hotspots need a free eBird API key, and getting one was the first place a new user could get stuck. They had to find a small link, request a key from eBird, and paste it into a hidden field. If they got it wrong, they didn't find out until later, when the Sightings or Hotspots list showed an error.

Now the key screen is two numbered steps. The first is a big **Get your free eBird key** button that opens eBird's key page. The second is a **Paste key** button that reads the clipboard, fills in the field, and saves in one tap. The field is plain text, so you can see what you pasted, and saving checks the key with eBird first. A key eBird turns down keeps you on the form with a message. A key that can't be checked yet (with no signal, for example) is saved, and the app says it hasn't been checked.

The check itself took some picking. It had to be a small eBird request that answers "forbidden" for a bad key, needs no location, and can't be answered from the app's saved copy of eBird data. A request for Delaware's county list (three rows) fit all of that. Some smaller requests answer just fine with no key at all, which doesn't help.

The same form is shared by Birdspotter, CBC Scout, and CBC Circle Manager, so compilers get the same setup as counters, and there's one key form to maintain instead of two.

## Getting the habitat spots into each area

My [microhabitats post](/blog/birdspotter-microhabitats/) covers how the springs, wooded bluffs, conifer roosts, and wetlands come out of public GIS data, and how they got onto bloomingtoncbc.org and CBC Circle Manager. Counters needed them on the phone too, filtered to their own area.

CBC Scout fetches the same JSON file bloomingtoncbc.org publishes, and only for the Bloomington circle (`MNBL`). Then it shows just the spots whose area matches the counter's area code. A new Habitats tab lists them nearest first, with distance, compass direction, and a directions button, and the map popup is short with a link to the full row.

The choices there:

- **The file is a contract.** It carries a `schemaVersion`, and CBC Scout accepts only version 1, only the MNBL circle code, and only a file where every spot passes its checks. One bad spot fails the whole file, and CBC Scout keeps its last good copy. I considered dropping just the bad spot, but a partial file could drop a spot's access note, and that's the one field I can't afford to lose.
- **Private land gets filtered twice.** The site never publishes private-land spots. CBC Scout drops them anyway if one shows up. Two independent checks are cheap.
- **It works with no signal.** The last good copy lives in the browser's Cache Storage, and a refresh only downloads the file again if it changed. Cell coverage is good across the Twin Cities metro, but CBC Scout works on any circle, and a counter somewhere more rural could easily lose signal.
- **No shared package.** I considered a reader package shared between the site and CBC Scout, or copying the file into CBC Scout's build. A versioned file with tests on both ends is less to maintain for two consumers.
- **The weather stays current.** Each spot's target birds and weather notes depend on the count-day forecast. The site's daily forecast job now re-scores the microhabitat file with each new forecast, and its tests fail if the file's forecast doesn't match the forecast data. The phone picks up the new file the next time it opens.

One thing I still haven't confirmed is that the area numbers in counters' area links match the `area` values in the file. I'll find out on count day (or before, if someone tells me their Habitats tab is empty).

## Same standards as work

None of this is special to a side project. These are the same engineering standards I use on any work project:

- Prove the platform before you build on it. The test page settled whether a web app could do the job at all.
- Make the platform split explicit. There's one shared core for both apps, and the iPhone-specific code is narrow and named for what it detects (for example, "does this tab have storage apart from the installed app"), instead of scattered browser checks.
- Test on the real device, even if you have to borrow it. An emulated iPhone is not an iPhone.
- Write down what you didn't verify. It's the most useful part of a pull request when the target device isn't on your desk.
- Say the tradeoff out loud, especially for privacy. The area cookie was a reasonable choice, and documenting it was part of the choice.
- Decline the expensive option when another tool already covers it. Screen-off recording is a real gap, and eBird already fills it.

Count day is Saturday. We'll see how many iPhones show up with an empty app.
