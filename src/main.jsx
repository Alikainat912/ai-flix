
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { AdMob, AdmobConsentStatus, BannerAdSize, BannerAdPosition } from '@capacitor-community/admob';
import {
  Search,
  Play,
  Plus,
  Check,
  ChevronRight,
  Film,
  User,
  X
} from 'lucide-react';
import './styles.css';
import Studio from './Studio';
import AdminSubmissions from './AdminSubmissions';
import { supabase } from './supabase';

// AdMob is intentionally configured with Google's test banner during rollout.
const ADMOB_TEST_BANNER_ID = 'ca-app-pub-3940256099942544/6300978111';
const ADMOB_TEST_INTERSTITIAL_ID = 'ca-app-pub-3940256099942544/1033173712';
let admobReadyPromise = null;

async function ensureAdMobReady() {
  if (!admobReadyPromise) {
    admobReadyPromise = (async () => {
      let consentInfo = await AdMob.requestConsentInfo();
      if (consentInfo.isConsentFormAvailable && consentInfo.status === AdmobConsentStatus.REQUIRED) {
        consentInfo = await AdMob.showConsentForm();
      }
      if (!consentInfo.canRequestAds) return false;
      await AdMob.initialize();
      return true;
    })().catch((error) => {
      admobReadyPromise = null;
      throw error;
    });
  }
  return admobReadyPromise;
}

// --------------------------------------------------
// FILMS
// --------------------------------------------------

const FALLBACK_FILMS = [
  {
    id: 'night-flag',
    title: 'The Night The Flag Changed',
    year: 2026,
    runtime: '22 min',
    genre: 'Historical Thriller',
    country: 'Pakistan',
    creator: 'Kainat Ali',
    description:
      'A historical thriller exploring a pivotal night through AI-assisted cinema.',
    poster:
      'https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/683501478_1786619703436515.jpg',
  },
  {
    id: 'nothing-left-to-lose',
    title: 'Nothing Left to Lose',
    year: 2026,
    runtime: '5 min 46 sec',
    genre: 'Drama',
    country: 'Pakistan',
    creator: 'Kainat Ali',
    description:
      'Nothing Left to Lose — an AI-assisted short film by independent filmmaker Kainat Ali.',
    poster:
      'https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/867052322_1788628477263587.jpg',
    videoUrl: ''
  },
  {
    id: 'unspoken-terminus',
    title: 'The Unspoken Terminus',
    year: 2026,
    runtime: '4 min 10 sec',
    genre: 'Experimental Sci-Fi',
    country: 'Pakistan',
    creator: 'Kainat Ali',
    description:
      'A science-fiction meditation on language, mystery, human connection and the boundaries of understanding.',
    poster:
      'https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/21257650_1788675699651661.jpg',
    videoUrl: ''
  }
];

// --------------------------------------------------
// SERIES
// --------------------------------------------------

const FALLBACK_SERIES = [
  {
    id: 'the-other-woman',
    title: 'The Other Woman',
    year: 2026,
    genre: 'Psychological Thriller',
    language: 'English',
    creator: 'Kainat Ali',
    description:
      'A perfect marriage. An impossible message. A secret that refuses to stay buried.',
    runtime: '24 min',
    poster: 'https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/Screenshot_20261101_112024_Flow.jpg',
    episodes: [
      {
        id: 'tow-ep1',
        number: 1,
        title: 'The First Message',
        runtime: '5 min',
        videoUrl: '',
        status: 'available'
      },
{
  id: 'tow-ep2',
  number: 2,
  title: 'Someone Knows',
  runtime: '5 min',
  videoUrl: '',
  status: 'available'
},
      {
        id: 'tow-ep3',
        number: 3,
        title: 'The Photograph',
        runtime: '5 min',
        videoUrl: '',
        status: 'upcoming'
      },
      {
        id: 'tow-ep4',
        number: 4,
        title: "Don't Trust Him",
        runtime: '5 min',
        videoUrl: '',
        status: 'upcoming'
      },
      {
        id: 'tow-ep5',
        number: 5,
        title: 'The Other Woman',
        runtime: '4 min',
        videoUrl: '',
        status: 'upcoming'
      }
    ]
  }
];

// --------------------------------------------------
// APP
// --------------------------------------------------

function App() {
  const completedPlaybackCount = useRef(0);
  const interstitialPrepared = useRef(false);
  const [films, setFilms] = useState(FALLBACK_FILMS);
  const [selected, setSelected] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [streamPlaybackUrl, setStreamPlaybackUrl] = useState('');
  const [clipThumbnailUrls, setClipThumbnailUrls] = useState({});

  const [query, setQuery] = useState('');
  const [watchlist, setWatchlist] = useState([]);
  const [activePage, setActivePage] = useState('home');

  const [selectedSeries, setSelectedSeries] = useState(null);
  const [seriesList, setSeriesList] = useState(FALLBACK_SERIES);
  const [selectedEpisode, setSelectedEpisode] = useState(null);
  const [episodePlaybackUrl, setEpisodePlaybackUrl] = useState('');

  const [user, setUser] = useState(null);
  const isAdmin = user?.email?.trim().toLowerCase() === 'alikainat912@gmail.com';
  const [authMode, setAuthMode] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');

  const [loadingFilms, setLoadingFilms] = useState(true);
  const [watchlistLoading, setWatchlistLoading] = useState(false);
  const [billingMessage, setBillingMessage] = useState('');
  const [playbackSessionId] = useState(() => {
    try {
      const key = 'aiflix_playback_session_id';
      const existing = window.sessionStorage.getItem(key);
      if (existing) return existing;
      const created = window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : 'aiflix-' + Date.now() + '-' + Math.random().toString(36).slice(2);
      window.sessionStorage.setItem(key, created);
      return created;
    } catch {
      return 'aiflix-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    }
  });

  // ------------------------------------------------
  // AUTHENTICATION
  // ------------------------------------------------

  useEffect(() => {
    let mounted = true;

    const getUser = async () => {
      const {
        data: { user: currentUser },
        error
      } = await supabase.auth.getUser();

      if (mounted && !error) {
        setUser(currentUser);
      }
    };

    getUser();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (mounted) {
        setUser(session?.user || null);
        if (event === 'PASSWORD_RECOVERY') {
          setAuthError('');
          setAuthMessage('');
          setAuthMode('reset');
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // ------------------------------------------------
    // ADMOB TEST BANNER — HOME/BROWSE ONLY, NEVER OVER VIDEO PLAYBACK
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    const shouldShowBanner =
      (activePage === 'home' || activePage === 'browse') &&
      !selected && !selectedEpisode && !authMode;
    let cancelled = false;
    const updateBanner = async () => {
      try {
        if (!shouldShowBanner) {
          await AdMob.hideBanner();
          return;
        }
        const canRequestAds = await ensureAdMobReady();
        if (!canRequestAds || cancelled) return;
        await AdMob.showBanner({
          adId: ADMOB_TEST_BANNER_ID,
          adSize: BannerAdSize.ADAPTIVE_BANNER,
          position: BannerAdPosition.BOTTOM_CENTER,
          margin: 0
        });
      } catch (error) {
        console.warn('AdMob banner unavailable:', error);
      }
    };
    updateBanner();
    return () => {
      cancelled = true;
      AdMob.hideBanner().catch(() => {});
    };
  }, [activePage, selected, selectedEpisode, authMode]);

  // PRELOAD A TEST INTERSTITIAL IN ADVANCE; DISPLAY ONLY AFTER EVERY 3 VIEWING SESSIONS
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let cancelled = false;
    const prepare = async () => {
      try {
        const canRequestAds = await ensureAdMobReady();
        if (!canRequestAds || cancelled) return;
        await AdMob.prepareInterstitial({ adId: ADMOB_TEST_INTERSTITIAL_ID });
        if (!cancelled) interstitialPrepared.current = true;
      } catch (error) {
        interstitialPrepared.current = false;
        console.warn('AdMob interstitial unavailable:', error);
      }
    };
    prepare();
    return () => { cancelled = true; };
  }, []);

// LOAD FILMS FROM SUPABASE
  // ------------------------------------------------

  useEffect(() => {
    let mounted = true;

    const loadMovies = async () => {
      try {
        const { data, error } = await supabase
          .from('movies')
          .select('*')
          .order('year', { ascending: false });

        if (error) {
          console.error('Could not load movies:', error.message);
          if (mounted) setFilms(FALLBACK_FILMS);
          return;
        }

        if (!mounted) return;

        const normalizedEpisodeTitle = (value) => (value || '').trim().toLowerCase();
        const seriesEpisodeTitles = new Set(
          FALLBACK_SERIES.flatMap((series) =>
            series.episodes.map((episode) => normalizedEpisodeTitle(episode.title))
          )
        );

        const databaseFilms = (data || []).filter((movie) =>
          movie.cloudflare_uid !== '8ac6f743618c117930f379ea4905a9e3' &&
          !String(movie.video_url || '').includes('8ac6f743618c117930f379ea4905a9e3') &&
          !/beginning of something greater/i.test(movie.title || '') &&
          !seriesEpisodeTitles.has(normalizedEpisodeTitle(movie.title))
        ).map((movie) => {
          const existingFilm = FALLBACK_FILMS.find(
            (film) =>
              film.title.trim().toLowerCase() ===
              movie.title?.trim().toLowerCase()
          );

          return {
            id: existingFilm?.id || movie.id,
            title: movie.title || 'Untitled Film',
            year: movie.year || 2026,
            runtime: movie.duration || existingFilm?.runtime || '',
            genre: movie.genre || existingFilm?.genre || 'Original Cinema',
            country: existingFilm?.country || 'International',
            creator: movie.director || existingFilm?.creator || 'Kainat Ali',
            description:
              movie.description ||
              existingFilm?.description ||
              'An original film from AI Flix.',
            poster:
              movie.poster_url?.trim() ||
              existingFilm?.poster ||
              '',
            // Full films must be hosted on private AI FLIX Stream for membership protection.
            videoUrl: ''
          };
        });

        const mergedFilms = [...databaseFilms];

        FALLBACK_FILMS.forEach((fallbackFilm) => {
          const exists = mergedFilms.some(
            (film) =>
              film.title.trim().toLowerCase() ===
              fallbackFilm.title.trim().toLowerCase()
          );

          if (!exists) {
            mergedFilms.push(fallbackFilm);
          }
        });

        // Preserve Cloudflare Stream entries loaded in parallel (for example, Delusion).
        // The movie loader must not overwrite them if its request finishes later.
        setFilms((current) => [
          ...mergedFilms,
          ...current.filter((film) =>
            film.streamUid &&
            !mergedFilms.some((movie) => movie.title?.trim().toLowerCase() === film.title?.trim().toLowerCase())
          )
        ]);
      } catch (error) {
        console.error('Unexpected movie loading error:', error);
        if (mounted) setFilms(FALLBACK_FILMS);
      } finally {
        if (mounted) setLoadingFilms(false);
      }
    };

    loadMovies();

    return () => {
      mounted = false;
    };
  }, []);

  // ------------------------------------------------
  // LOAD PRIVATE CLOUDFLARE STREAM CATALOGUE
  // ------------------------------------------------
  useEffect(() => {
    let mounted = true;
    const loadStreamCatalogue = async () => {
      const { data, error } = await supabase
        .from('stream_videos')
        .select('id,title,description,year,duration,genre,poster_url,cloudflare_uid,status,created_at')
        .eq('status', 'ready')
        .order('created_at', { ascending: false });
      if (error) {
        console.warn('Stream catalogue unavailable:', error.message);
        return;
      }
      if (!mounted || !data?.length) return;
      const normalizedTitle = (value) => (value || '').trim().toLowerCase();
      const matchedEpisodeTitles = new Set(
        FALLBACK_SERIES.flatMap((series) => series.episodes.map((episode) => normalizedTitle(episode.title)))
      );
      const streamFilms = data
        .filter((video) =>
          video.cloudflare_uid !== '8ac6f743618c117930f379ea4905a9e3' &&
          !/beginning of something greater/i.test(video.title || '') &&
          !matchedEpisodeTitles.has(normalizedTitle(video.title))
        )
        .map((video) => ({
          id: 'stream-' + video.id,
          title: video.title,
          year: video.year,
          runtime: video.duration || '',
          genre: video.genre || 'Original Cinema',
          country: 'AI FLIX',
          creator: /music/i.test(video.genre || '') ? 'Kainat Ali' : 'AI FLIX',
          description: video.description || 'An original film from AI FLIX.',
          poster: video.poster_url || (/movie clip/i.test(video.genre || '') ? '' : ''),
          videoUrl: '',
          streamUid: video.cloudflare_uid
        }));
      setSeriesList((current) => current.map((series) => ({
        ...series,
        episodes: series.episodes.map((episode) => {
          const streamEpisode = data.find((video) =>
            normalizedTitle(video.title) === normalizedTitle(episode.title)
          );
          return streamEpisode
            ? { ...episode, streamUid: streamEpisode.cloudflare_uid, status: 'available', videoUrl: '' }
            : { ...episode, streamUid: '', videoUrl: '' };
        })
      })));
      setFilms((current) => [
        ...streamFilms,
        ...current.filter((film) =>
          !film.streamUid &&
          !matchedEpisodeTitles.has(normalizedTitle(film.title)) &&
          !streamFilms.some((streamFilm) =>
            normalizedTitle(streamFilm.title) === normalizedTitle(film.title)
          )
        )
      ]);
    };
    // Load Cloudflare episodes immediately, in parallel with the movie catalogue.
    // Do not wait for the movie loader before resolving episode availability.
    loadStreamCatalogue();
    return () => { mounted = false; };
  }, []);

  // ------------------------------------------------
  // LOAD WATCHLIST
  // ------------------------------------------------

  useEffect(() => {
    let mounted = true;

    const loadWatchlist = async () => {
      if (!user) {
        setWatchlist([]);
        return;
      }

      setWatchlistLoading(true);

      try {
        const { data, error } = await supabase
          .from('watchlist')
          .select('movie_id')
          .eq('user_id', user.id);

        if (error) {
          console.error('Could not load My List:', error.message);
          return;
        }

        if (mounted) {
          setWatchlist(
            (data || []).map((item) => String(item.movie_id))
          );
        }
      } finally {
        if (mounted) {
          setWatchlistLoading(false);
        }
      }
    };

    loadWatchlist();

    return () => {
      mounted = false;
    };
  }, [user]);

  // ------------------------------------------------
  // SEARCH
  // ------------------------------------------------

  const isMovieClip = (film) => /movie clip/i.test(film.genre || '');
  const movieClips = useMemo(
    () => films.filter((film) => isMovieClip(film) && film.streamUid && !/^(zindagi|sacrifice|no regrets)$/i.test((film.title || '').trim())).map((film) => {
      const marker = '\\nFULL_MOVIE_TITLE: ';
      const markerIndex = (film.description || '').lastIndexOf(marker);
      const fullMovieTitle = markerIndex >= 0 ? film.description.slice(markerIndex + marker.length).trim() : '';
      const clipDescription = markerIndex >= 0 ? film.description.slice(0, markerIndex).trim() : film.description;
      const fullMovie = fullMovieTitle
        ? films.find((candidate) => !isMovieClip(candidate) && candidate.title.trim().toLowerCase() === fullMovieTitle.toLowerCase())
        : null;
      return { ...film, poster: clipThumbnailUrls[film.id] || film.poster, clipDescription, fullMovie };
    }),
    [films, clipThumbnailUrls]
  );
  useEffect(() => {
    let active = true;
    const loadClipThumbnails = async () => {
      const thumbnailVideos = films.filter((film) =>
        ((/movie clip/i.test(film.genre || '') && !/^zindagi$/i.test((film.title || '').trim())) ||
          (/music/i.test(film.genre || '') && !/^(delusion)$/i.test((film.title || '').trim()))) &&
        film.streamUid
      );
      const entries = await Promise.all(thumbnailVideos.map(async (clip) => {
        const { data, error } = await supabase.functions.invoke('create-stream-playback', {
          body: { videoUid: clip.streamUid, thumbnailOnly: true }
        });
        if (error || !data?.token) {
          console.warn('Could not load video thumbnail:', clip.title, error || data?.error);
          return [clip.id, ''];
        }
        const imageUrl = `https://customer-rj4uc1jy6dl9xr21.cloudflarestream.com/${data.token}/thumbnails/thumbnail.jpg?time=1s&height=640`;
        return [clip.id, imageUrl];
      }));
      if (active) setClipThumbnailUrls(Object.fromEntries(entries));
    };
    if (user && films.some((film) =>
      film.streamUid &&
      ((/movie clip/i.test(film.genre || '') && !/^zindagi$/i.test((film.title || '').trim())) ||
        (/music/i.test(film.genre || '') && !/^(delusion)$/i.test((film.title || '').trim())))
    )) {
      loadClipThumbnails();
    } else {
      setClipThumbnailUrls({});
    }
    return () => { active = false; };
  }, [films, user]);

  const isMusicVideo = (film) => /music/i.test(film.genre || '');
  // Show published music videos in the AI FLIX Music catalogue.
  const musicVideos = useMemo(
    () => films
      .filter((film) => isMusicVideo(film) && !isMovieClip(film) && !/^(delusion)$/i.test((film.title || '').trim()))
      .map((film) => ({ ...film, poster: clipThumbnailUrls[film.id] || film.poster }))
      .sort((a, b) => {
        const featuredTitles = ['aaj hum azaad', 'i was born to be a legend'];
        const aRank = featuredTitles.indexOf((a.title || '').trim().toLowerCase());
        const bRank = featuredTitles.indexOf((b.title || '').trim().toLowerCase());
        return (aRank < 0 ? featuredTitles.length : aRank) - (bRank < 0 ? featuredTitles.length : bRank);
      }),
    [films, clipThumbnailUrls]
  );

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const movieCatalogue = films.filter((film) => !isMusicVideo(film) && !isMovieClip(film));
    if (!q) return movieCatalogue;

    return movieCatalogue.filter((film) =>
      [film.title, film.genre, film.country, film.creator].some(
        (value) => value && value.toLowerCase().includes(q)
      )
    );
  }, [query, films]);

  const heroFilm = films[0] || null;

  // ------------------------------------------------
  // HELPERS
  // ------------------------------------------------

  const clearAuthMessages = () => {
    setAuthError('');
    setAuthMessage('');
  };

  const changePage = (page) => {
    setActivePage(page);
    setQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAccount = () => {
    clearAuthMessages();
    setAuthMode(user ? 'account' : 'login');
  };

  // ------------------------------------------------
  // WATCHLIST
  // ------------------------------------------------

  const toggleWatchlist = async (id) => {
    if (!user) {
      clearAuthMessages();
      setAuthError('Please sign in to use My List.');
      setAuthMode('login');
      return;
    }

    const movieId = String(id);
    const alreadySaved = watchlist.includes(movieId);

    if (alreadySaved) {
      const { error } = await supabase
        .from('watchlist')
        .delete()
        .eq('user_id', user.id)
        .eq('movie_id', movieId);

      if (error) {
        alert('Could not remove film: ' + error.message);
        return;
      }

      setWatchlist((current) =>
        current.filter((item) => item !== movieId)
      );
    } else {
      const { error } = await supabase
        .from('watchlist')
        .insert({
          user_id: user.id,
          movie_id: movieId
        });

      if (error) {
        alert('Could not save film: ' + error.message);
        return;
      }

      setWatchlist((current) => [...current, movieId]);
    }
  };

  // ------------------------------------------------
  // FILM PLAYER
  // ------------------------------------------------

  const openFilm = (film) => {
    setSelected(film);
    setPlaying(false);
    setStreamPlaybackUrl('');
  };

  const releasePlaybackSession = async () => {
    if (!user) return;
    try {
      await supabase.functions.invoke('playback-session', {
        body: { action: 'release', sessionId: playbackSessionId }
      });
    } catch (error) {
      console.warn('Could not release playback session:', error);
    }
  };

  const finishViewingSession = async () => {
    if (!Capacitor.isNativePlatform()) return;
    completedPlaybackCount.current += 1;
    if (completedPlaybackCount.current % 3 !== 0) return;
    if (!interstitialPrepared.current) {
      try {
        await AdMob.prepareInterstitial({ adId: ADMOB_TEST_INTERSTITIAL_ID });
        interstitialPrepared.current = true;
      } catch (error) {
        console.warn('AdMob interstitial was not ready:', error);
        return;
      }
    }
    try {
      interstitialPrepared.current = false;
      await AdMob.hideBanner();
      await AdMob.showInterstitial();
    } catch (error) {
      console.warn('AdMob interstitial could not be shown:', error);
    } finally {
      try {
        await AdMob.prepareInterstitial({ adId: ADMOB_TEST_INTERSTITIAL_ID });
        interstitialPrepared.current = true;
      } catch (error) {
        interstitialPrepared.current = false;
        console.warn('AdMob could not preload the next interstitial:', error);
      }
    }
  };

  const closeFilm = () => {
    const wasPlaying = playing;
    releasePlaybackSession();
    setSelected(null);
    setPlaying(false);
    setStreamPlaybackUrl('');
    if (wasPlaying) finishViewingSession();
  };

  const closeEpisode = () => {
    const wasViewing = Boolean(selectedEpisode);
    releasePlaybackSession();
    setSelectedEpisode(null);
    setEpisodePlaybackUrl('');
    if (wasViewing) finishViewingSession();
  };

  const playSelectedFilm = async () => {
    if (!user) {
      setAuthError('Please sign in to watch films.');
      setAuthMode('login');
      return;
    }
    if (!selected?.streamUid) {
      setBillingMessage('This title is not yet available for secure AI FLIX streaming. It will be playable once it is hosted on AI FLIX Stream.');
      setAuthMode('account');
      return;
    }
    if (selected?.streamUid) {
      const { data, error } = await supabase.functions.invoke('create-stream-playback', {
        body: { videoUid: selected.streamUid, sessionId: playbackSessionId }
      });
      if (error || !data?.token) {
        setBillingMessage(data?.error || error?.message || 'Could not start secure playback.');
        setAuthMode('account');
        return;
      }
      setStreamPlaybackUrl('https://customer-rj4uc1jy6dl9xr21.cloudflarestream.com/' + data.token + '/iframe');
    }
    setPlaying(true);
  };

  const watchEpisode = async (episode) => {
    if (!user) {
      setAuthError('Please sign in to watch this episode.');
      setAuthMode('login');
      return;
    }
    if (!episode.streamUid) {
      setBillingMessage('This episode is not yet published on Cloudflare Stream.');
      return;
    }
    const { data, error } = await supabase.functions.invoke('create-stream-playback', {
      body: { videoUid: episode.streamUid, sessionId: playbackSessionId }
    });
    if (error || !data?.token) {
      setBillingMessage(data?.error || error?.message || 'Could not start secure episode playback.');
      setAuthMode('account');
      return;
    }
    setEpisodePlaybackUrl('https://customer-rj4uc1jy6dl9xr21.cloudflarestream.com/' + data.token + '/iframe');
    setSelectedEpisode(episode);
  };

  // ------------------------------------------------
  // SIGN IN
  // ------------------------------------------------

  const signIn = async () => {
    clearAuthMessages();

    if (!email.trim() || !password) {
      setAuthError('Please enter your email and password.');
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) {
      setAuthError(error.message);
      return;
    }

    setAuthMode(null);
    setEmail('');
    setPassword('');
  };

  // ------------------------------------------------
  // PASSWORD RECOVERY
  // ------------------------------------------------

  const requestPasswordReset = async () => {
    clearAuthMessages();
    if (!email.trim()) {
      setAuthError('Enter your account email address first.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo: window.location.origin }
    );
    if (error) {
      setAuthError(error.message);
      return;
    }
    setAuthMessage('If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.');
  };

  const updatePassword = async () => {
    clearAuthMessages();
    if (password.length < 6) {
      setAuthError('Your new password must contain at least 6 characters.');
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setAuthError(error.message);
      return;
    }
    setPassword('');
    setAuthMessage('Your password has been updated. You can now sign in.');
    setAuthMode('login');
  };

  // ------------------------------------------------
  // SIGN UP
  // ------------------------------------------------

  const signUp = async () => {
    clearAuthMessages();

    if (!fullName.trim() || !email.trim() || !password) {
      setAuthError('Please complete all fields.');
      return;
    }

    if (password.length < 6) {
      setAuthError('Your password must contain at least 6 characters.');
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() }
      }
    });

    if (error) {
      setAuthError(error.message);
      return;
    }

    if (data.session) {
      setAuthMode(null);
      setEmail('');
      setPassword('');
      setFullName('');
    } else {
      setAuthMessage(
        'Account created. Please check your email to confirm your account before signing in.'
      );
    }
  };

  // ------------------------------------------------
  // SIGN OUT
  // ------------------------------------------------

  const signOut = async () => {
    await releasePlaybackSession();
    const { error } = await supabase.auth.signOut();

    if (error) {
      setAuthError(error.message);
      return;
    }

    setAuthMode(null);
    setActivePage('home');
  };

  // ------------------------------------------------
  useEffect(() => {
    if (!user || (!playing && !selectedEpisode)) return;
    let active = true;
    const heartbeat = async () => {
      const { data, error } = await supabase.functions.invoke('playback-session', {
        body: { action: 'heartbeat', sessionId: playbackSessionId }
      });
      if (active && (error || data?.active !== true)) {
        // Fail closed: never keep a stream playing when the server cannot
        // confirm that this device still owns the account's playback lease.
        setPlaying(false);
        setSelected(null);
        setStreamPlaybackUrl('');
        setSelectedEpisode(null);
        setEpisodePlaybackUrl('');
        setBillingMessage(
          error
            ? 'We could not verify your playback session. Playback has been stopped for your account security. Please try again.'
            : 'Your AI FLIX account is playing on another screen. Close playback on that device before watching here.'
        );
        setAuthMode('account');
      }
    };
    heartbeat();
    const timer = window.setInterval(heartbeat, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user, playing, selectedEpisode, playbackSessionId]);

  // RENDER
  // ------------------------------------------------

  return (
    <div className="app">

      {/* NAVIGATION */}

      <header className="nav">
        <div
          className="brand"
          onClick={() => changePage('home')}
          style={{ cursor: 'pointer' }}
        >
          <img src="/aiflix-logo.svg" alt="AI FLIX" className="brandLogo" />
        </div>

        <nav>
          <button onClick={() => changePage('home')}>Home</button>
          <button onClick={() => changePage('browse')}>Movies</button>
          <button onClick={() => changePage('series')}>Series</button>
          <button onClick={() => changePage('music')}>Music</button>
          <button onClick={() => changePage('mylist')}>My List</button>
          <button onClick={() => changePage('categories')}>
            Categories
          </button>
          <button onClick={() => changePage('about')}>About Us</button>
          {isAdmin && <button onClick={() => changePage('studio')}>Studio</button>}
        </nav>

        <div className="navRight">
          <div className="search">
            <Search size={18} />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActivePage('browse');
              }}
              placeholder="Search films..."
              aria-label="Search films"
            />
          </div>

          <button
            className="iconBtn"
            onClick={openAccount}
            aria-label="Your account"
          >
            <User size={19} />
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}

      <main>

        {/* SERIES DETAIL PAGE */}

        {activePage === 'submissions' && isAdmin ? (
          <AdminSubmissions user={user} />
        ) : activePage === 'studio' && isAdmin ? (
          <Studio onPublished={(video) => setFilms((current) => [
              { id: 'stream-' + video.id, title: video.title, year: video.year, runtime: video.duration || '', genre: video.genre || 'Original Cinema', country: 'AI FLIX', creator: /music/i.test(video.genre || '') ? 'Kainat Ali' : 'AI FLIX', description: video.description || '', poster: video.poster_url || '', videoUrl: '', streamUid: video.cloudflare_uid },
              ...current.filter((film) =>
                film.streamUid !== video.cloudflare_uid &&
                film.title.trim().toLowerCase() !== video.title.trim().toLowerCase()
              )
            ])} />
        ) : activePage === 'series-detail' && selectedSeries ? (
          <section className="section">
            <button
              className="secondary"
              onClick={() => changePage('series')}
            >
              ← Back to Series
            </button>

            <div style={{ padding: '30px 0', maxWidth: '750px' }}>
              <div className="eyebrow">
                AI FLIX ORIGINAL SERIES • {selectedSeries.year}
              </div>

              <h1 style={{ fontSize: 'clamp(30px, 5vw, 48px)' }}>
                {selectedSeries.title}
              </h1>

              <p className="meta">
                {selectedSeries.genre} • {selectedSeries.language} •{' '}
                {selectedSeries.episodes.length} Episodes
              </p>

              <p className="description">
                {selectedSeries.description}
              </p>

              <p className="creator">
                Created by {selectedSeries.creator}
              </p>
            </div>

            <div className="sectionHead">
              <h2>Episodes</h2>
            </div>

            <div style={{ display: 'grid', gap: '12px' }}>
              {selectedSeries.episodes.map((episode) => (
                <article
                  key={episode.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '15px',
                    padding: '16px',
                    background: '#15171e',
                    border: '1px solid #292b33',
                    borderRadius: '12px'
                  }}
                >
                  <div
                    style={{
                      minWidth: '45px',
                      height: '45px',
                      display: 'grid',
                      placeItems: 'center',
                      background: '#292b33',
                      borderRadius: '8px',
                      fontWeight: 800
                    }}
                  >
                    {String(episode.number).padStart(2, '0')}
                  </div>

                  <div style={{ flex: 1 }}>
                    <h3 style={{ margin: '0 0 6px' }}>
                      {episode.title}
                    </h3>

                    <p
                      style={{
                        margin: 0,
                        color: '#999',
                        fontSize: '13px'
                      }}
                    >
                      Episode {episode.number} • {episode.runtime}
                    </p>
                  </div>

                  {episode.status === 'available' && episode.streamUid ? (
                    <button
                      className="primary"
                      onClick={() => watchEpisode(episode)}
                    >
                      <Play size={16} fill="currentColor" />
                      Watch
                    </button>
                  ) : (
                    <span style={{ color: '#aaa', fontSize: '12px' }}>
                      Coming Soon
                    </span>
                  )}
                </article>
              ))}
            </div>
          </section>

        ) : activePage === 'music' ? (

          /* AI FLIX MUSIC CATALOGUE */

          <section className="section">
            <div className="sectionHead"><h2>AI FLIX MUSIC</h2></div>
            <p className="description">Original music and music videos from AI FLIX artists.</p>
            {musicVideos.length === 0 ? (
              <div className="emptyState">
                <h2>Music is coming to AI FLIX</h2>
                <p>Original songs and music videos will appear here.</p>
              </div>
            ) : (
              <div className="grid">
                {musicVideos.map((video) => (
                  <article className="card musicVideoCard" key={video.id} onClick={() => openFilm(video)}>
                    {video.poster ? <img src={video.poster} alt={video.title} style={{ width: '100%', aspectRatio: '2 / 3', height: 'auto', objectFit: 'cover', display: 'block' }} /> : (
                      <div style={{ aspectRatio: '2 / 3', display: 'grid', placeItems: 'center', padding: 20, boxSizing: 'border-box', background: 'linear-gradient(145deg, #301018, #09090d)', textAlign: 'center' }}>
                        <div><div className="eyebrow">AI FLIX MUSIC</div><h2 style={{ color: '#fff', fontSize: 28 }}>{video.title}</h2><p style={{ color: '#bbb' }}>{video.creator || 'Original Music'}</p></div>
                      </div>
                    )}
                    <div className="cardOverlay"><span>{video.runtime || 'Music Video'}</span><span>Original Music</span></div>
                    <div className="cardBody"><h3>{video.title}</h3><p>{video.creator || 'AI FLIX Music'} • {video.year}</p></div>
                  </article>
                ))}
              </div>
            )}
          </section>

        ) : activePage === 'series' ? (

          /* SERIES CATALOGUE */

          <section className="section">
            <div className="sectionHead">
              <h2>AI Flix Original Series</h2>
            </div>

            <div className="grid">
              {seriesList.map((series) => (
                <article
                  className="card"
                  key={series.id}
                  onClick={() => {
                    setSelectedSeries(series);
                    changePage('series-detail');
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  {series.poster ? (
                    <img src={series.poster} alt={series.title} />
                  ) : (
                    <div
                      style={{
                        aspectRatio: '2 / 3',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        padding: '20px',
                        boxSizing: 'border-box',
                        background:
                          'linear-gradient(145deg, #29202b, #09090d)'
                      }}
                    >
                      <div>
                        <div className="eyebrow">AI FLIX ORIGINAL</div>
                        <h2
                          style={{
                            fontFamily: 'Georgia, serif',
                            fontSize: '28px'
                          }}
                        >
                          THE OTHER WOMAN
                        </h2>
                        <p style={{ color: '#aaa' }}>
                          A psychological thriller
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="cardBody">
                    <h3>{series.title}</h3>
                    <p>
                      {series.genre} • {series.episodes.length} Episodes
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>

        ) : activePage === 'mylist' ? (

          /* MY LIST PAGE */

          <section className="section myListPage">
            <div className="sectionHead">
              <h2>My List</h2>
            </div>

            {!user ? (
              <div className="emptyState">
                <h2>Sign in to view My List</h2>
                <p>Sign in to save your favourite original films.</p>
                <button
                  className="primary"
                  onClick={() => {
                    clearAuthMessages();
                    setAuthMode('login');
                  }}
                >
                  Sign In
                </button>
              </div>
            ) : watchlistLoading ? (
              <div className="emptyState">
                <p>Loading your list...</p>
              </div>
            ) : films.filter((film) =>
                watchlist.includes(String(film.id))
              ).length === 0 ? (
              <div className="emptyState">
                <h2>Your list is empty</h2>
                <p>Films you save will appear here.</p>
                <button
                  className="primary"
                  onClick={() => changePage('browse')}
                >
                  Browse Films
                </button>
              </div>
            ) : (
              <div className="grid">
                {films
                  .filter((film) =>
                    watchlist.includes(String(film.id))
                  )
                  .map((film) => (
                    <article
                      className="card"
                      key={film.id}
                      onClick={() => openFilm(film)}
                    >
                      <img src={film.poster} alt={film.title} />

                      <div className="cardOverlay">
                        <span>{film.runtime}</span>
                        <span>{film.genre}</span>
                      </div>

                      <div className="cardBody">
                        <h3>{film.title}</h3>
                        <p>{film.country} • {film.year}</p>
                      </div>
                    </article>
                  ))}
              </div>
            )}
          </section>

        ) : activePage === 'about' ? (
          <section className="aboutPage">
            <div className="aboutHero">
              <span className="eyebrow">ABOUT AI FLIX</span>
              <h1>Cinema Has No Boundaries.<br/><em>Neither Do Stories.</em></h1>
              <p>AI FLIX is an independent cinema and entertainment platform built to bring original productions and distinctive independent films to audiences everywhere.</p>
            </div>

            <div className="aboutStory">
              <div>
                <span className="eyebrow">OUR PURPOSE</span>
                <h2>A home for stories<br/><em>worth discovering.</em></h2>
              </div>
              <p>We bring together original films and series, independent voices and emerging forms of cinema. Through production, film acquisition, distribution and streaming, AI FLIX aims to create more opportunities for distinctive stories to reach audiences.</p>
            </div>

            <div className="aboutPillars">
              <article><span>01</span><h3>Original Productions</h3><p>Developing and producing films and series with a distinct creative identity.</p></article>
              <article><span>02</span><h3>Independent Cinema</h3><p>Discovering independent filmmakers and stories from different places and perspectives.</p></article>
              <article><span>03</span><h3>AI & Emerging Cinema</h3><p>Exploring AI-generated, AI-assisted and experimental filmmaking alongside traditional independent cinema.</p></article>
              <article><span>04</span><h3>Streaming & Distribution</h3><p>Building digital routes for films to be presented, discovered and watched.</p></article>
            </div>

            <section className="aboutFounder" aria-labelledby="founder-title">
              <div className="aboutFounderPortrait">
                <img
                  src="/founder-kainat.webp"
                  alt="Kainat Ali, Founder and Creative Director of AI FLIX"
                  loading="lazy"
                />
              </div>
              <div className="aboutFounderCopy">
                <span className="eyebrow">MEET THE FOUNDER</span>
                <h2 id="founder-title">Kainat Ali</h2>
                <p className="founderRole">FOUNDER &amp; CREATIVE DIRECTOR</p>
                <p>An independent filmmaker and writer, Kainat Ali founded AI FLIX to create a home for original productions and independent cinematic storytelling.</p>
                <p>With a background in law and a passion for storytelling, she brings together writing, creative direction and emerging filmmaking technologies to develop stories beyond conventional boundaries.</p>
                <p>Her work includes <em>The Night The Flag Changed</em>, <em>Nothing Left to Lose</em> and <em>The Unspoken Terminus</em>.</p>
              </div>
            </section>

            <div className="aboutConnect">
              <span className="eyebrow">BE PART OF THE STORY</span>
              <h2>Let's connect.</h2>
              <p>Are you a filmmaker, creative collaborator or cinema enthusiast? Follow our journey and get in touch.</p>
              <div className="aboutActions">
                <a className="primary" href="https://www.instagram.com/aiflixmovies/" target="_blank" rel="noreferrer">Follow AI FLIX on Instagram</a>
                <span className="aboutPlaySoon">Google Play app link coming soon</span>
              </div>
            </div>
          </section>

        ) : activePage === 'categories' ? (

          /* CATEGORIES PAGE */

          <section className="section">
            <div className="sectionHead">
              <h2>Explore Categories</h2>
            </div>

            <div className="chips">
              {[...new Set(
                films.map((film) => film.genre).filter(Boolean)
              )].map((category) => (
                <button
                  key={category}
                  onClick={() => {
                    setQuery(category);
                    setActivePage('browse');
                  }}
                >
                  {category}
                </button>
              ))}
            </div>
          </section>

        ) : (

          /* HOME AND MOVIE BROWSE PAGES */

          <>
            {/* AI FLIX CINEMATIC BRAND TRAILER */}
            {activePage === 'home' && (
              <section className="brandTrailerSection" aria-label="AI FLIX brand trailer">
                <div className="brandTrailerHeading">
                  <span className="eyebrow">THE AI FLIX STORY</span>
                  <h1>AI FLIX <em>— The Beginning of Something Greater</em></h1>
                  <p>Your Home for Cinema.</p>
                </div>
                <div className="brandTrailerFrame">
                  <iframe
                    src="https://customer-rj4uc1jy6dl9xr21.cloudflarestream.com/8ac6f743618c117930f379ea4905a9e3/iframe?autoplay=true&muted=true&controls=true&loop=true&preload=true"
                    title="AI FLIX — The Beginning of Something Greater"
                    allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
                    allowFullScreen
                    loading="eager"
                  />
                </div>
              </section>
            )}

            {/* THE OTHER WOMAN — FEATURED HOMEPAGE HERO */}
            {activePage === 'home' && (
              <section
                className="hero heroPremium baliHero"
                style={{backgroundImage:"url(https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/Screenshot_20261101_112024_Flow.jpg)"}}
              >
                <div className="heroShade" />
                <div className="heroCopy">
                  <span className="heroKicker">AI FLIX ORIGINAL SERIES</span>
                  <span className="eyebrow">A PSYCHOLOGICAL THRILLER</span>
                  <h1>THE OTHER WOMAN</h1>
                  <p className="description">
                    A perfect marriage. An impossible message. A secret that refuses to stay buried.
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      setSelectedSeries(seriesList[0] || FALLBACK_SERIES[0]);
                      changePage('series-detail');
                    }}
                  >
                    Explore Series <ChevronRight size={18}/>
                  </button>
                </div>
                <div className="heroIndex"><strong>01</strong><span> / AI FLIX ORIGINAL</span></div>
              </section>
            )}


            {/* MOVIE CLIPS — FIRST SECTION ON THE HOMEPAGE */}
            {activePage === 'home' && !query && (
              <section className="movieClipsSection" aria-label="Untold Confessions">
                <div className="movieClipsHeader">
                  <div>
                    <span className="eyebrow">THE SCENES YOU'LL REMEMBER</span>
                    <h2>Untold Confessions</h2>
                    <p>Watch a moment. Discover the full story.</p>
                  </div>
                  <span className="movieClipsCount">{String(movieClips.length).padStart(2, '0')} CLIPS</span>
                </div>
                {movieClips.length === 0 ? (
                  <div className="movieClipsEmpty">
                    <span className="movieClipsEmptyMark"><Film size={22}/></span>
                    <div><strong>First scenes coming soon</strong><p>Memorable moments from AI FLIX films will appear here.</p></div>
                  </div>
                ) : <div className="movieClipsRail">
                  {movieClips.map((clip) => (
                    <article className="movieClipCard" key={clip.id}>
                      <button
                        className="movieClipPoster"
                        onClick={() => openFilm(clip)}
                        aria-label={`Watch clip: ${clip.title}`}
                      >
                        {clip.poster && <img className="movieClipThumbnail" src={clip.poster} alt="" loading="lazy" onError={(event) => {
                          const image = event.currentTarget;
                          if (image.dataset.fallbackTried) {
                            image.style.display = 'none';
                            return;
                          }
                          image.dataset.fallbackTried = 'true';
                          image.style.display = 'none';
                        }} />}
                        <span className="movieClipPlay"><Play size={20} fill="currentColor" /></span>
                        <span className="movieClipTag">AI FLIX CLIP</span>
                        <span className="movieClipTitle">{clip.title}</span>
                      </button>
                      <p>{clip.clipDescription || 'A memorable scene from the AI FLIX collection.'}</p>
                      <div className="movieClipActions">
                        <button className="movieClipWatch" onClick={() => openFilm(clip)}>Watch Clip <ChevronRight size={15}/></button>
                        {clip.fullMovie && <button className="movieClipFull" onClick={() => openFilm(clip.fullMovie)}>Watch Full Movie <ChevronRight size={15}/></button>}
                      </div>
                    </article>
                  ))}
                </div>}
              </section>
            )}

                                    {/* FILM CATALOGUE */}

            <section className="section">
              <div className="sectionHead">
                <h2>
                  {query
                    ? 'Search Results'
                    : activePage === 'browse'
                      ? 'Browse Our Films'
                      : 'AI Flix Originals'}
                </h2>

                <ChevronRight size={20} />
              </div>

              {loadingFilms ? (
                <div className="emptyState">
                  <p>Loading films...</p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="emptyState">
                  <h2>No films found</h2>
                  <p>
                    Try another search or check back for future releases.
                  </p>

                  {query && (
                    <button
                      className="secondary"
                      onClick={() => setQuery('')}
                    >
                      Clear Search
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid">
                  {filtered.map((film) => (
                    <article
                      className="card"
                      key={film.id}
                      onClick={() => openFilm(film)}
                    >
                      <img src={film.poster} alt={film.title} />

                      <div className="cardOverlay">
                        <span>{film.runtime}</span>
                        <span>{film.genre}</span>
                      </div>

                      <div className="cardBody">
                        <h3>{film.title}</h3>
                        <p>{film.country} • {film.year}</p>
                      </div>
                    </article>
                  ))}

                  {!query && activePage === 'home' && (
                    <article className="card baliPosterCard">
                      <div className="baliPosterArtwork">
                        <img src="/bali-coming-soon.jpg" alt="BALI original — coming soon" />
                        <div className="baliPosterShade" />
                        <div className="baliPosterCopy">
                          <span className="eyebrow">AI FLIX ORIGINAL</span>
                          <h2>BALI</h2>
                          <p>COMING SOON</p>
                        </div>
                      </div>
                      <div className="cardBody">
                        <h3>Bali</h3>
                        <p>AI FLIX • Coming Soon</p>
                      </div>
                    </article>
                  )}
                </div>
              )}
            </section>

            {/* MUSIC SHOWCASE — ALL PUBLISHED MUSIC VIDEOS */}
            {!query && activePage === 'home' && (
              <section className="section musicShowcase">
                <div className="sectionHead">
                  <div>
                    <span className="eyebrow">SOUND. VISION. ORIGINALITY.</span>
                    <h2>AI FLIX Music Showcase</h2>
                  </div>
                  <button className="secondary" onClick={() => changePage('music')}>
                    View All Music <ChevronRight size={16} />
                  </button>
                </div>

                {musicVideos.length === 0 ? (
                  <div className="emptyState">
                    <p>New original music is coming soon.</p>
                  </div>
                ) : (
                  <div className="grid">
                    {musicVideos.map((video) => (
                      <article
                        className="card musicVideoCard"
                        key={video.id}
                        onClick={() => openFilm(video)}
                        style={{ cursor: 'pointer' }}
                      >
                        {video.poster ? (
                          <img
                            src={video.poster}
                            alt={video.title}
                            style={{ width: '100%', aspectRatio: '2 / 3', height: 'auto', objectFit: 'cover', display: 'block' }}
                          />
                        ) : (
                          <div style={{ aspectRatio: '2 / 3', display: 'grid', placeItems: 'center', padding: 20, boxSizing: 'border-box', background: 'linear-gradient(145deg, #301018, #09090d)', textAlign: 'center' }}>
                            <div>
                              <div className="eyebrow">AI FLIX MUSIC</div>
                              <h2 style={{ color: '#fff', fontSize: 28 }}>{video.title}</h2>
                              <p style={{ color: '#bbb' }}>{video.creator || 'Original Music'}</p>
                            </div>
                          </div>
                        )}
                        <div className="cardOverlay">
                          <span>{video.runtime || 'Music Video'}</span>
                          <span>Original Music</span>
                        </div>
                        <div className="cardBody">
                          <h3>{video.title}</h3>
                          <p>{video.creator || 'AI FLIX Music'} • {video.year}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* SERIES BELOW FILMS ON HOMEPAGE */}

            {!query && activePage === 'home' && (
              <section className="section seriesFeatured">
                <div className="sectionHead">
                  <h2>AI Flix Original Series</h2>
                  <ChevronRight size={20} />
                </div>

                {seriesList.map((series) => (
                  <article
                    className="seriesFeatureCard"
                    key={series.id}
                    onClick={() => {
                      setSelectedSeries(series);
                      changePage('series-detail');
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="seriesFeaturePoster">
                      {series.poster ? (
                        <img src={series.poster} alt={series.title} />
                      ) : (
                        <div className="seriesPosterPlaceholder">
                          <span>AI FLIX ORIGINAL</span>
                          <h2>THE OTHER WOMAN</h2>
                          <p>A psychological thriller</p>
                        </div>
                      )}
                    </div>

                    <div className="seriesFeatureInfo">
                      <span className="eyebrow">
                        AI FLIX ORIGINAL SERIES
                      </span>

                      <h2>{series.title}</h2>
                      <p>{series.genre}</p>

                      <p>
                        {series.episodes.length} Episodes · {series.language}
                      </p>

                      <button
                        className="primary"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedSeries(series);
                          changePage('series-detail');
                        }}
                      >
                        View Series
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}

            {/* HOMEPAGE LOWER SECTIONS */}

            {!query && activePage === 'home' && (
              <>
                <section className="section">
                  <div className="sectionHead">
                    <h2>More Original Films Coming Soon</h2>
                  </div>

                  <p
                    style={{
                      color: '#aaa',
                      maxWidth: '650px',
                      fontSize: '14px',
                      lineHeight: '1.9'
                    }}
                  >
                    Discover original stories and independent cinema created
                    by Kainat Ali. New films will join the AI Flix catalogue
                    as they are released.
                  </p>
                </section>

                <section className="section">
                  <div className="sectionHead">
                    <h2>Explore AI Cinema</h2>
                  </div>

                  <div className="chips">
                    {[...new Set(
                      films.map((film) => film.genre).filter(Boolean)
                    )].map((category) => (
                      <button
                        key={category}
                        onClick={() => {
                          setQuery(category);
                          setActivePage('browse');
                        }}
                      >
                        {category}
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}
          
            {!query && activePage === 'home' && (
              <>
                <section className="editorialIntro">
                  <div><span className="eyebrow">A DIFFERENT KIND OF STREAMING</span><h2>Stories worth<br/><em>staying for.</em></h2></div>
                  <p>Discover independent films, bold new voices and original series. Every title has a story. Every story has a place on AI FLIX.</p>
                </section>
                <section className="visualDiscover">
                  <div className="visualDiscoverHead"><div><span className="eyebrow">FIND YOUR NEXT WATCH</span><h2>Explore by mood</h2></div><span className="discoverNote">A world of stories, one screen.</span></div>
                  <div className="moodGrid">
                    <button className="moodTile moodDrama" onClick={()=>{setQuery('Drama');setActivePage('browse')}}><span>01 / EMOTION</span><strong>Drama</strong><i>Human stories. Lasting impact.</i></button>
                    <button className="moodTile moodThriller" onClick={()=>{setQuery('Thriller');setActivePage('browse')}}><span>02 / SUSPENSE</span><strong>Thrillers</strong><i>Expect the unexpected.</i></button>
                    <button className="moodTile moodSciFi" onClick={()=>{setQuery('Sci-Fi');setActivePage('browse')}}><span>03 / IMAGINATION</span><strong>Sci-Fi</strong><i>Beyond the familiar.</i></button>
                  </div>
                </section>
                <section className="slateSection">
                  <div className="slateArtwork"><div className="slateOrbit orbitOne"/><div className="slateOrbit orbitTwo"/><div className="slateMonogram">AF<span>+</span></div><span className="slateStamp">THE NEXT CHAPTER</span></div>
                  <div className="slateCopy"><span className="eyebrow">IN DEVELOPMENT · UPCOMING FEATURE</span><h2>New worlds.<br/><em>New voices.</em></h2><p>AI FLIX is building a home for ambitious original cinema. Follow our upcoming slate as new projects move from development to the screen.</p><button className="secondary" onClick={()=>changePage('series')}>Explore our originals <ChevronRight size={16}/></button></div>
                </section>
                <section className="manifestoBand"><span className="eyebrow">YOUR STORIES. YOUR SCREEN. YOUR WORLD.</span><h2>Independent cinema.<br/><em>Unbound.</em></h2><p>Made for curious minds and audiences everywhere.</p></section>
              </>
            )}
</>
        )}
      </main>

      {/* FOOTER */}

      <footer>
        <div
          className="brand"
          onClick={() => changePage('home')}
          style={{ cursor: 'pointer' }}
        >
          <img src="/aiflix-logo.svg" alt="AI FLIX" className="brandLogo" />
        </div>

        <p>© 2026 AI FLIX. Original films. Independent cinema.</p>
        <div className="footerLinks">
          <button onClick={() => changePage('about')}>About Us</button>
          <a href="https://www.instagram.com/aiflixmovies/" target="_blank" rel="noreferrer">Instagram</a>
        </div>

        <p>
          Support:{' '}
          <a href="mailto:support@aiflixmovies.com">
            support@aiflixmovies.com
          </a>
        </p>
      </footer>

      {/* AUTHENTICATION MODAL */}

      {authMode && (
        <div
          className="modal"
          onClick={() => setAuthMode(null)}
          style={{ zIndex: 100001 }}
        >
          <div
            className="modalCard authCard"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="close"
              onClick={() => setAuthMode(null)}
              aria-label="Close"
            >
              <X size={20} />
            </button>

            {authMode === 'login' && (
              <div className="modalContent">
                <div className="eyebrow">WELCOME BACK</div>
                <h2>Sign in to AI Flix</h2>
                <p>Continue exploring original cinema.</p>

                {authError && (
                  <p className="authError">{authError}</p>
                )}

                {authMessage && (
                  <p className="authMessage">{authMessage}</p>
                )}

                <input
                  type="email"
                  placeholder="Email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />

                <input
                  type="password"
                  placeholder="Password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') signIn();
                  }}
                />

                <button className="primary" onClick={signIn}>
                  Sign In
                </button>

                <button
                  type="button"
                  onClick={() => {
                    clearAuthMessages();
                    setAuthMode('forgot');
                  }}
                  style={{ background: 'transparent', border: 0, color: '#f1f1f1', textDecoration: 'underline', cursor: 'pointer', padding: '10px 0', alignSelf: 'center' }}
                >
                  Forgot Password?
                </button>

                <button
                  className="secondary"
                  onClick={() => {
                    clearAuthMessages();
                    setAuthMode('signup');
                  }}
                >
                  Create an Account
                </button>
              </div>
            )}

            {authMode === 'forgot' && (
              <div className="modalContent">
                <div className="eyebrow">ACCOUNT RECOVERY</div>
                <h2>Reset Your Password</h2>
                <p>Enter the email address linked to your AI FLIX account. We'll send you a secure reset link.</p>
                {authError && <p className="authError">{authError}</p>}
                {authMessage && <p className="authMessage">{authMessage}</p>}
                <input type="email" placeholder="Email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
                <button className="primary" onClick={requestPasswordReset}>Send Reset Link</button>
                <button className="secondary" onClick={() => { clearAuthMessages(); setAuthMode('login'); }}>Back to Sign In</button>
              </div>
            )}

            {authMode === 'reset' && (
              <div className="modalContent">
                <div className="eyebrow">SECURE ACCOUNT RECOVERY</div>
                <h2>Choose a New Password</h2>
                <p>Enter a new password for your AI FLIX account.</p>
                {authError && <p className="authError">{authError}</p>}
                <input type="password" placeholder="New password (at least 6 characters)" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
                <button className="primary" onClick={updatePassword}>Update Password</button>
              </div>
            )}

            {authMode === 'signup' && (
              <div className="modalContent">
                <div className="eyebrow">JOIN AI FLIX</div>
                <h2>Create Your Account</h2>
                <p>Join us for original cinematic storytelling.</p>

                {authError && (
                  <p className="authError">{authError}</p>
                )}

                {authMessage && (
                  <p className="authMessage">{authMessage}</p>
                )}

                <input
                  type="text"
                  placeholder="Full name"
                  autoComplete="name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                />

                <input
                  type="email"
                  placeholder="Email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />

                <input
                  type="password"
                  placeholder="Password (at least 6 characters)"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />

                <button className="primary" onClick={signUp}>
                  Create Account
                </button>

                <button
                  className="secondary"
                  onClick={() => {
                    clearAuthMessages();
                    setAuthMode('login');
                  }}
                >
                  Already have an account? Sign In
                </button>
              </div>
            )}

            {authMode === 'account' && user && (
              <div className="modalContent">
                <div className="eyebrow">AI FLIX • MEMBER PROFILE</div>
                <h2>{user.user_metadata?.full_name || 'AI Flix Member'}</h2>
                <p style={{ color: '#aaa', marginTop: '-4px' }}>{user.email}</p>

                <div style={{ display: 'grid', gap: '12px', margin: '12px 0 20px' }}>
                  <div style={{ background: '#17191f', border: '1px solid #30323a', borderRadius: '12px', padding: '16px' }}>
                    <div className="eyebrow">PROFILE DETAILS</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', paddingTop: '10px' }}>
                      <span style={{ color: '#aaa' }}>Account status</span>
                      <strong style={{ color: user.email_confirmed_at ? '#8ee0ad' : '#f2c879' }}>
                        {user.email_confirmed_at ? 'Email verified' : 'Email not verified'}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', paddingTop: '12px' }}>
                      <span style={{ color: '#aaa' }}>Member since</span>
                      <strong>{user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}</strong>
                    </div>
                  </div>

                  <div style={{ background: 'linear-gradient(135deg, #17191f, #211b20)', border: '1px solid #30323a', borderRadius: '12px', padding: '16px' }}>
                    <div className="eyebrow">AI FLIX ACCESS</div>
                    <h3 style={{ margin: '8px 0 6px', color: '#8ee0ad' }}>Free access enabled</h3>
                    <p style={{ color: '#aaa', fontSize: '13px', lineHeight: 1.6, margin: 0 }}>
                      Your account can watch all available AI FLIX films and episodes at no subscription cost. One playback screen per account.
                    </p>
                    {billingMessage && <p role="status" style={{ color: '#ddd', fontSize: '13px', lineHeight: 1.5 }}>{billingMessage}</p>}
                  </div>
                </div>

                {authError && <p className="authError">{authError}</p>}

                <button className="secondary" onClick={() => { clearAuthMessages(); setAuthMode('forgot'); }}>
                  Change Password
                </button>
                <button className="primary" onClick={signOut}>Sign Out</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* FILM DETAILS AND PLAYER */}

      {selected && (
        <div className="modal" onClick={closeFilm}>
          <div
            className={`modalCard ${playing ? 'playingCard' : ''}`}
            onClick={(event) => event.stopPropagation()}
          >
            {playing ? (
              <div className="videoWrapper">
                {(selected.streamUid ? streamPlaybackUrl : selected.videoUrl) ? (
                  <iframe
                    src={selected.streamUid ? streamPlaybackUrl : selected.videoUrl}
                    title={selected.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    style={{
                      width: '100%',
                      aspectRatio: /movie clip/i.test(selected?.genre || '') || /^(tasveer|manipulation|gol\s*gol|naseeban|ziyarat[\s-]*e[\s-]*ishq)$/i.test((selected?.title || '').trim()) ? '9 / 16' : '16 / 9',
                      display: 'block',
                      border: 0,
                      background: '#000'
                    }}
                  />
                ) : (
                  <div className="emptyState">
                    <h3>Film not available</h3>
                    <p>This film does not have a video file yet.</p>
                  </div>
                )}
              </div>
            ) : (
              <img src={selected.poster} alt={selected.title} />
            )}

            <div className="modalContent">
              <button
                className="close"
                onClick={closeFilm}
                aria-label="Close film"
              >
                <X size={20} />
              </button>

              <div className="eyebrow">
                {selected.country} • {selected.year}
              </div>

              <h2>{selected.title}</h2>

              <p className="meta">
                {selected.runtime} • {selected.genre}
              </p>

              <p>{selected.description}</p>

              <p className="creator">
                <Film size={16} /> Created by {selected.creator}
              </p>

              <div className="actions">
                <button
                  className="primary"
                  onClick={playSelectedFilm}
                >
                  <Play size={18} fill="currentColor" />
                  {playing ? 'Playing' : isMovieClip(selected) ? 'Play Clip' : isMusicVideo(selected) ? 'Play Music Video' : 'Play Film'}
                </button>

                <button
                  className="secondary"
                  onClick={() => toggleWatchlist(selected.id)}
                >
                  {watchlist.includes(String(selected.id)) ? (
                    <Check size={18} />
                  ) : (
                    <Plus size={18} />
                  )}

                  {watchlist.includes(String(selected.id))
                    ? 'In My List'
                    : 'My List'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EPISODE PLAYER */}

      {selectedEpisode && (
        <div
          className="modal"
          onClick={closeEpisode}
        >
          <div
            className="modalCard playingCard"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="close"
              onClick={closeEpisode}
              aria-label="Close episode"
            >
              <X size={20} />
            </button>

            <div className="videoWrapper">
              <iframe
                src={episodePlaybackUrl}
                title={selectedEpisode.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                style={{
                  width: '100%',
                  aspectRatio: '16 / 9',
                  display: 'block',
                  border: 0,
                  background: '#000'
                }}
              />
            </div>

            <div className="modalContent">
              <div className="eyebrow">
                THE OTHER WOMAN • EPISODE {selectedEpisode.number}
              </div>

              <h2>{selectedEpisode.title}</h2>
              <p>AI FLIX ORIGINAL SERIES</p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <>
    <App />
    <Analytics />
  </>
);
