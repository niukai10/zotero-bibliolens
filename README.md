# Zotero BiblioLens

Author browsing, paper filtering and library visualizations for Zotero. Everything runs locally.

## Install

<!-- docs:install:start -->
1. Download [`zotero-bibliolens.xpi`](https://github.com/niukai10/zotero-bibliolens/releases/latest) from **Releases**.
2. In Zotero, open **Tools → Plugins** and drag the downloaded `.xpi` into the window.
3. Click **BiblioLens** in the toolbar.
<!-- docs:install:end -->

## Features

<!-- docs:views:start -->
### Author networks

Explore co-author relationships and connections between authors and papers.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/coauthorship-dark.png">
  <img src="docs/images/coauthorship-light.png" alt="Co-author network with authors grouped and connected by shared papers.">
</picture>

### Filter papers by author

Select an author and click Filter papers to show their papers in Zotero. Clear author filter restores the previous view.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/focus-toolbar-dark.png">
  <img src="docs/images/focus-toolbar-light.png" alt="Filter papers and Clear author filter controls in the plugin toolbar.">
</picture>

### Library statistics

View publication counts by year, top authors and journals, document types and collections. Click a chart to select the matching papers.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/pubs-per-year-dark.png">
  <img src="docs/images/pubs-per-year-light.png" alt="Bar chart showing the number of papers by publication year.">
</picture>

### Curated sets and export

Analyze a hand-picked set of papers. Export networks and charts as PNG or SVG.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/set-dark.png">
  <img src="docs/images/set-light.png" alt="Curated set of selected papers with titles, authors and years.">
</picture>
<!-- docs:views:end -->

Screenshots include the original Bibliometero interface and the earlier fork name, Bibliometero Focus.

For building from source and contributing, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and license

Built on [Zotero Bibliometero](https://github.com/josesiqueira/zotero-bibliometero) by [josesiqueira](https://github.com/josesiqueira). The author-browsing workflow also draws inspiration from [Zotero Author Browser](https://github.com/StevenGLee/zotero-author-browser). This is an independent project.

Thanks to OpenAI’s [ChatGPT for Academic Researchers](https://openai.com/index/chatgpt-for-academic-researchers/) program for providing access to ChatGPT used during this project’s development.

[AGPL-3.0-or-later](LICENSE) · [Attribution and modification notices](NOTICE.md) · [Changelog](CHANGELOG.md)
