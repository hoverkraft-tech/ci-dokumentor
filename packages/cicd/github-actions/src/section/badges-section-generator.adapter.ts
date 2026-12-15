import { join } from "node:path";
import {
  FILE_READER_ADAPTER_IDENTIFIER,
  type FormatterAdapter,
  ReadableContent,
  type ReaderAdapter,
  type RepositoryInfo,
  type RepositoryProvider,
  type SectionGenerationPayload,
  type SectionGeneratorAdapter,
  SectionIdentifier,
  type SectionOptions,
} from "@ci-dokumentor/core";
import { inject, injectable } from "inversify";
import type { GitHubActionsManifest } from "../github-actions-parser.js";
import { GitHubActionsSectionGeneratorAdapter } from "./github-actions-section-generator.adapter.js";

const BADGES_FILE = ".github/readme-badges.json";

type Badge = { label: string; url: string };
type LinkedBadge = { url?: string; badge: Badge };

export interface BadgesSectionOptions extends SectionOptions {
  extraBadges?: string;
}

@injectable()
export class BadgesSectionGenerator
  extends GitHubActionsSectionGeneratorAdapter
  implements
    SectionGeneratorAdapter<GitHubActionsManifest, BadgesSectionOptions>
{
  private extraBadges?: LinkedBadge[];

  constructor(
    @inject(FILE_READER_ADAPTER_IDENTIFIER)
    private readonly reader: ReaderAdapter,
  ) {
    super();
  }

  getSectionIdentifier(): SectionIdentifier {
    return SectionIdentifier.Badges;
  }

  override getSectionOptions() {
    return {
      extraBadges: {
        flags: "--extra-badges <badges>",
        description: `JSON array of extra badges. Overrides ${BADGES_FILE}. Use [] for built-in badges only.`,
      },
    };
  }

  override setSectionOptions({
    extraBadges,
  }: Partial<BadgesSectionOptions>): void {
    this.extraBadges = extraBadges
      ? this.parseBadges(extraBadges, "--extra-badges")
      : undefined;
  }

  async generateSection({
    formatterAdapter,
    manifest,
    repositoryProvider,
  }: SectionGenerationPayload<
    GitHubActionsManifest | RepositoryInfo
  >): Promise<ReadableContent> {
    const linkedBadges = await this.getAllBadges(manifest, repositoryProvider);
    return this.formatBadgeCollection(linkedBadges, formatterAdapter);
  }

  private async getAllBadges(
    manifest: GitHubActionsManifest | RepositoryInfo,
    repositoryProvider: RepositoryProvider,
  ): Promise<LinkedBadge[]> {
    const extras =
      this.extraBadges ?? (await this.readBadgeFile(repositoryProvider));
    return [
      ...(await this.getDistributionBadges(manifest, repositoryProvider)),
      ...(await this.getComplianceBadges(repositoryProvider)),
      ...(await this.getCommunityBadges(repositoryProvider)),
      ...extras,
    ];
  }

  private async readBadgeFile(
    provider: RepositoryProvider,
  ): Promise<LinkedBadge[]> {
    const { rootDir } = await provider.getRepositoryInfo();
    const path = join(rootDir, BADGES_FILE);
    if (!this.reader.resourceExists(path)) {
      return [];
    }

    const content = await this.reader.readResource(path);
    return this.parseBadges(content.toString(), BADGES_FILE);
  }

  private parseBadges(json: string, source: string): LinkedBadge[] {
    let entries: unknown;
    try {
      entries = JSON.parse(json);
    } catch (error) {
      throw new Error(`Invalid JSON in ${source}. Expected a badge array.`, {
        cause: error,
      });
    }

    if (!Array.isArray(entries)) {
      throw new Error(`${source} must be a JSON array of badge objects.`);
    }

    return entries.map((entry, index) => {
      const { label, url, linkUrl } = entry ?? {};
      const location = `${source}[${index}]`;
      if (typeof label !== "string" || !label.trim()) {
        throw new Error(`${location}.label must be a non-empty string.`);
      }
      if (typeof url !== "string" || !url.trim()) {
        throw new Error(`${location}.url must be a non-empty string.`);
      }
      if (linkUrl !== undefined && typeof linkUrl !== "string") {
        throw new Error(`${location}.linkUrl must be a string.`);
      }

      return { url: linkUrl, badge: { label, url } };
    });
  }

  private async getDistributionBadges(
    manifest: GitHubActionsManifest | RepositoryInfo,
    repositoryProvider: RepositoryProvider,
  ): Promise<LinkedBadge[]> {
    const repositoryInfo = await repositoryProvider.getRepositoryInfo();

    const actionName = manifest.name.toLowerCase().replace(/[\s()]+/g, "-");
    const badges = [
      {
        url: `${repositoryInfo.url}/releases`,
        badge: {
          label: "Release",
          url: `https://img.shields.io/github/v/release/${repositoryInfo.fullName}`,
        },
      },
    ];

    if (this.isGitHubAction(manifest)) {
      const badgeName = `Marketplace-${actionName.replace(/-/g, "--")}`;
      badges.unshift({
        url: `https://github.com/marketplace/actions/${actionName}`,
        badge: {
          label: "Marketplace",
          url: `https://img.shields.io/badge/${badgeName}-blue?logo=github-actions`,
        },
      });
    }

    return badges;
  }

  private async getComplianceBadges(
    repositoryProvider: RepositoryProvider,
  ): Promise<LinkedBadge[]> {
    const license = await repositoryProvider.getLicense();
    if (!license) {
      return [];
    }

    const repositoryInfo = await repositoryProvider.getRepositoryInfo();
    const badgeUrl = `https://img.shields.io/github/license/${repositoryInfo.fullName}`;

    return [
      {
        url: license.url ?? badgeUrl,
        badge: {
          label: "License",
          url: badgeUrl,
        },
      },
    ];
  }

  private async getCommunityBadges(
    repositoryProvider: RepositoryProvider,
  ): Promise<LinkedBadge[]> {
    const repositoryInfo = await repositoryProvider.getRepositoryInfo();

    const badges: LinkedBadge[] = [
      {
        url: `https://img.shields.io/github/stars/${repositoryInfo.fullName}?style=social`,
        badge: {
          label: "Stars",
          url: `https://img.shields.io/github/stars/${repositoryInfo.fullName}?style=social`,
        },
      },
    ];

    const contributing = await repositoryProvider.getContributing();
    if (contributing) {
      badges.push({
        url: contributing.url,
        badge: {
          label: "PRs Welcome",
          url: "https://img.shields.io/badge/PRs-welcome-brightgreen.svg",
        },
      });
    }

    return badges;
  }

  private formatBadgeCollection(
    linkedBadges: LinkedBadge[],
    formatterAdapter: FormatterAdapter,
  ): ReadableContent {
    if (linkedBadges.length === 0) {
      return ReadableContent.empty();
    }

    let badgesCollectionContent = ReadableContent.empty();

    linkedBadges.forEach((linkedBadge) => {
      let badgeContent = formatterAdapter.badge(
        new ReadableContent(linkedBadge.badge.label),
        new ReadableContent(linkedBadge.badge.url),
      );
      if (linkedBadge.url) {
        badgeContent = formatterAdapter.link(
          badgeContent,
          new ReadableContent(linkedBadge.url),
        );
      }
      badgesCollectionContent = badgesCollectionContent.append(
        badgeContent,
        formatterAdapter.lineBreak(),
      );
    });

    return badgesCollectionContent;
  }
}
