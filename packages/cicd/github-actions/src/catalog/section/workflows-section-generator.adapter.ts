import {
  ReadableContent,
  type RepositoryInfo,
  type SectionGenerationPayload,
  SectionIdentifier,
} from "@ci-dokumentor/core";
import { inject, injectable } from "inversify";
import type { GitHubWorkflow } from "../../github-actions-parser.js";
import { GitHubActionsSectionGeneratorAdapter } from "../../section/github-actions-section-generator.adapter.js";
import { ComponentIndex } from "../component-index.js";

@injectable()
export class WorkflowsSectionGenerator extends GitHubActionsSectionGeneratorAdapter<RepositoryInfo> {
  constructor(@inject(ComponentIndex) private readonly index: ComponentIndex) {
    super();
  }

  getSectionIdentifier(): SectionIdentifier {
    return SectionIdentifier.Workflows;
  }

  async generateSection(
    payload: SectionGenerationPayload<RepositoryInfo>,
  ): Promise<ReadableContent> {
    const formatter = payload.formatterAdapter;
    const rows: ReadableContent[][] = [];
    for await (const { manifest, row } of this.index.entries(
      payload,
      ".github/workflows/*.{yml,yaml}",
    )) {
      if ("on" in manifest && this.isReusable(manifest)) rows.push(row);
    }
    if (!rows.length) return ReadableContent.empty();
    return formatter
      .heading(new ReadableContent("Reusable workflows"), 2)
      .append(
        "\n",
        formatter.table(
          [new ReadableContent("Workflow"), new ReadableContent("Description")],
          rows,
        ),
      );
  }

  private isReusable({ on }: GitHubWorkflow): boolean {
    if (!on) return false;
    if (typeof on === "string") return on === "workflow_call";
    if (Array.isArray(on)) return on.includes("workflow_call");
    return Object.hasOwn(on, "workflow_call");
  }
}
