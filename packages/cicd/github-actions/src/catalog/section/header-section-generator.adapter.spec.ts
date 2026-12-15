import { describe, expect, it } from "vitest";
import { MarkdownFormatterAdapter, ReadableContent } from "@ci-dokumentor/core";
import {
  RepositoryInfoMockFactory,
  RepositoryProviderMockFactory,
} from "@ci-dokumentor/core/tests";
import { initTestContainer } from "../../container.js";
import { CatalogHeaderSectionGenerator } from "./header-section-generator.adapter.js";

describe("CatalogHeaderSectionGenerator", () => {
  it("uses the repository name without a component prefix or a GitHub preview card", async () => {
    // Arrange
    const repository = RepositoryInfoMockFactory.create({ name: "my_CI" });
    const repositoryProvider = RepositoryProviderMockFactory.create({
      getRepositoryInfo: repository,
      getLogo: "https://opengraph.githubassets.com/hash/owner/my_CI",
    });
    const generator = new CatalogHeaderSectionGenerator();

    // Act
    const result = await generator.generateSection({
      formatterAdapter: initTestContainer().get(MarkdownFormatterAdapter),
      manifest: { ...repository, sectionContent: ReadableContent.empty() },
      repositoryProvider,
      destination: "README.md",
    });

    // Assert
    expect(result.toString()).toBe("# my_CI\n");
  });
});
