---
title: "Replacing an OpenSearch index in production without downtime"
pubDate: 2026-12-16
description: Updating an Elasticsearch or OpenSearch index in place is slow and leaves you guessing what state the data is in. Loading a fresh index and swapping it in is faster, safer, and easy to roll back. Here's how I did it in production with index cloning, where it fell short, and how aliases and a few checks close those gaps.
---

In my [Neo4j post](/blog/neo4j-aura-private-csv-s3/) I mentioned that I did something similar for our OpenSearch indexes using index cloning, and said that was a post for another day. This is that post.

At a previous job we had a search API over reference data pulled from several public data sources. Each source published a new file a few times a year, and each source had its own index. Production search traffic hit those indexes all day, so whenever a source published new data I needed to get it into the index without taking search down, and without ending up in some half-updated state.

Everything here works the same on Elasticsearch and OpenSearch. The examples use `opensearch-py`, and a made-up `species` index so there's nothing proprietary in them. I put together a small standalone example repo, [opensearch-index-swap](https://github.com/lizmstanley/opensearch-index-swap), with both approaches, a bird species CSV to load, and integration tests that run against a real OpenSearch.

## Why not update the index in place?

The obvious approach is to diff the new file against what's in the index, then update the changed documents, add the new ones, and delete the ones that disappeared. I didn't want to do that, for a few reasons:

- **It's slow.** An update in Lucene is a delete plus a reindex of the whole document, and the deleted documents hang around in the segments until a merge cleans them up. Updating most of an index costs more than loading it fresh.
- **You never quite know what state the data is in.** If the update dies halfway through, the index is a mix of old and new. Finding and deleting the documents that are no longer in the source file is its own job, and easy to get wrong.
- **Mapping and analyzer changes need a new index anyway.** You can't change how an existing field is analyzed in place. If you already have a process that builds a new index, a mapping change is just another load.

I wanted each reload to be a complete replacement, so the index always matches the source file exactly. That means loading a brand new index and swapping it in for the old one.

## Load into a temp index, then clone it into place

The obvious way to swap is to load the new index, then reindex it into the live name. But reindexing copies every document again, which is the slow part we were trying to avoid. The [clone API](https://docs.opensearch.org/latest/api-reference/index-apis/clone/) is much faster, because it doesn't touch the documents at all. It creates the new index from the existing segment files (hard-linked where the filesystem allows it), so it takes about as long as creating an empty index. The one requirement is that the source index has to be write-blocked first.

The load went like this:

1. Bulk load the new data into `species_tmp`. Live search keeps hitting `species` the whole time.
2. Write-block `species` and clone it to `species_bak`, as a safety copy.
3. Delete `species`, then write-block `species_tmp` and clone it to `species`.
4. Check the counts, remove the write block on `species`, and delete `species_tmp` and `species_bak`.

<figure>
<svg viewBox="0 0 760 250" role="img" aria-labelledby="clone-swap-title" style="width: 100%; min-width: 560px; height: auto; font-family: inherit; font-size: 13px">
<title id="clone-swap-title">Timeline of the clone swap: which indexes exist at each step, with a short gap where the live index name doesn't exist</title>
<text x="232" y="30" text-anchor="middle" style="fill: var(--ink); font-weight: 700">1. Bulk load</text>
<text x="377" y="30" text-anchor="middle" style="fill: var(--ink); font-weight: 700">2. Back up live</text>
<text x="522" y="30" text-anchor="middle" style="fill: var(--ink); font-weight: 700">3. Delete + clone</text>
<text x="667" y="30" text-anchor="middle" style="fill: var(--ink); font-weight: 700">4. Clean up</text>
<line x1="305" y1="42" x2="305" y2="226" style="stroke: var(--rule); stroke-width: 1; stroke-dasharray: 3 4"/>
<line x1="450" y1="42" x2="450" y2="226" style="stroke: var(--rule); stroke-width: 1; stroke-dasharray: 3 4"/>
<line x1="595" y1="42" x2="595" y2="226" style="stroke: var(--rule); stroke-width: 1; stroke-dasharray: 3 4"/>
<text x="20" y="80" style="fill: var(--ink); font-weight: 700; font-family: monospace">species</text>
<text x="20" y="140" style="fill: var(--ink); font-weight: 700; font-family: monospace">species_tmp</text>
<text x="20" y="200" style="fill: var(--ink); font-weight: 700; font-family: monospace">species_bak</text>
<rect x="164" y="60" width="291" height="34" rx="6" style="fill: var(--paper-raised); stroke: var(--ink-faint); stroke-width: 2"/>
<text x="309" y="82" text-anchor="middle" style="fill: var(--ink-soft)">old data, serving search</text>
<rect x="458" y="60" width="34" height="34" rx="6" style="fill: var(--cardinal-soft); stroke: var(--cardinal); stroke-width: 1.5; stroke-dasharray: 4 3"/>
<text x="475" y="112" text-anchor="middle" style="fill: var(--cardinal); font-weight: 700; font-size: 11px">gap</text>
<rect x="495" y="60" width="241" height="34" rx="6" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<text x="615" y="82" text-anchor="middle" style="fill: var(--ink)">new data, serving search</text>
<rect x="164" y="120" width="456" height="34" rx="6" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<text x="392" y="142" text-anchor="middle" style="fill: var(--ink)">new data (write-blocked before clone)</text>
<rect x="309" y="180" width="331" height="34" rx="6" style="fill: var(--paper-raised); stroke: var(--ink-faint); stroke-width: 2"/>
<text x="474" y="202" text-anchor="middle" style="fill: var(--ink-soft)">clone of old data</text>
</svg>
<figcaption>Which indexes exist at each step. The clone into the live name is almost instantaneous, so the gap after deleting <code>species</code> is tiny, and <code>species_bak</code> covers the swap.</figcaption>
</figure>

Here's a trimmed-down version of the swap:

```python
from opensearchpy import OpenSearch


def count(client: OpenSearch, index: str) -> int:
    return client.count(index=index)["count"]


def write_block(client: OpenSearch, index: str, blocked: bool) -> None:
    client.indices.put_settings(index=index, body={"index.blocks.write": blocked})


def swap_by_clone(client: OpenSearch, live: str) -> None:
    tmp, backup = f"{live}_tmp", f"{live}_bak"
    client.indices.refresh(index=tmp)

    if client.indices.exists(index=live):
        write_block(client, live, True)
        client.indices.clone(index=live, target=backup)
        if count(client, backup) != count(client, live):
            raise RuntimeError(f"Backup {backup} doesn't match {live}, stopping")
        client.indices.delete(index=live)

    write_block(client, tmp, True)
    client.indices.clone(index=tmp, target=live)
    if count(client, live) != count(client, tmp):
        raise RuntimeError(f"Clone {live} doesn't match {tmp}, keeping {tmp} and {backup}")

    # The clone copies the source's settings, including the write block
    write_block(client, live, False)
    client.indices.delete(index=tmp)
    client.indices.delete(index=backup)
```

Note that the clone copies the source index's settings, so the new live index comes out write-blocked too. Forget to remove the block and the next process that writes to it gets a `cluster_block_exception`.

The same function handled a second, combined index. Search across all sources went to one index that held every source's documents, because having everything in a single index lets TF/IDF scoring work across the whole set. After any one source loaded, a [reindex](https://docs.opensearch.org/latest/api-reference/document-apis/reindex/) copied each source index into `species_all_tmp`, and then `swap_by_clone` swapped it in the same way.

## What worked in production

I used this in a production application, every time a source published new data. A few things about it held up well:

- **Every load was a full rebuild.** Each index always matched its source files exactly, with no leftover documents from an older file. A load that failed partway through never touched what search was reading.
- **Clone instead of reindex for the swap.** The clone is almost instantaneous no matter how big the index is, so the swap itself took next to no time.
- **A backup copy during the swap.** `species_bak` was there the whole time in case anything went wrong between deleting the live index and the clone finishing.
- **Count checks after each clone.** If a clone came out with a different count than its source, the temp index stayed around instead of being deleted.
- **A confirmation prompt.** The loader printed the target environment and asked before loading anything, with a flag to skip the prompt for automated runs.
- **A Redis cache in front of search.** Repeat searches were answered from the cache, including during the swap.

In practice the swap was close to seamless.

## Where it fell short

Going back through the code to write this up, I found a few weak spots.

- **A short gap.** Between deleting `species` and the clone finishing, the name doesn't exist. To see how big that window is, I ran a loop of searches against the example repo's local OpenSearch while running 10 clone swaps. 428 of 9,701 searches failed: 292 with `index_not_found_exception` while the name was gone, and 136 with `search_phase_execution_exception` while the new clone's shards were still starting. That's on a laptop with a tiny index, so your numbers will differ, but the window is real. The cache covered searches it had already seen. Anything else went to OpenSearch.
- **A missing input file didn't stop the load.** The CSV reader logged "unable to open file" and returned zero documents, and the swap went ahead without that file's data.
- **Bulk errors weren't handled where I thought.** The loader had a branch to log each failed document, but `parallel_bulk` raises on the first failure by default, so that branch never ran. A rejected document stopped the load with an exception. That was the safe outcome (live search was never touched), but it left the temp index behind for the next run to clean up.
- **The count check asked the wrong question.** Comparing a clone with its source mostly checks the clone API. It never compared the new data with the data it was replacing, so a new file with half the rows would have swapped in without complaint.
- **Some failures left an index write-blocked.** If the backup clone's count didn't match, the live index stayed write-blocked, and the next clone failed because the live name still existed.
- **Rollback was manual.** Getting back to the old data meant cloning `species_bak` back into place by hand.
- **Two loads at once would collide.** Both would use the same `species_tmp`, and one would delete the other's temp index.

The example repo fixes each of these. The biggest change is how the swap itself works.

## Closing the gap with aliases

[Index aliases](https://docs.opensearch.org/latest/im-plugin/index-alias/) remove the gap entirely, and make rollback a single call.

Search queries an alias called `species` instead of a real index. Each load creates a new index with a version in its name, and the swap is a single `_aliases` call that moves the alias from the old index to the new one. That call is atomic, so every search hits either the old index or the new one, and never neither. No clone is needed, since nothing has to end up with the live name.

I ran the same search loop through 10 alias swaps. 0 of 10,487 searches failed.

<figure>
<svg viewBox="0 0 760 200" role="img" aria-labelledby="alias-swap-title" style="width: 100%; min-width: 560px; height: auto; font-family: inherit; font-size: 13px">
<title id="alias-swap-title">An alias named species points to the newest versioned index, and the previous version is kept for rollback</title>
<defs>
<marker id="alias-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill: var(--spruce)"/></marker>
<marker id="alias-arrow-faint" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill: var(--ink-faint)"/></marker>
</defs>
<rect x="20" y="20" width="160" height="56" rx="10" style="fill: var(--paper-raised); stroke: var(--ink-faint); stroke-width: 2"/>
<text x="100" y="53" text-anchor="middle" style="fill: var(--ink); font-weight: 700; font-size: 14px">Search API</text>
<rect x="20" y="124" width="160" height="56" rx="10" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<text x="100" y="149" text-anchor="middle" style="fill: var(--ink); font-weight: 700; font-size: 14px">alias: species</text>
<text x="100" y="168" text-anchor="middle" style="fill: var(--ink-soft)">one atomic _aliases call</text>
<line x1="100" y1="76" x2="100" y2="120" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#alias-arrow-faint)"/>
<rect x="480" y="20" width="260" height="56" rx="10" style="fill: var(--paper-raised); stroke: var(--ink-faint); stroke-width: 2"/>
<text x="610" y="45" text-anchor="middle" style="fill: var(--ink); font-weight: 700; font-family: monospace">species_20261201</text>
<text x="610" y="64" text-anchor="middle" style="fill: var(--ink-soft)">previous, kept for rollback</text>
<rect x="480" y="124" width="260" height="56" rx="10" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<text x="610" y="149" text-anchor="middle" style="fill: var(--ink); font-weight: 700; font-family: monospace">species_20261214</text>
<text x="610" y="168" text-anchor="middle" style="fill: var(--ink-soft)">new load, serving search</text>
<line x1="180" y1="152" x2="476" y2="152" style="stroke: var(--spruce); stroke-width: 2.5" marker-end="url(#alias-arrow)"/>
<text x="328" y="142" text-anchor="middle" style="fill: var(--ink); font-weight: 700">add</text>
<polyline points="180,136 300,48 476,48" style="fill: none; stroke: var(--ink-faint); stroke-width: 1.5; stroke-dasharray: 5 4" marker-end="url(#alias-arrow-faint)"/>
<text x="360" y="40" text-anchor="middle" style="fill: var(--ink-soft); font-weight: 700">remove</text>
</svg>
<figcaption>The alias moves from the old index to the new one in a single request. The old index stays around, so rolling back is the same call in reverse.</figcaption>
</figure>

## Making the load itself faster

Building a fresh index also means you can tune it for loading, which you can't do safely on an index that's serving search. Two settings make the biggest difference during a bulk load:

- **`refresh_interval: -1`** turns off the periodic refresh, so OpenSearch isn't making new segments searchable every second while you write. Nobody is searching the new index yet anyway.
- **`number_of_replicas: 0`** writes each document once instead of once per copy. Add the replicas back after the load, and they copy whole segments over, which is much cheaper than indexing every document again on each replica.

Then put both back, refresh once, and wait for the index to go green before it takes any traffic.

## The checks in front of the swap

The swap is only as safe as the checks in front of it. A load that "succeeds" with half the data is worse than a load that fails, because the swap puts it in front of every user. Here's how the example handles each of the weak spots:

- **Fail on bulk errors.** It loads with `raise_on_error=False`, counts the errors, and stops before the swap if there are any. The new index is left in place to look at.
- **Fail on a missing input file.** The CSV reader doesn't catch `FileNotFoundError`, so a missing file stops the load before it starts.
- **Compare the new count with the live count.** A drop of more than 10% stops the swap until a person looks at it.
- **Wait for green.** The swap happens only after the new index's replicas are allocated, so the first searches don't land on shards that are still starting. That's the same thing behind the 503s in the clone swap.
- **No write blocks to forget.** The alias swap never needs a write block. Where the example does clone, it clears the block in the same clone request.
- **Keep the previous version.** Cleanup deletes everything older than the previous index, and never the one the alias serves. Rollback is moving the alias back.
- **One load at a time.** Each load gets its own versioned index name, so two loads can't delete each other's work. It's still worth running loads from one place with a lock (a GitHub Actions `concurrency` group works if loads run there), since the second swap would win.

Put together, the load and swap looks like this:

```python
from collections.abc import Iterable
from datetime import UTC, datetime

from opensearchpy import OpenSearch, helpers

LOAD_SETTINGS = {"index.refresh_interval": "-1", "index.number_of_replicas": 0}
SERVE_SETTINGS = {"index.refresh_interval": None, "index.number_of_replicas": 1}
MAX_DROP = 0.10


def current_indexes(client: OpenSearch, alias: str) -> list[str]:
    if not client.indices.exists_alias(name=alias):
        return []
    return list(client.indices.get_alias(name=alias))


def load_and_swap(client: OpenSearch, alias: str, mappings: dict, docs: Iterable[dict]) -> str:
    new_index = f"{alias}_{datetime.now(UTC):%Y%m%d%H%M%S}"
    client.indices.create(
        index=new_index,
        body={"settings": LOAD_SETTINGS, "mappings": mappings},
    )

    loaded, errors = helpers.bulk(
        client,
        ({"_index": new_index, "_source": doc} for doc in docs),
        chunk_size=1000,
        raise_on_error=False,
    )
    if errors:
        raise RuntimeError(f"{len(errors)} documents failed, leaving {new_index} unswapped")

    client.indices.put_settings(index=new_index, body=SERVE_SETTINGS)
    client.indices.refresh(index=new_index)
    # opensearch-py reads timeout= as its own HTTP timeout unless request_timeout= is set
    health = client.cluster.health(
        index=new_index, wait_for_status="green", timeout="300s", request_timeout=330
    )
    if health["timed_out"]:
        raise RuntimeError(f"{new_index} didn't go green, leaving it unswapped")

    old_indexes = current_indexes(client, alias)
    new_count = client.count(index=new_index)["count"]
    if old_indexes:
        old_count = client.count(index=alias)["count"]
        if new_count < old_count * (1 - MAX_DROP):
            raise RuntimeError(f"{new_index} has {new_count} docs, live has {old_count}")

    actions = [{"remove": {"index": index, "alias": alias}} for index in old_indexes]
    actions.append({"add": {"index": new_index, "alias": alias}})
    client.indices.update_aliases(body={"actions": actions})
    return new_index
```

A separate cleanup step deletes all but the two newest `species_*` indexes. Keeping it separate means a failed cleanup never blocks a good load, and a failed load leaves its index behind for you to look at.

## Moving an existing index behind an alias

There's one catch when switching an existing setup over to aliases: an alias can't have the same name as an index. You can't create a `species` alias while a `species` index exists, and deleting the index first brings the gap right back.

Cloning turns out to be handy here too. Clone the existing index to a versioned name, then add the alias and remove the old index in a single `_aliases` call. The `remove_index` action deletes the index as part of the same atomic request:

```python
write_block(client, "species", True)
client.indices.clone(
    index="species",
    target="species_20261214",
    # Clear the write block the clone copies from its source
    body={"settings": {"index.blocks.write": None}},
)
client.indices.update_aliases(
    body={
        "actions": [
            {"add": {"index": "species_20261214", "alias": "species"}},
            {"remove_index": {"index": "species"}},
        ]
    }
)
```

Searches go to the `species` index right up until the call, and to the `species` alias right after it. Nothing in the search code has to change, because a query against an alias looks exactly like a query against an index.

The combined index works the same way. The reindex reads each source through its alias, writes a new versioned combined index, and that gets its own alias swap.

## What it costs

Like the versioned loads in the Neo4j post, this needs room for two copies of the index while a load runs, plus the one you keep for rollback. For reference data that changes a few times a year, that was an easy trade for never having to wonder what state the index was in.

The full working example, including the clone swap, the alias swap, rollback, cleanup, the move behind an alias, and a Docker Compose file for a local OpenSearch, is in [opensearch-index-swap](https://github.com/lizmstanley/opensearch-index-swap).
