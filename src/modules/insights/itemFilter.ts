/** Window-local, exact item filtering using Zotero's native advanced filter.
 * Searches are never saved; collections, tags and library items are not changed.
 */
interface RowState {
  row: any;
  search: string;
  mode: string;
  tags: Set<string>;
  advanced: any;
}

interface Snapshot {
  rows: RowState[];
  root: RowState;
  searchBox: string;
  selected: number[];
  scroll: number | undefined;
}

function capture(row: any): RowState {
  return {
    row,
    search: row.searchText || "",
    mode: row.searchMode,
    tags: new Set(row.tags || []),
    advanced: row.advancedSearch,
  };
}

function restore(state: RowState): void {
  state.row.setSearch(state.search, state.mode);
  state.row.setTags(state.tags);
  state.row.setAdvancedSearch(state.advanced);
}

export class AuthorItemFilter {
  private snapshot: Snapshot | null = null;
  private banner: HTMLElement | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private changing = false;
  private unsubscribe: (() => void) | null = null;
  private active = false;
  private listeners = new Set<(active: boolean) => void>();

  constructor(private win: _ZoteroTypes.MainWindow) {}

  get isActive(): boolean {
    return this.active;
  }

  subscribe(listener: (active: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.active);
    return () => this.listeners.delete(listener);
  }

  private setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    for (const listener of this.listeners) {
      try {
        listener(active);
      } catch (error) {
        this.log(error);
      }
    }
  }

  private serial<T>(action: () => Promise<T>): Promise<T> {
    const next = this.queue.then(action);
    this.queue = next.catch(() => {});
    return next;
  }

  apply(libraryID: number, itemIDs: number[], author: string): Promise<number> {
    return this.serial(async () => {
      const pane = (this.win as any).ZoteroPane;
      const items = [...new Set(itemIDs)]
        .filter((id) => Number.isSafeInteger(id) && id > 0)
        .map((id) => Zotero.Items.get(id))
        .filter(
          (item): item is Zotero.Item =>
            !!item &&
            item.libraryID === libraryID &&
            !item.deleted &&
            item.isRegularItem(),
        );
      if (!items.length)
        throw new Error("No available papers for this author.");
      const cv = pane.collectionsView;
      const root = cv.getRow(cv.getRowIndexByID("L" + libraryID));
      if (!root?.setAdvancedSearch || !pane.itemsView?.refresh) {
        throw new Error(
          "This installation does not provide native item filtering.",
        );
      }
      // An unsaved OR search matches exactly the graph's item keys, never names.
      const search = new Zotero.Search({ libraryID });
      search.addCondition("joinMode", "any");
      for (const item of items) search.addCondition("key", "is", item.key);

      if (this.snapshot && this.snapshot.root.row !== root)
        await this.clearNow(false);
      if (!this.snapshot) {
        const rows = pane.getCollectionTreeRows?.() || [
          pane.getCollectionTreeRow(),
        ];
        const box = this.win.document.getElementById("zotero-tb-search") as any;
        this.snapshot = {
          rows: rows.filter(Boolean).map(capture),
          root: capture(root),
          searchBox: box?.value || "",
          selected: pane.getSelectedItems(true) || [],
          scroll: pane.itemsView.tree?.getFirstVisibleRow?.(),
        };
        const onSelect = () => {
          // Navigation cancels the filter without taking the user back.
          if (!this.changing) void this.clear(false).catch((e) => this.log(e));
        };
        cv.onSelect?.addListener(onSelect);
        this.unsubscribe = () => cv.onSelect?.removeListener?.(onSelect);
      }
      this.changing = true;
      try {
        (this.win as any).Zotero_Tabs?.select?.("zotero-pane");
        await cv.selectLibrary(libraryID);
        await pane.itemsView.waitForLoad?.();
        root.setSearch("");
        root.setTags(new Set());
        root.setAdvancedSearch(search);
        const box = this.win.document.getElementById("zotero-tb-search") as any;
        if (box) box.value = "";
        await pane.itemsView.refresh();
        await pane.itemsView.waitForLoad?.();
        this.showBanner(author, items.length);
        this.setActive(true);
        return items.length;
      } catch (e) {
        await this.clearNow(true);
        throw e;
      } finally {
        this.changing = false;
      }
    });
  }

  clear(restoreView = true): Promise<void> {
    return this.serial(() => this.clearNow(restoreView));
  }

  private async clearNow(restoreView: boolean): Promise<void> {
    const saved = this.snapshot;
    this.snapshot = null;
    this.setActive(false);
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.banner?.remove();
    this.banner = null;
    if (!saved) return;
    restore(saved.root);
    const pane = (this.win as any).ZoteroPane;
    if ((this.win as any).closed) return;
    if (!restoreView) {
      // Re-entering the library root may already have rendered the old filter.
      const rows = pane.getCollectionTreeRows?.() || [];
      if (rows.includes(saved.root.row)) {
        await pane.itemsView.refresh();
        await pane.itemsView.waitForLoad?.();
      }
      return;
    }
    const cv = pane.collectionsView;
    const first = saved.rows[0];
    if (first) {
      await cv.selectByID(first.row.id);
      // Restore a multi-collection selection in one selection event.
      if (saved.rows.length > 1) {
        cv.selection.selectEventsSuppressed = true;
        let changed = false;
        try {
          for (const state of saved.rows.slice(1)) {
            const index = cv.getRowIndexByID(state.row.id);
            if (index !== false && !cv.selection.isSelected(index)) {
              cv.selection.toggleSelect(index);
              changed = true;
            }
          }
        } finally {
          const selected = changed ? cv.waitForSelect() : Promise.resolve();
          cv.selection.selectEventsSuppressed = false;
          await selected;
        }
      }
    }
    for (const state of saved.rows) restore(state);
    const box = this.win.document.getElementById("zotero-tb-search") as any;
    if (box) box.value = saved.searchBox;
    await pane.itemsView.refresh();
    await pane.itemsView.waitForLoad?.();
    if (saved.selected.length) await pane.itemsView.selectItems(saved.selected);
    if (saved.scroll !== undefined)
      pane.itemsView.tree?.scrollToRow?.(saved.scroll);
  }

  private showBanner(author: string, count: number): void {
    this.banner?.remove();
    const doc = this.win.document;
    const anchor = doc.getElementById("zotero-items-pane");
    if (!anchor?.parentElement)
      throw new Error("Could not find the Zotero item list.");
    const bar = doc.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "div",
    ) as HTMLElement;
    bar.id = "authorfocus-item-filter";
    bar.setAttribute("role", "status");
    bar.style.cssText =
      "display:flex;align-items:center;gap:12px;padding:6px 10px;flex-shrink:0;background:var(--material-toolbar,Canvas);color:var(--fill-primary,CanvasText);border-bottom:1px solid GrayText;font:menu";
    const label = doc.createElementNS("http://www.w3.org/1999/xhtml", "span");
    label.textContent = `Bibliometero Focus: ${author} · ${count} papers`;
    bar.append(label);
    anchor.parentElement.insertBefore(bar, anchor);
    this.banner = bar;
  }

  private log(error: unknown): void {
    ztoolkit.log("[Bibliometero Focus] Item filter failed", error);
  }
}

const filters = new WeakMap<_ZoteroTypes.MainWindow, AuthorItemFilter>();
export function authorItemFilter(
  win: _ZoteroTypes.MainWindow,
): AuthorItemFilter {
  let filter = filters.get(win);
  if (!filter) {
    filter = new AuthorItemFilter(win);
    filters.set(win, filter);
  }
  return filter;
}

export async function clearAuthorItemFilter(
  win: _ZoteroTypes.MainWindow,
): Promise<void> {
  await filters
    .get(win)
    ?.clear()
    .catch((e) => ztoolkit.log("[Bibliometero Focus] Restore failed", e));
}
