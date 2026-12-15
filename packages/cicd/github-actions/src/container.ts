import {
  type Container,
  type SectionGeneratorAdapter,
  GENERATOR_ADAPTER_IDENTIFIER,
  MIGRATION_ADAPTER_IDENTIFIER,
  initContainer as coreInitContainer,
} from "@ci-dokumentor/core";
import { Container as InversifyContainer } from "inversify";
import { initContainer as gitInitContainer } from "@ci-dokumentor/repository-git";
import { initContainer as githubInitContainer } from "@ci-dokumentor/repository-github";
import {
  type GitHubActionsManifest,
  GitHubActionsParser,
} from "./github-actions-parser.js";
import {
  GitHubActionsGeneratorAdapter,
  GITHUB_ACTIONS_SECTION_GENERATOR_ADAPTER_IDENTIFIER,
} from "./github-actions-generator.adapter.js";

import {
  type CatalogSource,
  CATALOG_SECTIONS,
  RepositoryCatalogGenerator,
} from "./catalog/repository-catalog-generator.js";
import { ComponentIndex } from "./catalog/component-index.js";
import { CatalogHeaderSectionGenerator } from "./catalog/section/header-section-generator.adapter.js";
import { CatalogOverviewSectionGenerator } from "./catalog/section/overview-section-generator.adapter.js";
import { ActionsSectionGenerator } from "./catalog/section/actions-section-generator.adapter.js";
import { WorkflowsSectionGenerator } from "./catalog/section/workflows-section-generator.adapter.js";

import { ComponentHeaderSectionGenerator } from "./component/section/header-section-generator.adapter.js";
import { ComponentOverviewSectionGenerator } from "./component/section/overview-section-generator.adapter.js";
import { UsageSectionGenerator } from "./component/section/usage-section-generator.adapter.js";
import { InputsSectionGenerator } from "./component/section/inputs-section-generator.adapter.js";
import { OutputsSectionGenerator } from "./component/section/outputs-section-generator.adapter.js";
import { SecretsSectionGenerator } from "./component/section/secrets-section-generator.adapter.js";
import { ExamplesSectionGenerator } from "./component/section/examples-section-generator.adapter.js";
import { BadgesSectionGenerator } from "./section/badges-section-generator.adapter.js";
import { ContributingSectionGenerator } from "./section/contributing-section-generator.adapter.js";
import { SecuritySectionGenerator } from "./section/security-section-generator.adapter.js";
import { LicenseSectionGenerator } from "./section/license-section-generator.adapter.js";
import { GeneratedSectionGenerator } from "./section/generated-section-generator.adapter.js";

// Migration adapters
import { ActionDocsMigrationAdapter } from "./migration/action-docs-migration.adapter.js";
import { AutoDocMigrationAdapter } from "./migration/auto-doc-migration.adapter.js";
import { ActdocsMigrationAdapter } from "./migration/actdocs-migration.adapter.js";
import { GitHubActionReadmeGeneratorMigrationAdapter } from "./migration/github-action-readme-generator-migration.adapter.js";

let container: Container | null = null;

export function resetContainer(): void {
  container = null;
}

export function initContainer(
  baseContainer: Container | undefined = undefined,
): Container {
  let targetContainer = baseContainer ?? container;
  if (!targetContainer) {
    targetContainer = new InversifyContainer() as Container;
    container = targetContainer;
  }

  // Return early if this package has already been initialized in this container.
  if (targetContainer.isCurrentBound(GitHubActionsParser)) {
    return targetContainer;
  }

  targetContainer.bind(GitHubActionsParser).toSelf().inSingletonScope();
  targetContainer.bind(ComponentIndex).toSelf().inSingletonScope();
  targetContainer.bind(RepositoryCatalogGenerator).toSelf();

  const footer = [
    ContributingSectionGenerator,
    SecuritySectionGenerator,
    LicenseSectionGenerator,
    GeneratedSectionGenerator,
  ];
  for (const section of [
    CatalogHeaderSectionGenerator,
    BadgesSectionGenerator,
    CatalogOverviewSectionGenerator,
    WorkflowsSectionGenerator,
    ActionsSectionGenerator,
    ...footer,
  ]) {
    targetContainer
      .bind<SectionGeneratorAdapter<CatalogSource>>(CATALOG_SECTIONS)
      .to(section);
  }

  for (const section of [
    ComponentHeaderSectionGenerator,
    BadgesSectionGenerator,
    ComponentOverviewSectionGenerator,
    UsageSectionGenerator,
    InputsSectionGenerator,
    SecretsSectionGenerator,
    OutputsSectionGenerator,
    ExamplesSectionGenerator,
    ...footer,
  ]) {
    targetContainer
      .bind<SectionGeneratorAdapter<GitHubActionsManifest>>(
        GITHUB_ACTIONS_SECTION_GENERATOR_ADAPTER_IDENTIFIER,
      )
      .to(section);
  }

  // Bind generator
  targetContainer
    .bind(GitHubActionsGeneratorAdapter)
    .toSelf()
    .inSingletonScope();
  targetContainer
    .bind(GENERATOR_ADAPTER_IDENTIFIER)
    .toService(GitHubActionsGeneratorAdapter);

  // Bind migration adapters to the container
  targetContainer.bind(ActionDocsMigrationAdapter).toSelf().inSingletonScope();
  targetContainer
    .bind(MIGRATION_ADAPTER_IDENTIFIER)
    .toService(ActionDocsMigrationAdapter);

  targetContainer.bind(AutoDocMigrationAdapter).toSelf().inSingletonScope();
  targetContainer
    .bind(MIGRATION_ADAPTER_IDENTIFIER)
    .toService(AutoDocMigrationAdapter);

  targetContainer.bind(ActdocsMigrationAdapter).toSelf().inSingletonScope();
  targetContainer
    .bind(MIGRATION_ADAPTER_IDENTIFIER)
    .toService(ActdocsMigrationAdapter);

  targetContainer
    .bind(GitHubActionReadmeGeneratorMigrationAdapter)
    .toSelf()
    .inSingletonScope();
  targetContainer
    .bind(MIGRATION_ADAPTER_IDENTIFIER)
    .toService(GitHubActionReadmeGeneratorMigrationAdapter);

  return targetContainer;
}

/**
 * Initialize a test container for GitHub Actions package.
 * This initializes all the proper packages needed for GitHub Actions testing.
 */
export function initTestContainer(): Container {
  let testContainer = coreInitContainer();
  testContainer = gitInitContainer(testContainer);
  testContainer = githubInitContainer(testContainer);
  return initContainer(testContainer);
}
