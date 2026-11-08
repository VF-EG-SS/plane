import { autorun, toJS } from "mobx";
import { describe, expect, it, vi } from "vitest";
import type { TWorkItemFilterExpression } from "@plane/types";
import type { IIssueRootStore } from "../../core/store/issue/root.store";
import { WorkspaceIssuesFilter } from "../../core/store/issue/workspace/filter.store";

vi.mock("@/services/workspace.service", () => ({ WorkspaceService: vi.fn() }));

const expression: TWorkItemFilterExpression = {
  and: [{ priority__in: "urgent" }, { label_id__in: "bug" }],
};

describe("workspace chart filter initialization", () => {
  const createStore = () => {
    const fetch = vi.fn();
    const root = {
      globalViewId: "all-issues",
      workspaceIssues: { fetchIssuesWithExistingPagination: fetch },
    } as unknown as IIssueRootStore;
    return { store: new WorkspaceIssuesFilter(root), fetch };
  };

  it("publishes chart filters atomically on a cold load without triggering an extra issue request", async () => {
    const { store, fetch } = createStore();
    const observed: unknown[] = [];
    const dispose = autorun(() => {
      const filters = store.filters["all-issues"];
      if (filters) observed.push(toJS(filters.richFilters));
    });
    try {
      await store.fetchFilters("vodafone", "all-issues", expression);
      expect(observed).toEqual([expression]);
      expect(store.getAppliedFilters("all-issues")?.filters).toBe(JSON.stringify(expression));
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      dispose();
    }
  });

  it("replaces prior chart filters on the next navigation and clears them for an ordinary visit", async () => {
    const { store } = createStore();
    await store.fetchFilters("vodafone", "all-issues", expression);
    const next: TWorkItemFilterExpression = { priority__in: "low" };
    await store.fetchFilters("vodafone", "all-issues", next);
    expect(toJS(store.filters["all-issues"].richFilters)).toEqual(next);
    await store.fetchFilters("vodafone", "all-issues");
    expect(store.getAppliedFilters("all-issues")?.filters).toBe("{}");
  });

  it("keeps route filters when a saved view finishes loading later", async () => {
    const { store } = createStore();
    let resolveView!: (value: { rich_filters: TWorkItemFilterExpression }) => void;
    store.issueFilterService.getViewDetails = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveView = resolve;
        })
    );
    const loading = store.fetchFilters("vodafone", "saved-view", expression);
    expect(store.filters["saved-view"]).toBeUndefined();
    resolveView({ rich_filters: { priority__in: "low" } });
    await loading;
    expect(toJS(store.filters["saved-view"].richFilters)).toEqual(expression);
  });
});
