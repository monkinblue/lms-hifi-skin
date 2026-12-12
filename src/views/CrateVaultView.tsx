import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Disc3,
  Folder,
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
  Tag,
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
  | 'search'
  | 'playlists'
  | 'favorites'
  | 'tuner';

const ALBUM_PAGE_SIZE = 48;
const LIST_PAGE_SIZE = 60;

const SUB_TABS: Array<{ id: VaultSubTab; label: string; icon: React.ReactNode }> = [
  { id: 'albums', label: 'Albums', icon: <Disc3 className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'artists', label: 'Artists', icon: <User className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'genres', label: 'Genres', icon: <Tag className="h-3.5 w-3.5" aria-hidden="true" /> },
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
    searchLibrary,
    queueAlbum,
    playAlbumFromTrack,
    queueArtist,
    queueGenre,
    queueTrack,
    queuePlaylist,
    playFavorite,
  } = useLms();

  const [subTab, setSubTab] = useState<VaultSubTab>('albums');

  // Albums state
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumsTotal, setAlbumsTotal] = useState<number>(0);
  const [albumSort, setAlbumSort] = useState<AlbumSortOption>('album');
  const [albumSearch, setAlbumSearch] = useState<string>('');
  const [albumViewMode, setAlbumViewMode] = useState<'grid' | 'list'>('grid');
  const [albumFilterArtist, setAlbumFilterArtist] = useState<Artist | null>(null);
  const [albumFilterGenre, setAlbumFilterGenre] = useState<Genre | null>(null);
  const [albumsLoading, setAlbumsLoading] = useState<boolean>(false);
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const [albumTracks, setAlbumTracks] = useState<Track[]>([]);
  const [albumTracksLoading, setAlbumTracksLoading] = useState<boolean>(false);

  // Artists state
  const [artists, setArtists] = useState<Artist[]>([]);
  const [artistsTotal, setArtistsTotal] = useState<number>(0);
  const [artistFilter, setArtistFilter] = useState<string>('');
  const [artistsLoading, setArtistsLoading] = useState<boolean>(false);

  // Genres state
  const [genres, setGenres] = useState<Genre[]>([]);
  const [genresLoading, setGenresLoading] = useState<boolean>(false);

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

  // Reset cached lists when switching Live <-> Demo
  useEffect(() => {
    setSelectedAlbum(null);
    setAlbumTracks([]);
    setExpandedPlaylistId(null);
    setPlaylistTracks([]);
    setFavPath([]);
    setSearchResults(null);
  }, [isDemoMode]);

  // Load Albums
  const fetchAlbumsPage = useCallback(
    async (start: number, append: boolean) => {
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
        setAlbums((prev) => (append ? [...prev, ...res.items] : res.items));
        setAlbumsTotal(res.total);
      } catch (err) {
        setViewError(err instanceof Error ? err.message : String(err));
      } finally {
        setAlbumsLoading(false);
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
      setSelectedAlbum(album);
      setAlbumTracks([]);
      setAlbumTracksLoading(true);
      setViewError(null);
      try {
        const tracks = await getAlbumTracks(album.id);
        setAlbumTracks(tracks);
      } catch (err) {
        setViewError(err instanceof Error ? err.message : String(err));
      } finally {
        setAlbumTracksLoading(false);
      }
    },
    [getAlbumTracks],
  );

  // Load Artists
  const fetchArtistsPage = useCallback(
    async (start: number, append: boolean) => {
      setArtistsLoading(true);
      setViewError(null);
      try {
        const res = await getArtists(start, LIST_PAGE_SIZE, artistFilter.trim() || undefined);
        setArtists((prev) => (append ? [...prev, ...res.items] : res.items));
        setArtistsTotal(res.total);
      } catch (err) {
        setViewError(err instanceof Error ? err.message : String(err));
      } finally {
        setArtistsLoading(false);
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
    setGenresLoading(true);
    setViewError(null);
    void getGenres(0, 200)
      .then((res) => setGenres(res.items))
      .catch((err) => setViewError(err instanceof Error ? err.message : String(err)))
      .finally(() => setGenresLoading(false));
  }, [subTab, getGenres, isDemoMode]);

  // Load Playlists
  useEffect(() => {
    if (subTab !== 'playlists') return;
    setPlaylistsLoading(true);
    setViewError(null);
    void getPlaylists(0, 100)
      .then((res) => setPlaylists(res.items))
      .catch((err) => setViewError(err instanceof Error ? err.message : String(err)))
      .finally(() => setPlaylistsLoading(false));
  }, [subTab, getPlaylists, isDemoMode]);

  // Load Favorites
  const currentFavId = favPath.length > 0 ? favPath[favPath.length - 1].id : undefined;
  useEffect(() => {
    if (subTab !== 'favorites') return;
    setFavoritesLoading(true);
    setViewError(null);
    void getFavorites(currentFavId)
      .then((items) => setFavorites(items))
      .catch((err) => setViewError(err instanceof Error ? err.message : String(err)))
      .finally(() => setFavoritesLoading(false));
  }, [subTab, getFavorites, currentFavId, isDemoMode]);

  const handleTogglePlaylist = async (playlistId: string) => {
    if (expandedPlaylistId === playlistId) {
      setExpandedPlaylistId(null);
      setPlaylistTracks([]);
      return;
    }
    setExpandedPlaylistId(playlistId);
    setPlaylistTracks([]);
    setPlaylistTracksLoading(true);
    try {
      const tracks = await getPlaylistTracks(playlistId);
      setPlaylistTracks(tracks);
    } catch (err) {
      setViewError(err instanceof Error ? err.message : String(err));
    } finally {
      setPlaylistTracksLoading(false);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = searchInput.trim();
    if (!term) return;
    setSearchQuery(term);
    setSearchLoading(true);
    setViewError(null);
    try {
      const res = await searchLibrary(term, 30);
      setSearchResults(res);
    } catch (err) {
      setViewError(err instanceof Error ? err.message : String(err));
    } finally {
      setSearchLoading(false);
    }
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
                  {albumTracks.map((track, idx) => (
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

                      <div className="flex shrink-0 items-center gap-2">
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
                        <button
                          type="button"
                          onClick={() => void queueTrack(track.id, 'insert')}
                          title="Queue track next"
                          aria-label={`Play ${track.title} next`}
                          className="hifi-btn min-h-[1.9rem] min-w-[1.9rem] px-1.5"
                        >
                          <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void queueTrack(track.id, 'add')}
                          title="Add track to queue"
                          aria-label={`Add ${track.title} to queue`}
                          className="hifi-btn min-h-[1.9rem] min-w-[1.9rem] px-1.5"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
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
                    value={albumSearch}
                    onChange={(e) => setAlbumSearch(e.target.value)}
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
                          className="hifi-btn hifi-btn-primary min-h-[1.85rem] flex-1 px-2 text-[10px] font-semibold uppercase"
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void queueAlbum(album.id, 'add')}
                          aria-label={`Add ${album.title} to queue`}
                          title="Add to Queue"
                          className="hifi-btn min-h-[1.85rem] min-w-[1.95rem] px-1.5"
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
              value={artistFilter}
              onChange={(e) => setArtistFilter(e.target.value)}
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
                      className="hifi-btn hifi-btn-primary min-h-[1.9rem] px-2 text-[10px] font-semibold uppercase"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void queueArtist(artist.id, 'add')}
                      aria-label={`Add ${artist.name} to queue`}
                      className="hifi-btn min-h-[1.9rem] px-2"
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
                      className="hifi-btn hifi-btn-primary min-h-[1.9rem] px-2"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void queueGenre(genre.id, 'add')}
                      aria-label={`Add genre ${genre.name} to queue`}
                      className="hifi-btn min-h-[1.9rem] px-2"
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
                          className="hifi-btn hifi-btn-primary min-h-[1.9rem] px-2"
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
                            className="hifi-btn hifi-btn-primary min-h-[1.9rem] px-2"
                          >
                            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void queueTrack(track.id, 'insert')}
                            aria-label={`Play ${track.title} next`}
                            className="hifi-btn min-h-[1.9rem] px-2"
                          >
                            <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void queueTrack(track.id, 'add')}
                            aria-label={`Add ${track.title} to queue`}
                            className="hifi-btn min-h-[1.9rem] px-2"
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
                            className="hifi-btn hifi-btn-primary min-h-[1.9rem] px-2.5 text-[11px] font-semibold uppercase"
                          >
                            Play
                          </button>
                          <button
                            type="button"
                            onClick={() => void queuePlaylist(pl.id, 'add')}
                            className="hifi-btn min-h-[1.9rem] px-2 text-[11px] uppercase"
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
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                  <span className="hifi-mono w-6 text-right text-[11px] text-[var(--hifi-text-muted)]">
                                    {idx + 1}.
                                  </span>
                                  <span className="truncate font-medium text-[var(--hifi-text)]">
                                    {t.title}
                                  </span>
                                  <span className="hidden truncate text-[var(--hifi-text-muted)] sm:inline">
                                    — {t.artist}
                                  </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <span className="hifi-mono text-[11px] text-[var(--hifi-text-muted)]">
                                    {formatDuration(t.duration)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void queueTrack(t.id, 'load')}
                                    aria-label={`Play ${t.title}`}
                                    className="hifi-btn min-h-[1.7rem] px-1.5"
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
                className="hifi-btn mr-1 min-h-[1.85rem] px-2 text-[11px] font-semibold uppercase"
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
                    {fav.hasItems ? (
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
