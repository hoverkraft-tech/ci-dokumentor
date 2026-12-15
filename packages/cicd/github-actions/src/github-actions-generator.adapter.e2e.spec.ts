import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  FileRendererAdapter,
  type FormatterAdapter,
  MarkdownFormatterAdapter,
  type RendererAdapter,
  type RepositoryProvider,
} from "@ci-dokumentor/core";
import {
  RepositoryProviderMockFactory,
  sanitizeSnapshotContent,
} from "@ci-dokumentor/core/tests";
import { GitRepositoryProvider } from "@ci-dokumentor/repository-git";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initTestContainer } from "./container.js";
import { GitHubActionsGeneratorAdapter } from "./github-actions-generator.adapter.js";

describe("GitHubActionsGeneratorAdapter - Integration Tests", () => {
  let rootPath: string;
  let repositoryProvider: RepositoryProvider;
  let formatterAdapter: FormatterAdapter;
  let rendererAdapter: RendererAdapter;
  let gitHubActionsGeneratorAdapter: GitHubActionsGeneratorAdapter;

  beforeEach(async () => {
    rootPath = mkdtempSync(join(tmpdir(), "ci-dokumentor-generator-"));
    // Use real dependencies from the container
    const container = initTestContainer();

    repositoryProvider = container.get(GitRepositoryProvider);
    const repositoryInfo = await repositoryProvider.getRepositoryInfo();
    vi.spyOn(repositoryProvider, "getRepositoryInfo").mockResolvedValue({
      ...repositoryInfo,
      rootDir: rootPath,
    });
    vi.spyOn(repositoryProvider, "getLatestVersion").mockResolvedValue({
      sha: "a".repeat(40),
      ref: "1.0.0",
    });
    formatterAdapter = container.get(MarkdownFormatterAdapter);
    rendererAdapter = container.get(FileRendererAdapter);

    gitHubActionsGeneratorAdapter = container.get(
      GitHubActionsGeneratorAdapter,
    );
  });

  afterEach(() => {
    rmSync(rootPath, { recursive: true, force: true });
    // Restore all mocks
    vi.restoreAllMocks();
  });

  describe("repository catalog", () => {
    const generate = async () => {
      const source = join(rootPath, "README.md");
      await rendererAdapter.initialize(source, formatterAdapter);
      await gitHubActionsGeneratorAdapter.generateDocumentation({
        source,
        rendererAdapter,
        repositoryProvider,
        sections: {},
      });
      await rendererAdapter.finalize();
      return readFileSync(source, "utf8");
    };

    function write(path: string, content: string) {
      const file = join(rootPath, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }

    it("indexes public components, preserving surrounding prose and removing stale entries", async () => {
      // Arrange
      const action =
        "name: Build\ndescription: Build [A](../A.md) | B. More details.\nruns: {using: composite}";
      write("actions/docker/build/action.yaml", action);
      write(
        "actions/helm/lint/action.yml",
        "name: Helm - Lint\nruns: {using: composite}",
      );
      write("actions/docker/build/internal/action.yml", action);
      write(
        "actions/fixture/action.yml",
        "# ci-dokumentor: internal\n" + action,
      );
      write(
        ".github/workflows/test.yml",
        "# Run tests.\nname: Test\non: workflow_call\njobs: {}",
      );
      write(
        ".github/workflows/__checks.yml",
        "name: Internal\non: [workflow_call]",
      );
      write(".github/workflows/push.yml", "name: Push\non: push");
      write(".github/workflows/empty.yml", "name: Empty\non:\njobs: {}");
      write(
        "README.md",
        "# Project 🚀\n\n<!-- actions:start -->\nOld\n<!-- actions:end -->\n\nManual notes.\n\n<!-- workflows:start -->\n<!-- workflows:end -->\n\nFooter.\n",
      );

      // Act
      const readme = await generate();

      // Assert
      expect(readme).toMatch(/^# Project 🚀\n\n<!-- actions:start -->/);
      expect(readme).toContain("[Build](actions/docker/build/README.md)");
      expect(readme).toContain("### Docker");
      expect(readme).toContain("### Helm");
      expect(readme).toContain("[Helm - Lint](actions/helm/lint/README.md)");
      expect(readme).toContain("Build A \\| B.");
      expect(readme).toContain("[Test](.github/workflows/test.md)");
      expect(readme).toContain("Run tests.");
      expect(readme).not.toMatch(
        /Old|internal|fixture|Push|Empty|More details|## License|A\.md/,
      );
      expect(readme).toContain(
        "<!-- actions:end -->\n\nManual notes.\n\n<!-- workflows:start -->",
      );
      expect(readme).toMatch(/Footer\.\n$/);
      expect(await generate()).toBe(readme);

      rmSync(join(rootPath, ".github/workflows/test.yml"));
      expect(await generate()).toContain(
        "<!-- workflows:start -->\n<!-- workflows:end -->",
      );
    });

    it("keeps examples and the project title while refreshing the logo and repository badges", async () => {
      // Arrange
      const example =
        "~~~md\n<!-- actions:start -->\n<!-- actions:end -->\n~~~\n";
      write(
        "README.md",
        example +
          "<!-- header:start -->\n# Project 🚀\nOld logo\n<!-- header:end -->\n\n<!-- badges:start -->\n<!-- badges:end -->\n\n<!-- generated:start -->\n<!-- generated:end -->\n",
      );
      write("actions/invalid/action.yml", "invalid: [");
      write(
        ".github/readme-badges.json",
        JSON.stringify([
          {
            label: "Build",
            url: "https://example.com/build.svg",
            linkUrl: "https://example.com/ci",
          },
        ]),
      );
      vi.spyOn(repositoryProvider, "getLogo").mockResolvedValue(
        `file://${join(rootPath, ".github/logo.svg")}`,
      );
      vi.spyOn(repositoryProvider, "getLicense").mockResolvedValue(undefined);
      vi.spyOn(repositoryProvider, "getContributing").mockResolvedValue(
        undefined,
      );

      // Act
      const readme = await generate();

      // Assert
      expect(readme).toContain(example);
      expect(readme).toContain("<!-- header:start -->\n\n# Project 🚀\n");
      expect(readme).toContain('<img src=".github/logo.svg"');
      expect(readme).toContain('alt="Logo for Project 🚀"');
      expect(readme).not.toContain("Old logo");
      expect(await generate()).toBe(readme);
      expect(readme).toContain("[![Release]");
      expect(readme).toContain(
        "[![Build](https://example.com/build.svg)](https://example.com/ci)",
      );
      expect(readme).not.toContain("Marketplace");
      expect(readme).toContain("automatically generated by [CI Dokumentor]");
    });

    it("reports invalid badge JSON without rewriting the README", async () => {
      // Arrange
      const readme =
        "<!-- badges:start -->\nPrevious badges\n<!-- badges:end -->\n";
      write("README.md", readme);
      write(".github/readme-badges.json", "[");

      // Act and Assert
      await expect(generate()).rejects.toThrow(".github/readme-badges.json");
      expect(readFileSync(join(rootPath, "README.md"), "utf8")).toBe(readme);
    });

    it("refreshes the marked overview from About and removes it when cleared", async () => {
      // Arrange
      write(
        "README.md",
        "# Project\n\n<!-- overview:start -->\nOld text\n<!-- overview:end -->\n\nManual notes.\n",
      );
      repositoryProvider = RepositoryProviderMockFactory.create({
        getRepositoryInfo: await repositoryProvider.getRepositoryInfo(),
      });
      repositoryProvider.getDescription = vi
        .fn<() => Promise<string | undefined>>()
        .mockResolvedValueOnce("CI for Go modules.")
        .mockResolvedValueOnce(undefined);

      // Act
      const readme = await generate();
      const cleared = await generate();

      // Assert
      expect(readme).toBe(
        "# Project\n\n<!-- overview:start -->\n\n## Overview\n\nCI for Go modules.\n\n<!-- overview:end -->\n\nManual notes.\n",
      );
      expect(cleared).toBe(
        "# Project\n\n<!-- overview:start -->\n<!-- overview:end -->\n\nManual notes.\n",
      );
    });

    it("keeps the previous overview when About is unavailable", async () => {
      // Arrange
      const input =
        "<!-- overview:start -->\nOld text\n<!-- overview:end -->\n";
      write("README.md", input);

      // Act & Assert
      await expect(generate()).rejects.toThrow(
        "cannot read the About description",
      );
      expect(readFileSync(join(rootPath, "README.md"), "utf8")).toBe(input);
    });

    it("recognizes padded markers and preserves CRLF and the unterminated final line", async () => {
      // Arrange
      write(
        "README.md",
        "Résumé\r\n  <!-- workflows:start --> \r\nStale\r\n\t<!-- workflows:end -->  \r\nFooter",
      );

      // Act
      const readme = await generate();

      // Assert
      expect(readme).toBe(
        "Résumé\r\n<!-- workflows:start -->\r\n<!-- workflows:end -->\r\nFooter",
      );
    });

    it("rejects an incomplete marker pair without truncating the README", async () => {
      const input = "# Project\n<!-- actions:start -->\nKeep this text.\n";
      write("README.md", input);

      await expect(generate()).rejects.toThrow(/actions/);

      expect(readFileSync(join(rootPath, "README.md"), "utf8")).toBe(input);
    });
  });

  describe("getPlatformName", () => {
    it('should return "github-actions" as platform name', () => {
      // Act
      const result = gitHubActionsGeneratorAdapter.getPlatformName();

      // Assert
      expect(result).toBe("github-actions");
    });
  });

  describe("generateDocumentation", () => {
    it("should generate complete documentation for a GitHub Action", async () => {
      // Arrange
      const actionYaml = `
name: 'Build and Deploy'
description: 'Builds the application and deploys it to the specified environment'
author: 'CI Team'
branding:
  icon: 'upload-cloud'
  color: 'blue'
inputs:
  environment:
    description: 'Target environment (staging, production)'
    required: true
  version:
    description: 'Version to deploy'
    required: false
    default: 'latest'
  dry-run:
    description: 'Run in dry-run mode'
    required: false
    default: 'false'
  config-file:
    description: 'Path to configuration file'
    required: false
    default: 'config/deploy.yml'
outputs:
  deployment-url:
    description: 'URL of the deployed application'
  build-artifacts:
    description: 'Path to build artifacts'
  deployment-status:
    description: 'Status of the deployment (success/failure)'
runs:
  using: 'node20'
  main: 'dist/index.js'
  pre: 'scripts/pre-deploy.js'
  post: 'scripts/post-deploy.js'
`;

      const sourcePath = join(rootPath, "action.yml");
      const destinationPath = join(rootPath, "README.md");

      mkdirSync(dirname(sourcePath), { recursive: true });
      writeFileSync(sourcePath, actionYaml);

      // Act
      await rendererAdapter.initialize(destinationPath, formatterAdapter);

      await gitHubActionsGeneratorAdapter.generateDocumentation({
        source: sourcePath,
        sections: {},
        rendererAdapter,
        repositoryProvider,
      });

      await rendererAdapter.finalize();

      // Assert
      // Verify that the README.md file was created and has content
      expect(existsSync(destinationPath)).toBe(true);

      const generatedContent = readFileSync(destinationPath, "utf-8");
      expect(generatedContent).toBeDefined();
      expect(generatedContent.length).toBeGreaterThan(0);

      // Snapshot test the generated content
      const sanitizedContent = sanitizeSnapshotContent(
        generatedContent.replaceAll(rootPath, "/test"),
      );
      expect(sanitizedContent).toMatchSnapshot("github-action-documentation");
    });

    it("should generate documentation for a CI/CD workflow", async () => {
      // Arrange
      const workflowYaml = `
name: 'CI/CD Pipeline'

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]
  schedule:
    - cron: '0 2 * * 1'
  workflow_call:
    inputs:
      environment:
        description: 'Deployment environment'
        required: true
        default: 'staging'
        type: string
    outputs:
      deployment-url:
        description: 'URL of the deployed application'
    secrets:
      github-token:
        description: 'GitHub token for authentication'

env:
  NODE_VERSION: '18'
  REGISTRY: ghcr.io

jobs:
  test:
    name: 'Run Tests'
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [16, 18, 20]
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node-version }}
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run tests
        run: npm test

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          file: ./coverage/lcov.info

  build:
    name: 'Build Application'
    runs-on: ubuntu-latest
    needs: test
    outputs:
      image-tag: \${{ steps.meta.outputs.tags }}
      image-digest: \${{ steps.build.outputs.digest }}
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Login to Container Registry
        uses: docker/login-action@v3
        with:
          registry: \${{ env.REGISTRY }}
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}

      - name: Extract metadata
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: \${{ env.REGISTRY }}/\${{ github.repository }}

      - name: Build and push
        id: build
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: \${{ steps.meta.outputs.tags }}
          labels: \${{ steps.meta.outputs.labels }}

  deploy:
    name: 'Deploy to Environment'
    runs-on: ubuntu-latest
    needs: build
    if: github.ref == 'refs/heads/main'
    environment:
      name: production
      url: https://app.example.com
    steps:
      - name: Deploy application
        run: |
          echo "Deploying \${{ needs.build.outputs.image-tag }}"
          echo "Image digest: \${{ needs.build.outputs.image-digest }}"
`;
      const sourcePath = join(rootPath, ".github/workflows/ci-cd.yml");
      const destinationPath = join(rootPath, ".github/workflows/ci-cd.md");

      mkdirSync(dirname(sourcePath), { recursive: true });
      writeFileSync(sourcePath, workflowYaml);

      // Act
      await rendererAdapter.initialize(destinationPath, formatterAdapter);

      await gitHubActionsGeneratorAdapter.generateDocumentation({
        source: sourcePath,
        sections: {},
        rendererAdapter,
        repositoryProvider,
      });

      await rendererAdapter.finalize();

      // Assert
      // Verify that the README.md file was created and has content
      expect(existsSync(destinationPath)).toBe(true);

      const generatedContent = readFileSync(destinationPath, "utf-8");
      expect(generatedContent).toBeDefined();
      expect(generatedContent.length).toBeGreaterThan(0);

      // Snapshot test the generated content
      const sanitizedContent = sanitizeSnapshotContent(
        generatedContent.replaceAll(rootPath, "/test"),
      );
      expect(sanitizedContent).toMatchSnapshot("workflow-documentation");
    });
  });

  describe("file support validation", () => {
    it("offers only the sections supported by the selected GitHub source", () => {
      // Act
      const catalog =
        gitHubActionsGeneratorAdapter.getSupportedSections("README.md");
      const component =
        gitHubActionsGeneratorAdapter.getSupportedSections("action.yml");

      // Assert
      expect(catalog).toContain("workflows");
      expect(catalog).not.toContain("inputs");
      expect(component).toContain("inputs");
      expect(component).not.toContain("actions");
    });

    it("should correctly identify supported GitHub Action files", () => {
      const actionFiles = ["action.yml", "action.yaml"];

      actionFiles.forEach((file) => {
        expect(gitHubActionsGeneratorAdapter.supportsSource(file)).toBe(true);
      });
    });

    it("should correctly identify supported GitHub Workflow files", () => {
      const workflowFiles = [
        ".github/workflows/ci.yml",
        ".github/workflows/ci.yaml",
        ".github/workflows/deploy.yml",
        ".github/workflows/release.yaml",
      ];

      workflowFiles.forEach((file) => {
        expect(gitHubActionsGeneratorAdapter.supportsSource(file)).toBe(true);
      });
    });

    it("should reject unsupported files", () => {
      const unsupportedFiles = [
        "package.json",
        "CONTRIBUTING.md",
        "config.yml",
        "action.json",
        ".github/dependabot.yml",
      ];

      unsupportedFiles.forEach((file) => {
        expect(gitHubActionsGeneratorAdapter.supportsSource(file)).toBe(false);
      });
    });
  });

  describe("documentation path generation", () => {
    it("should generate correct paths for GitHub Actions", () => {
      const testCases = [
        { input: "action.yml", expected: "README.md" },
        { input: "action.yaml", expected: "README.md" },
        { input: "subfolder/action.yml", expected: "subfolder/README.md" },
      ];

      testCases.forEach(({ input, expected }) => {
        expect(gitHubActionsGeneratorAdapter.getDocumentationPath(input)).toBe(
          expected,
        );
      });
    });

    it("should generate correct paths for GitHub Workflows", () => {
      const testCases = [
        {
          input: ".github/workflows/ci.yml",
          expected: ".github/workflows/ci.md",
        },
        {
          input: ".github/workflows/deploy.yaml",
          expected: ".github/workflows/deploy.md",
        },
        {
          input: ".github/workflows/CI.YML",
          expected: ".github/workflows/CI.md",
        },
      ];

      testCases.forEach(({ input, expected }) => {
        expect(gitHubActionsGeneratorAdapter.getDocumentationPath(input)).toBe(
          expected,
        );
      });
    });
  });

  describe("error handling", () => {
    it("should handle malformed YAML files gracefully", async () => {
      // Arrange
      const malformedYaml = `
name: 'Malformed Action'
description: 'This YAML has syntax errors
inputs:
  missing-quotes: this should be quoted
    invalid-indentation: true
runs:
  using: 'node20
  main: index.js
`;

      writeFileSync(join(rootPath, "action.yml"), malformedYaml);

      // Act & Assert
      await rendererAdapter.initialize(
        join(rootPath, "README.md"),
        formatterAdapter,
      );

      await expect(
        gitHubActionsGeneratorAdapter.generateDocumentation({
          source: join(rootPath, "action.yml"),
          sections: {},
          rendererAdapter,
          repositoryProvider,
        }),
      ).rejects.toThrow("Missing closing 'quote at line 3, column 42");

      await rendererAdapter.finalize();
    });

    it("should handle non-existent files gracefully", async () => {
      // Arrange

      // Act & Assert
      await rendererAdapter.initialize(
        join(rootPath, "README.md"),
        formatterAdapter,
      );

      await expect(
        gitHubActionsGeneratorAdapter.generateDocumentation({
          source: join(rootPath, "action.yml"),
          sections: {},
          rendererAdapter,
          repositoryProvider,
        }),
      ).rejects.toThrow(
        `Source file does not exist: "${join(rootPath, "action.yml")}"`,
      );

      await rendererAdapter.finalize();
    });

    it("should handle empty YAML files", async () => {
      // Arrange
      writeFileSync(join(rootPath, "action.yml"), "");

      // Act
      await rendererAdapter.initialize(
        join(rootPath, "README.md"),
        formatterAdapter,
      );

      await expect(
        gitHubActionsGeneratorAdapter.generateDocumentation({
          source: join(rootPath, "action.yml"),
          sections: {},
          rendererAdapter,
          repositoryProvider,
        }),
      ).rejects.toThrow(
        `Unsupported source file: ${join(rootPath, "action.yml")}`,
      );

      await rendererAdapter.finalize();
    });
  });
});
