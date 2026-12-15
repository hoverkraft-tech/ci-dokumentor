import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { MarkdownFormatterAdapter } from "../formatter/markdown/markdown-formatter.adapter.js";
import { FileReaderAdapter } from "../reader/file-reader.adapter.js";
import type { FormatterAdapter } from "../formatter/formatter.adapter.js";
import { SectionIdentifier } from "../generator/section/section-generator.adapter.js";
import { initContainer, resetContainer } from "../container.js";
import { ReadableContent } from "../reader/readable-content.js";
import { DiffRendererAdapter } from "./diff-renderer.adapter.js";
import { FileRendererAdapter } from "./file-renderer.adapter.js";

describe("DiffRendererAdapter", () => {
  let testDirectory: string;
  let testFilePath: string;

  let formatter: FormatterAdapter;
  let adapter: DiffRendererAdapter;

  beforeEach(() => {
    // Reset mocks before each test
    vi.resetAllMocks();

    testDirectory = mkdtempSync(join(tmpdir(), "ci-dokumentor-diff-"));
    vi.stubEnv("TMPDIR", testDirectory);
    testFilePath = join(testDirectory, "document.md");
    writeFileSync(testFilePath, "Original content\n");

    const container = initContainer();

    formatter = container.get(MarkdownFormatterAdapter);

    adapter = container.get(DiffRendererAdapter);
  });

  afterEach(() => {
    resetContainer();

    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(testDirectory, { recursive: true, force: true });
  });

  describe("writeSection", () => {
    it("should preview a generated section", async () => {
      // Arrange
      await adapter.initialize(testFilePath, formatter);

      // Act
      await adapter.writeSection(
        SectionIdentifier.Examples,
        new ReadableContent("New section content"),
      );

      const patch = await adapter.finalize();

      // Assert
      expect(patch).toContain(`+<!-- examples:start -->
+
+New section content
+
+<!-- examples:end -->`);
    });
  });

  describe("finalize", () => {
    it("keeps repository and action README previews separate in the same millisecond", async () => {
      // Arrange
      vi.spyOn(Date, "now").mockReturnValue(1234567890);
      const action = initContainer().get(DiffRendererAdapter);
      await adapter.initialize(join(testDirectory, "README.md"), formatter);
      await action.initialize(
        join(testDirectory, "actions", "build", "README.md"),
        formatter,
      );

      // Act
      await adapter.replaceContent(new ReadableContent("Catalog"));
      await action.replaceContent(new ReadableContent("Build guide"));
      const catalogPatch = await adapter.finalize();
      const guidePatch = await action.finalize();

      // Assert
      expect(catalogPatch).toContain("+Catalog");
      expect(guidePatch).toContain("+Build guide");
      expect(readdirSync(testDirectory)).toEqual(["document.md"]);
    });

    it("should return a unified patch between destination and temp file", async () => {
      // Arrange
      const dest = testFilePath;
      writeFileSync(dest, "original line\n");
      await adapter.initialize(dest, formatter);
      await adapter.replaceContent(new ReadableContent("modified line\n"));

      // Act
      const patch = await adapter.finalize();

      // Assert
      // unified diff should contain removed and added lines
      expect(patch).toEqual(`Index: ${dest}
===================================================================
--- ${dest}
+++ ${dest}
@@ -1,1 +1,1 @@
-original line
+modified line
`);
    });

    it("should get patch for non existing destination file", async () => {
      // Arrange
      const dest = join(testDirectory, "new-document.md");
      await adapter.initialize(dest, formatter);
      await adapter.replaceContent(new ReadableContent("new file content\n"));

      // Act
      const patch = await adapter.finalize();
      expect(typeof patch).toBe("string");

      // Assert
      // unified diff should contain only added lines since destination did not exist
      expect(patch).toEqual(`Index: ${dest}
===================================================================
--- ${dest}
+++ ${dest}
@@ -0,0 +1,1 @@
+new file content
`);
    });

    it("should throw when temp file is missing", async () => {
      // Arrange
      const dest = testFilePath;
      // initialize to set destination but do not create temp
      await adapter.initialize(dest, formatter);

      // Act & Assert
      await expect(adapter.finalize()).rejects.toMatchObject({
        code: "ENOENT",
      });
    });
  });

  describe("getDestination", () => {
    it("should return the destination path after initialization", async () => {
      // Arrange
      const testDestination = testFilePath;

      // Act
      await adapter.initialize(testDestination, formatter);
      const destination = adapter.getDestination();

      // Assert
      expect(destination).toBe(testDestination);
    });

    it("should throw error when trying to get destination before initialization", () => {
      // Arrange
      const fileRenderer = new FileRendererAdapter(new FileReaderAdapter());
      const adapter = new DiffRendererAdapter(
        fileRenderer,
        new FileReaderAdapter(),
      );

      // Act & Assert
      expect(() => adapter.getDestination()).toThrow(
        "Destination not initialized",
      );
    });
  });
});
