import {
  type FormatterAdapter,
  HeaderSectionMixin,
  ReadableContent,
} from "@ci-dokumentor/core";
import { injectable } from "inversify";
import { GitHubActionsSectionGeneratorAdapter } from "../../section/github-actions-section-generator.adapter.js";
import type { CatalogSource } from "../repository-catalog-generator.js";

@injectable()
export class CatalogHeaderSectionGenerator extends HeaderSectionMixin<
  CatalogSource,
  typeof GitHubActionsSectionGeneratorAdapter<CatalogSource>
>(GitHubActionsSectionGeneratorAdapter<CatalogSource>) {
  public override generateTitle(
    formatter: FormatterAdapter,
    source: CatalogSource,
  ): ReadableContent {
    return formatter.heading(new ReadableContent(this.getTitle(source)), 1);
  }

  public override generateLogoImpl(
    formatter: FormatterAdapter,
    source: CatalogSource,
    logo: string | undefined,
    destination: string | undefined,
  ): ReadableContent {
    // GitHub's automatic social card is not a project logo.
    if (logo?.startsWith("https://opengraph.githubassets.com/")) {
      return ReadableContent.empty();
    }
    return super.generateLogoImpl(formatter, source, logo, destination);
  }

  public override getLogoAltText(source: CatalogSource): ReadableContent {
    return new ReadableContent(`Logo for ${this.getTitle(source)}`);
  }

  private getTitle({ name, sectionContent }: CatalogSource): string {
    return sectionContent.match(/^# (.+)$/m)?.[1].trim() || name;
  }
}
