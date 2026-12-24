# Candidate photos

Verified portraits live in `data/candidate-photos.json`. Human decisions live in `data/photo-reviews.json`. The generated review queue is `data/photo-review-queue.json`. Image files live under `public/photos`. The site reads the JSON on the server and never reads `public/photos` from server code.

## Sync

Set `PHOTO_SYNC_CONTACT` to a contact URL or email. The sync stops if it is unset.

```
PHOTO_SYNC_CONTACT=https://voter.naijei.com/contact npm run photos:sync
```

`npm run photos:sync` runs every stage: `congress`, `governors`, `fec-id`, `names`, `incoming`.

Flags:

- `--only=congress,governors,fec-id,names,incoming` runs the named stages only.
- `--ids=S6KY00286,gov-NY` limits work to those keys.
- `--refresh` ignores the `.cache/photo-sync/` HTTP cache and fetches again.
- `--offline` uses the cache only and fails on a miss.
- `--dry-run` fetches and matches without writing photos, the store, or the queue.

`npm run photos:report` prints coverage and writes `.cache/photo-sync/review.html`. It does not change `data/photo-review-queue.json`.

A second complete sync must leave git clean. Keys in the store, aliases, and reviews stay sorted.

## Review

`data/photo-review-queue.json` lists matches that need a person: alias-only hits, missing political role, unclear state, implausible age, more than one Wikidata item, wide images, unusual licenses, missing authors, and Wikidata image changes.

Record the decision in `data/photo-reviews.json`. Key each row by candidate ID plus Wikidata ID, for example `H6CA07142:Q263149`. A rejection of one Wikidata item does not block a later correct item.

```
{
  "H6CA07142:Q263149": {
    "decision": "reject",
    "wikidata": "Q263149",
    "file": "EricaLeerhsenPhotoshot.jpg",
    "reason": "Wrong person.",
    "evidence": ["wikidata:Q263149"],
    "reviewedBy": "your name",
    "reviewedOn": "2026-12-24"
  }
}
```

Use `"decision": "approve"` to keep a queued file. For a wide image, add a crop box in pixels of the downloaded thumbnail:

```
"crop": { "left": 40, "top": 0, "width": 320, "height": 400 }
```

Then run:

```
PHOTO_SYNC_CONTACT=https://voter.naijei.com/contact npm run photos:sync -- --only=fec-id,names,incoming --ids=H6CA07142
```

The agent must never write an approval in a person's name.

## Permission photos

A campaign or other rights-holder photo is allowed only with a complete `permission` object: `grantedBy`, `grantedOn`, and `evidence`. Do not use Ballotpedia photos. Do not use campaign-website photos without that record.

## Takedown

1. Add a rejection in `data/photo-reviews.json` for that candidate ID and Wikidata ID or file.
2. Run `PHOTO_SYNC_CONTACT=... npm run photos:sync -- --ids=CANDIDATE_ID`.
3. Deploy.

For a locked record, also delete its entry from `data/candidate-photos.json` and delete its files under `public/photos` by hand, then deploy.

## Refresh schedule

- After the 120th Congress is seated on January 3, 2027.
- After each governor data update.
- Monthly while candidates are active. Pass `--refresh` so cached HTTP and FEC entries refresh.

Start with manual runs. A scheduled workflow in `.github/` needs separate owner approval. It must open a pull request and never push to `main`.
