---
title: "Coordinating 80+ counters across 24 areas for the Bloomington CBC"
pubDate: 2026-12-07
description: Reconciling five signup channels, dozens of email threads, and a four-tab spreadsheet across 24 areas so nobody falls through the cracks.
---

My last two posts were about building software for the [Bloomington, MN Christmas Bird Count](https://www.bloomingtoncbc.org/): [CBC Circle Manager and CBC Scout](/blog/circle-scout-with-claude-code/), and [rebuilding the count website](/blog/bloomington-cbc-site/). That was the code side. This post is about actually running the count in the weeks leading up to December 19.

Running a 24-area count circle is a coordination problem with a lot of moving parts, and it's the part I used to make the most mistakes on. This year I put together an automated sync workflow to pull together the pieces of information scattered across my email, forms, and spreadsheets.

## Why coordination breaks down

This year I'm managing 54 assigned entries on the roster across 24 areas, plus another handful still being placed. Because many entries represent pairs, families, park naturalists, or partner groups (like the Urban Bird Collective and a City of Bloomington naturalist trip), that works out to more than 80 actual observers across a single Saturday. On paper that sounds like a spreadsheet task. In practice, the state is scattered everywhere and the constraints interact in messy ways.

Registrations arrive from five different places:

- Our returning-counter Google Form
- Our new-counter Google Form
- Direct emails to me
- The National Audubon Society (NAS) registration website
- The Minnesota Ornithologists' Union (MOU) website

Placing each person means juggling a long list of variables at once:

- Experience level and pairing: experienced counters have to be distributed first so every area has at least one experienced birder, and beginners only go to leads who have confirmed they're comfortable taking first-timers.
- Established area leads and their own groups: returning counters often bring friends, family, park staff, or partner organizations, and some prefer to keep their area solo or small while others want extra hands to split a large area into north/south or morning/afternoon shifts.
- Mode and physical limits: some counters only walk, some only drive, and some count only at home feeders (occasionally while also offering to walk a nearby park). One walking route is a fast 4+ mile route suited only for experienced walkers, Area 22 has 16 scattered hotspots that really want two driving parties, and Area 19 includes an airport escort with no room in the vehicle for a second passenger.
- Moving targets: people switch areas from last year, change email addresses (work vs. personal, or typos that bounce), reply on separate threads, mention a friend who hasn't filled out a form yet, or cancel late because of family plans.
- List management and follow-ups: tracking who isn't counting this year (and whether they want to stay on the mailing list for next year or be removed), sending reminders to people who haven't responded, seeing who still needs to finish the required survey or get approved on the Google Group, and tracking paper count sheets vs. testing eBird checklist sharing.
- External logistics: arranging the Metropolitan Airports Commission (MAC) escort for our counter in Area 19, and reserving the room at the Minnesota Valley National Wildlife Refuge Visitor Center for the post-count gathering.

In past years I tried to track all of that in spreadsheets while bouncing between dozens of email chains across two accounts, checking what someone said last December and hoping I remembered whether two people in the same area had been connected yet. There were simply too many variables to hold in my head, and I made a lot of mistakes.

I am using [CBC Circle Manager](/birdspotter/cbc/manager/) this year too, but it's still new and I'm mostly using it as a visual map and roster view. Because it runs strictly in the browser with no server, it doesn't read my inbox or pull responses from Google Forms. The real bottleneck during signup season is extracting facts from unstructured email threads and outside registration sites and reconciling them against the roster.

## Pulling everything into one place

I'm not an AI evangelist, and I have real reservations about the industry, including its environmental impact and what it means for creative work. At the same time, using AI is mandated at my job and isn't really optional in software engineering anymore. If I'm building fluency with these tools anyway, using them for tedious state reconciliation and spreadsheet bookkeeping is about as practical a use case as I've found.

I chose Gemini here for a practical reason: it integrates well with Google Workspace via MCP across both of my Google accounts, which makes it straightforward to pull the pieces of information I need without manually copying between tabs.

- The CBC account (`bloomingtonmncbc@gmail.com`) holds the inbox, sent mail, and both Google Form response sheets.
- My personal Google account holds the live assignments Google Sheet, which has four active tabs (returning counters, new counters, all participants, and area assignments) that all need to stay in sync.

Rather than ad-hoc prompting every time a message comes in, I set up a small local workspace that turns coordination into a repeatable sync loop:

- A rules file (`GEMINI.md`) holding the domain constraints that always apply.
- A `cbc-sync` runbook: check recent Gmail (with a one-day date buffer so UTC vs. CST timestamps don't drop late-evening replies), read both Form response sheets, read all four tabs of the live Sheet, reconcile what changed, update the tracking files, and flag what needs my attention.
- A living coverage and placement guide tracking all 24 areas against their minimum and ideal staffing targets, open slots by experience level, pending follow-ups, and eBird test checklist shares.
- A static area reference file documenting verified parks, lakes, and boundary gotchas.

When I want to catch up on the count, I run the sync. It pulls the latest threads and form responses, compares them against the roster, flags anything that changed, and shows where coverage stands. When registrations come in from NAS, I paste them in and it cross-checks who has already submitted our survey and who hasn't.

## Encoding the placement rules

This got much more reliable once I treated every failure mode as a missing rule or a missing source of truth, the same way you harden an operational workflow at work.

The biggest boundary is a hard stop before any external action. The workflow can read, cross-check, update the four spreadsheet tabs, and update my local coverage guide, and it never reaches out to anyone or changes the public site without my explicit approval. With 80+ counters across the circle, keeping the human gate in front of anything external is what makes the setup safe to use.

The rest of the rules encode the actual domain logic of running a circle:

- Never step on an established area lead's toes. Flag that I need to check with existing counters before placing someone new in their area, unless they already confirmed they want extra help at that experience level.
- Always pair first-time CBC counters with experienced ones. Don't assign a first-timer solo, and don't pair first-timers only with other first-timers as the sole coverage for an area.
- Respect closed and solo areas, and check mode and physical constraints before suggesting a match. That includes Area 10, which I cover solo (sometimes with a few friends joining for part of the day): it's one of the smallest areas in the circle at 2.84 square miles, I live in it, and keeping it solo leaves me free to manage count day.
- Track our survey as a prerequisite for external signups from NAS, MOU, or direct email. Nobody moves onto the assigned roster until one person from their household or group submits the questionnaire.
- Keep all four tabs of the Google Sheet and the Markdown coverage guide updated together whenever someone is placed, moves areas, or drops out.

Two bugs pushed me to add specific fixes.

The first was geography. Early in the process, the model mixed up which parks and lakes belonged to which areas when auditing coverage and writing area notes. Part of that was our own data: our older KML file had 20 polygons from before four large areas were split into 24, and several well-known spots sit right on a border. Earley Lake is in Area 4 (west of I-35W), not Area 23. Crosby Farm Regional Park is across the Mississippi River in the St. Paul circle, not Area 7. Black Dog Lake and its outlets are on the south bank of the Minnesota River in Area 5, not Areas 16 or 17. Instead of correcting the same boundary mistakes repeatedly, I put all 24 areas and the known boundary gotchas into a static reference file and added a rule to verify any landmark against it.

The second was eBird checklist testing. This is the first year we're offering eBird checklist sharing as a submission option, so counters have started sharing test checklists ahead of count day. Those notifications arrive from `do-not-reply@ebird.org`, with the participant's real email in `Reply-To`. I added a check to the sync workflow to scan for those notifications and log each participant in a tracker so I know who has tested it and who needs a quick confirmation that it worked.

## Where it stands

This has already made a big difference. Checking in on the count used to mean an evening of opening tabs, searching old Gmail threads to see what someone said last year, and hoping I didn't forget to update one of the spreadsheet tabs. Now I can ask who still hasn't filled out the survey, what happened with a returning counter's area last year, or whether we actually have room for more people, and get an answer backed by the actual inbox and roster.

By December 6, almost two weeks before count day, all 24 areas had met minimum staffing. Once the coverage audit showed that our remaining unassigned signups roughly matched our remaining general field spots, I added a notice to [bloomingtoncbc.org](https://www.bloomingtoncbc.org/) saying general field spots are full while keeping the door open for experienced driving-party leads and home feeder counters.

A few fun facts from the numbers as of December 7, with 12 days still to go:

- 54 assigned roster entries across 24 areas (36 returning and 18 new entries, including 10 people doing their very first CBC), working out to 80+ actual observers once companions, families, naturalists, and partner groups are counted, plus 5 or 6 more still being placed.
- 146 outgoing emails sent across 85 threads since mid-October, with 118 of those sent in the last 10 days alone.
- 103 incoming emails from around 50 different people (counters, naturalists, airport and refuge staff, and bird club contacts), putting the season's back-and-forth around 250 emails before count day even starts.

The judgment calls are still mine: deciding when an area is full enough, working out how to split an area when a returning counter prefers a smaller group, and choosing when to close general registration. Automation handles the extraction, the memory across threads, and the bookkeeping that used to trip me up.

Count day is December 19, and for the first time in six years I'm not worried about who I forgot to follow up with.
