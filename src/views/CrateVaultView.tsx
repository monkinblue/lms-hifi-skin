import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Disc3,
  Folder,
  FolderOpen,
  Grid2x2,
  Heart,
  List,
  ListMusic,
  ListPlus,
  Music2,
  Play,
  Plus,
  Radio,
  Search,
  Star,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { AlbumSleeve } from '@/components/hifi';
import { formatDuration } from '@/lms/seekInterpolation';
import type {
  Album,
  AlbumSortOption,
  Artist,
  Favorite,
  Genre,
  MusicFolderItem,
  Playlist,
  SearchResults,
  Track,
} from '@/lms/types';
import { useLms } from '@/state';
import { RadioAppsSection } from './RadioAppsSection';

type VaultSubTab =
  | 'albums'
  | 'artists'
  | 'genres'
  | 'folders'
  | 'search'
  | 'playlists'
  | 'favorites'
  | 'tuner';

const ALBUM_PAGE_SIZE = 48;
const LIST_PAGE_SIZE = 60;
const FILTER_DEBOUNCE_MS = 260;

const SUB_TABS: Array<{ id: VaultSubTab; label: string; icon: React.ReactNode }> = [
  { id: 'albums', label: 'Albums', icon: <Disc3 className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'artists', label: 'Artists', icon: <User className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'genres', label: 'Genres', icon: <Tag className="h-3.5 w-3.5" aria-hidden="true" /> },
  {
    id: 'folders',
    label: 'Folders',
    icon: <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  { id: 'search', label: 'Search', icon: <Search className="h-3.5 w-3.5" aria-hidden="true" /> },
  {
    id: 'playlists',
    label: 'Playlists',
    icon: <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'favorites',
    label: 'Favorites',
    icon: <Heart className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'tuner',
    label: 'Tuner / Apps',
    icon: <Radio className="h-3.5 w-3.5" aria-hidden="true" />,
  },
];

function albumFavoriteUrl(album: Album): string {
  return `db:album.title=${encodeURIComponent(album.title)}`;
}

export const CrateVaultView: React.FC = () => {
  const {
    isDemoMode,
    getAlbums,
    getAlbumTracks,
    getArtists,
    getGenres,
    getPlaylists,
    getPlaylistTracks,
    getFavorites,
    favoriteUrls,
    toggleFavorite,
    deleteFavorite,
    getMusicFolder,
    searchLibrary,
    queueAlbum,
    playAlbumFromTrack,
    queueArtist,
    queueGenre,
    queueTrack,
    queuePlaylist,
    playPlaylistFromTrack,
    playFavorite,
    playFolderItem,
  } = useLms();

  const [subTab, setSubTab] = useState<VaultSubTab>('albums');

  // Albums state (debounced search + sequence guard)
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumsTotal, setAlbumsTotal] = useState<number>(0);
  const [albumSort, setAlbumSort] = useState<AlbumSortOption>('album');
  const [albumSearchInput, setAlbumSearchInput] = useState<string>('');
  const [albumSearch, setAlbumSearch] = useState<string>('');
  const [albumViewMode, setAlbumViewMode] = useState<'grid' | 'list'>('grid');
  const [albumFilterArtist, setAlbumFilterArtist] = useState<Artist | null>(null);
  const [albumFilterGenre, setAlbumFilterGenre] = useState<Genre | null>(null);
  const [albumsLoading, setAlbumsLoading] = useState<boolean>(false);
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const [albumTracks, setAlbumTracks] = useState<Track[]>([]);
  const [albumTracksLoading, setAlbumTracksLoading] = useState<boolean>(false);

  // Artists state (debounced filter + sequence guard)
  const [artists, setArtists] = useState<Artist[]>([]);
  const [artistsTotal, setArtistsTotal] = useState<number>(0);
  const [artistFilterInput, setArtistFilterInput] = useState<string>('');
  const [artistFilter, setArtistFilter] = useState<string>('');
  const [artistsLoading, setArtistsLoading] = useState<boolean>(false);

  // Genres state
  const [genres, setGenres] = useState<Genre[]>([]);
  const [genresLoading, setGenresLoading] = useState<boolean>(false);

  // Music Folders state
  const [folderPath, setFolderPath] = useState<Array<{ id: string; name: string }>>([]);
  const [folderItems, setFolderItems] = useState<MusicFolderItem[]>([]);
  const [foldersLoading, setFoldersLoading] = useState<boolean>(false);

  // Search state
  const [searchInput, setSearchInput] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);

  // Playlists state
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState<boolean>(false);
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [playlistTracksLoading, setPlaylistTracksLoading] = useState<boolean>(false);

  // Favorites state
  const [favPath, setFavPath] = useState<Array<{ id: string; name: string }>>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState<boolean>(false);

  const [viewError, setViewError] = useState<string | null>(null);

  // Per-domain request sequence refs to prevent stale out-of-order responses
  const albumsReqSeqRef = useRef<number>(0);
  const albumTracksReqSeqRef = useRef<number>(0);
  const artistsReqSeqRef = useRef<number>(0);
  const genresReqSeqRef = useRef<number>(0);
  const foldersReqSeqRef = useRef<number>(0);
  const playlistsReqSeqRef = useRef<number>(0);
  const playlistTracksReqSeqRef = useRef<number>(0);
  const favoritesReqSeqRef = useRef<number>(0);
  const searchReqSeqRef = useRef<number>(0);

  // Debounce albumSearchInput -> albumSearch
  useEffect(() => {
    const timer = setTimeout(() => {
      setAlbumSearch(albumSearchInput);
    }, FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [albumSearchInput]);

  // Debounce artistFilterInput -> artistFilter
  useEffect(() => {
    const timer = setTimeout(() => {
      setArtistFilter(artistFilterInput);
    }, FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [artistFilterInput]);

  // Reset cached lists AND filters cleanly when switching Live <-> Demo
  useEffect(() => {
    setSelectedAlbum(null);
    setAlbumTracks([]);
    setAlbumSearchInput('');
    setAlbumSearch('');
    setAlbumFilterArtist(null);
    setAlbumFilterGenre(null);
    setArtistFilterInput('');
    setArtistFilter('');
    setExpandedPlaylistId(null);
    setPlaylistTracks([]);
    setFavPath([]);
    setFolderPath([]);
    setFolderItems([]);
    setSearchInput('');
    setSearchQuery('');
    setSearchResults(null);
    setViewError(null);
  }, [isDemoMode]);

  // Load Albums
  const fetchAlbumsPage = useCallback(
    async (start: number, append: boolean) => {
      const seq = ++albumsReqSeqRef.current;
      setAlbumsLoading(true);
      setViewError(null);
      try {
        const res = await getAlbums({
          start,
          limit: ALBUM_PAGE_SIZE,
          sort: albumSort,
          search: albumSearch.trim() || undefined,
          artistId: albumFilterArtist?.id,
          genreId: albumFilterGenre?.id,
        });
        if (seq !== albumsReqSeqRef.current) return;
        setAlbums((prev) => (append ? [...prev, ...res.items] : res.items));
        setAlbumsTotal(res.total);
      } catch (err) {
        if (seq !== albumsReqSeqRef.current) return;
        setViewError(err instanceof Error ? err.message : String(err));
      } finally {
        if (seq === albumsReqSeqRef.current) {
          setAlbumsLoading(false);
        }
      }
    },
    [getAlbums, albumSort, albumSearch, albumFilterArtist?.id, albumFilterGenre?.id],
  );

  useEffect(() => {
    if (subTab === 'albums') {
      void fetchAlbumsPage(0, false);
    }
  }, [subTab, fetchAlbumsPage, isDemoMode]);

  // Open Album Detail
  const openAlbumDetail = useCallback(
    async (album: Album) => {
      const seq = ++albumTracksReqSeqRef.current;
      setSelectedAlbum(album);
      setAlbumTracks([]);
      setAlbumTracksLoading(true);
      setViewError(null);
      try {
        const tracks = await getAlbumTracks(album.id);
        if (seq !== albumTracksReqSeqRef.current) return;
        setAlbumTracks(tracks);
      } catch (err) {
        if (seq !== albumTracksReqSeqRef.current) return;
        setViewError(err instanceof Error ? err.message : String(err));
      } finally {
        if (seq === albumTracksReqSeqRef.current) {
          setAlbumTracksLoading(false);
        }
      }
    },
    [getAlbumTracks],
  );

  // Load Artists
  const fetchArtistsPage = useCallback(
    async (start: number, append: boolean) => {
      const seq = ++artistsReqSeqRef.current;
      setArtistsLoading(true);
      setViewError(null);
      try {
        const res = await getArtists(start, LIST_PAGE_SIZE, artistFilter.trim() || undefined);
        if (seq !== artistsReqSeqRef.current) return;
        setArtists((prev) => (append ? [...prev, ...res.items] : res.items));
        setArtistsTotal(res.total);
      } catch (err) {
        if (seq !== artistsReqSeqRef.current) return;
        setViewError(err instanceof Error ? err.message : String(err));
      } finally {
        if (seq === artistsReqSeqRef.current) {
          setArtistsLoading(false);
        }
      }
    },
    [getArtists, artistFilter],
  );

  useEffect(() => {
    if (subTab === 'artists') {
      void fetchArtistsPage(0, false);
    }
  }, [subTab, fetchArtistsPage, isDemoMode]);

  // Load Genres
  useEffect(() => {
    if (subTab !== 'genres') return;
    const seq = ++genresReqSeqRef.current;
    setGenresLoading(true);
    setViewError(null);
    void getGenres(0, 200)
      .then((res) => {
        if (seq !== genresReqSeqRef.current) return;
        setGenres(res.items);
      })
      .catch((err) => {
        if (seq !== genresReqSeqRef.current) return;
        setViewError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (seq === genresReqSeqRef.current) {
          setGenresLoading(false);
        }
      });
  }, [subTab, getGenres, isDemoMode]);

  // Load Music Folders
  const currentFolderId = folderPath.length > 0 ? folderPath[folderPath.length - 1].id : undefined;
  useEffect(() => {
    if (subTab !== 'folders') return;
    const seq = ++foldersReqSeqRef.current;
    setFoldersLoading(true);
    setViewError(null);
    void getMusicFolder(currentFolderId)
      .then((items) => {
        if (seq !== foldersReqSeqRef.current) return;
        setFolderItems(items);
      })
      .catch((err) => {
        if (seq !== foldersReqSeqRef.current) return;
        setViewError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (seq === foldersReqSeqRef.current) {
          setFoldersLoading(false);
        }
      });
  }, [subTab, getMusicFolder, currentFolderId, isDemoMode]);

  // Load Playlists
  useEffect(() => {
    if (subTab !== 'playlists') return;
    const seq = ++playlistsReqSeqRef.current;
    setPlaylistsLoading(true);
    setViewError(null);
    void getPlaylists(0, 100)
      .then((res) => {
        if (seq !== playlistsReqSeqRef.current) return;
        setPlaylists(res.items);
      })
      .catch((err) => {
        if (seq !== playlistsReqSeqRef.current) return;
        setViewError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (seq === playlistsReqSeqRef.current) {
          setPlaylistsLoading(false);
        }
      });
  }, [subTab, getPlaylists, isDemoMode]);

  // Load Favorites
  const currentFavId = favPath.length > 0 ? favPath[favPath.length - 1].id : undefined;
  const loadFavoritesList = useCallback(async () => {
    const seq = ++favoritesReqSeqRef.current;
    setFavoritesLoading(true);
    setViewError(null);
    try {
      const items = await getFavorites(currentFavId);
      if (seq !== favoritesReqSeqRef.current) return;
      setFavorites(items);
    } catch (err) {
      if (seq !== favoritesReqSeqRef.current) return;
      setViewError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === favoritesReqSeqRef.current) {
        setFavoritesLoading(false);
      }
    }
  }, [getFavorites, currentFavId]);

  useEffect(() => {
    if (subTab === 'favorites') {
      void loadFavoritesList();
    }
  }, [subTab, loadFavoritesList, isDemoMode]);

  const handleTogglePlaylist = async (playlistId: string) => {
    if (expandedPlaylistId === playlistId) {
      playlistTracksReqSeqRef.current += 1;
      setExpandedPlaylistId(null);
      setPlaylistTracks([]);
      return;
    }
    const seq = ++playlistTracksReqSeqRef.current;
    setExpandedPlaylistId(playlistId);
    setPlaylistTracks([]);
    setPlaylistTracksLoading(true);
    try {
      const tracks = await getPlaylistTracks(playlistId);
      if (seq !== playlistTracksReqSeqRef.current) return;
      setPlaylistTracks(tracks);
    } catch (err) {
      if (seq !== playlistTracksReqSeqRef.current) return;
      setViewError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === playlistTracksReqSeqRef.current) {
        setPlaylistTracksLoading(false);
      }
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = searchInput.trim();
    if (!term) return;
    const seq = ++searchReqSeqRef.current;
    setSearchQuery(term);
    setSearchLoading(true);
    setViewError(null);
    try {
      const res = await searchLibrary(term, 30);
      if (seq !== searchReqSeqRef.current) return;
      setSearchResults(res);
    } catch (err) {
      if (seq !== searchReqSeqRef.current) return;
      setViewError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === searchReqSeqRef.current) {
        setSearchLoading(false);
      }
    }
  };

  const handleDeleteFavorite = async (favId: string) => {
    await deleteFavorite(favId);
    await loadFavoritesList();
  };

  const drillToArtist = (artist: Artist) => {
    setAlbumFilterArtist(artist);
    setAlbumFilterGenre(null);
    setSelectedAlbum(null);
    setSubTab('albums');
  };

  const drillToGenre = (genre: Genre) => {
    setAlbumFilterGenre(genre);
    setAlbumFilterArtist(null);
    setSelectedAlbum(null);
    setSubTab('albums');
  };

  const selectedAlbumFavUrl = selectedAlbum ? albumFavoriteUrl(selectedAlbum) : '';
  const selectedAlbumIsFav = Boolean(
    selectedAlbumFavUrl && favoriteUrls.has(selectedAlbumFavUrl),
  );

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      {/* Sub-Navigation Selector Bank */}
      <div className="hifi-panel flex flex-wrap items-center justify-between gap-2 rounded-md p-2.5">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Crate Vault Sections"
        >
          {SUB_TABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-pressed={active}
                onClick={() => {
                  setSubTab(tab.id);
                  setViewError(null);
                  if (tab.id !== 'albums') setSelectedAlbum(null);
                }}
                className="hifi-btn hifi-btn-latch min-h-[2.1rem] px-2.5 text-xs font-semibold tracking-wider uppercase"
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {viewError && (
        <div
          role="alert"
          className="hifi-glass-bay rounded-md border border-red-500/60 px-3 py-2 text-xs text-red-200"
        >
          {viewError}
        </div>
      )}

      {/* ALBUMS SUB-TAB */}
      {subTab === 'albums' && (
        <div className="hifi-panel flex flex-col gap-3.5 rounded-md p-3.5">
          {selectedAlbum ? (
            /* Album Sleeve Detail View */
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hifi-border)] pb-3">
                <button
                  type="button"
                  onClick={() => setSelectedAlbum(null)}
                  className="hifi-btn min-h-[2.1rem] px-3 text-xs font-semibold tracking-wider uppercase"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Crates</span>
                </button>
                <span className="hifi-mono text-xs text-[var(--hifi-text-muted)]">
                  CLICK ANY TRACK TO PLAY ALBUM FROM THAT TRACK
                </span>
              </div>

              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <AlbumSleeve
                  src={selectedAlbum.artworkUrl}
                  alt={`${selectedAlbum.title} — ${selectedAlbum.artist}`}
                  showVinylPeek
                  className="h-36 w-36 shrink-0 self-center sm:h-44 sm:w-44 sm:self-start"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="hifi-engraved text-[11px] font-bold tracking-[0.14em] text-[var(--hifi-text-muted)] uppercase">
                    LP SLEEVE INSPECTION
                  </span>
                  <h2 className="text-xl font-bold text-[var(--hifi-text)] sm:text-2xl">
                    {selectedAlbum.title}
                  </h2>
                  <p className="text-sm font-medium text-[var(--hifi-text-muted)]">
                    {selectedAlbum.artist}
                    {selectedAlbum.year ? ` · ${selectedAlbum.year}` : ''}
                    {albumTracks.length > 0 ? ` · ${albumTracks.length} tracks` : ''}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void queueAlbum(selectedAlbum.id, 'load')}
                      className="hifi-btn hifi-btn-primary min-h-[2.3rem] px-3.5 text-xs font-semibold tracking-wider uppercase"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Play Album</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void queueAlbum(selectedAlbum.id, 'insert')}
                      className="hifi-btn min-h-[2.3rem] px-3 text-xs font-semibold tracking-wider uppercase"
                    >
                      <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Play Next</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void queueAlbum(selectedAlbum.id, 'add')}
                      className="hifi-btn min-h-[2.3rem] px-3 text-xs font-semibold tracking-wider uppercase"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add to Queue</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={selectedAlbumIsFav}
                      onClick={() =>
                        void toggleFavorite({
                          url: selectedAlbumFavUrl,
                          title: `${selectedAlbum.title} — ${selectedAlbum.artist}`,
                          type: 'playlist',
                          icon: selectedAlbum.artworkUrl,
                        })
                      }
                      className={
                        selectedAlbumIsFav
                          ? 'hifi-btn hifi-btn-lamp min-h-[2.3rem] px-3 text-xs font-semibold tracking-wider uppercase'
                          : 'hifi-btn min-h-[2.3rem] px-3 text-xs font-semibold tracking-wider uppercase'
                      }
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${selectedAlbumIsFav ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{selectedAlbumIsFav ? 'Favorited' : 'Favorite'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {albumTracksLoading ? (
                <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
                  Reading track listing...
                </div>
              ) : albumTracks.length === 0 ? (
                <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
                  No tracks returned for this album.
                </div>
              ) : (
                <ol className="flex flex-col gap-1.5">
                  {albumTracks.map((track, idx) => {
                    const isTrackFav = Boolean(track.url && favoriteUrls.has(track.url));
                    return (
                      <li
                        key={`${track.id}-${idx}`}
                        className="hifi-panel-recessed flex items-center justify-between gap-2 rounded px-2.5 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => void playAlbumFromTrack(selectedAlbum.id, idx)}
                          className="group flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                        >
                          <span className="hifi-mono w-7 shrink-0 text-right text-xs text-[var(--hifi-text-muted)]">
                            {String(track.trackNumber ?? idx + 1).padStart(2, '0')}
                          </span>
                          <Play
                            className="h-3.5 w-3.5 shrink-0 text-[var(--hifi-text-muted)] group-hover:text-[var(--hifi-lamp-text)]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-[var(--hifi-text)]">
                              {track.title}
                            </div>
                            {track.artist && track.artist !== selectedAlbum.artist && (
                              <div className="truncate text-xs text-[var(--hifi-text-muted)]">
                                {track.artist}
                              </div>
                            )}
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {track.telemetry.codec !== '---' && (
                            <span className="hifi-badge hifi-mono hidden px-1.5 py-0.5 text-[10px] sm:inline-flex">
                              {track.telemetry.isHiRes
                                ? `${track.telemetry.codec} ${track.telemetry.bitDepthLabel}/${track.telemetry.sampleRateLabel}`
                                : track.telemetry.codec}
                            </span>
                          )}
                          <span className="hifi-mono text-xs text-[var(--hifi-text-muted)]">
                            {formatDuration(track.duration)}
                          </span>
                          {track.url && (
                            <button
                              type="button"
                              aria-pressed={isTrackFav}
                              onClick={() =>
                                void toggleFavorite({
                                  url: track.url!,
                                  title: `${track.title} — ${track.artist}`,
                                  type: 'audio',
                                  icon: track.artworkUrl,
                                })
                              }
                              aria-label={
                                isTrackFav
                                  ? `Remove ${track.title} from Favorites`
                                  : `Save ${track.title} to Favorites`
                              }
                              title={isTrackFav ? 'Remove from Favorites' : 'Save to Favorites'}
                              className={
                                isTrackFav
                                  ? 'hifi-btn hifi-btn-lamp min-h-[2rem] min-w-[2rem] px-1.5'
                                  : 'hifi-btn min-h-[2rem] min-w-[2rem] px-1.5'
                              }
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${isTrackFav ? 'fill-current' : ''}`}
                                aria-hidden="true"
                              />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void queueTrack(track.id, 'insert')}
                            title="Queue track next"
                            aria-label={`Play ${track.title} next`}
                            className="hifi-btn min-h-[2rem] min-w-[2rem] px-1.5"
                          >
                            <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void queueTrack(track.id, 'add')}
                            title="Add track to queue"
                            aria-label={`Add ${track.title} to queue`}
                            className="hifi-btn min-h-[2rem] min-w-[2rem] px-1.5"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          ) : (
            /* Album Crate Grid / List Browser */
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={albumSearchInput}
                    onChange={(e) => setAlbumSearchInput(e.target.value)}
                    aria-label="Filter albums"
                    placeholder="Filter albums..."
                    className="hifi-input min-h-[2.2rem] min-w-[11rem] flex-1 sm:max-w-xs px-3 text-xs"
                  />
                  <select
                    aria-label="Sort albums"
                    value={albumSort}
                    onChange={(e) => setAlbumSort(e.target.value as AlbumSortOption)}
                    className="hifi-input min-h-[2.2rem] px-2.5 text-xs"
                  >
                    <option value="album">Sort: Album Title</option>
                    <option value="artflow">Sort: Artist &amp; Year</option>
                    <option value="new">Sort: Recently Added</option>
                    <option value="yearalbum">Sort: Release Year</option>
                    <option value="random">Sort: Random Crate</option>
                  </select>

                  {albumFilterArtist && (
                    <button
                      type="button"
                      onClick={() => setAlbumFilterArtist(null)}
                      className="hifi-btn hifi-btn-lamp min-h-[2rem] px-2.5 text-[11px] font-semibold"
                    >
                      <span>Artist: {albumFilterArtist.name}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {albumFilterGenre && (
                    <button
                      type="button"
                      onClick={() => setAlbumFilterGenre(null)}
                      className="hifi-btn hifi-btn-lamp min-h-[2rem] px-2.5 text-[11px] font-semibold"
                    >
                      <span>Genre: {albumFilterGenre.name}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
                    {albums.length} / {albumsTotal}
                  </span>
                  <button
                    type="button"
                    aria-pressed={albumViewMode === 'grid'}
                    aria-label="Album grid view"
                    onClick={() => setAlbumViewMode('grid')}
                    className="hifi-btn hifi-btn-latch min-h-[2.1rem] min-w-[2.1rem] px-2"
                  >
                    <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-pressed={albumViewMode === 'list'}
                    aria-label="Album list view"
                    onClick={() => setAlbumViewMode('list')}
                    className="hifi-btn hifi-btn-latch min-h-[2.1rem] min-w-[2.1rem] px-2"
                  >
                    <List className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {albumsLoading && albums.length === 0 ? (
                <div className="hifi-panel-recessed rounded p-8 text-center text-xs text-[var(--hifi-text-muted)]">
                  Loading record crate...
                </div>
              ) : albums.length === 0 ? (
                <div className="hifi-panel-recessed rounded p-8 text-center text-xs text-[var(--hifi-text-muted)]">
                  No albums match the current filter.
                </div>
              ) : albumViewMode === 'grid' ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {albums.map((album) => (
                    <article
                      key={album.id}
                      className="hifi-panel-recessed flex flex-col justify-between gap-2 rounded-md p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => void openAlbumDetail(album)}
                        className="group flex flex-col gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        <AlbumSleeve
                          src={album.artworkUrl}
                          alt={`${album.title} — ${album.artist}`}
                          className="w-full"
                        />
                        <div className="min-w-0">
                          <h3 className="truncate text-xs font-bold text-[var(--hifi-text)] group-hover:underline">
                            {album.title}
                          </h3>
                          <p className="truncate text-[11px] text-[var(--hifi-text-muted)]">
                            {album.artist}
                            {album.year ? ` · ${album.year}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void queueAlbum(album.id, 'load')}
                          className="hifi-btn hifi-btn-primary min-h-[2rem] flex-1 px-2 text-[10px] font-semibold uppercase"
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void queueAlbum(album.id, 'add')}
                          aria-label={`Add ${album.title} to queue`}
                          title="Add to Queue"
                          className="hifi-btn min-h-[2rem] min-w-[2rem] px-1.5"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {albums.map((album) => (
                    <li
                      key={album.id}
                      className="hifi-panel-recessed flex items-center justify-between gap-3 rounded px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => void openAlbumDetail(album)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        <AlbumSleeve
                          src={album.artworkUrl}
                          alt={album.title}
                          className="h-10 w-10 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[var(--hifi-text)] hover:underline">
                            {album.title}
                          </div>
                          <div className="truncate text-xs text-[var(--hifi-text-muted)]">
                            {album.artist}
                            {album.year ? ` · ${album.year}` : ''}
                          </div>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void queueAlbum(album.id, 'load')}
                          className="hifi-btn hifi-btn-primary min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void queueAlbum(album.id, 'add')}
                          aria-label={`Add ${album.title} to queue`}
                          className="hifi-btn min-h-[2rem] px-2 text-[11px]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {albums.length < albumsTotal && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={albumsLoading}
                    onClick={() => void fetchAlbumsPage(albums.length, true)}
                    className="hifi-btn min-h-[2.3rem] px-4 text-xs font-semibold tracking-wider uppercase"
                  >
                    {albumsLoading
                      ? 'Loading...'
                      : `Load More Albums (${albums.length} / ${albumsTotal})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ARTISTS SUB-TAB */}
      {subTab === 'artists' && (
        <div className="hifi-panel flex flex-col gap-3 rounded-md p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="search"
              value={artistFilterInput}
              onChange={(e) => setArtistFilterInput(e.target.value)}
              aria-label="Filter artists"
              placeholder="Filter artists..."
              className="hifi-input min-h-[2.2rem] min-w-[12rem] flex-1 sm:max-w-xs px-3 text-xs"
            />
            <span className="hifi-mono text-xs text-[var(--hifi-text-muted)]">
              {artists.length} / {artistsTotal} ARTISTS
            </span>
          </div>

          {artistsLoading && artists.length === 0 ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              Loading artists...
            </div>
          ) : artists.length === 0 ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              No artists found.
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {artists.map((artist) => (
                <li
                  key={artist.id}
                  className="hifi-panel-recessed flex items-center justify-between gap-2 rounded px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => drillToArtist(artist)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <User
                      className="h-4 w-4 shrink-0 text-[var(--hifi-text-muted)]"
                      aria-hidden="true"
                    />
                    <span className="truncate text-sm font-semibold text-[var(--hifi-text)] hover:underline">
                      {artist.name}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void queueArtist(artist.id, 'load')}
                      aria-label={`Play all by ${artist.name}`}
                      className="hifi-btn hifi-btn-primary min-h-[2rem] px-2 text-[10px] font-semibold uppercase"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void queueArtist(artist.id, 'add')}
                      aria-label={`Add ${artist.name} to queue`}
                      className="hifi-btn min-h-[2rem] px-2"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {artists.length < artistsTotal && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={artistsLoading}
                onClick={() => void fetchArtistsPage(artists.length, true)}
                className="hifi-btn min-h-[2.3rem] px-4 text-xs font-semibold uppercase"
              >
                Load More Artists
              </button>
            </div>
          )}
        </div>
      )}

      {/* GENRES SUB-TAB */}
      {subTab === 'genres' && (
        <div className="hifi-panel flex flex-col gap-3 rounded-md p-3.5">
          {genresLoading ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              Loading genres...
            </div>
          ) : genres.length === 0 ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              No genres indexed.
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {genres.map((genre) => (
                <li
                  key={genre.id}
                  className="hifi-panel-recessed flex items-center justify-between gap-2 rounded px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => drillToGenre(genre)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <Tag
                      className="h-4 w-4 shrink-0 text-[var(--hifi-lamp-text)]"
                      aria-hidden="true"
                    />
                    <span className="truncate text-sm font-semibold text-[var(--hifi-text)] hover:underline">
                      {genre.name}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void queueGenre(genre.id, 'load')}
                      aria-label={`Play genre ${genre.name}`}
                      className="hifi-btn hifi-btn-primary min-h-[2rem] px-2"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void queueGenre(genre.id, 'add')}
                      aria-label={`Add genre ${genre.name} to queue`}
                      className="hifi-btn min-h-[2rem] px-2"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* MUSIC FOLDERS SUB-TAB */}
      {subTab === 'folders' && (
        <div className="hifi-panel flex flex-col gap-3 rounded-md p-3.5">
          <div className="hifi-panel-recessed flex flex-wrap items-center gap-1 rounded px-3 py-2 text-xs">
            {folderPath.length > 0 && (
              <button
                type="button"
                onClick={() => setFolderPath((prev) => prev.slice(0, -1))}
                className="hifi-btn mr-1 min-h-[2rem] px-2 text-[11px] font-semibold uppercase"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Up</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFolderPath([])}
              className="hifi-engraved font-bold tracking-wider text-[var(--hifi-text)] uppercase"
            >
              MUSIC FOLDERS
            </button>
            {folderPath.map((crumb, idx) => (
              <React.Fragment key={`${crumb.id}-${idx}`}>
                <ChevronRight
                  className="h-3.5 w-3.5 text-[var(--hifi-text-muted)]"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => setFolderPath((prev) => prev.slice(0, idx + 1))}
                  className="max-w-[14rem] truncate font-semibold text-[var(--hifi-text)] hover:underline"
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          {foldersLoading ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              Reading directory contents...
            </div>
          ) : folderItems.length === 0 ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              No items found in this folder.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {folderItems.map((item) => {
                const isFolder = item.type === 'folder';
                return (
                  <li
                    key={`${item.type}-${item.id}`}
                    className="hifi-panel-recessed flex flex-wrap items-center justify-between gap-2 rounded-md p-2.5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      {isFolder ? (
                        <Folder
                          className="h-4 w-4 shrink-0 text-[var(--hifi-lamp-text)]"
                          aria-hidden="true"
                        />
                      ) : item.type === 'playlist' ? (
                        <ListMusic
                          className="h-4 w-4 shrink-0 text-[var(--hifi-lamp-text)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Music2
                          className="h-4 w-4 shrink-0 text-[var(--hifi-text-muted)]"
                          aria-hidden="true"
                        />
                      )}
                      {isFolder ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFolderPath((prev) => [...prev, { id: item.id, name: item.name }])
                          }
                          className="truncate text-left text-sm font-semibold text-[var(--hifi-text)] hover:underline"
                        >
                          {item.name}
                        </button>
                      ) : (
                        <span className="truncate text-sm font-medium text-[var(--hifi-text)]">
                          {item.name}
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {isFolder && (
                        <button
                          type="button"
                          onClick={() =>
                            setFolderPath((prev) => [...prev, { id: item.id, name: item.name }])
                          }
                          className="hifi-btn min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                        >
                          <span>Open</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void playFolderItem(item, 'load')}
                        className="hifi-btn hifi-btn-primary min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Play</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void playFolderItem(item, 'insert')}
                        className="hifi-btn min-h-[2rem] px-2 text-[11px] uppercase"
                      >
                        Next
                      </button>
                      <button
                        type="button"
                        onClick={() => void playFolderItem(item, 'add')}
                        className="hifi-btn min-h-[2rem] px-2 text-[11px] uppercase"
                      >
                        Add
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* SEARCH SUB-TAB */}
      {subTab === 'search' && (
        <div className="hifi-panel flex flex-col gap-4 rounded-md p-3.5">
          <form onSubmit={(e) => void handleSearchSubmit(e)} className="flex flex-wrap gap-2">
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              aria-label="Search library"
              placeholder="Search albums, artists, tracks, playlists..."
              className="hifi-input min-h-[2.4rem] min-w-[14rem] flex-1 px-3 text-sm"
            />
            <button
              type="submit"
              disabled={searchLoading || searchInput.trim().length === 0}
              className="hifi-btn hifi-btn-primary min-h-[2.4rem] px-4 text-xs font-semibold tracking-wider uppercase"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{searchLoading ? 'Searching...' : 'Search Vault'}</span>
            </button>
          </form>

          {!searchResults ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              Enter a search query above to scan your LMS catalog.
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="hifi-mono text-xs text-[var(--hifi-text-muted)]">
                RESULTS FOR &quot;{searchQuery}&quot; — {searchResults.albums.length} ALBUMS ·{' '}
                {searchResults.artists.length} ARTISTS · {searchResults.tracks.length} TRACKS ·{' '}
                {searchResults.playlists.length} PLAYLISTS
              </p>

              {searchResults.albums.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                    Albums
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {searchResults.albums.map((album) => (
                      <div
                        key={album.id}
                        className="hifi-panel-recessed flex items-center justify-between gap-2 rounded p-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSubTab('albums');
                            void openAlbumDetail(album);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <AlbumSleeve
                            src={album.artworkUrl}
                            alt={album.title}
                            className="h-10 w-10 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[var(--hifi-text)] hover:underline">
                              {album.title}
                            </div>
                            <div className="truncate text-[11px] text-[var(--hifi-text-muted)]">
                              {album.artist}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void queueAlbum(album.id, 'load')}
                          className="hifi-btn hifi-btn-primary min-h-[2rem] px-2"
                          aria-label={`Play ${album.title}`}
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {searchResults.artists.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                    Artists
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {searchResults.artists.map((artist) => (
                      <button
                        key={artist.id}
                        type="button"
                        onClick={() => drillToArtist(artist)}
                        className="hifi-btn min-h-[2.1rem] px-3 text-xs font-semibold"
                      >
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{artist.name}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {searchResults.tracks.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                    Tracks
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {searchResults.tracks.map((track) => (
                      <li
                        key={track.id}
                        className="hifi-panel-recessed flex items-center justify-between gap-2 rounded px-3 py-2"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <Music2
                            className="h-4 w-4 shrink-0 text-[var(--hifi-text-muted)]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[var(--hifi-text)]">
                              {track.title}
                            </div>
                            <div className="truncate text-[11px] text-[var(--hifi-text-muted)]">
                              {track.artist}
                              {track.album ? ` · ${track.album}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
                            {formatDuration(track.duration)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void queueTrack(track.id, 'load')}
                            aria-label={`Play ${track.title}`}
                            className="hifi-btn hifi-btn-primary min-h-[2rem] px-2"
                          >
                            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void queueTrack(track.id, 'insert')}
                            aria-label={`Play ${track.title} next`}
                            className="hifi-btn min-h-[2rem] px-2"
                          >
                            <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void queueTrack(track.id, 'add')}
                            aria-label={`Add ${track.title} to queue`}
                            className="hifi-btn min-h-[2rem] px-2"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {searchResults.playlists.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="hifi-engraved text-xs font-bold tracking-[0.14em] text-[var(--hifi-text)] uppercase">
                    Playlists
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {searchResults.playlists.map((pl) => (
                      <li
                        key={pl.id}
                        className="hifi-panel-recessed flex items-center justify-between gap-2 rounded px-3 py-2"
                      >
                        <span className="truncate text-xs font-semibold text-[var(--hifi-text)]">
                          {pl.name}
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void queuePlaylist(pl.id, 'load')}
                            className="hifi-btn hifi-btn-primary min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                          >
                            Play
                          </button>
                          <button
                            type="button"
                            onClick={() => void queuePlaylist(pl.id, 'add')}
                            className="hifi-btn min-h-[2rem] px-2 text-[11px] uppercase"
                          >
                            Add
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* PLAYLISTS SUB-TAB */}
      {subTab === 'playlists' && (
        <div className="hifi-panel flex flex-col gap-3 rounded-md p-3.5">
          {playlistsLoading ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              Loading saved playlists...
            </div>
          ) : playlists.length === 0 ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              No saved playlists found on server.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {playlists.map((pl) => {
                const isOpen = expandedPlaylistId === pl.id;
                return (
                  <li
                    key={pl.id}
                    className="hifi-panel-recessed flex flex-col gap-2 rounded-md p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleTogglePlaylist(pl.id)}
                        aria-expanded={isOpen}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        <ListMusic
                          className="h-4 w-4 shrink-0 text-[var(--hifi-lamp-text)]"
                          aria-hidden="true"
                        />
                        <span className="truncate text-sm font-semibold text-[var(--hifi-text)] hover:underline">
                          {pl.name}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void queuePlaylist(pl.id, 'load')}
                          className="hifi-btn hifi-btn-primary min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void queuePlaylist(pl.id, 'insert')}
                          className="hifi-btn min-h-[2rem] px-2 text-[11px] uppercase"
                        >
                          Next
                        </button>
                        <button
                          type="button"
                          onClick={() => void queuePlaylist(pl.id, 'add')}
                          className="hifi-btn min-h-[2rem] px-2 text-[11px] uppercase"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-[var(--hifi-border)] pt-2">
                        {playlistTracksLoading ? (
                          <p className="text-xs text-[var(--hifi-text-muted)]">
                            Loading playlist tracks...
                          </p>
                        ) : playlistTracks.length === 0 ? (
                          <p className="text-xs text-[var(--hifi-text-muted)]">
                            Playlist is empty.
                          </p>
                        ) : (
                          <ol className="flex flex-col gap-1">
                            {playlistTracks.map((t, idx) => (
                              <li
                                key={`${t.id}-${idx}`}
                                className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => void playPlaylistFromTrack(pl.id, idx)}
                                  className="group flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                                >
                                  <span className="hifi-mono w-6 text-right text-[11px] text-[var(--hifi-text-muted)]">
                                    {idx + 1}.
                                  </span>
                                  <span className="truncate font-medium text-[var(--hifi-text)] group-hover:underline">
                                    {t.title}
                                  </span>
                                  <span className="hidden truncate text-[var(--hifi-text-muted)] sm:inline">
                                    — {t.artist}
                                  </span>
                                </button>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <span className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
                                    {formatDuration(t.duration)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void playPlaylistFromTrack(pl.id, idx)}
                                    aria-label={`Play playlist from ${t.title}`}
                                    title="Play playlist from this track"
                                    className="hifi-btn min-h-[2rem] min-w-[2rem] px-1.5"
                                  >
                                    <Play className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* FAVORITES SUB-TAB */}
      {subTab === 'favorites' && (
        <div className="hifi-panel flex flex-col gap-3 rounded-md p-3.5">
          <div className="hifi-panel-recessed flex flex-wrap items-center gap-1 rounded px-3 py-2 text-xs">
            {favPath.length > 0 && (
              <button
                type="button"
                onClick={() => setFavPath((prev) => prev.slice(0, -1))}
                className="hifi-btn mr-1 min-h-[2rem] px-2 text-[11px] font-semibold uppercase"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFavPath([])}
              className="hifi-engraved font-bold tracking-wider text-[var(--hifi-text)] uppercase"
            >
              FAVORITES
            </button>
            {favPath.map((crumb, idx) => (
              <React.Fragment key={crumb.id}>
                <ChevronRight
                  className="h-3.5 w-3.5 text-[var(--hifi-text-muted)]"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => setFavPath((prev) => prev.slice(0, idx + 1))}
                  className="font-semibold text-[var(--hifi-text)] hover:underline"
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          {favoritesLoading ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              Loading favorites...
            </div>
          ) : favorites.length === 0 ? (
            <div className="hifi-panel-recessed rounded p-6 text-center text-xs text-[var(--hifi-text-muted)]">
              No favorites saved in this folder.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {favorites.map((fav) => (
                <li
                  key={fav.id}
                  className="hifi-panel-recessed flex flex-wrap items-center justify-between gap-2 rounded-md p-2.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {fav.image ? (
                      <AlbumSleeve
                        src={fav.image}
                        alt=""
                        className="h-9 w-9 shrink-0"
                      />
                    ) : fav.hasItems ? (
                      <Folder
                        className="h-4 w-4 shrink-0 text-[var(--hifi-lamp-text)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Heart
                        className="h-4 w-4 shrink-0 text-[var(--hifi-lamp-text)]"
                        aria-hidden="true"
                      />
                    )}
                    {fav.hasItems ? (
                      <button
                        type="button"
                        onClick={() =>
                          setFavPath((prev) => [...prev, { id: fav.id, name: fav.name }])
                        }
                        className="truncate text-left text-sm font-semibold text-[var(--hifi-text)] hover:underline"
                      >
                        {fav.name}
                      </button>
                    ) : (
                      <span className="truncate text-sm font-semibold text-[var(--hifi-text)]">
                        {fav.name}
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {fav.hasItems && (
                      <button
                        type="button"
                        onClick={() =>
                          setFavPath((prev) => [...prev, { id: fav.id, name: fav.name }])
                        }
                        className="hifi-btn min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                      >
                        <span>Open</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {fav.isAudio && (
                      <>
                        <button
                          type="button"
                          onClick={() => void playFavorite(fav.id, 'load')}
                          className="hifi-btn hifi-btn-primary min-h-[2rem] px-2.5 text-[11px] font-semibold uppercase"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void playFavorite(fav.id, 'insert')}
                          className="hifi-btn min-h-[2rem] px-2 text-[11px] uppercase"
                        >
                          Next
                        </button>
                        <button
                          type="button"
                          onClick={() => void playFavorite(fav.id, 'add')}
                          className="hifi-btn min-h-[2rem] px-2 text-[11px] uppercase"
                        >
                          Add
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteFavorite(fav.id)}
                      aria-label={`Remove ${fav.name} from Favorites`}
                      title="Remove Favorite"
                      className="hifi-btn hifi-btn-danger min-h-[2rem] min-w-[2rem] px-1.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* TUNER / APPS SUB-TAB */}
      {subTab === 'tuner' && (
        <div className="hifi-panel rounded-md p-3.5">
          <RadioAppsSection />
        </div>
      )}
    </div>
  );
};
