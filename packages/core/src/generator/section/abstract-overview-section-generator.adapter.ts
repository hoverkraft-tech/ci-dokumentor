import { ReadableContent } from "../../reader/readable-content.js";
import type { RepositoryProvider } from "../../repository/repository.provider.js";
import type { FormatterAdapter } from "../../formatter/formatter.adapter.js";
import {
  type SectionGenerationPayload,
  SectionIdentifier,
} from "./section-generator.adapter.js";

/**
 * Mixin type for Overview section generator.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AbstractConstructor<T = object> = abstract new (...args: any[]) => T;

/**
 * Mixin for Overview section generator.
 * This section displays the description of the manifest.
 * Platform-specific implementations can extend this to add additional content.
 */
export function OverviewSectionMixin<
  TManifest,
  TBase extends AbstractConstructor,
>(Base: TBase) {
  abstract class OverviewSection extends Base {
    getSectionIdentifier(): SectionIdentifier {
      return SectionIdentifier.Overview;
    }

    async generateSection({
      formatterAdapter,
      manifest,
      repositoryProvider,
    }: SectionGenerationPayload<TManifest>): Promise<ReadableContent> {
      const description = await this.getDescription(
        manifest,
        repositoryProvider,
      );
      const additionalContent = await this.generateAdditionalContent(
        formatterAdapter,
        manifest,
      );

      if (!description && additionalContent.isEmpty()) {
        return ReadableContent.empty();
      }

      let overviewContent = formatterAdapter.heading(
        new ReadableContent("Overview"),
        2,
      );

      if (description) {
        overviewContent = overviewContent.append(
          formatterAdapter.lineBreak(),
          formatterAdapter.paragraph(new ReadableContent(description).trim()),
        );
      }

      if (!additionalContent.isEmpty()) {
        overviewContent = overviewContent.append(
          formatterAdapter.lineBreak(),
          additionalContent,
        );
      }

      return overviewContent;
    }

    /**
     * Read the description from the manifest or repository.
     * Must be implemented by platform-specific classes.
     */
    public abstract getDescription(
      manifest: TManifest,
      repositoryProvider: RepositoryProvider,
    ): string | undefined | Promise<string | undefined>;

    /**
     * Generate additional platform-specific content for the overview section.
     * Override this method to add custom content (e.g., permissions for workflows).
     * Default implementation returns empty content.
     */
    public generateAdditionalContent(
      formatterAdapter: FormatterAdapter,
      manifest: TManifest,
    ): Promise<ReadableContent> {
      void formatterAdapter;
      void manifest;
      return Promise.resolve(ReadableContent.empty());
    }
  }

  return OverviewSection;
}
