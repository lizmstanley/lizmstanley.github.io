---
title: "Making 95 years of The Loon searchable"
pubDate: 2026-12-08
description: Building hybrid search and a knowledge graph over the Minnesota Ornithologists' Union journal, from noisy 1930s scans to cited answers from any AI assistant, all graded against the human species index.
draft: false
---

The Minnesota Ornithologists' Union (MOU) has published a journal since 1929. It was *The Flicker* until 1964, when it became *The Loon*. Every issue is on [moumn.org](https://moumn.org/loon/?family=issues) as a PDF, one file per year, going back to the first volume. That's nearly a century of first state records, nesting notes, seasonal reports, and Christmas Bird Count summaries.

And you can't search any of it.

The only way in is the species index: pick a bird, get a list of volumes and page numbers, then open the right year's PDF and scroll. If what you want isn't a species (a place, a person, a behavior, "what was going on at Big Stone Lake in the 1930s"), you're out of luck.

I'm a life member of the MOU, and this year I started serving as an alternate on the MOU Records Committee (MOURC), which reviews reports of rare birds in the state. That work sends me into old issues of the journal a lot: what was the last accepted record, who saw it, what did the write-up say. Doing that through the species index and a stack of PDFs is what got me interested in this.

So I'm building [loon-graphrag](https://github.com/lizmstanley/loon-graphrag): full text search over the whole archive, with every result cited to volume and page, plus a knowledge graph of species, names, counties, and articles.

The journal PDFs, the species index, the seasonal reports (in the [Seasonal Report Archive](https://moumn.org/loon/reports/index_99.php)), the MOU's newsletter, and the Records Committee's state checklist are all public on the [MOU website](https://moumn.org/loon/).

UPDATE 12/9/2026: every public year of the journal is now in, 1929 to 2024, along with the newsletter. Search is scored against the index too, and you can ask questions and get cited answers, from the command line or from an AI assistant. The new sections start at [The whole archive](#the-whole-archive).

## How the existing index works

Before building anything, I wanted to know what the species index actually is. It has two parts.

The first maps species to pages: about 161,500 entries, covering every year from 1929 through 2025. When I lined it up against the 1984 issue, it matched the printed "Index to Volume 56" at the back of the last issue of the year. So someone transcribed the printed annual indexes, then updated the names to current taxonomy. The 1984 text says "Herring Gull" and "Goshawk", while the index says "American Herring Gull" and "American Goshawk".

It has gaps. 2,240 entries have no year, so there's no way to know which volume they point to. It's species only, 499 names in all. And when I did a rough comparison against the text of that 1984 issue, 552 species/page pairs showed up in both, 284 only in the index, and 165 only in the text. Most of that difference is renamed species and group headings like "Blackbird" or "Duck".

The second part lists articles and notes by species: 5,991 entries with a headline, volume, and page. It peaks in the 1980s with 1,327 entries, drops to 227 for the entire 2010s, and has nothing at all for 2018. The site also notes that seasonal reports aren't indexed, which is where most of the species content is.

A hand-built index is precise about what it covers. It just doesn't cover much.

## What the PDFs look like

I started with five sample issues from different eras: 1936, 1957, 1964, 1984, and 2018.

Good news first: all five have a text layer. The older ones are scans with OCR (optical character recognition) added later, and the 2018 issue was born digital.

The OCR in the 1936 issue is rough. "the" comes out as "tho", "early" as "oarly", and "Lake" as "La.ko". Later issues are two columns, so plain text extraction interleaves them line by line.

Page numbers turned out to be more interesting than I expected. The printed page number is in a running header or footer, and it doesn't match the PDF page. Pagination runs through the whole volume, so page 5 of the September 1957 PDF is printed page 91. The header text changes by era:

```
19 - The Flicker, 1936
September, 1957        91
214        The Loon Vol. 56
142        The Loon Volume 90
```

Volume number is the year minus 1928. Since every citation needs volume and printed page, extraction reads the page number off each page and records whether it found it there, inferred it from neighboring pages, or couldn't find it at all.

## The design

I've worked with Elasticsearch, OpenSearch, and Neo4j professionally, so I leaned on that experience for both the search and the graph sides of this. The pipeline has three parts.

1. **Extraction.** [Docling](https://github.com/docling-project/docling) handles layout: reading order across columns, tables kept as tables, running headers stripped. Each issue becomes a set of chunks, and each chunk carries journal, year, volume, issue, and printed page. A chunk never crosses a page boundary, so every citation points at exactly one page.
2. **Search.** [OpenSearch](https://opensearch.org/) does both keyword (BM25) and vector search in one index, and merges the two result lists with reciprocal rank fusion. Keyword search catches exact names, like a county or an observer's initials. Vector search catches the idea behind a query when the words don't match. Fuzzy matching absorbs OCR errors like "tho".
3. **Graph.** [Neo4j](https://neo4j.com/) holds species, every name a species has had, families, counties, issues, articles, and pages. It's loaded from the species index and the AOU and Clements checklists, and later links to the extracted text.

I went with OpenSearch alone for search rather than adding pgvector alongside it. One index doing keyword search, vectors, filters, and highlighting is one less thing to keep in sync.

Bird names are the domain problem that makes this more than a generic search box. Older issues use names that have since changed: Blue Goose is now Snow Goose, and Gray Jay is now Canada Jay (which it also was before 1957, just to keep things interesting). A search for the current name has to find the old one, and the other way round. That happens two ways: a synonym list in OpenSearch at search time, and name history in the graph (renamed, split, lumped) that can expand a query before it runs.

## Does it work?

The five sample issues came out to 952 chunks. A few searches against them:

- "Roseate Spoonbill Bloomington" returns the 2018 article on pages 141 and 142. It also returns the contents page, which mentions the same three words, at the top. Fair enough, but a contents page isn't what anyone wants, so that's on the list.
- "Canada Jay" returns pages from 1964 and 1984 that only say "Gray Jay", including the 1984 seasonal report entry. Neither year uses the current name.
- "Peregrine Falcon" finds a 1964 page that calls it a Duck Hawk, where the OCR also mangled "Falcon" into `E<'alcon`.
- "Peregrlne Falcon", misspelled on purpose, still lands on the same pages. One of them has its own OCR misread, "Falcoln", which also matches.

Each result comes back cited, like *The Loon* Vol. 90, No. 4 (2018), p. 141.

## Can't we decide what each page is about?

My first reaction to the hand-built index was that this is what TF-IDF is for. And it partly is. BM25 scores how strongly a word marks a page compared to the rest of the archive, every time someone searches.

What it can't do is decide. A seasonal report lists a couple hundred species, each named a few times. A two-paragraph note documenting a first state record names its species just as often. Word counts don't know the difference. Nor do they know that "Gray Jay" counts toward Canada Jay, or that a species in a title matters more than one in a list.

So the project builds its own index, in two layers:

- **Species tagging** on every chunk: a dictionary of every current and historical name and banding code, fuzzy matching for OCR errors, and a weight for where the name appears (title, body, list, caption). It's cheap and repeatable, and it covers seasonal reports.
- **Subject detection** for articles and notes only: an LLM reads each one and says which species it's actually about and what kind of record it reports (first state record, nesting, high count). An article titled "Minnesota's First Lesser Black-backed Gull" is about the gull, even if it mentions dozens of other birds seen that day. Tagging would list them all.

Then I grade both against the human index. The species-to-page index is the answer key for tagging, and the article index is the answer key for subjects. Each grade comes as three numbers:

- **Precision** is how many of the species I named are right. If I tag 10 species on a page and 9 of them are in the index, precision is 0.9. Low precision means naming too many.
- **Recall** is how many of the species in the index I found. If the index lists 10 and I found 8, recall is 0.8. Low recall means missing things.
- **F1** combines the two into one number, and it's only high when both are. Tag every bird in the checklist on every page and recall is perfect, but precision and F1 are terrible. 1.0 is a perfect score.

The other piece is which years get graded. The settings (how much a name in a title counts, how sure a match has to be) are adjusted to score well against the index on a set of tuning years. The rest are held out: never used for adjusting anything. Scoring well on the years you tuned on is like acing a test after studying the answer key, so it doesn't prove much. The held-out years are the real test, since they show how it does on issues it has never seen.

### Tagging results

The weights were tuned on three of the sample issues: 1957, 1964, and 1984. After that I fetched twelve more years from moumn.org, spread from 1950 to 2014, and scored all 17 years without retuning. The scorer splits on years ending in 4 or 7, so "held-out" below means the 11 years that weren't part of any tuning.

| | Pages | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| Held-out years | 1,768 | 0.860 | 0.918 | 0.888 |
| Tuning years | 728 | 0.896 | 0.965 | 0.929 |
| *The Flicker* (1936 to 1962) | 291 | 0.552 | 0.666 | 0.604 |
| *The Loon* (1964 to 2018) | 2,205 | 0.900 | 0.953 | 0.926 |

On *The Loon* the tagger and the human index agree about nine times in ten, both ways, across more than 2,000 pages. *The Flicker* looks much worse, and most of that turned out to be the index's page numbers, not the tagging.

A few things the scoring turned up about the human index itself:

- For many issues, the index is off by a fixed number of pages. In the 1962 volume it's 2 pages for the first issue, then 4, 6, and 8. Something adds two pages per issue in the index's count, maybe the covers, but I haven't confirmed that. The scorer allows a constant shift per issue, up to 6 pages. Widening that to 14 brings *The Flicker* up to an F1 of 0.784 and the held-out years to 0.908. The 1950 volume still scores low even then, because the shift changes partway through an issue.
- The first round of tuning set the weight for historical names to zero. The index skips so many pages that use an old name that tagging "Gray Jay" as Canada Jay looked like a mistake. The tuner now has to keep every kind of name match able to tag on its own.
- The printed annual index pages list species as sub-entries ("Common, 15" under "Grackle"), so they're left out of scoring.

### Subject detection

For each article and note, the LLM gets the text and the species the tagger found, and says which species it's about and what kind of record it reports.

The first real run on the sample issues, actually calling the model rather than a dry run that only lists what it would send, found the right species (recall 0.854) but named way too many (precision 0.340). The article on Minnesota's first Lesser Black-backed Gull came back with the gull plus 54 other subjects, every bird seen on the trips it describes. The index lists only the gull. On top of that, pages of short notes were being read as one long article, so every note picked up the other notes' species.

Two fixes. The prompt now says a subject is a species the headline names or the article is mainly about, and birds seen along the way don't count. And notes sections are split on their titles in code, before anything goes to the model. On the tuning years, precision went from 0.340 to 0.909 and F1 from 0.486 to 0.920.

Then I ran it on all 17 years:

| | Articles | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| Held-out years | 236 | 0.890 | 0.723 | 0.798 |
| Tuning years | 118 | 0.886 | 0.832 | 0.858 |
| Held-out, without Records Committee reports | 229 | 0.884 | 0.840 | 0.861 |

Precision held up. Recall dropped, and most of that comes from one kind of article. The Records Committee proceedings review a batch of rare bird reports, and the index lists every species in them, often 15 to 25 per report. The model, told to pick what an article is mainly about, picks one or two. Seven of those reports account for 97 of the 171 species the held-out years missed, which is why recall for the 1990s is only 0.571. That's a definition problem more than a model problem. For those reports, every species reviewed probably should count as a subject.

The extras are mostly short notes that mention a handful of other birds, where the index picked just one.

The full run sent 1,233 articles and cost $0.66, or about 4 cents per year of the journal.

## The graph

The graph is loaded now, from the species index and the checklists: 17,020 pages, 3,672 articles, 375 issues, 87 counties, and 2,487 bird names pointing at 2,304 species. A full load takes about 44 seconds, and it can be dropped and rebuilt any time, which makes it easy to change my mind about the model.

Here's the shape of it for one article. Things are nodes, and the arrows are how they relate. The county link comes from the extracted text, so it shows up once the text is loaded:

<figure>
<svg viewBox="0 0 760 460" role="img" aria-labelledby="graph-title" style="width: 100%; min-width: 560px; height: auto; font-family: inherit; font-size: 16px">
<title id="graph-title">Example graph: an article about Lesser Black-backed Gull, on page 240 of the 1984 No. 4 issue, in St. Louis County, and the gull in the gull family</title>
<defs><marker id="graph-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill: var(--ink-faint)"/></marker></defs>
<line x1="353" y1="124" x2="175" y2="217" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#graph-arrow)"/>
<line x1="150" y1="256" x2="150" y2="352" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#graph-arrow)"/>
<line x1="380" y1="140" x2="380" y2="258" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#graph-arrow)"/>
<line x1="420" y1="300" x2="592" y2="300" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#graph-arrow)"/>
<line x1="410" y1="110" x2="592" y2="110" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#graph-arrow)"/>
<text x="250" y="155" text-anchor="middle" style="fill: var(--ink-soft)">on page</text>
<text x="164" y="310" text-anchor="start" style="fill: var(--ink-soft)">in issue</text>
<text x="392" y="205" text-anchor="start" style="fill: var(--ink-soft)">about</text>
<text x="506" y="288" text-anchor="middle" style="fill: var(--ink-soft)">in family</text>
<text x="501" y="98" text-anchor="middle" style="fill: var(--ink-soft)">in county</text>
<circle cx="380" cy="110" r="30" style="fill: var(--spruce); stroke: var(--spruce); stroke-width: 2"/>
<circle cx="150" cy="230" r="26" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<circle cx="150" cy="380" r="26" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<circle cx="380" cy="300" r="40" style="fill: var(--cardinal); stroke: var(--cardinal); stroke-width: 2"/>
<circle cx="620" cy="300" r="26" style="fill: var(--cardinal-soft); stroke: var(--cardinal); stroke-width: 2"/>
<circle cx="620" cy="110" r="26" style="fill: var(--cardinal-soft); stroke: var(--cardinal); stroke-width: 2"/>
<text x="380" y="40" text-anchor="middle" style="fill: var(--ink)">Article: “Minnesota’s First</text>
<text x="380" y="62" text-anchor="middle" style="fill: var(--ink)">Lesser Black-backed Gull”</text>
<text x="150" y="190" text-anchor="middle" style="fill: var(--ink)">Page 240</text>
<text x="150" y="428" text-anchor="middle" style="fill: var(--ink)"><tspan style="font-style: italic">The Loon</tspan> 1984, No. 4</text>
<text x="380" y="366" text-anchor="middle" style="fill: var(--cardinal); font-weight: 700">Lesser Black-backed Gull</text>
<text x="620" y="352" text-anchor="middle" style="fill: var(--ink)">Gull family</text>
<text x="620" y="374" text-anchor="middle" style="fill: var(--ink); font-style: italic">Laridae</text>
<text x="620" y="166" text-anchor="middle" style="fill: var(--ink)">St. Louis County</text>
</svg>
<figcaption>One article as a graph: the 1984 article on Minnesota’s first Lesser Black-backed Gull, the page and issue it’s on, the county the bird was in, and the species and its family.</figcaption>
</figure>

Building it turned up a mess I'd made. Search, tagging, and the graph each had their own list of old bird names, and none of them said what kind of change each name went through. Now there's one curated file that all three read, and each row says whether the old name was renamed, split, lumped, or is just a common misspelling. The search synonyms are generated from it.

The kind matters. Gray Jay to Canada Jay is a rename, so one old name points at one species. Mew Gull was split into Short-billed Gull and Common Gull, so an old Minnesota Mew Gull record could be either one, and it now tags both. Before, it quietly picked Short-billed Gull.

Here's the kind of query the graph is for, every page that mentions Canada Jay under any of its names:

```cypher
MATCH (s:Taxon {name: "Canada Jay"})<-[:REFERS_TO]-(n:TaxonName)<-[:MENTIONS]-(p:Page)
RETURN n.name, p.page_id
ORDER BY p.page_id
```

Right now that returns 627 pages, all under "Canada Jay", because the species index uses current names. The pages that say "Gray Jay" show up under that name once the tags from the extracted text go into the graph, which is next.

## The whole archive

Everything above was five sample issues, then 17 years. Then I ran all of it: 373 PDFs, 16,800 PDF pages, and 76,476 chunks. Extraction took 11 hours on the CPU, with three processes each working through a third of the pages. Indexing took another hour and a half. Every PDF extracted, though a few came out with gaps. In some issues a fifth to two fifths of the pages have no chunks, and I haven't checked yet whether those are photo pages or text that Docling missed.

With the whole archive in, the tagger was retuned on all 19 tuning years (still the years ending in 4 or 7). Scored against the species index on 11,739 held-out pages:

| | Pages | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| Held-out years | 11,739 | 0.850 | 0.898 | 0.874 |
| *The Flicker* (1929 to 1963) | 2,343 | 0.483 | 0.638 | 0.550 |
| *The Loon* (1964 to 2024) | 9,396 | 0.916 | 0.934 | 0.925 |

From the 1970s on, F1 is 0.90 or better every decade. *The Flicker* is the weak spot, worst in the 1940s and 1950s, and I haven't sorted out yet how much of that is page alignment, tagging mistakes, or gaps in the index.

Subject detection ran over 7,573 articles and notes. Held-out F1 is 0.760, or 0.843 without the Records Committee reports, which are still the same definition problem as before. Run from scratch it would cost $3.93, about a cent per issue.

## Scoring search itself

Tagging and subjects had scores. Search didn't, and that's the part people actually use. So I built 929 questions out of the species index, sampled across decades: a species and a year ("Canada Jay 1975"), an old name, a seasonal report, a species and a season, and an article headline. For each one, the index says which pages should come back.

The first run was rough. On held-out years, only 19.5% of questions had a right page anywhere in the top 10. Article headlines did fine. Almost everything else failed, and the cause turned out to be the years. Search treated "1990" as just another word, so fuzzy matching happily found 1980, 1991, and page numbers one digit off. A species named in 1990 was competing with every page in the archive that mentions that species.

Now a year or a season in the question is read as a date, and it filters the search to those volumes. A bare year searches that year's volume and the next, since a year's fall and winter seasonal reports are printed the following year, and boosts the first one.

| Held-out questions | Before | After |
|---|---:|---:|
| Right page in the top 10 | 0.195 | 0.802 |
| Right page first | 0.087 | 0.397 |

Held-out years gained as much as the tuning years, so the one tuned value didn't just fit the tuning years. *The Loon*'s species-and-year questions find a right page in the top 10 96% of the time. *The Flicker*'s are at about a third.

## More to search

**The newsletter.** *Minnesota Birding* has 67 public issues, March 2013 to November 2024. They're in the same index as the journal, with a field saying which publication each passage came from, and they cite by month and page: *Minnesota Birding*, November 2022, p. 4. Some 2014 to 2016 issues have stretches where the font encoding shifts every letter, so "the" reads "WKH". That's in the PDFs' text layer, and those stretches just don't match a search.

**Seasonal report accounts.** The seasonal reports are where most of the species content is, and the index skips them. A report runs 20 pages or so, and a question like "Lesser Black-backed Gull fall 1984" doesn't want 20 pages. It wants the one account. The MOU's [Seasonal Report Archive](https://moumn.org/loon/reports/index_99.php) already lists the reports one species account at a time, so each account from 1964 on is now its own passage: 59,531 of them, cited to the report they're in. Observer names and initials are taken out, 236,215 initials in all. In the graph, each account links to its report, its species, the counties it names, and any journal article it cites.

With accounts ranked too, species-and-season questions on *The Loon* find a right page in the top 10 95% of the time, up from 84%. Article questions lose a little ground, since accounts crowd some article pages out of the top 10.

**The state checklist.** The MOU Records Committee's checklist of Minnesota birds lists 452 species, each Regular, Casual, Accidental, Extirpated, or Extinct. Each species in the graph now carries its status. It's also a sanity check: the tag scores list tagged species that aren't on the state list at all (usually an OCR slip), and the subject scores flag a "first state record" claim on a bird the checklist calls Regular.

## Asking questions

`loon-ask` takes a question in plain words, runs it through the same search, and has a language model answer from only those passages. Every claim has to cite the passages it came from, and code checks that each one does before the answer comes back.

```text
$ uv run loon-ask "When was the first Lesser Black-backed Gull in Minnesota?"
Minnesota's first Lesser Black-backed Gull was seen by many observers at Park Point, Duluth on October 19 (in 1985). [1]

[1] *The Loon* Vol. 57, No. 2 (1985), p. 87
```

Close, but no. The passage is from the fall 1984 seasonal report, printed in 1985, and it never gives the year. The model took 1985 from the citation. The bird was there in October 1984. This is exactly why every claim carries its volume and page: you can open the page and check.

The answers are scored too, on 42 questions built from held-out article headlines. An answer counts as correct only when it cites the article the question came from. 37 of 42 do. A second model call checks each claim against the passages it cites, and 9 of 130 claims weren't supported by them. A full scoring run costs about 5 cents.

Not everyone has Claude, so the model is a choice. `loon-model-setup` asks for a provider, a model, and a key: Claude, OpenAI, Gemini, any other service that takes OpenAI-style requests, or a model running on your own computer through Ollama or LM Studio. A local model needs no key and sends nothing off your computer. Note that small models (under about 7B parameters) often can't follow the reply format, so start bigger than that.

There's also an MCP server (Model Context Protocol, the standard way to give an AI assistant tools). Any assistant that supports MCP can search the journal and newsletter, pull up a whole page, look up every name a bird has had, and list the articles the species index has for it. The assistant's own model writes the answer, so the server itself needs no model or key. It runs on your machine against your local copy.

## Running it yourself

The repository has no PDFs in it. The journal is the MOU's, and I don't want to republish it. Instead there's a fetch command that downloads the public PDFs from moumn.org into a local cache: a range of years by default, the whole archive with an explicit flag, or the newsletter with `--publication newsletter`. It makes one request at a time with a delay between them, caches everything, and skips the most recent issues, which are for members only.

The whole journal is about 1.2 GB of PDFs and the newsletter another 0.2 GB, and the MOU site runs on shared hosting. So please only fetch the years you need.

UPDATE 12/10/2026: getting it running used to take about a dozen commands. Now it's one. You'll need [uv](https://docs.astral.sh/uv/) and Docker, and uv installs the right Python for you. Then:

```sh
git clone https://github.com/lizmstanley/loon-graphrag.git
cd loon-graphrag
uv run --all-extras loon-setup
```

Setup starts OpenSearch and Neo4j in Docker, downloads the reference data, the bird names, and the last ten public years of the journal and newsletter, then extracts the text, indexes it with the seasonal report accounts, and loads the graph. Before it starts, it tells you what it has to download and about how long it'll take. The default ten years are about 300 MB and around 6 hours on a CPU, nearly all of it extracting text from the PDFs, so leave it running. `--years 1960-1969` picks other years, and `--all` takes every public year (about 1.4 GB, and a day and a half). Ctrl-C is fine: running it again picks up where it stopped. Near the end it offers to set up a model for `loon-ask`, and last it prints the MCP config for Claude Code, Claude Desktop, or Cursor with your folder filled in.

After that:

```sh
uv run loon-search "Canada Jay" --years 2015-2024
uv run loon-ask "Where were Canada Jays reported in 2020?"
```

The README covers each step on its own, and the setup for other MCP clients.

## Where it stands

Working now: every public year of the journal, 1929 to 2024, and the newsletter, 2013 to 2024, extracted with page citations and indexed. Hybrid search that reads years and seasons as dates, the seasonal report accounts, species tagging, subject detection, and cited answers, each scored against the human index. The graph is loaded from the species index, the state checklist, and the seasonal report accounts. Answers come from whichever model you pick, and any MCP-capable assistant can use the archive directly. Setting it all up locally is one command.

Still ahead: putting the tags and subjects from the page text into the graph, treating Records Committee reports as the lists they are, and closing the gap on *The Flicker*.

There's also a [slide deck](https://lizstanley.com/loon-graphrag/deck/) that walks through the project.
