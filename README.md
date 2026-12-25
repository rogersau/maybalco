<img src="assets/icon.svg" width="64" height="64" alt="Maybal Co. icon">

# Maybal Co.

Portfolio hub for James’s side projects & tinkering in Sydney, live at **[maybalco.com](https://maybalco.com)**.

*maybal* — Wiradjuri for the *Xanthorrhoea* grass tree, and my daughter’s middle name.

## Featured Projects

- **HAF Bot** — [hafbot.xyz](https://hafbot.xyz) · [rogersau/hafbot](https://github.com/rogersau/hafbot)
- **Gentle Games** — [gentlegames.org](https://gentlegames.org) · [rogersau/gentle-games](https://github.com/rogersau/gentle-games)
- **FOIR** — [rogersau/foir](https://github.com/rogersau/foir)
- **Meh Tools** — [rogersau/MehTools](https://github.com/rogersau/MehTools)
- **Sleep Sounds** — [sleep.maybalco.com](https://sleep.maybalco.com) · [rogersau/sleep-sounds](https://github.com/rogersau/sleep-sounds)
- **Little Light** — [light.maybalco.com](https://light.maybalco.com) · [rogersau/littlelight](https://github.com/rogersau/littlelight)
- **Dominos** — [dominos.maybalco.com](https://dominos.maybalco.com) · [rogersau/dominos](https://github.com/rogersau/dominos)
- **Slop Check** — [slop.maybalco.com](https://slop.maybalco.com) · [rogersau/image-provenance](https://github.com/rogersau/image-provenance)
- **Possum Print** — [sticker.maybalco.com](https://sticker.maybalco.com) · [rogersau/possum-print](https://github.com/rogersau/possum-print)

## Development & Release Sync

This is a dependency-free static site deployed to Cloudflare Workers Static Assets (`wrangler.jsonc` serves only `./public`). Early visual explorations are preserved in [`archive/concepts/`](./archive/concepts/README.md) outside `public/`.

```bash
# Sync latest version / release badges from GitHub into data/releases.json and public/index.html
npm run sync:releases

# Re-apply committed release snapshot without network calls
npm run sync:apply

# Run markup, metadata, URL, and release-badge verification tests
npm run verify

# Deploy public/ to https://maybalco.com
npm run deploy
```

### How Build-Time Release Badges Work

`scripts/sync-releases.mjs` queries the GitHub API at build/sync time (zero client-side GitHub API calls or rate-limit failures):

1. Uses the latest published GitHub Release tag when present and up to date (e.g. `v1.1.15`, `v1.5.0`, `v1.1.0`).
2. Falls back gracefully to a repo’s default-branch `package.json` version when ahead of the last tag or before the first formal release tag (e.g. `v1.2.0`, `v1.1.0`).
3. Falls back gracefully to a `Live` status pill with latest commit metadata for live web apps without formal release tags yet (e.g. Dominos, Slop Check).
4. Preserves the committed `data/releases.json` snapshot if GitHub is unreachable or rate-limited.

## Automated Deploys (GitHub Actions)

`.github/workflows/deploy.yml` runs `npm run sync:releases`, `npm run verify`, and `wrangler deploy` on manual dispatch (and on pushes to `main` / daily schedule when repo variable `AUTO_DEPLOY_ENABLED=true` is set, with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` configured as repository secrets).
