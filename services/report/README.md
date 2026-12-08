# Report service

The site is static, so it cannot create a GitHub issue on its own. This small Cloudflare Worker receives the form on `segnala.html` and opens the issue, labelled `correction`, on behalf of the visitor. The visitor never leaves the site and needs no account.

Until the service is deployed, the form falls back to a prefilled issue on GitHub.

## Deploy

1. Create a fine-grained GitHub token limited to this repository, with **Issues: read and write** and nothing else.
2. From this directory:

   ```sh
   npx wrangler login
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler deploy
   ```

3. Put the address that `deploy` prints in the `report-endpoint` meta tag of `segnala.html`. The current service is `https://forma-urbis-report.forma-urbis.workers.dev`.

`ALLOWED_ORIGINS` in `wrangler.toml` lists the sites that may send reports. Check the rate-limit syntax against the current Wrangler documentation before the first deploy.

## What it guards against

It accepts only JSON from the listed origins, caps every field, drops submissions that fill the hidden trap field, limits each address to five reports a minute, and strips markup, images and mentions from the text. The token can only touch issues: a leak cannot change code or settings.
