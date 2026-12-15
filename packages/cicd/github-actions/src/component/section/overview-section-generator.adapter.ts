import {
  OverviewSectionMixin,
  ReadableContent,
  type FormatterAdapter,
} from "@ci-dokumentor/core";
import { injectable } from "inversify";
import type { GitHubActionsManifest } from "../../github-actions-parser.js";
import { GitHubActionsSectionGeneratorAdapter } from "../../section/github-actions-section-generator.adapter.js";

@injectable()
export class ComponentOverviewSectionGenerator extends OverviewSectionMixin<
  GitHubActionsManifest,
  typeof GitHubActionsSectionGeneratorAdapter
>(GitHubActionsSectionGeneratorAdapter) {
  public override getDescription(
    manifest: GitHubActionsManifest,
  ): string | undefined {
    if (!manifest) throw new TypeError("An overview requires a manifest.");
    return manifest.description;
  }

  public override async generateAdditionalContent(
    formatterAdapter: FormatterAdapter,
    manifest: GitHubActionsManifest,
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
