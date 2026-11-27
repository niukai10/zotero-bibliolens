import { assert } from "chai";
import { AuthorItemFilter } from "../src/modules/insights/itemFilter";

class Row {
  searchText = "";
  searchMode = "fields";
  tags = new Set<string>();
  advancedSearch: any;
  constructor(public id: string) {}
  setSearch(text: string, mode = "search") {
    this.searchText = text;
    this.searchMode = mode;
  }
  setTags(tags: Set<string>) {
    this.tags = new Set(tags);
  }
  setAdvancedSearch(search: any) {
    this.advancedSearch = search;
  }
}
class Search {
  conditions: any[] = [];
  libraryID: number;
  constructor({ libraryID }: any) {
    this.libraryID = libraryID;
  }
  addCondition(...condition: any[]) {
    this.conditions.push(condition);
  }
}
function fixture() {
  const root = new Row("L1");
  root.searchText = "root search";
  root.tags.add("root tag");
  root.advancedSearch = { previous: true };
  const collection = new Row("C2");
  collection.searchText = "original search";
  collection.tags.add("collection tag");
  const other = new Row("C3");
  const rows = [root, collection, other];
  let current = collection;
  const listeners = new Set<() => void>();
  const nodes: any[] = [];
  const parent = {
    insertBefore(node: any) {
      nodes.push(node);
    },
  };
  const box = { value: "original search" };
  let selected = [91];
  let scrolled: number | undefined;
  let failRefresh = false;
  const cv = {
    getRowIndexByID: (id: string) => rows.findIndex((r) => r.id === id),
    getRow: (index: number) => rows[index],
    onSelect: {
      addListener: (fn: () => void) => listeners.add(fn),
      removeListener: (fn: () => void) => listeners.delete(fn),
    },
    async selectLibrary() {
      current = root;
      for (const fn of listeners) fn();
    },
    async selectByID(id: string) {
      current = rows.find((r) => r.id === id)!;
      for (const fn of listeners) fn();
    },
  };
  const pane = {
    collectionsView: cv,
    getCollectionTreeRows: () => [current],
    getSelectedItems: () => selected,
    itemsView: {
      async refresh() {
        if (failRefresh) {
          failRefresh = false;
          throw new Error("refresh failed");
        }
      },
      async waitForLoad() {},
      async selectItems(ids: number[]) {
        selected = ids;
      },
      tree: {
        getFirstVisibleRow: () => 7,
        scrollToRow: (row: number) => {
          scrolled = row;
        },
      },
    },
  };
  const win: any = {
    ZoteroPane: pane,
    Zotero_Tabs: { select() {} },
    document: {
      getElementById: (id: string) =>
        id === "zotero-tb-search" ? box : { parentElement: parent },
      createElementNS: () => ({
        style: {},
        setAttribute() {},
        addEventListener() {},
        append() {},
        remove() {
          this.removed = true;
        },
      }),
    },
  };
  const items = new Map(
    [1, 2, 3, 4, 5].map((id) => [
      id,
      {
        id,
        key: `KEY0000${id}`,
        libraryID: id === 3 ? 2 : 1,
        deleted: id === 4,
        isRegularItem: () => id !== 5,
      },
    ]),
  );
  (globalThis as any).Zotero = {
    Search,
    Items: { get: (id: number) => items.get(id) },
  };
  (globalThis as any).ztoolkit = { log() {} };
  return {
    filter: new AuthorItemFilter(win),
    root,
    collection,
    other,
    pane,
    box,
    nodes,
    listeners,
    current: () => current,
    scroll: () => scrolled,
    fail: () => {
      failRefresh = true;
    },
  };
}

describe("author item filter", function () {
  let originalZotero: any;
  let originalToolkit: any;

  beforeEach(function () {
    originalZotero = (globalThis as any).Zotero;
    originalToolkit = (globalThis as any).ztoolkit;
  });

  afterEach(function () {
    (globalThis as any).Zotero = originalZotero;
    (globalThis as any).ztoolkit = originalToolkit;
  });

  it("notifies toolbar subscribers when filtering starts and clears", async function () {
    const f = fixture();
    const states: boolean[] = [];
    const unsubscribe = f.filter.subscribe((active) => states.push(active));
    assert.isFalse(f.filter.isActive);
    await f.filter.apply(1, [1], "First");
    assert.isTrue(f.filter.isActive);
    await f.filter.apply(1, [2], "Second");
    assert.deepEqual(states, [false, true]);
    await f.filter.clear();
    assert.isFalse(f.filter.isActive);
    assert.deepEqual(states, [false, true, false]);
    unsubscribe();
    await f.filter.apply(1, [1], "First");
    await f.filter.clear();
    assert.deepEqual(states, [false, true, false]);
  });

  it("filters by exact keys, deduplicating and excluding missing, deleted, child and other-library items", async function () {
    const f = fixture();
    assert.equal(
      await f.filter.apply(1, [1, 1, 2, 3, 4, 5, 99, NaN, -1], "Author"),
      2,
    );
    assert.equal(f.current(), f.root);
    assert.deepEqual(f.root.advancedSearch.conditions, [
      ["joinMode", "any"],
      ["key", "is", "KEY00001"],
      ["key", "is", "KEY00002"],
    ]);
    assert.equal(f.root.advancedSearch.libraryID, 1);
    assert.equal(f.root.searchText, "");
    assert.equal(f.root.tags.size, 0);
    assert.equal(f.box.value, "");
    assert.equal(f.nodes.length, 1);
    await f.filter.clear();
  });

  it("restores the original collection, search, tags, advanced filter, selection and scroll", async function () {
    const f = fixture();
    await f.filter.apply(1, [1], "Author");
    await f.filter.clear();
    assert.equal(f.current(), f.collection);
    assert.equal(f.collection.searchText, "original search");
    assert.sameMembers([...f.collection.tags], ["collection tag"]);
    assert.equal(f.root.searchText, "root search");
    assert.deepEqual(f.root.advancedSearch, { previous: true });
    assert.sameMembers([...f.root.tags], ["root tag"]);
    assert.equal(f.box.value, "original search");
    assert.deepEqual(f.pane.getSelectedItems(), [91]);
    assert.equal(f.scroll(), 7);
    assert.isTrue(f.nodes[0].removed);
    assert.equal(f.listeners.size, 0);
  });

  it("replaces an author filter while keeping the initial view for restoration", async function () {
    const f = fixture();
    await f.filter.apply(1, [1], "First");
    await f.filter.apply(1, [2], "Second");
    assert.deepEqual(f.root.advancedSearch.conditions[1], [
      "key",
      "is",
      "KEY00002",
    ]);
    await f.filter.clear();
    assert.equal(f.current(), f.collection);
    assert.equal(f.box.value, "original search");
  });

  it("leaves an active filter intact when a new author has no usable items", async function () {
    const f = fixture();
    await f.filter.apply(1, [1], "First");
    try {
      await f.filter.apply(1, [99], "Missing");
      assert.fail("Expected failure");
    } catch (e) {
      assert.include(String(e), "No available papers");
    }
    assert.deepEqual(f.root.advancedSearch.conditions[1], [
      "key",
      "is",
      "KEY00001",
    ]);
    await f.filter.clear();
  });

  it("rolls back the original view when applying the native filter fails", async function () {
    const f = fixture();
    f.fail();
    try {
      await f.filter.apply(1, [1], "Author");
      assert.fail("Expected failure");
    } catch (e) {
      assert.include(String(e), "refresh failed");
    }
    assert.equal(f.current(), f.collection);
    assert.equal(f.box.value, "original search");
    assert.deepEqual(f.root.advancedSearch, { previous: true });
    assert.equal(f.listeners.size, 0);
  });

  it("cancels on manual collection navigation without taking the user back", async function () {
    const f = fixture();
    await f.filter.apply(1, [1], "Author");
    await f.pane.collectionsView.selectByID("C3");
    await f.filter.clear(false);
    assert.equal(f.current(), f.other);
    assert.deepEqual(f.root.advancedSearch, { previous: true });
    assert.isTrue(f.nodes[0].removed);
  });

  it("serializes a clear requested while filtering is still in progress", async function () {
    const f = fixture();
    await Promise.all([f.filter.apply(1, [1], "Author"), f.filter.clear()]);
    assert.equal(f.current(), f.collection);
    assert.deepEqual(f.root.advancedSearch, { previous: true });
    assert.isTrue(f.nodes[0].removed);
  });
});
