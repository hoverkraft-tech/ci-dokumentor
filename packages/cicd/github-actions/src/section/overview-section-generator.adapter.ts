import {
  OverviewSectionMixin,
  ReadableContent,
  type FormatterAdapter,
  type RepositoryInfo,
  type RepositoryProvider,
} from "@ci-dokumentor/core";
import { injectable } from "inversify";
import type { GitHubActionsManifest } from "../github-actions-parser.js";
import { GitHubActionsSectionGeneratorAdapter } from "./github-actions-section-generator.adapter.js";

type OverviewSource = GitHubActionsManifest | RepositoryInfo;

@injectable()
export class OverviewSectionGenerator extends OverviewSectionMixin<
  OverviewSource,
  typeof GitHubActionsSectionGeneratorAdapter
>(GitHubActionsSectionGeneratorAdapter) {
  public override getDescription(
    manifest: OverviewSource,
    repositoryProvider: RepositoryProvider,
  ) {
    if (!manifest)
      throw new TypeError("An overview requires a manifest or repository.");
    if (!("rootDir" in manifest)) return manifest.description;
    if (!repositoryProvider.getDescription) {
      throw new Error(
        "The repository provider cannot read the About description.",
      );
    }
    return repositoryProvider.getDescription();
  }

  public override async generateAdditionalContent(
    formatterAdapter: FormatterAdapter,
    manifest: OverviewSource,
  ): Promise<ReadableContent> {
    if (!this.isGitHubWorkflow(manifest)) {
      return ReadableContent.empty();
    }

    const sortedPermissions = Object.entries(
      this.getWorkflowPermissions(manifest),
    );

    const permissionsContent = formatterAdapter.list(
      sortedPermissions.map(([permission, level]) => {
        return formatterAdapter
          .bold(formatterAdapter.inlineCode(new ReadableContent(permission)))
          .append(
            `: `,
            formatterAdapter.inlineCode(new ReadableContent(level)),
          );
      }),
    );

    if (!permissionsContent.isEmpty()) {
      return formatterAdapter
        .heading(new ReadableContent("Permissions"), 3)
        .append(formatterAdapter.lineBreak(), permissionsContent);
    }

    return ReadableContent.empty();
  }
}
