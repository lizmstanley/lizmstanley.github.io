---
title: "Bulk loading private S3 CSVs into Neo4j Aura with CloudFront signed URLs"
pubDate: 2026-12-10
description: Neo4j Aura's LOAD CSV expects an HTTPS URL, which is a problem when your CSVs live in a private S3 bucket. Putting CloudFront with Origin Access Control in front of S3 and signing short-lived URLs per load solves it without making the data public.
draft: false
---

Neo4j's `LOAD CSV` is straightforward when you run Neo4j locally in Docker. You put your CSV files in the container's `/var/lib/neo4j/import` directory, point Cypher at `file:///my-file.csv`, and load them in batched transactions.

Then you move to Neo4j Aura, and you don't have a local `/import` directory anymore. Aura expects `LOAD CSV` to pull from an `http://` or `https://` URL that it can reach over the internet. If your CSVs live in Amazon S3 and the data isn't public, opening the bucket up so Aura can read it is out of the question.

I ran into this 4 years ago at a previous job, whenever our entity-resolution graph (domain-specific location relationships) changed. I wanted each reload to be a complete replacement rather than an incremental update, so I could always be sure what state the data was in. That meant bulk reloading the full set of CSVs from S3 each time. I ended up solving it with a private S3 bucket, a CloudFront distribution using Origin Access Control (OAC), and short-lived CloudFront signed URLs generated at load time.

I put together a small standalone example repo, [neo4j-aura-private-csv](https://github.com/lizmstanley/neo4j-aura-private-csv), using a bird taxonomy and historical names graph (species, historical names like Gray Jay and Blue Goose, families, and regions) to show the full setup without any proprietary data in it.

## The setup on the AWS side

The S3 bucket stays completely private, with "Block all public access" turned on. CSV files are stored under an environment prefix like `dev/bird_nodes.csv` or `prod/bird_nodes.csv`.

CloudFront sits in front of that bucket with three settings doing the real work:

1. **Origin Access Control (OAC)** with "Sign requests" enabled, paired with the S3 bucket policy CloudFront generates. That lets CloudFront read from the private bucket while keeping every direct S3 request blocked.
2. **Restrict viewer access** set to **Trusted key groups**. Any request to the CloudFront distribution without a valid signature gets rejected.
3. **`CachingDisabled` cache policy** on the behavior. CloudFront's default cache policy ignores the signed-URL query parameters, so if you overwrite the same S3 key (`dev/bird_nodes.csv`), a cached edge copy could quietly serve stale CSV data on your next reload.

For signing keys, each developer who runs the loader generates their own 2048-bit RSA keypair locally:

```bash
openssl genrsa -out cf-neo4j-private.pem 2048
openssl rsa -pubout -in cf-neo4j-private.pem -out cf-neo4j-public.pem
```

Only the public key goes into AWS (under CloudFront > Key management > Public keys, then attached to a key group on the distribution's behavior). The private key stays on that person's machine. No shared private keys floating around, and if someone leaves or rotates their key, you remove their public key from the key group without touching anyone else's setup.

<figure>
<svg viewBox="0 0 760 392" role="img" aria-labelledby="s3-cf-arch-title" style="width: 100%; min-width: 560px; height: auto; font-family: inherit; font-size: 13px">
<title id="s3-cf-arch-title">Architecture for bulk loading private S3 CSVs into Neo4j Aura via CloudFront signed URLs</title>
<defs>
<marker id="arch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill: var(--ink-faint)"/></marker>
<marker id="arch-arrow-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill: var(--cardinal)"/></marker>
</defs>
<rect x="20" y="24" width="190" height="92" rx="10" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<text x="115" y="52" text-anchor="middle" style="fill: var(--ink); font-weight: 700; font-size: 14px">Loader (load-graph)</text>
<text x="115" y="74" text-anchor="middle" style="fill: var(--ink-soft)">Signs 15-min URL with</text>
<text x="115" y="92" text-anchor="middle" style="fill: var(--ink-soft)">local RSA private key</text>
<rect x="540" y="24" width="200" height="92" rx="10" style="fill: var(--cardinal-soft); stroke: var(--cardinal); stroke-width: 2"/>
<text x="640" y="52" text-anchor="middle" style="fill: var(--cardinal); font-weight: 700; font-size: 14px">Neo4j Aura</text>
<text x="640" y="74" text-anchor="middle" style="fill: var(--ink-soft)">LOAD CSV FROM $csv_url</text>
<text x="640" y="92" text-anchor="middle" style="fill: var(--ink-soft)">IN TRANSACTIONS OF 1000</text>
<rect x="20" y="204" width="190" height="96" rx="10" style="fill: var(--paper-raised); stroke: var(--ink-faint); stroke-width: 2"/>
<text x="115" y="232" text-anchor="middle" style="fill: var(--ink); font-weight: 700; font-size: 14px">Private S3 Bucket</text>
<text x="115" y="254" text-anchor="middle" style="fill: var(--ink-soft)">Block Public Access: ON</text>
<text x="115" y="272" text-anchor="middle" style="fill: var(--ink-soft)">s3://bucket/&lt;env&gt;/*.csv</text>
<text x="115" y="290" text-anchor="middle" style="fill: var(--ink-soft)">Policy: CloudFront OAC only</text>
<rect x="540" y="204" width="200" height="96" rx="10" style="fill: var(--paper-raised); stroke: var(--spruce); stroke-width: 2"/>
<text x="640" y="232" text-anchor="middle" style="fill: var(--ink); font-weight: 700; font-size: 14px">CloudFront</text>
<text x="640" y="254" text-anchor="middle" style="fill: var(--ink-soft)">Trusted key group verifies</text>
<text x="640" y="272" text-anchor="middle" style="fill: var(--ink-soft)">RSA-SHA1 signature</text>
<text x="640" y="290" text-anchor="middle" style="fill: var(--ink-soft)">OAC signs S3 requests</text>
<line x1="115" y1="116" x2="115" y2="200" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#arch-arrow)"/>
<text x="127" y="153" text-anchor="start" style="fill: var(--ink); font-weight: 700">1. Upload CSVs</text>
<text x="127" y="171" text-anchor="start" style="fill: var(--ink-soft)">(or --skip-upload if in S3)</text>
<line x1="210" y1="70" x2="536" y2="70" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#arch-arrow)"/>
<text x="375" y="58" text-anchor="middle" style="fill: var(--ink); font-weight: 700">2. Run Cypher over Bolt</text>
<text x="375" y="89" text-anchor="middle" style="fill: var(--ink-soft)">passes 15-min signed CloudFront URL</text>
<line x1="640" y1="116" x2="640" y2="200" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#arch-arrow)"/>
<text x="628" y="153" text-anchor="end" style="fill: var(--ink); font-weight: 700">3. HTTPS GET</text>
<text x="628" y="171" text-anchor="end" style="fill: var(--ink-soft)">with signed URL</text>
<line x1="540" y1="252" x2="214" y2="252" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#arch-arrow)"/>
<text x="375" y="240" text-anchor="middle" style="fill: var(--ink); font-weight: 700">4. Fetch CSV via OAC</text>
<text x="375" y="271" text-anchor="middle" style="fill: var(--ink-soft)">streams CSV back to Aura</text>
<rect x="275" y="334" width="210" height="40" rx="8" style="fill: var(--cardinal-soft); stroke: var(--cardinal); stroke-width: 1.5; stroke-dasharray: 5 4"/>
<text x="380" y="359" text-anchor="middle" style="fill: var(--cardinal); font-weight: 700">Direct / unsigned request</text>
<polyline points="275,354 115,354 115,304" style="fill: none; stroke: var(--cardinal); stroke-width: 1.5; stroke-dasharray: 5 4" marker-end="url(#arch-arrow-red)"/>
<text x="195" y="346" text-anchor="middle" style="fill: var(--cardinal); font-weight: 700">403</text>
<polyline points="485,354 640,354 640,304" style="fill: none; stroke: var(--cardinal); stroke-width: 1.5; stroke-dasharray: 5 4" marker-end="url(#arch-arrow-red)"/>
<text x="562" y="346" text-anchor="middle" style="fill: var(--cardinal); font-weight: 700">403</text>
</svg>
<figcaption>How Neo4j Aura loads private S3 CSVs: the bucket stays private behind CloudFront OAC, and only requests carrying a valid 15-minute RSA-SHA1 signature get through.</figcaption>
</figure>

## Signing short-lived URLs in Python

`botocore` already ships a `CloudFrontSigner`, so you don't have to build the URL policy format by hand. The one detail that's easy to trip over is the digest algorithm: CloudFront signed URLs require RSA PKCS#1 v1.5 with SHA-1.

```python
import datetime
from pathlib import Path

from botocore.signers import CloudFrontSigner
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

def sign_url(base_url: str, public_key_id: str, private_key_path: Path, ttl_minutes: int = 15) -> str:
    private_key = serialization.load_pem_private_key(private_key_path.read_bytes(), password=None)

    def rsa_signer(message: bytes) -> bytes:
        return private_key.sign(message, padding.PKCS1v15(), hashes.SHA1())

    expires_at = datetime.datetime.now(datetime.UTC) + datetime.timedelta(minutes=ttl_minutes)
    signer = CloudFrontSigner(public_key_id, rsa_signer)
    return signer.generate_presigned_url(base_url, date_less_than=expires_at)
```

Fifteen minutes is plenty of time for Aura to fetch a CSV, and short enough that the URL isn't hanging around open. One detail worth keeping straight: sign each CSV right before its `LOAD CSV` query runs, rather than signing every file upfront. If the nodes file takes a while to load, you don't want the relationship files' URLs expiring before their turn.

In the example project, `CloudFrontCsvProvider` either uploads updated local CSVs to `s3://<bucket>/<env>/` and signs them, or runs with `--skip-upload` to sign URLs directly for CSVs already stored in S3. It also accepts an explicit `NEO4J_CLOUDFRONT_DOMAIN` so you don't have to grant `cloudfront:ListDistributions` if you'd rather not, though it can look up the distribution by S3 bucket origin when that's left unset.

## Same Cypher locally and on Aura

One thing I wanted was to run the exact same loader and Cypher scripts against a local Neo4j Docker container and against Aura. The switch is a single check on `NEO4J_GRAPH_ENV`:

- When `NEO4J_GRAPH_ENV=local`, the loader returns `file:///bird_nodes.csv`, which Neo4j reads from its configured import directory (`/import` in the example's `docker-compose.yml`).
- For any other environment (`dev`, `staging`, `prod`), it returns the CloudFront signed HTTPS URL.

The Cypher files don't know or care where the CSV came from. Here is the node load (`cypher/03_load_nodes.cypher`):

```cypher
LOAD CSV WITH HEADERS FROM $csv_url AS row
WITH row
WHERE row.kind IN $allowed_kinds
CALL (row) {
    MERGE (e:BirdEntity:$(row.kind) {id: row.id, kind: row.kind, env: $env})
    SET e.name = row.name
} IN TRANSACTIONS OF 1000 ROWS
```

And the relationship load (`cypher/04_load_relationships.cypher`):

```cypher
LOAD CSV WITH HEADERS FROM $csv_url AS row
WITH row
WHERE toInteger(row.confidence) >= $min_confidence
  AND toUpper(row.relationship) IN $allowed_relationships
CALL (row) {
    MATCH (a:BirdEntity {id: row.from_id, kind: row.from_kind, env: $env})
    MATCH (b:BirdEntity {id: row.to_id, kind: row.to_kind, env: $env})
    MERGE (a)-[r:$(toUpper(row.relationship)) {
        source: row.source,
        env: $env
    }]->(b)
    ON CREATE SET r.created_at = timestamp()
    SET r.confidence = toInteger(row.confidence),
        r.note = CASE
            WHEN row.note IS NOT NULL AND NOT isEmpty(trim(row.note))
            THEN trim(row.note)
            ELSE null
        END
} IN TRANSACTIONS OF 1000 ROWS
```

A few things in those scripts earned their keep on real data:

- **`IN TRANSACTIONS OF 1000 ROWS`** keeps memory use bounded in Aura. Note that Neo4j requires `CALL (...) { ... } IN TRANSACTIONS` to run in an auto-commit transaction (`session.run(...)`), not inside an explicit write transaction block.
- **Scoping by `env`** with a composite uniqueness constraint (`FOR (e:BirdEntity) REQUIRE (e.id, e.kind, e.env) IS UNIQUE`) lets multiple environments share a single Aura instance without stepping on each other, and gives the `MATCH` in the relationship load an index to hit.
- **Splitting deletes by node type.** Because each load wipes and replaces the target environment rather than patching it in place, the delete step has to finish cleanly too. On a larger graph, running a single `MATCH (n {env: $env}) CALL (n) { DETACH DELETE n } IN TRANSACTIONS OF 1000 ROWS` would hang. Unwinding the node kinds and deleting one kind at a time fixed it.
- **An interactive confirmation prompt** prints the target environment and Neo4j URI before deleting anything, with `-y` for automated runs. Easy to add, and worth it the first time you forget which terminal has prod credentials exported.

## Reload tradeoffs and atomic cutover

One tradeoff worth calling out: wiping and reloading with `IN TRANSACTIONS OF 1000 ROWS` isn't truly atomic. Each 1,000-row batch commits on its own, so there's a brief window during a load (or after a mid-run failure) where the target `env` is empty or partially loaded.

Two things made that workable in practice. First, I designed the process to be idempotent and always safe to rerun: the CSVs in S3 are the source of truth, every write uses `MERGE` backed by a uniqueness constraint, and rerunning the script brings that `env` right back to a known state. Second, there was a Redis cache sitting in front of the graph, which absorbed reads during the reload window.

### Versioned loads with an active-pointer node

If you don't have a cache in front and need an atomic cutover with no partial-state window, you can do a blue/green swap inside a single Neo4j Aura database without needing Enterprise multi-database features. (I did something similar for our OpenSearch indexes using index cloning, which is a post for another day.)

The idea is to tag every node and relationship with a `load_version` alongside `env`, and include `load_version` in the composite uniqueness constraint:

```cypher
CREATE CONSTRAINT bird_entity_id_kind_env_version IF NOT EXISTS
FOR (e:BirdEntity) REQUIRE (e.id, e.kind, e.env, e.load_version) IS UNIQUE
```

Each load writes its nodes and relationships under a fresh `load_version` (for example, a timestamp or run ID) while live traffic keeps reading the previous version. If a CSV fails halfway through, live reads never see the half-loaded graph.

Once every CSV finishes loading (and after any sanity check on node and relationship counts), you flip a single pointer node in one short transaction:

```cypher
MERGE (a:ActiveLoad {env: $env})
SET a.previous_version = a.version,
    a.version = $new_version,
    a.updated_at = timestamp()
```

Read queries resolve the current version from that pointer node first:

```cypher
MATCH (a:ActiveLoad {env: $env})
MATCH (n:BirdEntity {env: $env, load_version: a.version, id: $id})
RETURN n
```

After the flip, you delete the old `previous_version` in batched `IN TRANSACTIONS OF 1000 ROWS` transactions. As a bonus, if you hold off on deleting `previous_version` until you've verified the new data, rolling back is just flipping `a.version` back to `a.previous_version`.

### What that costs

That cleaner cutover comes with two real costs to weigh against delete-and-reload:

- **Temporary 2x footprint.** Both the old and new versions live in Aura at the same time until cleanup finishes, so your instance needs enough memory and storage headroom for two copies of the graph.
- **Extra query plumbing.** Every read query has to read the `ActiveLoad` node and filter by `load_version`, and every lookup index needs `load_version` included.

If you're on an Aura tier that supports multiple databases and database aliases, you can do the same blue/green swap at the database level with `ALTER ALIAS` instead of carrying a `load_version` property on every node and relationship.

## A few things I cleaned up in the example

Putting together a clean example repo was also a chance to tidy up a few things from the original version.

### Passing the CSV URL to Cypher

When I originally built this on older Neo4j (4.x and early 5.x), `LOAD CSV FROM` wouldn't accept a Cypher parameter for the URL. The query planner validated the URL at compile time before runtime parameters were bound, so `$csv_url` failed even though parameters worked everywhere else in the same query (like `$env`).

The workaround was putting a placeholder inside single quotes in the `.cypher` file and doing string replacement in Python before running it:

```cypher
LOAD CSV WITH HEADERS FROM '$csv_url' AS row
```

```python
cypher = cypher_template.replace("$csv_url", csv_url)
session.run(cypher, env=graph_env)
```

It felt a bit hacky at the time, because it was. Neo4j later updated `LOAD CSV FROM` in 5.x (and across Aura) to accept any Cypher expression that evaluates to a string at runtime, including a query parameter. In the example project, the string replacement is gone and the loader passes `csv_url` straight to the driver:

```cypher
LOAD CSV WITH HEADERS FROM $csv_url AS row
```

```python
session.run(cypher, csv_url=csv_url, env=graph_env)
```

### Other small cleanups

For local development, I originally copied the CSVs into `/var/lib/neo4j/import` inside a custom `Dockerfile`. That meant rebuilding the image and tearing down the container every time a CSV changed. Bind-mounting `./data:/import:ro` and setting `NEO4J_server_directories_import: /import` in `docker-compose.yml` avoids rebuilding (mounting directly onto `/var/lib/neo4j/import:ro` fails because Neo4j's entrypoint tries to `chown` that directory on startup).

I also stopped logging the full signed URL at `INFO` level, since that puts a live 15-minute signature into terminal history or CI logs. The example logs only the filename or S3 key.

One other thing worth noting if you're building this from scratch today: if you don't need per-developer RSA key groups or CloudFront custom policies (like IP restrictions), S3 presigned URLs (`s3.generate_presigned_url("get_object", ...)`) can also give Aura temporary HTTPS access to a private S3 bucket with fewer AWS pieces to set up. The tradeoff is that S3 presigned URLs are tied to the caller's IAM or STS credentials, so a short-lived STS session can cut the URL's lifetime short, whereas CloudFront key groups keep URL signing decoupled from IAM sessions and easy to manage per developer.

## Possible next steps: moving it off a local machine

I ran the original loader manually from my own machine, which was fine when the data only changed occasionally. If you wanted to take the same idea further so loads aren't tied to a developer's laptop, there are two natural next steps.

<figure>
<svg viewBox="0 0 760 332" role="img" aria-labelledby="trigger-arch-title" style="width: 100%; min-width: 560px; height: auto; font-family: inherit; font-size: 13px">
<title id="trigger-arch-title">Comparison of three ways to trigger the loader: developer laptop, GitHub Actions workflow_dispatch, and S3-triggered AWS Lambda</title>
<defs>
<marker id="trigger-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill: var(--ink-faint)"/></marker>
</defs>
<rect x="20" y="18" width="388" height="84" rx="10" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<text x="392" y="39" text-anchor="end" style="fill: var(--spruce); font-weight: 700; font-size: 11px">ORIGINAL</text>
<text x="36" y="42" text-anchor="start" style="fill: var(--ink); font-weight: 700; font-size: 14px">1. Developer laptop (manual CLI)</text>
<text x="36" y="64" text-anchor="start" style="fill: var(--ink-soft)">Local RSA private key + AWS profile</text>
<text x="36" y="84" text-anchor="start" style="fill: var(--ink-soft)">Interactive confirmation prompt before reload</text>
<rect x="20" y="124" width="388" height="84" rx="10" style="fill: var(--paper-raised); stroke: var(--ink-faint); stroke-width: 2"/>
<text x="392" y="145" text-anchor="end" style="fill: var(--ink-soft); font-weight: 700; font-size: 11px">NEXT STEP</text>
<text x="36" y="148" text-anchor="start" style="fill: var(--ink); font-weight: 700; font-size: 14px">2. GitHub Actions (workflow_dispatch)</text>
<text x="36" y="170" text-anchor="start" style="fill: var(--ink-soft)">AWS OIDC role + dedicated CI key in GitHub Secrets</text>
<text x="36" y="190" text-anchor="start" style="fill: var(--ink-soft)">GitHub Environment approval gate + concurrency lock</text>
<rect x="20" y="230" width="388" height="84" rx="10" style="fill: var(--paper-raised); stroke: var(--ink-faint); stroke-width: 2"/>
<text x="392" y="251" text-anchor="end" style="fill: var(--ink-soft); font-weight: 700; font-size: 11px">NEXT STEP</text>
<text x="36" y="254" text-anchor="start" style="fill: var(--ink); font-weight: 700; font-size: 14px">3. S3 ObjectCreated -&gt; AWS Lambda</text>
<text x="36" y="276" text-anchor="start" style="fill: var(--ink-soft)">Triggered by upstream CSV or manifest drop in S3</text>
<text x="36" y="296" text-anchor="start" style="fill: var(--ink-soft)">Reads signing key &amp; Aura creds from Secrets Manager</text>
<polyline points="408,60 448,60 448,166" style="fill: none; stroke: var(--ink-faint); stroke-width: 2"/>
<polyline points="408,272 448,272 448,166" style="fill: none; stroke: var(--ink-faint); stroke-width: 2"/>
<line x1="408" y1="166" x2="491" y2="166" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#trigger-arrow)"/>
<rect x="496" y="34" width="244" height="264" rx="12" style="fill: var(--paper-raised); stroke: var(--rule); stroke-width: 2; stroke-dasharray: 6 4"/>
<text x="618" y="58" text-anchor="middle" style="fill: var(--ink-soft); font-weight: 700; font-size: 12px">SAME PRIVATE LOAD PATH</text>
<rect x="516" y="76" width="204" height="74" rx="10" style="fill: var(--cardinal-soft); stroke: var(--cardinal); stroke-width: 2"/>
<text x="618" y="106" text-anchor="middle" style="fill: var(--cardinal); font-weight: 700; font-size: 14px">Neo4j Aura</text>
<text x="618" y="128" text-anchor="middle" style="fill: var(--ink-soft)">LOAD CSV FROM $csv_url</text>
<line x1="618" y1="150" x2="618" y2="200" style="stroke: var(--ink-faint); stroke-width: 2" marker-end="url(#trigger-arrow)"/>
<text x="628" y="180" text-anchor="start" style="fill: var(--ink-soft)">Signed HTTPS</text>
<rect x="516" y="204" width="204" height="74" rx="10" style="fill: var(--spruce-soft); stroke: var(--spruce); stroke-width: 2"/>
<text x="618" y="234" text-anchor="middle" style="fill: var(--ink); font-weight: 700; font-size: 14px">CloudFront OAC + S3</text>
<text x="618" y="256" text-anchor="middle" style="fill: var(--ink-soft)">Private bucket, verified sig</text>
</svg>
<figcaption>Only the trigger and where the signing key lives change across the three setups. The private S3, CloudFront OAC, and Neo4j Aura load path stays identical.</figcaption>
</figure>

### GitHub Actions (`workflow_dispatch`)

As a starting point, the example repo includes a manual [workflow_dispatch action](https://github.com/lizmstanley/neo4j-aura-private-csv/blob/main/.github/workflows/load-graph.yml) that runs the exact same `load-graph` CLI against Aura. You pick the target environment (`dev`, `staging`, `prod`) and whether to pass `--skip-upload` (if the CSVs are already in S3) right from the Actions tab.

Each target maps to a GitHub Environment holding that environment's Aura URI, credentials, and AWS role, so you can put a manual approval gate on `prod` instead of relying on a terminal prompt (the workflow passes `--yes`). AWS auth uses OIDC (`aws-actions/configure-aws-credentials`) to assume an IAM role at runtime rather than storing static AWS access keys.

For CloudFront signing, you'd create a dedicated CI keypair separate from developer keys and add its public key to the CloudFront key group. The workflow pulls the private key from a GitHub secret, writes it to `$RUNNER_TEMP` with mode `600` for the job, and deletes it in an `if: always()` step. A per-environment `concurrency` group (`neo4j-load-${{ inputs.env }}`) keeps two runs from colliding on the same namespace.

### S3-triggered Lambda

If an upstream job is already dropping CSVs into the private S3 bucket, another step would be removing the manual trigger altogether and wiring an S3 `ObjectCreated` event to an AWS Lambda function. The flow stays the same: the Lambda pulls the CloudFront private key and Neo4j Aura credentials from AWS Secrets Manager, signs a short-lived CloudFront URL for the S3 key in the event, and runs the `LOAD CSV` query against Aura.

Before wiring up a direct S3 trigger, three details are worth planning for:

- **Ordering across files.** Nodes have to finish loading before relationship CSVs can `MATCH` them. If a pipeline drops a nodes file and several relationship files together, firing a Lambda on every `.csv` upload creates a race condition. Triggering on a single manifest or `_ready` file written last (or letting Step Functions run nodes then relationships) avoids that.
- **The 15-minute Lambda timeout.** For smaller and medium graphs, 15 minutes is plenty (and matches a 15-minute signed URL TTL). If your loads can run longer, have EventBridge kick off an ECS Fargate task running the same loader container instead.
- **At-least-once delivery.** S3 event notifications can occasionally fire twice for the same drop. Using `MERGE` with uniqueness constraints makes incremental loads safe to retry, while a destructive delete-and-reload needs coordination so two overlapping runs don't step on each other.

The full working example - including the Cypher scripts, Docker Compose file (with an optional `local-aws` profile if you want to try the S3 and signed-URL flow locally without an AWS account), GitHub Actions workflow, and unit tests - is in [neo4j-aura-private-csv](https://github.com/lizmstanley/neo4j-aura-private-csv).
