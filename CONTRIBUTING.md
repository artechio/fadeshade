# Contributing to Fadeshade

Thanks for helping. Bug reports, translations and pull requests are all welcome.

## Reporting a problem

[Open an issue](https://github.com/artechio/fadeshade/issues/new/choose) and pick the form that fits:

- **Bug report:** something doesn't work or the extension shows an error
- **Wrong blur:** a safe image was blurred, or an adult one wasn't
- **Site list:** a site is missing from the adult-site list, or is on it by mistake
- **Feature idea**

Please include the browser and its version, the Fadeshade version (Settings → Self-check shows both), and the steps that show the problem. **Don't post links to adult content, screenshots of it, or your browsing history.** Describe the page instead ("image grid on a news site").

Security problems go through [SECURITY.md](SECURITY.md), not an issue.

## Working on the code

You need Node.js 20.19+ or 22.12+.

```bash
npm install
npm install --prefix ext-ui
npm test
npm run build
```

Load `dist/` as an unpacked extension (`edge://extensions` or `chrome://extensions`, Developer mode on). For Firefox, run `npm run build:firefox` and load `dist-firefox/manifest.json` from `about:debugging`. The README's [Build from source](README.md#build-from-source) section lists every script and the project layout.

Before you open a pull request:

1. `npm test`: unit tests and the translation check
2. `npm run test:e2e` if you touched blur, reveal, disguise, history or Panic (needs Playwright's Chromium)
3. In `ext-ui/`: `npx tsc -b` and `npm run lint`
4. Add a line under a new heading at the top of [CHANGELOG.md](CHANGELOG.md) if users will notice the change

Keep a pull request to one change. Say what it fixes and how you checked it.

### Ground rules for the code

- **Nothing leaves the device.** No analytics, no remote logging, no calls to new servers. The only downloads are the public domain lists. A change that sends data anywhere won't be merged.
- **Ask for as few permissions as possible.** New features should use optional permissions, requested when the user turns them on.
- **Every browser in the README keeps working:** Chromium desktop and Android, Firefox desktop and Android. Check that an API exists before you use it (`chrome.history`, `chrome.commands`, `chrome.contextMenus` and `chrome.windows` are missing on some of them).

## Translations

Interface texts live in `ext-ui/src/locales/<language>.json`, keyed by the English text. Store name, description, shortcut and menu texts live in `_locales/<language>/messages.json`.

- To fix a translation, edit the value and open a pull request.
- To add a language, copy `es.json` to a new file, translate the values, add the language to `ext-ui/src/lib/i18n.ts` and to `LOCALES` and `PLURALS` in `scripts/i18n.js`, and add `_locales/<language>/messages.json`.
- `npm run i18n:check` lists missing and unused texts.

New interface text goes through `t("…")`, or `tn(count, "{count} tab", "{count} tabs")` for counts.

## Code of conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md). By taking part you agree to it.

## License

Contributions are released under the project's [MIT License](LICENSE).
