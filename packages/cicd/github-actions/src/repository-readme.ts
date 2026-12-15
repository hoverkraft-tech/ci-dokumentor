import { join, resolve } from "node:path";
import {
  FILE_READER_ADAPTER_IDENTIFIER,
  type GeneratorAdapter,
  type ReaderAdapter,
  type RepositoryInfo,
  type SectionGeneratorAdapter,
  SectionIdentifier,
  ReadableContent,
} from "@ci-dokumentor/core";
import { inject, injectable, multiInject } from "inversify";
import { ComponentCatalog } from "./component-catalog.js";

export const REPOSITORY_SECTIONS = Symbol("RepositorySections");

/** Only replace explicitly marked sections, in one write after every section succeeds. */
@injectable()
export class RepositoryReadme {
  constructor(
    @inject(FILE_READER_ADAPTER_IDENTIFIER)
    private readonly reader: ReaderAdapter,
    @inject(ComponentCatalog) private readonly catalog: ComponentCatalog,
    @multiInject(REPOSITORY_SECTIONS)
    private readonly metadata: SectionGeneratorAdapter<RepositoryInfo>[],
  ) {}

  async generate({
    source,
    sections,
    rendererAdapter,
    repositoryProvider,
  }: Parameters<GeneratorAdapter["generateDocumentation"]>[0]): Promise<void> {
    const manifest = await repositoryProvider.getRepositoryInfo();
    const destination = rendererAdapter.getDestination();
    if (
      resolve(source) !== join(manifest.rootDir, "README.md") ||
      resolve(destination) !== resolve(source)
    ) {
      throw new Error(
        "Generate the repository README.md in place at the repository root.",
      );
    }
    const input = await this.reader.readResource(source);
    const formatterAdapter = rendererAdapter.getFormatterAdapter();
    const payload = {
      manifest,
      formatterAdapter,
      repositoryProvider,
      destination,
    };
    const generators = new Map(
      this.metadata.map((generator) => [
        generator.getSectionIdentifier(),
        generator,
      ]),
    );
    const targets = [
      SectionIdentifier.Actions,
      SectionIdentifier.Workflows,
      ...generators.keys(),
    ];
    const ranges = this.findSections(input, targets);
    let output = ReadableContent.empty();
    let offset = 0;
    for (const { id, start, end } of ranges) {
      if (sections.includeSections && !sections.includeSections.includes(id))
        continue;
      if (sections.excludeSections?.includes(id)) continue;
      let content: ReadableContent;
      if (
        id === SectionIdentifier.Actions ||
        id === SectionIdentifier.Workflows
      ) {
        content = await this.catalog.generate(id, manifest, formatterAdapter);
      } else {
        const generator = generators.get(id);
        if (!generator) continue;
        generator.setSectionOptions(sections.sectionConfig?.[id] ?? {});
        let sectionPayload = payload;
        if (id === SectionIdentifier.Header) {
          const header = input.sliceBytes(start, end);
          const title = header.match(/^# (.+)$/m)?.[1].trim();
          if (title)
            sectionPayload = {
              ...payload,
              manifest: { ...manifest, name: title },
            };
        }
        content = await generator.generateSection(sectionPayload);
      }
      let section = formatterAdapter.section(id, content).trim();
      if (
        input.includesAt(
          "\r",
          start + formatterAdapter.sectionStart(id).getSize(),
        )
      ) {
        section = section.replace(/\n/g, "\r\n");
      }
      output = output.append(input.sliceBytes(offset, start), section);
      offset = end;
    }
    await rendererAdapter.replaceContent(
      output.append(input.sliceBytes(offset)),
    );
  }

  private findSections(input: ReadableContent, targets: SectionIdentifier[]) {
    const ranges: { id: SectionIdentifier; start: number; end: number }[] = [];
    let open: { id: SectionIdentifier; start: number } | undefined;
    let fence: string | undefined;
    let start = 0;
    for (const line of input.splitLines()) {
      const offset = start;
      start = input.search("\n", start) + 1;
      const delimiter = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
      if (delimiter && !fence) {
        fence = delimiter;
        continue;
      }
      if (fence) {
        if (delimiter?.startsWith(fence) && line.trim().equals(delimiter))
          fence = undefined;
        continue;
      }
      const marker = line.match(/^<!-- (\w+):(start|end) -->$/);
      const id = targets.find((target) => target === marker?.[1]);
      if (!marker || !id) continue;
      if (
        marker[2] === "start" &&
        !open &&
        !ranges.some((range) => range.id === id)
      ) {
        open = { id, start: offset };
      } else if (marker[2] === "end" && open?.id === id) {
        ranges.push({ ...open, end: offset + line.getSize() });
        open = undefined;
      } else {
        throw new Error(`Invalid README marker for ${id}`);
      }
    }
    if (open) throw new Error(`Missing README end marker for ${open.id}`);
    return ranges;
  }
}
