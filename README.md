# Inbox Riot

The newsletters and updates I wanted to read kept piling up in my inbox. Catching up meant opening them one by one just to find out what I’d missed.

I took inspiration from daily briefings that pull updates from the services you rely on and help you catch up on what matters to you. I built **Inbox Riot** as a personal zine that does the same for my email.

Each story starts with a one-sentence summary that stands on its own. It tells me what happened or what’s coming and why it matters. If a date or an open question changes the takeaway, it goes in that sentence too. I can stop there or keep reading for the full story, with the context, details and links to the original sources.

I’m sharing Inbox Riot to show what software can look like when you build it for yourself. The diagram below shows how my setup works, with the publishing engine in a private repository. I’ve deliberately left out the step-by-step setup guide. AI assistants and connectors already make it quick to put together a similar workflow with the services you use. The interesting part for me was making a tool that fit my habits and reflected my taste. I think we’ll see more people build software this way, shaped by what they need and how they want to use it.

[Read Inbox Riot →](https://lsbonafe.github.io/inbox-riot-pages/)

<a href="https://lsbonafe.github.io/inbox-riot-pages/?edition=edition-2026-12-16&amp;pose=chair-head">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/landing-page.png">
    <img src="docs/typing-demo.webp" alt="The December 16 edition scrolls to the first story, and the puppet types its summary with his head.">
  </picture>
</a>

## From my inbox to the public zine

Every Tuesday and Friday at 09:30 Paris time, a scheduled task uses the GitHub connector to open a dated issue in my private repository. That triggers a **GitHub Actions** workflow that checks the request, builds the edition and publishes it automatically.

<p align="center">
  <picture>
    <source media="(max-width: 760px)" srcset="docs/edition-flow-mobile.svg">
    <img src="docs/edition-flow.svg" alt="GitHub Actions runs the editorial workflow in a private repository. The public repository receives the finished site. A private checkpoint holds the search time, source message IDs and file hashes so the workflow can verify the live edition before updating Gmail.">
  </picture>
</p>

### Where AI comes in

A daily AI routine labels incoming mail by topic. For each edition, my Node.js scripts sample up to 15 messages across selected topics, one per thread. They use the Gmail connector through the Model Context Protocol (MCP) and strip email addresses, message IDs and private links from the excerpts the editor sees.

From that sample, the AI editor picks what to cover and writes four or five stories and an editor’s note in English and Brazilian Portuguese. The finished headlines and summaries guide the search for artwork. For a film recommendation, the editor can also choose a still from the newsletter itself.

I run the editor through Codex CLI and get the draft back as structured JSON. My scripts check both language versions and the image credits, then reject any artwork that has already appeared in the zine.

### What goes public

GitHub Actions pushes the finished site to this repository’s [`gh-pages` branch](https://github.com/lsbonafe/inbox-riot-pages/tree/gh-pages). GitHub Pages serves the reader, editions and artwork. I keep the original emails, drafts, reader source code and editorial workflow private.

The workflow checks that the live edition and artwork list match the draft. It then labels only the messages used in that edition with “Inbox Riot” in Gmail. Once Gmail confirms those labels, the workflow saves **the time the search started** as the cutoff for the next edition.

If the search starts at 10:00 and the edition goes live at 10:30, a film recommendation that arrives at 10:15 is still eligible for the next edition.

[MIT license](LICENSE) · [Editorial and artwork rights](CONTENT_RIGHTS.md)
