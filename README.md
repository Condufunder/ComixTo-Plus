# ComixTo Plus

A Paperback 0.8 extension with one translation per chapter by default. Choose a favorite team, keep a backup for gaps, and switch back automatically as soon as the favorite publishes another chapter.

[Add to Paperback](https://condufunder.github.io/ComixTo-Plus/0.8/) · [Current build](0.8/ComixToPlus/source.js) · [License](LICENSE)

## Install on iPhone

1. Open the installation page above in Safari and tap **Add to Paperback**. In Paperback go to **Settings → Extensions**, open the new repository and tap **Get** beside **ComixTo Plus**.
2. Open a series. For an existing library entry use **••• → Add Source**, match the series, and select the **ComixTo Plus** tab. You can keep the old source while you try this one.
3. Open **Settings → Extensions → ComixTo Plus → Chapter Versions → Series Preferences**. Pick the title and choose your first, second and third teams. Each choice is optional. Open the series or refresh its chapters first if it is missing.
4. Return to the title and tap **••• → Refresh Chapters** after changing preferences.

The repository base URL is `https://condufunder.github.io/ComixTo-Plus/0.8`. If Pages is still deploying, use `https://raw.githubusercontent.com/Condufunder/ComixTo-Plus/main/0.8` as the manual source repository instead. Add only one of these URLs.

The extension has its own ID, **ComixToPlus**. It keeps real chapter IDs. Paperback may store reading progress and downloads separately when you switch sources or uploads. Check your place before removing an old source.

## Which version wins?

For each chapter number and language, the extension takes the first available release in this order.

1. The three choices for the series, in order.
2. **Global Priority**, an optional list of exact team names separated by `>`, for example `First Team > Backup Team > Ungrouped`. Matching ignores capitalization and extra spaces. Use **Ungrouped** for a blank team credit.
3. The last group loaded for the same series and language if **Follow Last Read Scanlator** is on.
4. A credited upload, then an uncredited upload. Ties use a consistent chapter ID. There is no image-quality or translation-quality scoring.

A priority is a preference. A blacklist or whitelist under **Scanlation Group Settings** removes uploads before ranking. Leave that filter off if every team should remain eligible as a fallback.

| Option | What happens |
| --- | --- |
| One Version Only | On by default. Keep one release per matching chapter and language. Turn it off to compare groups. |
| Remove Duplicate Chapters | On by default. When comparing groups, keep one upload per team. Turn both options off to see each distinct upload. |
| Match Missing Volumes | On by default. Match an unlabelled chapter to one known volume. If the same chapter has two explicit volumes, keep those and any unlabelled entry separate. Disable for series that restart numbering. |
| Follow Last Read Scanlator | On by default. Use the most recently loaded team when ranked teams are unavailable. Turn off to forget that history. |
| Show All Versions | A per-series override that reveals all eligible chapter IDs for that title, even with both duplicate filters on. |

For example, suppose chapters 1–3 exist as both unlabelled copies and volume 1 releases from your preferred group. Chapter 4 has one unlabelled upload. You will see the three preferred chapters followed by the available chapter 4. A preferred chapter 5 will win again. Decimal chapters such as 3.5 stay separate. Extras with no numeric chapter number stay separate.

## Privacy and limits

The upstream request reporter was removed. The extension still makes normal network requests for the catalog and reading. The new preferences and ranking logic run locally using Paperback's extension storage. They add no analytics, remote configuration or accounts.

The series picker retains up to 24 recent titles and their group names on the device. Saved priority choices persist even when a series falls off the list. Following uses local chapter-to-group indexes for recent titles and at most 128 remembered series/language choices. Paperback 0.8 exposes successful chapter loads rather than a reliable read event, so preloading or downloading can affect the last group. Explicit priorities take precedence. **Reset All Settings to Default** also clears the local Plus preferences.

The checks use fixtures, including pagination and inconsistent volume metadata. They cannot verify a particular iOS version or live availability of the site.

## Build and test

The installable files are already under [0.8](0.8). Node.js 20 or newer is sufficient for testing and rebuilding. There are no npm dependencies.

```sh
npm test
npm run build
npm test
```

The builder checks a pinned upstream digest before making narrowly scoped changes. For an offline rebuild pass a local copy of the pinned distribution to `node build.mjs /path/to/source.js`. Version 1.0.1 updates the [icon](0.8/ComixToPlus/includes/icon-plus.png) with the cyan X and a green plus badge, based on the [original ComixTo icon](https://github.com/acepilot147/pb-extensions/blob/db6f52604ab2d86a4c68da77aca4c67e23ccdac4/0.8/ComixTo/includes/icon.png) and the [1.0.0 book design](src/icon.svg). The chapter selection behavior is unchanged. To host the checked-in files, use GitHub Pages on the main branch at the repository root. A different GitHub account or repository name requires changing the links in the build script and the install page.

## Sources and license

Modified 2026-12-25 for Condufunder. Based on ComixTo 1.9.36 by acepilot147 and AthK. The changes add chapter selection, per-series settings, separate extension metadata and artwork, and remove the upstream request reporter. This independent project is distributed under the [GNU General Public License version 3](LICENSE), without warranty.

- [Upstream corresponding TypeScript source and build configuration for 1.9.36](https://github.com/acepilot147/pb-extensions/tree/1c2800b43f7a872d9ba73f27a3b0f78d7a0422b5)
- [Exact upstream distribution used by the builder](https://github.com/acepilot147/pb-extensions/blob/db6f52604ab2d86a4c68da77aca4c67e23ccdac4/0.8/ComixTo/source.js)
- [Plus source](src) and [build script](build.mjs)
