import {
  OverviewSectionMixin,
  type RepositoryInfo,
  type RepositoryProvider,
} from "@ci-dokumentor/core";
import { injectable } from "inversify";
import { GitHubActionsSectionGeneratorAdapter } from "../../section/github-actions-section-generator.adapter.js";

@injectable()
export class CatalogOverviewSectionGenerator extends OverviewSectionMixin<
  RepositoryInfo,
  typeof GitHubActionsSectionGeneratorAdapter<RepositoryInfo>
>(GitHubActionsSectionGeneratorAdapter<RepositoryInfo>) {
  public override getDescription(
    _repository: RepositoryInfo,
    provider: RepositoryProvider,
  ): Promise<string | undefined> {
    if (!provider.getDescription) {
      throw new Error(
        "The repository provider cannot read the About description.",
      );
    }
    return provider.getDescription();
  }
}
