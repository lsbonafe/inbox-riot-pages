# Inbox Riot

Inbox Riot is a personal zine made from selected newsletters and updates. Each story opens with a short summary that gives away what matters. The full report and links to the original sources are right below it.

[Read Inbox Riot →](https://lsbonafe.github.io/inbox-riot-pages/)

[![Inbox Riot showing the typist and suspended artwork beside the first story](docs/landing-page.png)](https://lsbonafe.github.io/inbox-riot-pages/)

## Reading an edition

The Editor’s note introduces the edition. Subject filters let you browse the stories that interest you, and the art on the wall changes as you move between topics. Editions are available in English and Brazilian Portuguese. Use **All editions** to browse the archive by year and month.

## How editions are published

1. An inbox routine categorizes incoming mail. The private edition workflow samples already categorized messages and uses them to draft the stories and Editor’s note.
2. The workflow checks both languages, the edition structure, and the artwork, then builds a private preview for review.
3. An approved release publishes the static reader, edition files, and approved artwork to the public `gh-pages` branch. GitHub Pages serves the zine from that branch.
4. After the private workflow verifies the exact edition on the live site, it marks fully covered source messages `Zine Processed` and deliberate final exclusions `Zine Skipped`. Deferred and partly covered messages remain eligible for a later edition.

Source emails, credentials, and private review files stay in the private editorial workflow.

## Original Astro engine

The source on `main` includes the original Astro engine and its [private-instance starter](templates/private-instance/README.md). See the [MIT license](LICENSE) for the code and [content rights](CONTENT_RIGHTS.md) for editorial material.
