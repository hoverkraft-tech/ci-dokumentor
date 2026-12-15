import {
  ReadableContent,
  type RepositoryInfo,
  type SectionGenerationPayload,
  SectionIdentifier,
} from "@ci-dokumentor/core";
import { inject, injectable } from "inversify";
import { GitHubActionsSectionGeneratorAdapter } from "../../section/github-actions-section-generator.adapter.js";
import { ComponentIndex } from "../component-index.js";

@injectable()
export class ActionsSectionGenerator extends GitHubActionsSectionGeneratorAdapter<RepositoryInfo> {
  constructor(@inject(ComponentIndex) private readonly index: ComponentIndex) {
    super();
  }

  getSectionIdentifier(): SectionIdentifier {
    return SectionIdentifier.Actions;
  }

  async generateSection(
    payload: SectionGenerationPayload<RepositoryInfo>,
  ): Promise<ReadableContent> {
    const formatter = payload.formatterAdapter;
    const groups = new Map<string, ReadableContent[][]>();
    for await (const { path, manifest, row } of this.index.entries(
      payload,
      "actions/**/action.{yml,yaml}",
    )) {
      if (!("runs" in manifest)) continue;
      const parts = path.split("/");
      const group =
        parts.length > 3 ? this.groupName(parts[1], manifest.name) : "";
      const rows = groups.get(group) ?? [];
      rows.push(row);
      groups.set(group, rows);
    }

    if (!groups.size) return ReadableContent.empty();
    let content = formatter.heading(new ReadableContent("Actions"), 2);
    const columns = [
      new ReadableContent("Action"),
      new ReadableContent("Description"),
    ];
    for (const [group, rows] of [...groups].sort(([a], [b]) =>
      a.localeCompare(b, "en"),
    )) {
      if (group && groups.size > 1) {
        content = content.append(
          "\n",
          formatter.heading(new ReadableContent(group), 3),
        );
      }
      content = content.append("\n", formatter.table(columns, rows));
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
}
