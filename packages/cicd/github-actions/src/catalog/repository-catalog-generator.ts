import { join, resolve } from "node:path";
import {
  FILE_READER_ADAPTER_IDENTIFIER,
  type GeneratorAdapter,
  type ReaderAdapter,
  type RepositoryInfo,
  type SectionGeneratorAdapter,
  type SectionIdentifier,
  ReadableContent,
} from "@ci-dokumentor/core";
import { inject, injectable, multiInject } from "inversify";

export const CATALOG_SECTIONS = Symbol("CatalogSections");

export interface CatalogSource extends RepositoryInfo {
  sectionContent: ReadableContent;
}

/** Replace marked sections in one write after every section succeeds. */
@injectable()
export class RepositoryCatalogGenerator {
  readonly generators: ReadonlyMap<
    string,
    SectionGeneratorAdapter<CatalogSource>
  >;

  constructor(
    @inject(FILE_READER_ADAPTER_IDENTIFIER)
    private readonly reader: ReaderAdapter,
    @multiInject(CATALOG_SECTIONS)
    sections: SectionGeneratorAdapter<CatalogSource>[],
  ) {
    this.generators = new Map(
      sections.map((section) => [section.getSectionIdentifier(), section]),
    );
  }

  async generate({
    source,
    sections,
    rendererAdapter,
    repositoryProvider,
  }: Parameters<GeneratorAdapter["generateDocumentation"]>[0]): Promise<void> {
    const repository = await repositoryProvider.getRepositoryInfo();
    const destination = rendererAdapter.getDestination();
    if (
      resolve(source) !== join(repository.rootDir, "README.md") ||
      resolve(destination) !== resolve(source)
    ) {
      throw new Error(
        "Generate the repository README.md in place at the repository root.",
      );
    }
    const input = await this.reader.readResource(source);
    const formatterAdapter = rendererAdapter.getFormatterAdapter();
    const ranges = this.findSections(input);
    let output = ReadableContent.empty();
    let offset = 0;
    for (const { id, generator, start, end } of ranges) {
      if (sections.includeSections && !sections.includeSections.includes(id))
        continue;
      if (sections.excludeSections?.includes(id)) continue;

      generator.setSectionOptions(sections.sectionConfig?.[id] ?? {});
      const content = await generator.generateSection({
        manifest: {
          ...repository,
          sectionContent: input.sliceBytes(start, end),
        },
        formatterAdapter,
        repositoryProvider,
        destination,
      });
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

  private findSections(input: ReadableContent) {
    const ranges: {
      id: SectionIdentifier;
      generator: SectionGeneratorAdapter<CatalogSource>;
      start: number;
      end: number;
    }[] = [];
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
      if (!marker) continue;
      const generator = this.generators.get(marker[1]);
      if (!generator) continue;
      const id = generator.getSectionIdentifier();
      if (
        marker[2] === "start" &&
        !open &&
        !ranges.some((range) => range.id === id)
      ) {
        open = { id, start: offset };
      } else if (marker[2] === "end" && open?.id === id) {
        ranges.push({ ...open, generator, end: offset + line.getSize() });
        open = undefined;
      } else {
        throw new Error(`Invalid README marker for ${id}`);
      }
    }
    if (open) throw new Error(`Missing README end marker for ${open.id}`);
    return ranges;
  }
}
