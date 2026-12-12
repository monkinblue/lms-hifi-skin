import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  FolderOpen,
  ListPlus,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import type { XmlBrowserItem, XmlBrowserPage } from '@/lms/types';
import { useLms } from '@/state';

interface BreadcrumbEntry {
  title: string;
  page: XmlBrowserPage;
}

const PAGE_LIMIT = 50;

export const RadioAppsSection: React.FC = () => {
  const {
    isDemoMode,
    activePlayerId,
    getAppsAndRadios,
    browseXmlBrowser,
    executeXmlBrowserAction,
  } = useLms();

  const [rootItems, setRootItems] = useState<XmlBrowserItem[]>([]);
  const [stack, setStack] = useState<BreadcrumbEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerms, setSearchTerms] = useState<Record<string, string>>({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const loadRoot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await getAppsAndRadios();
      setRootItems(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [getAppsAndRadios]);

  useEffect(() => {
    setStack([]);
    void loadRoot();
  }, [loadRoot, isDemoMode, activePlayerId]);

  const currentEntry = stack.length > 0 ? stack[stack.length - 1] : null;
  const currentPage = currentEntry?.page ?? null;

  const openItem = async (item: XmlBrowserItem, searchTerm?: string) => {
    setBusyItemId(item.id);
    setError(null);
    try {
      const result = await executeXmlBrowserAction(item, 'go', searchTerm);
      if (result) {
        const title = searchTerm ? `${item.name}: "${searchTerm}"` : result.title || item.name;
        setStack((prev) => [...prev, { title, page: result }]);
      } else if (item.hasItems) {
        const page = await browseXmlBrowser(item.cmd, {
          itemId: item.id,
          searchTerm,
          start: 0,
          limit: PAGE_LIMIT,
        });
        setStack((prev) => [...prev, { title: page.title || item.name, page }]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyItemId(null);
    }
  };

  const playOrQueueItem = async (
    item: XmlBrowserItem,
    action: 'play' | 'add' | 'insert',
  ) => {
    setBusyItemId(item.id);
    setError(null);
    try {
      await executeXmlBrowserAction(item, action);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyItemId(null);
    }
  };

  const handleLoadMore = async () => {
    if (!currentPage || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const nextPage = await browseXmlBrowser(currentPage.cmd, {
        itemId: currentPage.itemId,
        searchTerm: currentPage.searchTerm,
        start: currentPage.items.length,
        limit: PAGE_LIMIT,
      });
      setStack((prev) => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        const top = next[next.length - 1];
        const existingIds = new Set(top.page.items.map((i) => `${i.cmd}:${i.id}:${i.name}`));
        const appended = nextPage.items.filter(
          (i) => !existingIds.has(`${i.cmd}:${i.id}:${i.name}`),
        );
        next[next.length - 1] = {
          ...top,
          page: {
            ...top.page,
            items: [...top.page.items, ...appended],
            total: Math.max(top.page.total, nextPage.total),
          },
        };
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const navigateBreadcrumb = (index: number) => {
    if (index < 0) {
      setStack([]);
    } else {
      setStack((prev) => prev.slice(0, index + 1));
    }
  };

  const visibleItems = currentPage ? currentPage.items : rootItems;

  return (
    <div className="flex flex-col gap-3">
      {/* Tuner Navigation & Breadcrumb Strip */}
      <div className="hifi-panel-recessed flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1 text-xs">
          {stack.length > 0 && (
            <button
              type="button"
              onClick={() => setStack((prev) => prev.slice(0, -1))}
              className="hifi-btn mr-1 min-h-[1.9rem] px-2 text-[11px] font-semibold uppercase"
              aria-label="Go back one level"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigateBreadcrumb(-1)}
            className={`hifi-engraved rounded px-1.5 py-0.5 text-xs font-bold tracking-wider uppercase focus-visible:outline-2 focus-visible:outline-offset-2 ${
              stack.length === 0
                ? 'text-[var(--hifi-text)]'
                : 'text-[var(--hifi-text-muted)] hover:text-[var(--hifi-text)]'
            }`}
          >
            TUNER &amp; APPS
          </button>

          {stack.map((crumb, idx) => (
            <React.Fragment key={`${crumb.title}-${idx}`}>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-[var(--hifi-text-muted)]"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => navigateBreadcrumb(idx)}
                className={`max-w-[14rem] truncate rounded px-1.5 py-0.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  idx === stack.length - 1
                    ? 'text-[var(--hifi-text)]'
                    : 'text-[var(--hifi-text-muted)] hover:text-[var(--hifi-text)]'
                }`}
              >
                {crumb.title}
              </button>
            </React.Fragment>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (stack.length === 0) {
              void loadRoot();
            } else if (currentPage) {
              setLoading(true);
              void browseXmlBrowser(currentPage.cmd, {
                itemId: currentPage.itemId,
                searchTerm: currentPage.searchTerm,
                start: 0,
                limit: PAGE_LIMIT,
              })
                .then((refreshed) => {
                  setStack((prev) => {
                    if (prev.length === 0) return prev;
                    const next = [...prev];
                    next[next.length - 1] = { ...next[next.length - 1], page: refreshed };
                    return next;
                  });
                })
                .catch((err) => setError(err instanceof Error ? err.message : String(err)))
                .finally(() => setLoading(false));
            }
          }}
          disabled={loading}
          className="hifi-btn min-h-[1.9rem] px-2.5 text-[11px] font-semibold uppercase"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="hifi-glass-bay rounded-md border border-red-500/60 px-3 py-2 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      {loading && visibleItems.length === 0 ? (
        <div className="hifi-panel-recessed rounded-md p-6 text-center text-xs text-[var(--hifi-text-muted)]">
          Scanning LMS tuner plugins &amp; XMLBrowser stations...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="hifi-panel-recessed rounded-md p-6 text-center text-xs text-[var(--hifi-text-muted)]">
          No tuner stations or plugin items returned at this level.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {visibleItems.map((item, idx) => {
            const itemKey = `${item.cmd}-${item.id}-${idx}`;
            const canPlay = Boolean(
              item.isAudio ||
                item.actions?.play ||
                item.goAction === 'play' ||
                item.style === 'itemplay',
            );
            const canAdd = Boolean(canPlay || item.actions?.add);
            const canOpen = Boolean(
              !item.isSearch &&
                (item.hasItems ||
                  item.kind === 'app' ||
                  item.kind === 'radio' ||
                  (item.actions?.go && item.goAction !== 'play')),
            );
            const isBusy = busyItemId === item.id;
            const searchValue = searchTerms[itemKey] ?? '';

            return (
              <li
                key={itemKey}
                className="hifi-panel-recessed flex flex-col gap-2 rounded-md p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {item.icon ? (
                      <img
                        src={item.icon}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded border border-[var(--hifi-border)] bg-black/20 object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[var(--hifi-border)] bg-black/10"
                        aria-hidden="true"
                      >
                        {item.isSearch ? (
                          <Search className="h-4 w-4 text-[var(--hifi-lamp-text)]" />
                        ) : item.kind === 'app' ? (
                          <Sparkles className="h-4 w-4 text-[var(--hifi-lamp-text)]" />
                        ) : item.hasItems ? (
                          <FolderOpen className="h-4 w-4 text-[var(--hifi-text-muted)]" />
                        ) : (
                          <Radio className="h-4 w-4 text-[var(--hifi-lamp-text)]" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canOpen ? (
                          <button
                            type="button"
                            onClick={() => void openItem(item)}
                            disabled={isBusy}
                            className="truncate text-left text-sm font-semibold text-[var(--hifi-text)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                          >
                            {item.name}
                          </button>
                        ) : canPlay && !item.isSearch ? (
                          <button
                            type="button"
                            onClick={() => void playOrQueueItem(item, 'play')}
                            disabled={isBusy}
                            className="truncate text-left text-sm font-semibold text-[var(--hifi-text)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                          >
                            {item.name}
                          </button>
                        ) : (
                          <span className="truncate text-sm font-semibold text-[var(--hifi-text)]">
                            {item.name}
                          </span>
                        )}

                        {stack.length === 0 && (
                          <span className="hifi-badge hifi-mono px-1.5 py-0.5 text-[9px] uppercase">
                            {item.kind === 'app' ? 'APP' : 'RADIO'}
                          </span>
                        )}
                        {item.isSearch && (
                          <span className="hifi-badge hifi-badge-lamp hifi-mono px-1.5 py-0.5 text-[9px] uppercase">
                            SEARCH
                          </span>
                        )}
                      </div>

                      {item.subtitle && (
                        <p className="mt-0.5 truncate text-xs text-[var(--hifi-text-muted)]">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Row Actions */}
                  {!item.isSearch && (
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {canPlay && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void playOrQueueItem(item, 'play')}
                          className="hifi-btn hifi-btn-primary min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span>Play</span>
                        </button>
                      )}
                      {canAdd && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void playOrQueueItem(item, 'insert')}
                            className="hifi-btn min-h-[2rem] px-2 text-[11px] font-semibold uppercase"
                            title="Play Next"
                          >
                            <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Next</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void playOrQueueItem(item, 'add')}
                            className="hifi-btn min-h-[2rem] px-2 text-[11px] font-semibold uppercase"
                            title="Add to Queue"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Add</span>
                          </button>
                        </>
                      )}
                      {canOpen && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void openItem(item)}
                          className="hifi-btn min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                        >
                          <span>Open</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Inline __TAGGEDINPUT__ Search Form for Pyrrha / Pandora / Radio Plugins */}
                {item.isSearch && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = searchValue.trim();
                      if (!trimmed) return;
                      void openItem(item, trimmed);
                    }}
                    className="flex flex-wrap items-center gap-2 pt-1"
                  >
                    <input
                      type="search"
                      value={searchValue}
                      onChange={(e) =>
                        setSearchTerms((prev) => ({
                          ...prev,
                          [itemKey]: e.target.value,
                        }))
                      }
                      aria-label={item.inputPrompt || `Search ${item.name}`}
                      placeholder={
                        item.inputPrompt || `Search ${item.name} (artist, station, genre)...`
                      }
                      className="hifi-input min-h-[2.25rem] min-w-[12rem] flex-1 px-3 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={isBusy || searchValue.trim().length === 0}
                      className="hifi-btn hifi-btn-lamp min-h-[2.25rem] px-3.5 text-xs font-semibold tracking-wider uppercase"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Search</span>
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {currentPage && currentPage.items.length < currentPage.total && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
            className="hifi-btn min-h-[2.3rem] px-4 text-xs font-semibold tracking-wider uppercase"
          >
            {loadingMore
              ? 'Loading...'
              : `Load More (${currentPage.items.length} / ${currentPage.total})`}
          </button>
        </div>
      )}
    </div>
  );
};
