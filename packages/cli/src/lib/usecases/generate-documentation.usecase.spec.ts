import {
  type ConcurrencyService,
  type GeneratorService,
  LinkFormat,
  type ReaderAdapter,
  type RepositoryService,
} from "@ci-dokumentor/core";
import {
  GeneratorAdapterMockFactory,
  GeneratorServiceMockFactory,
  ReaderAdapterMockFactory,
  RepositoryProviderMockFactory,
  RepositoryServiceMockFactory,
} from "@ci-dokumentor/core/tests";
import { afterEach, beforeEach, describe, type Mocked, vi } from "vitest";
import { LoggerServiceMockFactory } from "../../../__tests__/logger-service-mock.factory.js";
import type { LoggerService } from "../logger/logger.service.js";
import { GenerateDocumentationUseCase } from "./generate-documentation.usecase.js";

describe("GenerateDocumentationUseCase", () => {
  let generateDocumentationUseCase: GenerateDocumentationUseCase;
  let mockLoggerService: Mocked<LoggerService>;
  let mockGeneratorService: Mocked<GeneratorService>;
  let mockRepositoryService: Mocked<RepositoryService>;
  let mockReaderAdapter: Mocked<ReaderAdapter>;

  beforeEach(() => {
    vi.resetAllMocks();

    mockLoggerService = LoggerServiceMockFactory.create();
    mockGeneratorService = GeneratorServiceMockFactory.create();
    mockRepositoryService = RepositoryServiceMockFactory.create();
    mockReaderAdapter = ReaderAdapterMockFactory.create();

    mockReaderAdapter.resourceExists.mockImplementation((p: string) => {
      return p === "./action.yml" || p === "./README.md";
    });

    const mockConcurrencyService = {
      executeWithLimit: vi
        .fn()
        .mockImplementation(async <T>(tasks: Array<() => Promise<T>>) => {
          return Promise.allSettled(tasks.map((task) => task()));
        }),
    } satisfies Pick<ConcurrencyService, "executeWithLimit">;

    generateDocumentationUseCase = new GenerateDocumentationUseCase(
      mockLoggerService,
      mockGeneratorService,
      mockRepositoryService,
      mockReaderAdapter,
      mockConcurrencyService as ConcurrencyService,
    );
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("getSupportedRepositoryPlatforms", () => {
    it("returns values from repository service", () => {
      mockRepositoryService.getSupportedRepositoryPlatforms.mockReturnValue([
        "github",
        "gitlab",
      ]);

      const result =
        generateDocumentationUseCase.getSupportedRepositoryPlatforms();

      expect(result).toEqual(["github", "gitlab"]);
      expect(
        mockRepositoryService.getSupportedRepositoryPlatforms,
      ).toHaveBeenCalled();
    });
  });

  describe("getSupportedCicdPlatforms", () => {
    it("returns values from generator service", () => {
      mockGeneratorService.getSupportedCicdPlatforms.mockReturnValue([
        "github-actions",
      ]);

      const result = generateDocumentationUseCase.getSupportedCicdPlatforms();

      expect(result).toEqual(["github-actions"]);
      expect(mockGeneratorService.getSupportedCicdPlatforms).toHaveBeenCalled();
    });
  });

  describe("getSupportedOptions", () => {
    it("returns options for an explicit repository platform", async () => {
      const providerMock = RepositoryProviderMockFactory.create({
        getOptions: { foo: { flags: "--foo", description: "x" } },
      });

      mockRepositoryService.getRepositoryProviderByPlatform.mockReturnValue(
        providerMock,
      );

      const result =
        await generateDocumentationUseCase.getRepositorySupportedOptions(
          "github",
        );

      expect(result).toEqual({ foo: { flags: "--foo", description: "x" } });
      expect(
        mockRepositoryService.getRepositoryProviderByPlatform,
      ).toHaveBeenCalledWith("github");
      expect(providerMock.getOptions).toHaveBeenCalled();
    });

    it("auto-detects repository provider and returns its options", async () => {
      const providerMock = RepositoryProviderMockFactory.create({
        getOptions: { auto: { flags: "--auto", description: "auto" } },
      });
      mockRepositoryService.autoDetectRepositoryProvider.mockResolvedValue(
        providerMock,
      );

      const result =
        await generateDocumentationUseCase.getRepositorySupportedOptions();

      expect(result).toEqual({
        auto: {
          description: "auto",
          flags: "--auto",
        },
      });
      expect(
        mockRepositoryService.autoDetectRepositoryProvider,
      ).toHaveBeenCalled();
      expect(providerMock.getOptions).toHaveBeenCalled();
    });
  });

  describe("getSupportedSectionsForCicdPlatform", () => {
    it("returns sections for explicit cicd platform", () => {
      const adapterMock = GeneratorAdapterMockFactory.create({
        getSupportedSections: ["intro", "usage"],
      });
      mockGeneratorService.getGeneratorAdapterByPlatform.mockReturnValue(
        adapterMock,
      );

      const result = generateDocumentationUseCase.getSupportedSections({
        cicdPlatform: "github-actions",
      });

      expect(result).toEqual(["intro", "usage"]);
      expect(
        mockGeneratorService.getGeneratorAdapterByPlatform,
      ).toHaveBeenCalledWith("github-actions");
      expect(adapterMock.getSupportedSections).toHaveBeenCalled();
    });

    it("combines the sections supported by all resolved sources", () => {
      // Arrange
      const adapter = GeneratorAdapterMockFactory.create();
      adapter.getSupportedSections.mockImplementation((source) =>
        source === "README.md" ? ["badges", "actions"] : ["badges", "inputs"],
      );
      mockGeneratorService.autoDetectCicdAdapter.mockReturnValue(adapter);

      // Act
      const result = generateDocumentationUseCase.getSupportedSections({
        source: ["actions/build/action.yml", "README.md"],
      });

      // Assert
      expect(result).toEqual(["badges", "inputs", "actions"]);
    });

    it("returns undefined when no adapter is found", () => {
      mockGeneratorService.getGeneratorAdapterByPlatform.mockReturnValue(
        undefined,
      );

      const result = generateDocumentationUseCase.getSupportedSections({
        cicdPlatform: "unknown",
      });

      expect(result).toBeUndefined();
    });
  });

  describe("execute", () => {
    it.each(["includeSections", "excludeSections"] as const)(
      "rejects unsupported %s before writing any guide",
      async (option) => {
        // Arrange
        const adapter = GeneratorAdapterMockFactory.create({
          getSupportedSections: ["badges", "inputs"],
        });
        mockGeneratorService.autoDetectCicdAdapter.mockReturnValue(adapter);

        // Act
        const result = generateDocumentationUseCase.execute({
          source: "./action.yml",
          sections: { [option]: ["badges", "actions"] },
          outputFormat: "text",
          dryRun: false,
          formatterOptions: { linkFormat: LinkFormat.Auto },
        });

        // Assert
        await expect(result).rejects.toThrow(
          /action\.yml.*actions.*badges, inputs/,
        );
        expect(
          mockGeneratorService.generateDocumentationForPlatform,
        ).not.toHaveBeenCalled();
      },
    );

    it.each([
      {
        sources: ["action.yml", "./README.md"],
        destination: "README.md",
        error: "Cannot write README.md from action.yml",
      },
      {
        sources: [".github/workflows/ci.yaml", ".github/workflows/ci.yml"],
        destination: ".github/workflows/ci.md",
        error: "Cannot write .github/workflows/ci.md from both",
      },
    ])(
      "rejects conflicting writes to $destination before generating files",
      async ({ sources, destination, error }) => {
        // Arrange
        mockReaderAdapter.findResources.mockResolvedValue(sources);
        const adapter = GeneratorAdapterMockFactory.create({
          getDocumentationPath: destination,
        });
        adapter.getDocumentationPath.mockReturnValueOnce(`./${destination}`);
        mockGeneratorService.autoDetectCicdAdapter.mockReturnValue(adapter);

        // Act
        const result = generateDocumentationUseCase.execute({
          outputFormat: "text",
          source: sources,
          dryRun: false,
          sections: {},
          formatterOptions: { linkFormat: LinkFormat.Auto },
        });

        // Assert
        await expect(result).rejects.toThrow(error);
        expect(
          mockGeneratorService.generateDocumentationForPlatform,
        ).not.toHaveBeenCalled();
      },
    );

    it("successfully generates documentation when adapters are found", async () => {
      const repositoryProviderMock = RepositoryProviderMockFactory.create({
        getPlatformName: "github",
      });

      const generatorAdapterMock = GeneratorAdapterMockFactory.create({
        getPlatformName: "github-actions",
      });

      mockRepositoryService.autoDetectRepositoryProvider.mockResolvedValue(
        repositoryProviderMock,
      );
      mockGeneratorService.autoDetectCicdAdapter.mockReturnValue(
        generatorAdapterMock,
      );
      mockGeneratorService.generateDocumentationForPlatform.mockResolvedValue({
        destination: "/tmp/out/README.md",
        data: undefined,
      });

      const result = await generateDocumentationUseCase.execute({
        outputFormat: "text",
        source: "./action.yml",
        dryRun: false,
        sections: {},
        formatterOptions: {
          linkFormat: LinkFormat.Auto,
        },
      });

      expect(result.success).toBe(true);
      expect(result.destination).toBe("/tmp/out/README.md");
      expect(result.results).toEqual([
        {
          source: "./action.yml",
          success: true,
          destination: "/tmp/out/README.md",
        },
      ]);
      expect(
        mockGeneratorService.generateDocumentationForPlatform,
      ).toHaveBeenCalledWith({
        source: "./action.yml",
        destination: undefined,
        dryRun: false,
        sections: {},
        generatorAdapter: generatorAdapterMock,
        repositoryProvider: repositoryProviderMock,
        formatterOptions: {
          linkFormat: LinkFormat.Auto,
        },
      });
      expect(mockLoggerService.info).toHaveBeenCalled();
    });

    it("throws when source is missing", async () => {
      await expect(
        generateDocumentationUseCase.execute({
          outputFormat: "text",
          source: "",
          dryRun: false,
          sections: {},
          formatterOptions: { linkFormat: LinkFormat.Auto },
        }),
      ).rejects.toThrow("Source manifest file path is required");
    });

    it("throws when source file does not exist", async () => {
      await expect(
        generateDocumentationUseCase.execute({
          outputFormat: "text",
          source: "./no-such-file.yml",
          dryRun: false,
          sections: {},
          formatterOptions: { linkFormat: LinkFormat.Auto },
        }),
      ).rejects.toThrow("Source manifest file does not exist");
    });

    it("throws when provided repository platform is invalid", async () => {
      mockRepositoryService.getSupportedRepositoryPlatforms.mockReturnValue([
        "github",
      ]);

      await expect(
        generateDocumentationUseCase.execute({
          outputFormat: "text",
          source: "./action.yml",
          repository: { platform: "unknown" },
          dryRun: false,
          sections: {},
          formatterOptions: { linkFormat: LinkFormat.Auto },
        }),
      ).rejects.toThrow("Invalid repository platform 'unknown'");
    });

    it("throws when provided cicd platform is invalid", async () => {
      mockGeneratorService.getSupportedCicdPlatforms.mockReturnValue([
        "github-actions",
      ]);

      await expect(
        generateDocumentationUseCase.execute({
          outputFormat: "text",
          source: "./action.yml",
          cicd: { platform: "invalid" },
          dryRun: false,
          sections: {},
          formatterOptions: { linkFormat: LinkFormat.Auto },
        }),
      ).rejects.toThrow("Invalid CI/CD platform 'invalid'");
    });

    it("throws when repository cannot be auto-detected", async () => {
      mockRepositoryService.autoDetectRepositoryProvider.mockResolvedValue(
        undefined,
      );

      // Ensure CI/CD adapter auto-detection succeeds so the repository auto-detect error is the one thrown
      const generatorAdapterMock = GeneratorAdapterMockFactory.create({
        getPlatformName: "github-actions",
      });
      mockGeneratorService.autoDetectCicdAdapter.mockReturnValue(
        generatorAdapterMock,
      );

      await expect(
        generateDocumentationUseCase.execute({
          outputFormat: "text",
          source: "./action.yml",
          dryRun: false,
          sections: {},
          formatterOptions: { linkFormat: LinkFormat.Auto },
        }),
      ).rejects.toThrow(
        "No repository platform could be auto-detected. Please specify one using --repository option.",
      );
    });

    it("throws when cicd adapter cannot be auto-detected", async () => {
      const repositoryProviderMock = RepositoryProviderMockFactory.create({
        getPlatformName: "github",
      });

      mockRepositoryService.autoDetectRepositoryProvider.mockResolvedValue(
        repositoryProviderMock,
      );
      mockGeneratorService.autoDetectCicdAdapter.mockReturnValue(undefined);

      await expect(
        generateDocumentationUseCase.execute({
          outputFormat: "text",
          source: "./action.yml",
          dryRun: false,
          sections: {},
          formatterOptions: { linkFormat: LinkFormat.Auto },
        }),
      ).rejects.toThrow(
        "No CI/CD platform could be auto-detected for source './action.yml'",
      );
    });
  });
});
