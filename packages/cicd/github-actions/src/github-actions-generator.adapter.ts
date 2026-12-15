import { basename } from "node:path";
import {
  AbstractGeneratorAdapter,
  type GeneratorAdapter,
  type RepositoryInfo,
  type SectionGeneratorAdapter,
  type SectionOptionsDescriptors,
} from "@ci-dokumentor/core";
import { inject, multiInject } from "inversify";
import { RepositoryCatalogGenerator } from "./catalog/repository-catalog-generator.js";
import {
  type GitHubActionsManifest,
  GitHubActionsParser,
} from "./github-actions-parser.js";

export const GITHUB_ACTIONS_SECTION_GENERATOR_ADAPTER_IDENTIFIER = Symbol(
  "GitHubActionsSectionGeneratorAdapter",
);

/**
 * GitHub Actions generator adapter.
 */
export class GitHubActionsGeneratorAdapter extends AbstractGeneratorAdapter<GitHubActionsManifest> {
  constructor(
    @inject(GitHubActionsParser)
    public readonly gitHubActionsParser: GitHubActionsParser,
    @multiInject(GITHUB_ACTIONS_SECTION_GENERATOR_ADAPTER_IDENTIFIER)
    sectionGeneratorAdapters: SectionGeneratorAdapter<GitHubActionsManifest>[],
    @inject(RepositoryCatalogGenerator)
    private readonly catalog: RepositoryCatalogGenerator,
  ) {
    super(sectionGeneratorAdapters);
  }

  /**
   * Get the platform name identifier for this adapter
   */
  getPlatformName(): string {
    return "github-actions";
  }

  /**
   * Checks if the adapter supports the given source file.
   * @param source The source file path.
   * @returns True if the adapter supports the source, false otherwise.
   */
  supportsSource(source: string): boolean {
    if (basename(source) === "README.md") return true;
    const isYaml = /\.ya?ml$/i.test(source);
    const isGitHubActionOrWorkflow =
      this.gitHubActionsParser.isGitHubActionFile(source) ||
      this.gitHubActionsParser.isGitHubWorkflowFile(source);
    return isYaml && isGitHubActionOrWorkflow;
  }

  /**
   * Returns the documentation path for the given source file.
   * @param source The source file path.
   * @returns The documentation path.
   */
  getDocumentationPath(source: string): string {
    if (basename(source) === "README.md") return source;
    return this.gitHubActionsParser.getDocumentationPath(source);
  }

  override getSupportedSections(source?: string): string[] {
    if (!source) return Object.keys(this.getSectionsOptions());
    return basename(source) === "README.md"
      ? [...this.catalog.generators.keys()]
      : super.getSupportedSections();
  }

  override getSectionsOptions(): Record<string, SectionOptionsDescriptors> {
    const options = super.getSectionsOptions();
    for (const [id, section] of this.catalog.generators) {
      options[id] ??= section.getSectionOptions();
    }
    return options;
  }

  override generateDocumentation(
    options: Parameters<GeneratorAdapter["generateDocumentation"]>[0],
  ): Promise<void> {
    if (basename(options.source) === "README.md") {
      return this.catalog.generate(options);
    }
    return super.generateDocumentation(options);
  }

  /**
   * Parse the source file into a manifest
   */
  protected async parseFile(
    source: string,
    repositoryInfo: RepositoryInfo,
  ): Promise<GitHubActionsManifest> {
    return await this.gitHubActionsParser.parseFile(source, repositoryInfo);
  }
}
