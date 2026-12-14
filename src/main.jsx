import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Search, Play, Plus, Check, ChevronRight, Film, User, X, Menu,
  Home, Clapperboard, Tv, Bookmark, LogOut, ArrowLeft, Sparkles,
  Clock, Globe, Mail, CalendarDays, Compass, Star
} from "lucide-react";
import "./styles.css";
import { supabase } from "./supabase";

const FALLBACK_FILMS = [
  {
    id: "night-flag", title: "The Night The Flag Changed",
    year: 2026, runtime: "22 min", genre: "Historical Thriller",
    country: "Pakistan", creator: "Kainat Ali",
    description: "A historical thriller exploring a pivotal night through AI-assisted cinema.",
    poster: "https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/683501478_1786619703436515.jpg",
    videoUrl: "https://www.youtube.com/embed/oh3EBozQ19M"
  },
  {
    id: "nothing-left-to-lose", title: "Nothing Left to Lose",
    year: 2026, runtime: "5 min 46 sec", genre: "Drama",
    country: "Pakistan", creator: "Kainat Ali",
    description: "An AI-assisted short film about the moments that change everything.",
    poster: "https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/867052322_1788628477263587.jpg",
    videoUrl: "https://www.youtube.com/embed/zG9y4fBlcLw"
  },
  {
    id: "unspoken-terminus", title: "The Unspoken Terminus",
    year: 2026, runtime: "4 min 10 sec", genre: "Experimental Sci-Fi",
    country: "Pakistan", creator: "Kainat Ali",
    description: "A science-fiction meditation on language, mystery and human connection.",
    poster: "https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/21257650_1788675699651661.jpg",
    videoUrl: "https://www.youtube.com/embed/95PDubDKBhI"
  }
];

const FALLBACK_SERIES = [{
  id: "the-other-woman", title: "The Other Woman", year: 2026,
  genre: "Psychological Thriller", language: "English",
  creator: "Kainat Ali",
  description: "A perfect marriage. An impossible message. A secret that refuses to stay buried.",
  runtime: "24 min",
  poster: "https://wugdmnouiomxtltxmuen.supabase.co/storage/v1/object/public/posters/Screenshot_20261101_112024_Flow.jpg",
  episodes: [
    { id: "tow-ep1", number: 1, title: "The First Message", runtime: "5 min", videoUrl: "https://www.youtube.com/embed/gnG1yl_y6wk", status: "available" },
    { id: "tow-ep2", number: 2, title: "Someone Knows", runtime: "5 min", videoUrl: "https://www.youtube.com/embed/_jK9XKsgwWw", status: "available" },
    { id: "tow-ep3", number: 3, title: "The Photograph", runtime: "5 min", videoUrl: "", status: "upcoming" },
    { id: "tow-ep4", number: 4, title: "Don't Trust Him", runtime: "5 min", videoUrl: "", status: "upcoming" },
    { id: "tow-ep5", number: 5, title: "The Other Woman", runtime: "4 min", videoUrl: "", status: "upcoming" }
  ]
}];

const UPCOMING = [
  { title: "Bali", type: "Feature Film", status: "In Development", description: "An upcoming AI FLIX film.", image: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1000&q=85" },
  { title: "New Original Stories", type: "Original Productions", status: "Upcoming", description: "More independent films and original stories are in development.", image: "https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1000&q=85" },
  { title: "New Series", type: "Series", status: "Upcoming", description: "New episodic stories are being developed for the platform.", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1000&q=85" }
];

const GENRES = [
  { name: "Drama", image: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=700&q=80" },
  { name: "Thriller", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=700&q=80" },
  { name: "Sci-Fi", image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=700&q=80" },
  { name: "International", image: "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=700&q=80" }
];

function youtubeEmbed(url) {
  if (!url) return "";
  const value = String(url).trim();
  if (/youtube-nocookie\.com\/embed\//i.test(value) || /youtube\.com\/embed\//i.test(value)) return value;
  try {
    const parsed = new URL(value);
    let id = "";
    if (parsed.hostname.includes("youtu.be")) id = parsed.pathname.slice(1);
    else if (parsed.hostname.includes("youtube.com")) id = parsed.searchParams.get("v") || parsed.pathname.split("/").filter(Boolean).pop();
    if (id && /^[\w-]{6,}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`;
  } catch (_) {}
  return value;
}

function App() {
  const [films, setFilms] = useState(FALLBACK_FILMS);
  const [page, setPage] = useState("home");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("All");
  const [selectedFilm, setSelectedFilm] = useState(null);
  const [selectedSeries, setSelectedSeries] = useState(null);
  const [selectedEpisode, setSelectedEpisode] = useState(null);
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [watchlist, setWatchlist] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      setRecentlyViewed(JSON.parse(localStorage.getItem("aiflix-recent") || "[]"));
    } catch (_) {}
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active) setUser(data?.user || null);
    }).catch(() => {});
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUser(session?.user || null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.from("movies").select("*").order("year", { ascending: false });
        if (error) throw error;
        if (!active || !data?.length) return;
        const mapped = data.map(movie => {
          const fallback = FALLBACK_FILMS.find(f => f.title.toLowerCase() === String(movie.title || "").toLowerCase());
          return {
            id: fallback?.id || String(movie.id),
            databaseId: movie.id,
            title: movie.title || "Untitled Film",
            year: movie.year || fallback?.year || 2026,
            runtime: movie.duration || fallback?.runtime || "",
            genre: movie.genre || fallback?.genre || "Original Cinema",
            country: fallback?.country || "International",
            creator: movie.director || fallback?.creator || "AI FLIX",
            description: movie.description || fallback?.description || "An original film from AI FLIX.",
            poster: movie.poster_url || fallback?.poster || "",
            videoUrl: youtubeEmbed(movie.video_url) || fallback?.videoUrl || ""
          };
        });
        const combined = [...mapped];
        FALLBACK_FILMS.forEach(f => {
          if (!combined.some(m => m.title.toLowerCase() === f.title.toLowerCase())) combined.push(f);
        });
        setFilms(combined);
      } catch (error) {
        console.warn("Using built-in catalogue:", error.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadList() {
      if (!user) { setWatchlist([]); return; }
      const { data, error } = await supabase.from("watchlist").select("movie_id").eq("user_id", user.id);
      if (!error && active) setWatchlist((data || []).map(row => String(row.movie_id)));
    }
    loadList();
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    const close = event => {
      if (event.key === "Escape") {
        setSelectedFilm(null);
        setSelectedEpisode(null);
        setAuthMode("");
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const genres = useMemo(() => ["All", ...new Set(films.map(f => f.genre).filter(Boolean))], [films]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return films.filter(f => {
      const matchesQuery = !q || [f.title, f.genre, f.country, f.creator, f.description].some(v => String(v || "").toLowerCase().includes(q));
      return matchesQuery && (genre === "All" || f.genre === genre);
    });
  }, [films, query, genre]);

  const hero = films.find(f => f.id === "night-flag") || films[0] || FALLBACK_FILMS[0];
  const savedFilms = films.filter(isSaved);
  const recentFilms = recentlyViewed.map(id => films.find(f => String(f.id) === String(id))).filter(Boolean);

  function navigate(next) {
    setPage(next);
    setMobileMenu(false);
    setQuery("");
    setGenre("All");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openAuth(mode = user ? "account" : "login") {
    setAuthError("");
    setAuthMessage("");
    setAuthMode(mode);
  }

  function rememberFilm(film) {
    const updated = [String(film.id), ...recentlyViewed.filter(id => String(id) !== String(film.id))].slice(0, 8);
    setRecentlyViewed(updated);
    try { localStorage.setItem("aiflix-recent", JSON.stringify(updated)); } catch (_) {}
  }

  function openFilm(film) {
    rememberFilm(film);
    setSelectedEpisode(null);
    setSelectedFilm(film);
  }

  function isSaved(film) {
    return watchlist.includes(String(film.databaseId || film.id));
  }

  async function toggleList(film) {
    if (!user) {
      setAuthError("Please sign in to save films to My List.");
      setAuthMode("login");
      return;
    }
    if (!film.databaseId) {
      setAuthError("This title is not yet connected to the online catalogue.");
      setAuthMode("login");
      return;
    }
    const id = String(film.databaseId);
    if (watchlist.includes(id)) {
      const { error } = await supabase.from("watchlist").delete().eq("user_id", user.id).eq("movie_id", id);
      if (error) { alert(error.message); return; }
      setWatchlist(current => current.filter(x => x !== id));
    } else {
      const { error } = await supabase.from("watchlist").insert({ user_id: user.id, movie_id: id });
      if (error) { alert(error.message); return; }
      setWatchlist(current => [...current, id]);
    }
  }

  async function signIn() {
    setAuthError(""); setAuthMessage("");
    if (!email.trim() || !password) return setAuthError("Enter your email and password.");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return setAuthError(error.message);
    setAuthMode(""); setEmail(""); setPassword("");
  }

  async function signUp() {
    setAuthError(""); setAuthMessage("");
    if (!fullName.trim() || !email.trim() || !password) return setAuthError("Complete all fields.");
    if (password.length < 6) return setAuthError("Password must be at least 6 characters.");
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { data: { full_name: fullName.trim() } }
    });
    if (error) return setAuthError(error.message);
    if (data.session) {
      setAuthMode(""); setEmail(""); setPassword(""); setFullName("");
    } else setAuthMessage("Account created. Check your email to confirm your account.");
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) return setAuthError(error.message);
    setAuthMode("");
    navigate("home");
  }

  function FilmCard({ film }) {
    return (
      <article className="film-card" onClick={() => openFilm(film)} tabIndex="0"
        onKeyDown={e => e.key === "Enter" && openFilm(film)}>
        <div className="poster-wrap">
          {film.poster ? <img src={film.poster} alt={film.title} loading="lazy"/> :
            <div className="poster-fallback"><Film size={34}/><span>AI FLIX ORIGINAL</span></div>}
          <div className="poster-shade"/>
          <button className="card-play" aria-label={`Play ${film.title}`} onClick={e => { e.stopPropagation(); openFilm(film); }}>
            <Play size={18} fill="currentColor"/>
          </button>
          <span className="card-duration">{film.runtime}</span>
        </div>
        <div className="film-card-info">
          <h3>{film.title}</h3><p>{film.year} <span>•</span> {film.genre}</p>
        </div>
      </article>
    );
  }

  function SeriesCard({ series }) {
    return (
      <article className="series-card" onClick={() => { setSelectedSeries(series); navigate("series-detail"); }}>
        <img src={series.poster} alt={series.title} loading="lazy"/>
        <div className="series-card-copy">
          <span className="eyebrow">AI FLIX ORIGINAL SERIES</span>
          <h3>{series.title}</h3>
          <p>{series.genre} · {series.episodes.length} episodes</p>
          <span className="text-link">Explore series <ChevronRight size={15}/></span>
        </div>
      </article>
    );
  }

  function FilmRow({ title, subtitle, items, action }) {
    if (!items?.length) return null;
    return (
      <section className="content-section">
        <SectionHeading title={title} subtitle={subtitle} action={action} onAction={() => navigate("browse")}/>
        <div className="film-grid">{items.map(f => <FilmCard key={f.id} film={f}/>)}</div>
      </section>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="mobile-menu-btn icon-button" onClick={() => setMobileMenu(v => !v)} aria-label="Open menu"><Menu/></button>
        <button className="wordmark" onClick={() => navigate("home")}>AI<span>FLIX</span><i>.</i></button>
        <nav className={`main-nav ${mobileMenu ? "nav-open" : ""}`}>
          <button className={page === "home" ? "active" : ""} onClick={() => navigate("home")}><Home size={16}/> Home</button>
          <button className={page === "browse" ? "active" : ""} onClick={() => navigate("browse")}><Clapperboard size={16}/> Movies</button>
          <button className={page.startsWith("series") ? "active" : ""} onClick={() => navigate("series")}><Tv size={16}/> Series</button>
          <button className={page === "mylist" ? "active" : ""} onClick={() => navigate("mylist")}><Bookmark size={16}/> My List</button>
          <button className={page === "upcoming" ? "active" : ""} onClick={() => navigate("upcoming")}><CalendarDays size={16}/> Coming Soon</button>
        </nav>
        <div className="top-actions">
          <label className="search-box"><Search size={17}/>
            <input value={query} onChange={e => { setQuery(e.target.value); setPage("browse"); }} placeholder="Search films, genres..."/>
          </label>
          <button className="account-button" onClick={() => openAuth()}><User size={18}/><span>{user ? "Account" : "Sign in"}</span></button>
        </div>
      </header>

      <main>
        {page === "home" && (
          <>
            <section className="hero new-hero" style={{ "--hero-image": `url("${hero.poster}")` }}>
              <div className="hero-backdrop"/>
              <div className="hero-content">
                <div className="hero-kicker"><span className="live-dot"/> AI FLIX ORIGINAL</div>
                <div className="eyebrow">FEATURED FILM · {hero.year}</div>
                <h1>{hero.title}</h1>
                <div className="hero-meta"><span>{hero.year}</span><b>•</b><span>{hero.runtime}</span><b>•</b><span>{hero.genre}</span><b>•</b><span>Pakistan</span></div>
                <p>{hero.description}</p>
                <div className="hero-buttons">
                  <button className="btn-primary" onClick={() => openFilm(hero)}><Play size={18} fill="currentColor"/> Watch Now</button>
                  <button className="btn-glass" onClick={() => toggleList(hero)}>{isSaved(hero) ? <Check size={18}/> : <Plus size={18}/>} {isSaved(hero) ? "In My List" : "Add to My List"}</button>
                </div>
                <div className="hero-credit"><Sparkles size={14}/> An AI FLIX Original · Created by {hero.creator}</div>
              </div>
              <div className="hero-bottom-fade"/>
              <div className="hero-index"><span>01</span><i/> ORIGINAL FILM SPOTLIGHT</div>
            </section>

            <section className="home-intro">
              <div><span className="eyebrow">WELCOME TO AI FLIX</span><h2>Stories worth <em>staying for.</em></h2>
                <p>Discover original films, bold new voices and stories from around the world.</p></div>
              <button className="btn-outline" onClick={() => navigate("browse")}>Explore all films <ChevronRight size={16}/></button>
            </section>

            <section className="visual-shelf">
              <div className="visual-shelf-heading"><div><span className="eyebrow">THE COLLECTION</span><h2>Trending Now</h2></div>
                <button onClick={() => navigate("browse")}>View all <ChevronRight size={15}/></button></div>
              <div className="poster-shelf">
                {films.slice(0, 3).map((film, index) => (
                  <button className="shelf-poster" key={film.id} onClick={() => openFilm(film)}>
                    <img src={film.poster} alt={film.title} loading="lazy"/><span className="shelf-number">0{index + 1}</span>
                    <span className="shelf-caption"><strong>{film.title}</strong><small>{film.year} · {film.genre}</small></span>
                    <span className="shelf-play"><Play size={20} fill="currentColor"/></span>
                  </button>
                ))}
                {FALLBACK_SERIES.map(series => (
                  <button className="shelf-poster" key={series.id} onClick={() => { setSelectedSeries(series); navigate("series-detail"); }}>
                    <img src={series.poster} alt={series.title} loading="lazy"/>
                    <span className="shelf-caption"><strong>{series.title}</strong><small>Original Series · {series.year}</small></span>
                    <span className="shelf-play"><Play size={20} fill="currentColor"/></span>
                  </button>
                ))}
              </div>
            </section>

            <section className="home-feature-grid">
              <div className="home-feature-main">
                <div className="feature-image-wrap">
                  <img src={FALLBACK_SERIES[0].poster} alt="The Other Woman"/>
                  <div className="feature-image-shade"/>
                  <div className="feature-copy"><span className="eyebrow">AI FLIX ORIGINAL SERIES</span>
                    <h2>The Other Woman</h2>
                    <p>A perfect marriage. An impossible message. A secret that refuses to stay buried.</p>
                    <button className="btn-primary" onClick={() => { setSelectedSeries(FALLBACK_SERIES[0]); navigate("series-detail"); }}><Play size={16} fill="currentColor"/> Explore Series</button>
                  </div>
                </div>
              </div>
              <div className="home-feature-side">
                <div className="feature-side-image">
                  <img src="https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1000&q=85" alt="Cinema"/>
                  <div className="feature-side-copy"><span className="eyebrow">DISCOVER</span><h3>Independent Cinema</h3>
                    <p>Original voices. Different perspectives.</p><button onClick={() => navigate("browse")}>Explore films <ChevronRight size={15}/></button></div>
                </div>
                <div className="feature-side-image">
                  <img src="https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1000&q=85" alt="Night sky"/>
                  <div className="feature-side-copy"><span className="eyebrow">BEYOND THE ORDINARY</span><h3>Stories Without Borders</h3>
                    <p>Explore cinema across genres and cultures.</p><button onClick={() => navigate("browse")}>Start exploring <ChevronRight size={15}/></button></div>
                </div>
              </div>
            </section>

            <FilmRow title="Recently explored" subtitle="Return to the stories you viewed." items={recentFilms}/>

            <section className="genre-showcase">
              <div className="visual-shelf-heading"><div><span className="eyebrow">FIND YOUR NEXT STORY</span><h2>Explore by Genre</h2></div>
                <button onClick={() => navigate("browse")}>All movies <ChevronRight size={15}/></button></div>
              <div className="genre-tiles">
                {GENRES.map((item, i) => <button key={item.name} onClick={() => { setGenre("All"); navigate("browse"); }}
                  style={{ "--genre-image": `url("${item.image}")` }}><span>0{i + 1}</span><strong>{item.name}</strong></button>)}
              </div>
            </section>

            <section className="bali-feature">
              <img src="https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=2000&q=90" alt="Bali landscape"/>
              <div className="bali-overlay"/>
              <div className="bali-copy"><span className="eyebrow">AN AI FLIX FEATURE FILM</span><h2>BALI</h2>
                <p>A new journey is in development.</p><span className="bali-status">IN DEVELOPMENT</span>
                <button className="btn-primary" onClick={() => navigate("upcoming")}>Discover what's coming <ChevronRight size={16}/></button>
              </div>
            </section>

            <section className="filmmaker-home">
              <div className="filmmaker-photo"><img src="https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1000&q=85" alt="Film production"/></div>
              <div className="filmmaker-copy"><span className="eyebrow">FILMMAKER SPOTLIGHT</span><h2>Kainat Ali</h2>
                <p>Dream. Create. Inspire.</p><p className="filmmaker-description">Discover the creative vision behind AI FLIX original stories and productions.</p>
                <button className="btn-outline" onClick={() => navigate("filmmakers")}>Meet the filmmaker <ChevronRight size={16}/></button></div>
              <div className="filmmaker-mantra">Your Stories.<br/>Your Screen.<br/><em>Your World.</em></div>
            </section>
            <section className="brand-statement"><span className="eyebrow">YOUR WORLD OF CINEMA</span>
              <h2>Your Stories.<br/><em>Your Screen. Your World.</em></h2>
              <p>Original films. Distinctive series. A new destination for stories that stay with you.</p>
              <button className="btn-primary" onClick={() => navigate("browse")}>Explore AI FLIX <ChevronRight size={17}/></button>
            </section>
          </>
        )}

        {page === "browse" && <section className="page-section">
          <PageIntro eyebrow="THE COLLECTION" title={query ? "Search results" : "Explore movies"}
            subtitle={query ? `Titles matching “${query}”` : "Discover original films and independent cinema."}/>
          <div className="genre-filter">{genres.map(g => <button key={g} className={genre === g ? "selected" : ""} onClick={() => setGenre(g)}>{g}</button>)}</div>
          {loading ? <div className="loading-state">Loading the collection…</div> :
            filtered.length ? <div className="film-grid">{filtered.map(f => <FilmCard key={f.id} film={f}/>)}</div> :
            <EmptyState title="No films found" text="Try another title or genre." action={() => { setQuery(""); setGenre("All"); }} actionText="Clear filters"/>}
        </section>}

        {page === "series" && <section className="page-section">
          <PageIntro eyebrow="AI FLIX ORIGINALS" title="Original series" subtitle="Distinctive stories, told episode by episode."/>
          <div className="series-grid">{FALLBACK_SERIES.map(s => <SeriesCard key={s.id} series={s}/>)}</div>
        </section>}

        {page === "series-detail" && selectedSeries && <section className="page-section">
          <button className="back-link" onClick={() => navigate("series")}><ArrowLeft size={16}/> All series</button>
          <div className="series-detail-hero"><img src={selectedSeries.poster} alt={selectedSeries.title}/>
            <div><span className="eyebrow">AI FLIX ORIGINAL SERIES · {selectedSeries.year}</span><h1>{selectedSeries.title}</h1>
              <p className="detail-meta">{selectedSeries.genre} · {selectedSeries.language} · {selectedSeries.episodes.length} episodes</p>
              <p>{selectedSeries.description}</p><span className="creator-line">Created by {selectedSeries.creator}</span></div>
          </div>
          <div className="section-heading"><div><h2>Episodes</h2><p>Choose an episode to start watching.</p></div></div>
          <div className="episode-list">{selectedSeries.episodes.map(ep => <div className="episode-row" key={ep.id}>
            <div className="episode-number">{String(ep.number).padStart(2, "0")}</div>
            <div className="episode-copy"><h3>{ep.title}</h3><p>Episode {ep.number} · {ep.runtime}</p></div>
            {ep.status === "available" && ep.videoUrl ?
              <button className="btn-primary small" onClick={() => { setSelectedFilm(null); setSelectedEpisode(ep); }}><Play size={15} fill="currentColor"/> Watch</button> :
              <span className="coming-soon">Coming soon</span>}
          </div>)}</div>
        </section>}

        {page === "mylist" && <section className="page-section">
          <PageIntro eyebrow="YOUR COLLECTION" title="My List" subtitle="Keep your favourite films close."/>
          {!user ? <EmptyState title="Your list starts here" text="Sign in to save films and find them here whenever you return." action={() => openAuth("login")} actionText="Sign in"/> :
            savedFilms.length ? <div className="film-grid">{savedFilms.map(f => <FilmCard key={f.id} film={f}/>)}</div> :
            <EmptyState title="Nothing saved yet" text="Explore the collection and add films to your list." action={() => navigate("browse")} actionText="Browse films"/>}
        </section>}

        {page === "upcoming" && <section className="page-section">
          <PageIntro eyebrow="THE FUTURE OF AI FLIX" title="Coming Soon" subtitle="A first look at stories and productions being developed for the platform."/>
          <div className="upcoming-grid">{UPCOMING.map(item => <article className="upcoming-card" key={item.title}>
            <div className="upcoming-art"><img src={item.image} alt=""/><span>AI FLIX ORIGINALS</span></div>
            <div className="upcoming-copy"><span className="status-label">{item.status}</span><h2>{item.title}</h2>
              <p className="upcoming-type">{item.type}</p><p>{item.description}</p></div>
          </article>)}</div>
        </section>}

        {page === "filmmakers" && <section className="page-section">
          <PageIntro eyebrow="THE PEOPLE BEHIND THE STORIES" title="Filmmakers" subtitle="Independent voices and creative talent shaping AI FLIX originals."/>
          <div className="creator-profile"><div className="creator-monogram">KA</div><div>
            <span className="eyebrow">AI FLIX CREATOR</span><h2>Kainat Ali</h2>
            <p>Author, screenwriter and filmmaker developing original stories for film and digital audiences.</p>
            <button className="btn-outline" onClick={() => navigate("browse")}>Explore films <ChevronRight size={16}/></button>
          </div></div>
        </section>}

        {page === "about" && <section className="page-section editorial-page">
          <PageIntro eyebrow="OUR STORY" title="About AI FLIX" subtitle="Your Stories. Your Screen. Your World."/>
          <div className="editorial-copy"><h2>A home for original cinema.</h2>
            <p>AI FLIX is a platform dedicated to original films, series and independent storytelling. We bring distinctive stories and creative voices to a screen without borders.</p>
            <p>Our catalogue brings together released productions and a growing slate of upcoming projects. Each title is presented with its own story, creators and viewing experience.</p>
            <button className="btn-primary" onClick={() => navigate("browse")}>Explore AI FLIX <ChevronRight size={16}/></button>
          </div>
        </section>}

        {page === "contact" && <section className="page-section">
          <PageIntro eyebrow="GET IN TOUCH" title="Contact AI FLIX" subtitle="For general enquiries, filmmaker introductions and business opportunities."/>
          <div className="contact-card"><Mail size={30}/><h2>Let's connect.</h2>
            <p>For enquiries and collaboration opportunities, contact the AI FLIX team.</p>
            <a className="btn-primary" href="mailto:support@aiflixmovies.com">Email AI FLIX <Mail size={16}/></a>
            <p className="contact-address">support@aiflixmovies.com</p>
          </div>
        </section>}
      </main>

      <footer className="site-footer">
        <div className="footer-top"><div><button className="wordmark" onClick={() => navigate("home")}>AI<span>FLIX</span><i>.</i></button>
          <p>Your Stories. Your Screen. Your World.</p></div>
          <div className="footer-links">
            <button onClick={() => navigate("browse")}>Movies</button><button onClick={() => navigate("series")}>Series</button>
            <button onClick={() => navigate("upcoming")}>Coming Soon</button><button onClick={() => navigate("filmmakers")}>Filmmakers</button>
            <button onClick={() => navigate("about")}>About</button><button onClick={() => navigate("contact")}>Contact</button>
            <button onClick={() => openAuth()}>Account</button>
          </div>
        </div>
        <div className="footer-bottom"><span>© 2026 AI FLIX. All rights reserved.</span>
          <a href="mailto:support@aiflixmovies.com">support@aiflixmovies.com</a><span>Original films. Independent cinema.</span></div>
      </footer>

      {(selectedFilm || selectedEpisode) && <div className="overlay player-overlay" onClick={() => { setSelectedFilm(null); setSelectedEpisode(null); }}>
        <div className="player-dialog" onClick={e => e.stopPropagation()}>
          <button className="modal-close player-close" onClick={() => { setSelectedFilm(null); setSelectedEpisode(null); }} aria-label="Close player"><X/></button>
          <div className="video-frame">{(selectedEpisode?.videoUrl || selectedFilm?.videoUrl) ?
            <iframe key={selectedEpisode?.id || selectedFilm?.id} src={youtubeEmbed(selectedEpisode?.videoUrl || selectedFilm?.videoUrl)}
              title={selectedEpisode?.title || selectedFilm?.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/> :
            <div className="video-unavailable"><Film size={36}/><h3>Playback unavailable</h3><p>This title does not have a video link yet.</p></div>}</div>
          <div className="player-details"><span className="eyebrow">{selectedEpisode ? `THE OTHER WOMAN · EPISODE ${selectedEpisode.number}` : `${selectedFilm?.country || "AI FLIX"} · ${selectedFilm?.year || ""}`}</span>
            <h2>{selectedEpisode?.title || selectedFilm?.title}</h2>
            <p>{selectedEpisode ? "AI FLIX Original Series" : `${selectedFilm?.runtime || ""} · ${selectedFilm?.genre || ""}`}</p>
            {selectedFilm && <><p className="player-description">{selectedFilm.description}</p>
              <button className="btn-glass" onClick={() => toggleList(selectedFilm)}>{isSaved(selectedFilm) ? <Check size={17}/> : <Plus size={17}/>} {isSaved(selectedFilm) ? "In My List" : "Add to My List"}</button></>}
          </div>
        </div>
      </div>}

      {authMode && <div className="overlay" onClick={() => setAuthMode("")}>
        <div className="auth-dialog" onClick={e => e.stopPropagation()}>
          <button className="modal-close" onClick={() => setAuthMode("")}><X/></button>
          {authMode === "account" && user ? <>
            <span className="eyebrow">YOUR AI FLIX ACCOUNT</span><h2>{user.user_metadata?.full_name || "Welcome back"}</h2>
            <p className="auth-subtitle">{user.email}</p><button className="btn-primary auth-submit" onClick={signOut}><LogOut size={17}/> Sign out</button>
          </> : <>
            <span className="eyebrow">{authMode === "signup" ? "JOIN THE COMMUNITY" : "WELCOME BACK"}</span>
            <h2>{authMode === "signup" ? "Create your account" : "Sign in to AI FLIX"}</h2>
            <p className="auth-subtitle">Your next favourite story is waiting.</p>
            {authError && <div className="auth-alert">{authError}</div>}
            {authMessage && <div className="auth-success">{authMessage}</div>}
            {authMode === "signup" && <input placeholder="Full name" value={fullName} onChange={e => setFullName(e.target.value)}/>}
            <input type="email" placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)}/>
            <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === "Enter" && (authMode === "signup" ? signUp() : signIn())}/>
            <button className="btn-primary auth-submit" onClick={authMode === "signup" ? signUp : signIn}>{authMode === "signup" ? "Create account" : "Sign in"}</button>
            <button className="auth-switch" onClick={() => { setAuthError(""); setAuthMessage(""); setAuthMode(authMode === "signup" ? "login" : "signup"); }}>
              {authMode === "signup" ? "Already a member? Sign in" : "New to AI FLIX? Create an account"}
            </button>
          </>}
        </div>
      </div>}
    </div>
  );
}

function SectionHeading({ title, subtitle, action, onAction }) {
  return <div className="section-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>
    {action && <button className="section-action" onClick={onAction}>{action}<ChevronRight size={16}/></button>}</div>;
}
function PageIntro({ eyebrow, title, subtitle }) {
  return <div className="page-intro"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p></div>;
}
function EmptyState({ title, text, action, actionText }) {
  return <div className="empty-state"><div className="empty-icon"><Bookmark size={24}/></div>
    <h2>{title}</h2><p>{text}</p>{action && <button className="btn-primary" onClick={action}>{actionText}</button>}</div>;
}
createRoot(document.getElementById("root")).render(<App/>);
