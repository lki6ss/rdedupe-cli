# rdedupe-cli

Deduplicate JSONL model responses by normalized token buckets and Jaccard similarity.

## Quick start

Run the CLI against a JSONL file:

```sh
node --experimental-strip-types src/cli.ts responses.jsonl --bucket 3
```

A small `responses.jsonl`:

```jsonl
{"id":"a","response":"Schedule the cron job at midnight."}
{"id":"b","response":"Schedule the cron job at midnight!"}
{"id":"c","response":"Send a weekly digest every Monday."}
```

Sample output:

```jsonl
{"id":"a","text":"Schedule the cron job at midnight.","duplicates":1}
{"id":"c","text":"Send a weekly digest every Monday.","duplicates":0}
```

Add `--summary` to print row, unique, and duplicate counts to stderr.

## How it works

Each response is normalized to lowercase words, then grouped by the first `--bucket` tokens. Within a bucket, token shingles are compared with Jaccard similarity. A response joins the first cluster that meets `--threshold`.

## Input format

Each non-empty line must be a JSON object with a string in the text field. Other fields are kept on the representative row and ignored by the similarity check.

## Options

| flag | default | meaning |
| --- | --- | --- |
| `--bucket` | `3` | leading tokens used for the coarse bucket |
| `--threshold` | `0.82` | minimum Jaccard similarity |
| `--text-key` | `response` | field containing response text |
| `--id-key` | `id` | field containing the record id |
| `--summary` | off | print counts to stderr |

## Exit codes

| code | meaning |
| --- | --- |
| `0` | success |
| `1` | input file or JSONL parse error |
| `2` | usage error |

## Development

```sh
npm test
node --experimental-strip-types src/cli.ts --help
```

Tests use the Node test runner and cover normalization, shingles, bucketing, and JSONL parsing.

## Limits

The CLI is a fast pre-filter, not a semantic model. Responses with different opening words can land in separate buckets even when they mean the same thing.
