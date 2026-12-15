---
title: CI/CD - GitHub Actions Package
description: GitHub Actions-specific CI/CD manifest parsing and documentation generation capabilities.
sidebar_position: 5
---

The `@ci-dokumentor/cicd-github-actions` package generates repository catalogs
and component guides from GitHub Actions manifests.

## Installation

The [CI Dokumentor CLI](../../cli/index.md#installation) includes GitHub Actions
support. Use the same source paths in the CLI and the
[GitHub Action](../../../integrations/github-action.md).

## Key Components

### GitHubActionsGeneratorAdapter

CI Dokumentor selects the documentation target from the source path.

| Target                                                                                 | Source                           | Default destination                |
| -------------------------------------------------------------------------------------- | -------------------------------- | ---------------------------------- |
| [Repository Catalog](../../../templates/github-actions-template.md#repository-catalog) | Root `README.md`                 | Marked sections in the same file   |
| [Component Guide](../../../templates/github-actions-template.md#component-guide)       | `action.yml` or `action.yaml`    | `README.md` next to the manifest   |
| [Component Guide](../../../templates/github-actions-template.md#component-guide)       | Workflow in `.github/workflows/` | Markdown file next to the workflow |

### GitHubActionsParser

The parser combines an action's `description` with its opening YAML comments.
For a workflow, it reads the description from the opening comments. The catalog
uses the first sentence to link to the full guide.

## Section Generators

Each target has its own Header and Overview.

- The **Repository Catalog** preserves the project title, reads the repository
  description from GitHub About and lists reusable workflows and public actions.
- A **Component Guide** describes a single manifest. It includes usage, inputs,
  outputs and examples. Workflow guides can also include permissions and secrets.
- Both targets share badges, contributing guidelines, security, license and
  CI Dokumentor attribution.

### Badge Generation

The shared `BadgesSectionGenerator` supports these badges.

- **GitHub Actions Marketplace** - Marketplace link for action guides only
- **Release badges** - Latest release version from GitHub
- **License badges** - Repository license information
- **Social badges** - GitHub stars count
- **Custom badges** - User-defined badges via CLI options

Custom badges can be added using the `--extra-badges` CLI option, supporting various badge services and custom URLs.

## Container Setup

The package provides dependency injection setup:

```typescript
import { initContainer } from "@ci-dokumentor/cicd-github-actions";

// Initialize container with GitHub Actions support
const container = initContainer();
```

## Dependencies

- `@ci-dokumentor/core` - Core abstractions and services
- `@ci-dokumentor/repository-git` - Git repository functionality
- `@ci-dokumentor/repository-github` - GitHub repository features
- `yaml` - YAML parsing
- `inversify` - Dependency injection

## Related Packages

[Core Package](/packages/core/) - Base abstractions and services
[Repository Git](/packages/repository/git/) - Git repository functionality
[Repository GitHub](/packages/repository/github/) - GitHub-specific features
[CLI Package](/packages/cli/) - Command-line interface
