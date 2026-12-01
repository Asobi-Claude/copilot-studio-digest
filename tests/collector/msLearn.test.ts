import { describe, expect, it } from "vitest";
import {
  parseMsLearnVersioning,
  parseMsLearnWhatsNew,
} from "../../collector/parsers/msLearn.js";
import type { SourceConfig } from "../../collector/types.js";

const whatsNewSource: SourceConfig = {
  id: "ms-learn-whats-new",
  name: "Microsoft Learn What's New",
  type: "ms-learn-whats-new",
  url: "https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new",
  defaultCategory: "feature",
};

const versioningSource: SourceConfig = {
  id: "ms-learn-versioning",
  name: "Microsoft Learn Released Versions",
  type: "ms-learn-versioning",
  url: "https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication/versioning",
  defaultCategory: "feature",
};

describe("parseMsLearnWhatsNew", () => {
  it("extracts monthly headings and feature entries with absolute Learn URLs", () => {
    const html = `
      <main>
        <h1>What's new in Microsoft Copilot Studio</h1>
        <h2 id="november-2026">November 2026</h2>
        <ul>
          <li>
            <a href="authoring-triggers">Autonomous event triggers</a>: Trigger agents automatically from external events.
          </li>
          <li>
            <a href="/en-us/microsoft-copilot-studio/mcp-tools">MCP tool integration</a> - Connect Model Context Protocol servers directly.
          </li>
        </ul>
      </main>
    `;

    const items = parseMsLearnWhatsNew(html, whatsNewSource);
    expect(items).toHaveLength(2);
    expect(items[0].title).toContain("Autonomous event triggers");
    expect(items[0].url).toBe(
      "https://learn.microsoft.com/en-us/microsoft-copilot-studio/authoring-triggers",
    );
    expect(items[0].defaultCategory).toBe("feature");
    expect(items[0].publishedAt).toMatch(/^2026-11-/);
    expect(items[1].url).toBe(
      "https://learn.microsoft.com/en-us/microsoft-copilot-studio/mcp-tools",
    );
  });
});

describe("parseMsLearnVersioning", () => {
  it("extracts release rows from versioning HTML table", () => {
    const html = `
      <main>
        <h2>Released versions</h2>
        <table>
          <thead>
            <tr><th>Release date</th><th>Version</th><th>Notes</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>2026-11-24</td>
              <td>2026.11.4</td>
              <td>Improved generative orchestration latency and Teams adaptive cards.</td>
            </tr>
          </tbody>
        </table>
      </main>
    `;

    const items = parseMsLearnVersioning(html, versioningSource);
    expect(items).toHaveLength(1);
    expect(items[0].title).toContain("2026.11.4");
    expect(items[0].publishedAt).toMatch(/^2026-11-24/);
    expect(items[0].contentSnippet).toContain("generative orchestration");
  });
});
