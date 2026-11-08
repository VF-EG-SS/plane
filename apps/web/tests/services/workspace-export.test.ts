import { describe, expect, it, vi } from "vitest";
import type { TBaseIssue, TIssuesResponse } from "@plane/types";
import { WorkspaceService } from "../../core/services/workspace.service";

vi.mock("@plane/constants", () => ({ API_BASE_URL: "" }));
vi.mock("@/services/api.service", () => ({ APIService: vi.fn() }));

const issue = (index: number): TBaseIssue => ({
  id: `issue-${index}`,
  sequence_id: index,
  name: `Work item ${index}`,
  sort_order: index,
  state_id: "todo",
  priority: "high",
  label_ids: ["bug"],
  assignee_ids: [],
  estimate_point: null,
  sub_issues_count: 0,
  attachment_count: 0,
  link_count: 0,
  project_id: "vodafone",
  parent_id: null,
  cycle_id: null,
  module_ids: [],
  type_id: null,
  created_at: "2026-11-08T00:00:00Z",
  updated_at: "2026-11-08T00:00:00Z",
  start_date: null,
  target_date: null,
  completed_at: null,
  archived_at: null,
  created_by: "user",
  updated_by: "user",
  is_draft: false,
});

const page = (results: TBaseIssue[], nextCursor?: string): TIssuesResponse => ({
  results,
  grouped_by: "",
  next_cursor: nextCursor ?? "",
  prev_cursor: "",
  next_page_results: Boolean(nextCursor),
  prev_page_results: false,
  total_count: results.length,
  count: results.length,
  total_pages: 1,
  extra_stats: null,
  total_results: results.length,
});

describe("workspace work item export", () => {
  it("fetches all 150 filtered matches independently of the loaded page, preserving filter and view scope", async () => {
    const service = new WorkspaceService();
    const items = Array.from({ length: 150 }, (_, index) => issue(index));
    const getPage = vi.spyOn(service, "getViewIssues").mockResolvedValue(page(items));
    const params = {
      filters: JSON.stringify({ label: { in: ["bug"] } }),
      assignees: "user",
      order_by: "-created_at",
      sub_issue: false,
      cursor: "100:3:0",
      per_page: "100",
      group_by: "state",
      sub_group_by: "priority",
    };
    const original = { ...params };

    expect(await service.getAllViewIssues("vodafone", params)).toEqual(items);
    expect(getPage).toHaveBeenCalledExactlyOnceWith("vodafone", {
      filters: params.filters,
      assignees: "user",
      order_by: "-created_at",
      sub_issue: false,
      per_page: "1000",
    });
    expect(params).toEqual(original);
  });

  it("exports more than the API page limit by following every cursor with the same filters", async () => {
    const service = new WorkspaceService();
    const items = Array.from({ length: 2150 }, (_, index) => issue(index));
    const getPage = vi
      .spyOn(service, "getViewIssues")
      .mockResolvedValueOnce(page(items.slice(0, 1000), "1000:1:0"))
      .mockResolvedValueOnce(page(items.slice(1000, 2000), "1000:2:0"))
      .mockResolvedValueOnce(page(items.slice(2000)));
    const params = { filters: '{"and":[]}', created_by: "user", order_by: "-created_at" };

    expect(await service.getAllViewIssues("vodafone", params)).toEqual(items);
    expect(getPage.mock.calls).toEqual([
      ["vodafone", { ...params, per_page: "1000" }],
      ["vodafone", { ...params, per_page: "1000", cursor: "1000:1:0" }],
      ["vodafone", { ...params, per_page: "1000", cursor: "1000:2:0" }],
    ]);
  });

  it("returns no rows when no work items match", async () => {
    const service = new WorkspaceService();
    vi.spyOn(service, "getViewIssues").mockResolvedValue(page([]));
    expect(await service.getAllViewIssues("vodafone", {})).toEqual([]);
  });

  it("does not return a partial export if a later request fails", async () => {
    const service = new WorkspaceService();
    vi.spyOn(service, "getViewIssues")
      .mockResolvedValueOnce(page([issue(1)], "1000:1:0"))
      .mockRejectedValueOnce(new Error("Connection failed"));
    await expect(service.getAllViewIssues("vodafone", {})).rejects.toThrow("Connection failed");
  });

  it("deduplicates work items that move between pages during export", async () => {
    const service = new WorkspaceService();
    vi.spyOn(service, "getViewIssues")
      .mockResolvedValueOnce(page([issue(1), issue(2)], "1000:1:0"))
      .mockResolvedValueOnce(page([issue(2), issue(3)]));
    expect(await service.getAllViewIssues("vodafone", {})).toEqual([issue(1), issue(2), issue(3)]);
  });

  it("rejects repeated cursors instead of looping forever", async () => {
    const service = new WorkspaceService();
    const getPage = vi.spyOn(service, "getViewIssues").mockResolvedValue(page([issue(1)], "1000:1:0"));
    await expect(service.getAllViewIssues("vodafone", {})).rejects.toThrow("Could not fetch all work items");
    expect(getPage).toHaveBeenCalledTimes(2);
  });

  it("rejects grouped responses rather than exporting incomplete data", async () => {
    const service = new WorkspaceService();
    vi.spyOn(service, "getViewIssues").mockResolvedValue({ ...page([]), results: {} });
    await expect(service.getAllViewIssues("vodafone", {})).rejects.toThrow("Expected ungrouped work items");
  });
});
