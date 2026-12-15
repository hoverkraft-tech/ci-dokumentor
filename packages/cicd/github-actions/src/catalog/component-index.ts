import { join, relative, sep } from "node:path";
import {
  FILE_READER_ADAPTER_IDENTIFIER,
  type SectionGenerationPayload,
  type ReaderAdapter,
  ReadableContent,
  type RepositoryInfo,
} from "@ci-dokumentor/core";
import { inject, injectable } from "inversify";
import {
  GitHubActionsParser,
  type GitHubActionsManifest,
} from "../github-actions-parser.js";

interface ComponentEntry {
  path: string;
  manifest: GitHubActionsManifest;
  row: ReadableContent[];
}

/** Index the complete set of public manifests, including unchanged components. */
@injectable()
export class ComponentIndex {
  constructor(
    @inject(FILE_READER_ADAPTER_IDENTIFIER)
    private readonly reader: ReaderAdapter,
    @inject(GitHubActionsParser) private readonly parser: GitHubActionsParser,
  ) {}

  async *entries(
    {
      manifest: repository,
      formatterAdapter,
    }: SectionGenerationPayload<RepositoryInfo>,
    pattern: string,
  ): AsyncGenerator<ComponentEntry> {
    const files = await this.reader.findResources(
      join(repository.rootDir, pattern),
    );
    for (const file of files) {
      const path = relative(repository.rootDir, file).split(sep).join("/");
      if (this.isInternal(path)) continue;

      const manifest = await this.parser.parseFile(file, repository);
      if (manifest.internal) continue;

      const url = this.parser
        .getDocumentationPath(path)
        .split(/[\\/]/)
        .map(encodeURIComponent)
        .join("/");
      const link = formatterAdapter.link(
        new ReadableContent(manifest.name),
        new ReadableContent(url),
      );
      yield { path, manifest, row: [link, this.summary(manifest.description)] };
    }
  }

  private isInternal(path: string): boolean {
    return path
      .split("/")
      .some(
        (part) =>
          part.startsWith("_") ||
          ["internal", "node_modules", "dist"].includes(part),
      );
  }

  private summary(description = ""): ReadableContent {
    const [sentence] = description.trim().split(/(?<=[.!?])\s+|\n\s*\n/, 1);
    // Relative links in a component description resolve from its own guide.
    const text = sentence.replace(/!?\[([^\]\n]+)\]\([^)]+\)/g, "$1");
    return new ReadableContent(text.replace(/\s+/g, " "));
  }
}
