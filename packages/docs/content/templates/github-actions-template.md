---
title: GitHub Actions Documentation Template
description: Complete template for GitHub Actions documentation with all available sections
sidebar_position: 2
---

CI Dokumentor chooses a template from the source file. Use the root
`README.md` for a [Repository Catalog](#repository-catalog) or a single action
or workflow manifest for a [Component Guide](#component-guide).

## Repository Catalog

For a repository with several actions or reusable workflows, place one pair of
markers per section on separate lines in the root `README.md`. CI Dokumentor
ignores spaces and tabs around each marker and removes them when updating the
section. Marker order determines section order. Keep prerequisites and
project-specific links outside the markers.

```markdown
<!-- header:start -->
<!-- header:end -->

<!-- badges:start -->
<!-- badges:end -->

<!-- overview:start -->
<!-- overview:end -->

<!-- workflows:start -->
<!-- workflows:end -->

<!-- actions:start -->
<!-- actions:end -->

<!-- contributing:start -->
<!-- contributing:end -->

<!-- security:start -->
<!-- security:end -->

<!-- license:start -->
<!-- license:end -->

<!-- generated:start -->
<!-- generated:end -->
```

Run these commands from the repository root. In the GitHub Action, set
`source` to `README.md`.

```sh
ci-dokumentor generate --source README.md --dry-run
ci-dokumentor generate --source README.md
```

Only the marked sections are updated. An empty catalog keeps its markers so the
first new component appears automatically. Missing end markers, duplicates and
nested sections stop generation before `README.md` is written.

- `header` generates a level-one heading and the repository logo when available.
  Move an existing `# Project title` inside the markers to keep its spelling.
  Empty markers use the repository name. The logo's alt text uses the same
  title, for example `Logo for My Project`. GitHub's automatic social card is omitted.
- `overview` uses the repository description from **About** on GitHub. Set
  `GITHUB_TOKEN` when running the CLI. The GitHub Action uses `github.token` by
  default. If GitHub returns no description, only the markers remain.
  If the request fails, `README.md` stays unchanged.
- `workflows` lists `.github/workflows/*.yml` and `*.yaml` with a `workflow_call` trigger.
- `actions` lists `actions/**/action.yml` and `action.yaml`, grouped by directory.
- `generated` adds a short CI Dokumentor attribution. Omit these markers to leave it out.
- Entries link to the component guide and use the manifest name and first
  sentence of its description. Describe a workflow in its opening YAML comments.
- Paths under `internal`, `node_modules` or `dist` and names starting with an
  underscore are excluded. To keep another component out of the catalog, put
  `# ci-dokumentor: internal` on the first line of its manifest.

Include the component manifests as additional sources to regenerate their
individual guides in the same run. The catalog always reads the complete set of
manifests, even when only one guide changes.

Each source needs its own output file. For example, `ci.yml` and `ci.yaml` in
the same workflow directory both target `ci.md`. CI Dokumentor stops before
writing any files if it detects a conflict. To keep a catalog and a root
`action.yml`, generate the action guide separately with `--destination` set to
another file.

## Component Guide

Use an action or workflow manifest as the source. Its `overview` uses the
action description and opening comments, or the workflow's opening comments.
For workflows, this section also lists required permissions.

### Complete Template

```markdown
<!-- header:start -->
<!-- header:end -->
<!-- badges:start -->
<!-- badges:end -->
<!-- overview:start -->
<!-- overview:end -->
<!-- usage:start -->
<!-- usage:end -->
<!-- inputs:start -->
<!-- inputs:end -->
<!-- secrets:start -->
<!-- secrets:end -->
<!-- outputs:start -->
<!-- outputs:end -->
<!-- examples:start -->
<!-- examples:end -->
<!-- contributing:start -->
<!-- contributing:end -->
<!-- security:start -->
<!-- security:end -->
<!-- license:start -->
<!-- license:end -->
<!-- generated:start -->
<!-- generated:end -->
```

### Available Sections

| Section        | Description                                           |
| -------------- | ----------------------------------------------------- |
| `header`       | Action name and branding                              |
| `badges`       | Status badges and marketplace links                   |
| `overview`     | Manifest description and workflow permissions         |
| `usage`        | Basic usage examples                                  |
| `inputs`       | Input parameter documentation                         |
| `secrets`      | Required secrets documentation (For GitHub Workflows) |
| `outputs`      | Output parameter documentation                        |
| `examples`     | Detailed usage examples                               |
| `contributing` | Contributing guidelines                               |
| `security`     | Security guidelines                                   |
| `license`      | License information                                   |
| `generated`    | CI Dokumentor attribution                             |

## Usage Tips

- **Keep manual content outside markers**: Place your custom documentation outside the `<!-- section:start -->` and `<!-- section:end -->` markers
- **Selective sections**: Only include the sections you need - remove unused ones
- **Order matters**: Arrange sections in a logical order for your users
- **Version references**: Use pinned version tags
