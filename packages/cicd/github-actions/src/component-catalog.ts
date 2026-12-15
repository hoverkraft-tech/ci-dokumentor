import { join, relative, sep } from "node:path";
import {
  FILE_READER_ADAPTER_IDENTIFIER,
  type FormatterAdapter,
  type ReaderAdapter,
  ReadableContent,
  type RepositoryInfo,
  SectionIdentifier,
} from "@ci-dokumentor/core";
import { inject, injectable } from "inversify";
import {
  GitHubActionsParser,
  type GitHubWorkflow,
} from "./github-actions-parser.js";

type Catalog = SectionIdentifier.Actions | SectionIdentifier.Workflows;

/** Index the complete set of public manifests, including unchanged components. */
@injectable()
export class ComponentCatalog {
  constructor(
    @inject(FILE_READER_ADAPTER_IDENTIFIER)
    private readonly reader: ReaderAdapter,
    @inject(GitHubActionsParser) private readonly parser: GitHubActionsParser,
  ) {}

  async generate(
    section: Catalog,
    repository: RepositoryInfo,
    formatter: FormatterAdapter,
  ): Promise<ReadableContent> {
    const actions = section === SectionIdentifier.Actions;
    const pattern = actions
      ? "actions/**/action.{yml,yaml}"
      : ".github/workflows/*.{yml,yaml}";
    const files = await this.reader.findResources(
      join(repository.rootDir, pattern),
    );
    const groups = new Map<string, ReadableContent[][]>();

    for (const file of files) {
      const path = relative(repository.rootDir, file).split(sep).join("/");
      const parts = path.split("/");
      if (
        parts.some(
          (part) =>
            part.startsWith("_") ||
            ["internal", "node_modules", "dist"].includes(part),
        )
      )
        continue;
      const manifest = await this.parser.parseFile(file, repository);
      if (manifest.internal || ("on" in manifest && !this.isReusable(manifest)))
        continue;

      const group =
        actions && parts.length > 3
          ? this.groupName(parts[1], manifest.name)
          : "";
      const rows = groups.get(group) ?? [];
      const url = this.parser.getDocumentationPath(path).split(sep).join("/");
      rows.push([
        formatter.link(
          new ReadableContent(manifest.name),
          new ReadableContent(url.split("/").map(encodeURIComponent).join("/")),
        ),
        this.summary(manifest.description),
      ]);
      groups.set(group, rows);
    }

    return this.render(groups, actions, formatter);
  }

  private render(
    groups: Map<string, ReadableContent[][]>,
    actions: boolean,
    formatter: FormatterAdapter,
  ): ReadableContent {
    if (!groups.size) return ReadableContent.empty();
    const title = actions ? "Actions" : "Reusable workflows";
    let content = formatter.heading(new ReadableContent(title), 2);
    for (const [group, rows] of [...groups.entries()].sort(([a], [b]) =>
      a.localeCompare(b, "en"),
    )) {
      if (group && groups.size > 1) {
        content = content.append(
          "\n",
          formatter.heading(new ReadableContent(group), 3),
        );
      }
      content = content.append(
        "\n",
        formatter.table(
          [
            new ReadableContent(actions ? "Action" : "Workflow"),
            new ReadableContent("Description"),
          ],
          rows,
        ),
      );
    }
    return content;
  }

  private groupName(directory: string, name: string): string {
    const [prefix] = name.split(" - ", 1);
    if (prefix.toLowerCase() === directory) return prefix;
    return directory
      .replaceAll("-", " ")
      .replace(/^\w/, (letter) => letter.toUpperCase());
  }

  private isReusable({ on }: GitHubWorkflow): boolean {
    if (typeof on === "string") return on === "workflow_call";
    if (Array.isArray(on)) return on.includes("workflow_call");
    return Object.hasOwn(on, "workflow_call");
  }

  private summary(description = ""): ReadableContent {
    const [sentence] = description.trim().split(/(?<=[.!?])\s+|\n\s*\n/, 1);
    // Relative links in a component description resolve from its own guide.
    const text = sentence.replace(/!?\[([^\]\n]+)\]\([^)]+\)/g, "$1");
    return new ReadableContent(text.replace(/\s+/g, " "));
  }
}
