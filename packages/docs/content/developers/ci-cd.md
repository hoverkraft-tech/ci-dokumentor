---
sidebar_position: 4
---

# CI/CD

Understanding CI Dokumentor's CI/CD pipeline helps you contribute effectively and debug issues. This guide covers our entire automation setup from testing to deployment.

## Overview

CI Dokumentor uses GitHub Actions for continuous integration and deployment with a multi-stage pipeline:

1. **Continuous Integration** - Code quality, testing, and validation
2. **Docker Building** - Multi-architecture container images
3. **Release Management** - Automated releases and documentation
4. **Documentation Deployment** - Automated documentation updates

## Workflow Structure

### Workflow Files

```yaml
.github/workflows/
├── __shared-ci.yml          # Reusable CI tasks
├── __checks.yml             # Build, lint and test jobs
├── main-ci.yml             # Main branch CI/CD
├── release.yml             # Manual and scheduled npm releases
├── pull-request-ci.yml     # PR validation
├── semantic-pull-request.yml # PR title validation
├── greetings.yml           # Welcome new contributors
├── stale.yml              # Stale issue management
└── need-fix-to-issue.yml   # Link PRs to issues
```

### Workflow Dependency Graph

```mermaid
graph TD
    A[pull-request-ci.yml] --> B[__shared-ci.yml]
    C[main-ci.yml] --> B
    B --> D[Docker Build]
    D --> V[CLI and action image validation]
    R[release.yml] --> B
    B --> V
    V --> P0[Promote validated release images]
    P0 --> E[Release]
    C --> F[Documentation Update]
    E --> G[NPM Publish]

    B --> H[Linting]
    B --> I[Node.js CI]
    B --> J[Package Testing]
    I --> K[Build]
    I --> L[Test]
    I --> M[Coverage]
    J --> N[NPM Tarball Creation]
    J --> O[CLI Functionality Testing]
    J --> P[Package Validation]
```

## Shared CI Workflow

### What It Does

#### Linting Stage

- **Super-Linter** - Multi-language linting
- **Biome** - TypeScript/JavaScript linting and formatting validation
- **Markdownlint** - Documentation quality
- **YAML Lint** - Configuration file validation

#### Node.js Stage

- **Dependencies** - pnpm install with caching
- **Build** - nx build all packages
- **Test** - Comprehensive test suite with coverage
- **Security** - Dependency vulnerability scanning
- **Native reports** - One native JSON report containing tests and coverage across all Vitest workspace projects

#### Consolidated CI Reports

The terminal `reports` job waits for repository lint, Node.js checks, the image
build, and image tests. It publishes one Actions summary with expandable details.
Lint and test findings use GitHub annotations. Coverage uses GitHub Code Quality
when available and is also submitted to Codecov. The consolidated PR comment
separates tests, lint and coverage, with successful checks collapsed and failures
visible. Codecov's additional comment is disabled in `codecov.yml`. Coverage totals
are labelled as merged producer measurements; Codecov may count partial lines differently.

The Node.js actions use the installed Biome and Vitest presets. Vitest is selected
explicitly to run the root projects configuration; local `pnpm test` uses Nx.
The presets configure
native reporters and fresh output directories; no CI-specific package scripts or
report filenames are needed in this repository.

The separate `CI complete` job depends on `checks` and `reports`. The checks group
exports every producer result automatically, including newly added jobs.
It fails on failed, cancelled or unexpectedly skipped jobs. Report publication
can succeed while reporting failed tests; the producer and `CI complete` remain
failed. Require the resulting `CI complete / Check jobs` check for merging instead of treating the reporting
workflow as the overall CI verdict.

The Vitest preset uses the root projects configuration and produces one JSON
report containing tests and coverage. Compiled output and type declarations stay
excluded by the project configuration. The Biome preset produces SARIF. The
actions validate these outputs before collection. For local checks, use
`pnpm exec vitest run --coverage` and `pnpm lint`.

#### Package Testing Stage

- **CLI Build Verification** - Ensure CLI binary is properly built
- **Package Creation** - Create the CLI tarball using the workspace package manager
- **Isolated Installation** - Install the tarball in a temporary consumer project
- **Command Testing** - Check the exact package version, help, and generation without writing documentation
- **Output Validation** - Verify documentation generation works
- **Artifact Upload** - Upload tested package for later publishing

## Pull Request Workflow

### What Happens on PRs

1. **Trigger Conditions**:
   - Pull request opened/updated
   - Merge queue integration
   - Branch protection rules

2. **Validation Steps**:
   - Code quality checks
   - Unit and integration tests
   - Build verification
   - Security scanning
   - Documentation validation

3. **Status Checks**:
   - All checks must pass for merge
   - Failed checks block merging
   - Coverage thresholds enforced

### PR Requirements

To pass CI, your PR must:

- ✅ **Pass all linting** - No Biome lint or format errors
- ✅ **Pass all tests** - 100% test success rate
- ✅ **Meet coverage thresholds** - Maintain or improve coverage
- ✅ **Build successfully** - All packages compile
- ✅ **Have no security vulnerabilities** - Pass security scans
- ✅ **Follow semantic PR titles** - Use conventional commit format

## Main Branch Workflow

### Main Branch Jobs

#### 1. CI Job

- Same as PR workflow
- Full validation pipeline
- Must pass for subsequent jobs

#### 2. Docker Job

- **Multi-architecture builds** - AMD64 and ARM64
- **Production optimization** - Minimal image size
- **Registry push** - GitHub Container Registry
- **Tag management** - Latest, version tags, and SHA tags
- **Security scanning** - Container vulnerability assessment

#### 3. Documentation Job

- **Readme generation** - Auto-update repository readme
- **Documentation updates** - Generate action/workflow docs
- **Automated PRs** - Create and merge documentation updates
- **GitHub App authentication** - Secure token management

## Docker Build Pipeline

### Image Registry

Images are published to GitHub Container Registry:

- **Registry**: `ghcr.io/hoverkraft-tech/ci-dokumentor/cli`
- **Tags**:
  - `latest` - Latest stable release
  - `main` - Latest main branch build
  - `1.0.0` - Specific version tags
  - `sha-abcd123` - Commit SHA tags

## Release Automation

The dedicated `release.yml` workflow prepares committed versions, validates
packages through shared CI, promotes tested Docker image digests, and publishes the exact tested tarballs. It runs
manually or weekly, with an optional manual force input. A normal run with no
changes skips publication. Main CI does not publish npm packages.

The internal [release workflow](https://github.com/hoverkraft-tech/ci-dokumentor/blob/main/.github/workflows/release.yml)
uses the original shared CI job results to verify candidate image promotion.

Release summaries use the organization's `CHANGELOG_SUMMARY` secret, which
contains the complete provider configuration and credential as JSON. The workflow
passes this secret directly to the reusable release workflow's `changelog-summary`
secret.

## Documentation Deployment

### Auto-Generated Documentation

The pipeline automatically maintains documentation:

#### Readme Updates

This generates:

- **Action documentation** - From action.yml files
- **Workflow documentation** - From .github/workflows/\*.yml
- **API documentation** - From code comments
- **Badge updates** - CI status, coverage, version badges

#### Documentation PR Creation

### Docusaurus Deployment

Future implementation will include:

- **Docusaurus build** - Static site generation
- **GitHub Pages deployment** - Automated hosting
- **Documentation versioning** - Version-specific docs
- **Search integration** - Full-text search capability

## Security and Compliance

### Security Measures

#### Dependency Scanning

- **Dependabot** - Automated dependency updates
- **Security advisories** - GitHub security scanning
- **Vulnerability assessment** - Regular security audits
- **License compliance** - OSS license validation

#### Secret Management

- **GitHub Secrets** - Encrypted secret storage
- **GitHub Apps** - Secure authentication
- **Token rotation** - Regular credential updates
- **Least privilege** - Minimal required permissions

#### Container Security

- **Base image scanning** - Alpine Linux security updates
- **Non-root user** - Restricted container execution
- **Multi-stage builds** - Minimal attack surface
- **SBOM generation** - Software bill of materials

### Compliance

#### Code Quality Gates

- **Test coverage** - Minimum 80% coverage
- **Linting standards** - Zero-warning policy
- **Security scans** - No high/critical vulnerabilities
- **License validation** - OSS license compatibility

#### Audit Trails

- **All changes logged** - Complete Git history
- **PR reviews required** - No direct pushes to main
- **Deployment tracking** - Release and deployment logs
- **Access controls** - GitHub permissions management

## Monitoring and Alerting

### Pipeline Monitoring

#### Success Metrics

- **Build success rate** - Target: >95%
- **Test execution time** - Target: &lt;5 minutes
- **Docker build time** - Target: &lt;10 minutes
- **Coverage trends** - Maintain or improve

#### Failure Handling

- **Automatic retries** - Transient failure recovery
- **Failure notifications** - Slack/email alerts
- **Roll-back procedures** - Quick recovery processes
- **Post-mortem analysis** - Root cause identification

### Health Checks

#### Repository Health

- **Dependency freshness** - Regular updates
- **Security patches** - Timely vulnerability fixes
- **Documentation currency** - Up-to-date documentation
- **Performance benchmarks** - Regular performance testing

#### Infrastructure Health

- **Registry availability** - Container registry uptime
- **GitHub Actions quota** - Usage monitoring
- **Storage utilization** - Artifact storage management
- **Performance metrics** - Build and test performance

## Troubleshooting CI Issues

### Common Failures

#### Test Failures

```bash
# Local test reproduction
pnpm test

# Specific package testing
pnpm test --filter @ci-dokumentor/core

# Debug test failures
pnpm test -- --verbose
```

#### Build Failures

```bash
# Local build reproduction
pnpm build

# Clean and rebuild
rm -rf packages/*/dist
pnpm build

# Debug build issues
pnpm build --verbose
```

#### Docker Build Failures

```bash
# Local Docker build
docker build -f docker/Dockerfile .

# Debug Docker build
docker build --no-cache -f docker/Dockerfile .

# Multi-platform build testing
docker buildx build --platform linux/amd64,linux/arm64 -f docker/Dockerfile .
```

### Debugging Strategies

#### Workflow Debugging

1. **Enable debug logging**:

   ```yaml
   env:
     ACTIONS_RUNNER_DEBUG: true
     ACTIONS_STEP_DEBUG: true
   ```

2. **Use workflow dispatch** for testing
3. **Check job logs** for detailed output
4. **Validate permissions** and secrets

#### Local CI Simulation

```bash
# Simulate CI environment
export CI=true
export NODE_ENV=test

# Run CI commands locally
pnpm install --frozen-lockfile
pnpm build
pnpm exec vitest run --coverage
pnpm lint
```

### Getting Help

If you encounter CI issues:

1. **Check recent workflow runs** - Look for patterns
2. **Review job logs** - Find specific error messages
3. **Test locally** - Reproduce the issue
4. **Ask for help** - GitHub discussions or issues
5. **Check status pages** - GitHub Actions status

## Contributing to CI/CD

### Workflow Changes

When modifying workflows:

1. **Test in a fork** first
2. **Use workflow_dispatch** for testing
3. **Follow security best practices**
4. **Document changes** in PR description
5. **Get review** from maintainers

### Adding New Jobs

```yaml
new-job:
  needs: ci
  runs-on: ubuntu-latest
  permissions:
    contents: read # Minimal permissions
  steps:
    - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
    - name: Your new step
      run: echo "New functionality"
```

### Security Considerations

- **Use pinned action versions** with SHA hashes
- **Minimize permissions** to required only
- **Validate inputs** and outputs
- **Avoid exposing secrets** in logs
- **Use official actions** when possible

## Related Documentation

- [Contributing Guidelines](./contributing) - How to contribute
- [Development Setup](./setup) - Local development environment
- [Testing Guide](./testing) - Testing practices and tools
- [Docker Integration](../integrations/docker) - Docker usage guide
