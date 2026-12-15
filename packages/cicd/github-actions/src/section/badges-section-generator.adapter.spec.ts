import {
  type FormatterAdapter,
  MarkdownFormatterAdapter,
  type ReaderAdapter,
  type RepositoryProvider,
  type SectionGenerationPayload,
  SectionIdentifier,
} from "@ci-dokumentor/core";
import {
  ReaderAdapterMockFactory,
  RepositoryInfoMockFactory,
  RepositoryProviderMockFactory,
} from "@ci-dokumentor/core/tests";
import { beforeEach, describe, expect, it, type Mocked } from "vitest";
import { GitHubActionMockFactory } from "../../__tests__/github-action-mock.factory.js";
import { GitHubWorkflowMockFactory } from "../../__tests__/github-workflow-mock.factory.js";
import { initTestContainer } from "../container.js";
import type { GitHubAction, GitHubWorkflow } from "../github-actions-parser.js";
import { BadgesSectionGenerator } from "./badges-section-generator.adapter.js";

describe("BadgesSectionGenerator", () => {
  let mockRepositoryProvider: Mocked<RepositoryProvider>;
  let formatterAdapter: FormatterAdapter;

  let reader: Mocked<ReaderAdapter>;
  let generator: BadgesSectionGenerator;

  beforeEach(() => {
    vi.resetAllMocks();

    mockRepositoryProvider = RepositoryProviderMockFactory.create({
      getRepositoryInfo: RepositoryInfoMockFactory.create(),
      getLicense: {
        name: "MIT",
        spdxId: "MIT",
        url: "https://opensource.org/licenses/MIT",
      },
      getContributing: {
        url: "https://github.com/owner/repo/blob/main/CONTRIBUTING.md",
      },
    });

    const container = initTestContainer();
    formatterAdapter = container.get(MarkdownFormatterAdapter);

    reader = ReaderAdapterMockFactory.create({ resourceExists: false });
    generator = new BadgesSectionGenerator(reader);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("getSectionIdentifier", () => {
    it("should return Badges section identifier", () => {
      // Act
      const result = generator.getSectionIdentifier();

      // Assert
      expect(result).toBe(SectionIdentifier.Badges);
    });
  });

  describe("getSectionOptions", () => {
    it("should return extraBadges option descriptor", () => {
      // Act
      const result = generator.getSectionOptions();

      // Assert
      expect(result.extraBadges.flags).toBe("--extra-badges <badges>");
      expect(result.extraBadges.description).toContain(
        ".github/readme-badges.json",
      );
    });
  });

  describe("setSectionOptions", () => {
    it.each([
      ["[", "Invalid JSON in --extra-badges"],
      ["{}", "--extra-badges must be a JSON array"],
      ["[null]", "--extra-badges[0].label"],
      ['[{"label":"Build","url":" "}]', "--extra-badges[0].url"],
      [
        '[{"label":"Build","url":"build.svg","linkUrl":false}]',
        "--extra-badges[0].linkUrl",
      ],
    ])("rejects invalid extra badges %s", (extraBadges, message) => {
      // Act and Assert
      expect(() => generator.setSectionOptions({ extraBadges })).toThrow(
        message,
      );
    });
  });

  describe("generateSection", () => {
    describe("with GitHub Action manifest", () => {
      it("should generate badges section for GitHub Action", async () => {
        // Arrange
        const manifest: GitHubAction = GitHubActionMockFactory.create();
        const payload: SectionGenerationPayload<GitHubAction> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(result.toString()).toEqual(
          `[![Marketplace](https://img.shields.io/badge/Marketplace-test--action-blue?logo=github-actions)](https://github.com/marketplace/actions/test-action)
[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![License](https://img.shields.io/github/license/owner/repo)](https://opensource.org/licenses/MIT)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/owner/repo/blob/main/CONTRIBUTING.md)
`,
        );
      });

      it("should not generate license badge if not present", async () => {
        // Arrange
        const manifest: GitHubAction = GitHubActionMockFactory.create();

        mockRepositoryProvider.getLicense.mockResolvedValue(undefined);
        const payload: SectionGenerationPayload<GitHubAction> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(result.toString()).toEqual(
          `[![Marketplace](https://img.shields.io/badge/Marketplace-test--action-blue?logo=github-actions)](https://github.com/marketplace/actions/test-action)
[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/owner/repo/blob/main/CONTRIBUTING.md)
`,
        );
      });

      it("should not generate contributing badge if not present", async () => {
        // Arrange
        const manifest: GitHubAction = GitHubActionMockFactory.create();

        mockRepositoryProvider.getContributing.mockResolvedValue(undefined);
        const payload: SectionGenerationPayload<GitHubAction> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(result.toString()).toEqual(
          `[![Marketplace](https://img.shields.io/badge/Marketplace-test--action-blue?logo=github-actions)](https://github.com/marketplace/actions/test-action)
[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![License](https://img.shields.io/github/license/owner/repo)](https://opensource.org/licenses/MIT)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
`,
        );
      });

      it("should prefer inline badges over the repository file", async () => {
        // Arrange
        reader.resourceExists.mockReturnValue(true);
        const manifest: GitHubAction = GitHubActionMockFactory.create();
        const payload: SectionGenerationPayload<GitHubAction> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        const extraBadgesJson = JSON.stringify([
          {
            label: "Custom Badge",
            url: "https://img.shields.io/badge/custom-badge-green",
            linkUrl: "https://example.com",
          },
        ]);

        generator.setSectionOptions({ extraBadges: extraBadgesJson });

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(reader.resourceExists).not.toHaveBeenCalled();
        expect(result.toString()).toEqual(
          `[![Marketplace](https://img.shields.io/badge/Marketplace-test--action-blue?logo=github-actions)](https://github.com/marketplace/actions/test-action)
[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![License](https://img.shields.io/github/license/owner/repo)](https://opensource.org/licenses/MIT)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/owner/repo/blob/main/CONTRIBUTING.md)
[![Custom Badge](https://img.shields.io/badge/custom-badge-green)](https://example.com)
`,
        );
      });

      it("should handle badges without linkUrl", async () => {
        // Arrange
        const manifest: GitHubAction = GitHubActionMockFactory.create();
        const payload: SectionGenerationPayload<GitHubAction> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        const extraBadgesJson = JSON.stringify([
          {
            label: "Badge without linkUrl",
            url: "https://img.shields.io/badge/badge-url-orange",
          },
        ]);

        generator.setSectionOptions({ extraBadges: extraBadgesJson });

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(result.toString()).toEqual(
          `[![Marketplace](https://img.shields.io/badge/Marketplace-test--action-blue?logo=github-actions)](https://github.com/marketplace/actions/test-action)
[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![License](https://img.shields.io/github/license/owner/repo)](https://opensource.org/licenses/MIT)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/owner/repo/blob/main/CONTRIBUTING.md)
![Badge without linkUrl](https://img.shields.io/badge/badge-url-orange)
`,
        );
      });
    });

    describe("with GitHub Workflow manifest", () => {
      it("should generate badges section for GitHub Workflow", async () => {
        // Arrange
        const manifest: GitHubWorkflow = GitHubWorkflowMockFactory.create();
        const payload: SectionGenerationPayload<GitHubWorkflow> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(result.toString()).toEqual(
          `[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![License](https://img.shields.io/github/license/owner/repo)](https://opensource.org/licenses/MIT)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/owner/repo/blob/main/CONTRIBUTING.md)
`,
        );
      });

      it("should include extra badges for GitHub Workflow", async () => {
        // Arrange
        const manifest: GitHubWorkflow = GitHubWorkflowMockFactory.create();
        const payload: SectionGenerationPayload<GitHubWorkflow> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        const extraBadgesJson = JSON.stringify([
          {
            label: "Workflow Badge",
            url: "https://img.shields.io/badge/workflow-badge-red",
            linkUrl: "https://workflow.com",
          },
        ]);

        generator.setSectionOptions({ extraBadges: extraBadgesJson });

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(result.toString()).toEqual(
          `[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![License](https://img.shields.io/github/license/owner/repo)](https://opensource.org/licenses/MIT)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/owner/repo/blob/main/CONTRIBUTING.md)
[![Workflow Badge](https://img.shields.io/badge/workflow-badge-red)](https://workflow.com)
`,
        );
      });
    });

    describe("edge cases", () => {
      it("should work when no extra badges are set", async () => {
        // Arrange
        const manifest: GitHubAction = GitHubActionMockFactory.create();
        const payload: SectionGenerationPayload<GitHubAction> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        // Don't set any extra badges

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(result.toString()).toEqual(
          `[![Marketplace](https://img.shields.io/badge/Marketplace-test--action-blue?logo=github-actions)](https://github.com/marketplace/actions/test-action)
[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![License](https://img.shields.io/github/license/owner/repo)](https://opensource.org/licenses/MIT)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/owner/repo/blob/main/CONTRIBUTING.md)
`,
        );
      });

      it("should skip the repository file for an explicit empty array", async () => {
        // Arrange
        reader.resourceExists.mockReturnValue(true);
        const manifest: GitHubAction = GitHubActionMockFactory.create();
        const payload: SectionGenerationPayload<GitHubAction> = {
          formatterAdapter,
          manifest,
          repositoryProvider: mockRepositoryProvider,

          destination: "README.md",
        };

        generator.setSectionOptions({ extraBadges: JSON.stringify([]) });

        // Act
        const result = await generator.generateSection(payload);

        // Assert
        expect(reader.resourceExists).not.toHaveBeenCalled();
        expect(result.toString()).toEqual(
          `[![Marketplace](https://img.shields.io/badge/Marketplace-test--action-blue?logo=github-actions)](https://github.com/marketplace/actions/test-action)
[![Release](https://img.shields.io/github/v/release/owner/repo)](https://github.com/owner/repo/releases)
[![License](https://img.shields.io/github/license/owner/repo)](https://opensource.org/licenses/MIT)
[![Stars](https://img.shields.io/github/stars/owner/repo?style=social)](https://img.shields.io/github/stars/owner/repo?style=social)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/owner/repo/blob/main/CONTRIBUTING.md)
`,
        );
      });
    });
  });
});
