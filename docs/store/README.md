# Store listing texts

One file per language, for Microsoft Edge Add-ons (Partner Center → Store listings → add the language) and addons.mozilla.org (Edit Product Page → change the locale at the top).

| File | Edge language | AMO locale |
| --- | --- | --- |
| [en.md](en.md) | English (United States), English (United Kingdom) | English (US), English (British) |
| [zh_CN.md](zh_CN.md) | Chinese (Simplified) | 中文 (简体) |
| [pl.md](pl.md) | Polish | Polski |
| [es.md](es.md) | Spanish | Español (all variants) |
| [tr.md](tr.md) | Turkish | Türkçe |

The name always starts with "Fadeshade" (from `extName`, at most 45 characters). Store logos: `logo-300.png` (transparent) and `logo-300-dark.png`. The short description matches `_locales/<lang>/messages.json` (at most 132 characters).

## Screenshots

`screenshots/` holds four 1280×800 images for both stores (AMO and Edge accept that size), the Edge promotional tiles `tile-small.png` (440×280) and `tile-large.png` (1400×560), and `social-preview.png` (1280×640) for the GitHub repo (Settings → Social preview). `npm run build && npm run screenshots` makes them again, together with the README screenshots in `docs/screenshots/`.

## Sending a release to the stores

The **Publish to stores** workflow uploads a GitHub release to Firefox Add-ons and Microsoft Edge Add-ons and sends it for review. It only runs when started by hand: **Actions → Publish to stores → Run workflow**. Pick the release tag (blank means the latest), the stores (both, Firefox or Edge) and, if you like, notes for the reviewers (blank means a link to the release notes).

It needs five repository secrets (**Settings → Secrets and variables → Actions**):

| Secret | Where to get it |
| --- | --- |
| `AMO_JWT_ISSUER`, `AMO_JWT_SECRET` | [addons.mozilla.org → Manage API Keys](https://addons.mozilla.org/developers/addon/api/key/) → Generate new credentials |
| `EDGE_CLIENT_ID`, `EDGE_API_KEY` | Partner Center → Microsoft Edge → **Publish API** → Create API credentials. The key expires; make a new one when the workflow says it's rejected |
| `EDGE_PRODUCT_ID` | Partner Center → the extension's overview page (not the store ID) |

- **Firefox** goes through `web-ext sign --channel listed` with the source ZIP attached, the same as a manual upload. Firefox for Android is picked up from the manifest.
- **Edge** goes through [`scripts/publish-edge.js`](../../scripts/publish-edge.js) and the Edge Add-ons API: upload the ZIP, wait for it to be accepted, then send it for review.
- Screenshots, descriptions and promotional tiles aren't sent; change those in each store's dashboard.
