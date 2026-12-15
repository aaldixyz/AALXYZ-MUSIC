
document.addEventListener("DOMContentLoaded", () => {
  // =====================================
  // AALXYZ MUSIC - CLOUDFLARE WORKERS
  // =====================================

  const $ = (id) => document.getElementById(id);

  const form = $("searchForm");
  const input = $("searchInput");
  const results = $("searchResults");
  const status = $("searchStatus");
  const suggestions = $("artistSuggestions");

  const audio = $("audio");
  const playerContainer = $("youtubePlayerContainer");

  const artists = [
    "Alan Walker",
    "The Weeknd",
    "Taylor Swift",
    "Ed Sheeran",
    "Billie Eilish",
    "Maroon 5",
    "Imagine Dragons",
    "Bruno Mars",
    "Ariana Grande",
    "Dua Lipa",
    "Coldplay",
    "Avicii",
    "One Direction",
    "Rihanna",
    "Sia",
    "Eminem",
    "Post Malone",
    "Lana Del Rey",
    "BLACKPINK",
    "BTS"
  ];

  let currentTrack = null;
  let searchResults = [];
  let queue = [];
  let favorites = [];
  let recent = [];
  let playlists = [];

  // =====================================
  // SAFE LOCAL STORAGE
  // =====================================

  function loadStorage(key, fallback = []) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value ?? fallback;
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.warn("Tidak dapat menyimpan data:", error);
    }
  }

  favorites = loadStorage("aalxyz-favorites");
  playlists = loadStorage("aalxyz-playlists");
  recent = loadStorage("aalxyz-recent");

  // =====================================
  // HELPERS
  // =====================================

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? "";
  }

  function makeTrackInfo(track) {
    const info = document.createElement("div");
    info.className = "track-info";

    const title = document.createElement("b");
    title.textContent = track.title || "Unknown title";

    const channel = document.createElement("small");
    channel.textContent = track.channel || "Unknown artist";

    info.append(title, channel);
    return info;
  }

  function makeTrackRow(track, options = {}) {
    const row = document.createElement("div");
    row.className = "track-row";

    if (options.cover !== false) {
      const cover = document.createElement("img");
      cover.className = "track-cover";
      cover.src = track.thumbnail || "";
      cover.alt = "Cover musik";
      cover.loading = "lazy";
      cover.onerror = () => {
        cover.style.visibility = "hidden";
      };
      row.appendChild(cover);
    }

    row.appendChild(makeTrackInfo(track));

    if (options.playButton !== false) {
      const play = document.createElement("button");
      play.className = "track-action";
      play.type = "button";
      play.textContent = "▶";
      play.setAttribute("aria-label", "Putar musik");

      play.addEventListener("click", (event) => {
        event.stopPropagation();
        playTrack(track);
      });

      row.appendChild(play);
    }

    row.addEventListener("click", () => playTrack(track));

    return row;
  }

  // =====================================
  // ARTIST SUGGESTIONS
  // =====================================

  function showSuggestions(value) {
    if (!suggestions) return;

    const query = value.trim().toLowerCase();
    suggestions.innerHTML = "";

    if (!query) return;

    const matches = artists
      .filter(name => name.toLowerCase().includes(query))
      .slice(0, 6);

    matches.forEach(name => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "suggestion-item";
      button.textContent = "♫ " + name;

      button.addEventListener("click", () => {
        if (input) input.value = name;
        suggestions.innerHTML = "";
        searchMusic(name);
      });

      suggestions.appendChild(button);
    });
  }

  input?.addEventListener("input", () => {
    showSuggestions(input.value);
  });

  document.addEventListener("click", (event) => {
    if (
      suggestions &&
      !suggestions.contains(event.target) &&
      event.target !== input
    ) {
      suggestions.innerHTML = "";
    }
  });

  // =====================================
  // SEARCH MUSIC THROUGH CLOUDFLARE API
  // =====================================

  async function searchMusic(query) {
    query = String(query || "").trim();

    if (!query) {
      setText("searchStatus", "Masukkan nama lagu atau artis.");
      return;
    }

    if (suggestions) suggestions.innerHTML = "";
    if (input) input.value = query;

    if (status) status.textContent = "Sedang mencari musik...";
    if (results) results.innerHTML = "";

    const searchButton = form?.querySelector("button[type='submit']");
    if (searchButton) searchButton.disabled = true;

    try {
      const response = await fetch(
        `/api/youtube-search?q=${encodeURIComponent(query)}`
      );

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error("Server mengirim respons yang tidak valid.");
      }

      if (!response.ok) {
        throw new Error(data.error || "Pencarian gagal.");
      }

      searchResults = Array.isArray(data.results)
        ? data.results
        : [];

      if (!searchResults.length) {
        if (status) status.textContent = "Musik tidak ditemukan.";
        showEmpty(results, "Tidak ada hasil. Coba kata kunci lain.");
        return;
      }

      if (status) {
        status.textContent = `${searchResults.length} hasil ditemukan.`;
      }

      renderResults(searchResults);

    } catch (error) {
      console.error("Search error:", error);

      if (status) {
        status.textContent =
          error.message || "Tidak dapat terhubung ke server.";
      }

      showEmpty(results, "Pencarian gagal. Coba lagi beberapa saat.");

    } finally {
      if (searchButton) searchButton.disabled = false;
    }
  }

  function showEmpty(container, message) {
    if (!container) return;

    container.innerHTML = "";

    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = message;

    container.appendChild(empty);
  }

  // =====================================
  // SEARCH RESULTS
  // =====================================

  function renderResults(items) {
    if (!results) return;

    results.innerHTML = "";

    items.forEach(track => {
      results.appendChild(makeTrackRow(track));
    });
  }

  // =====================================
  // YOUTUBE PLAYER
  // =====================================

  function playTrack(track) {
    if (!track?.id) return;

    currentTrack = track;

    if (!queue.some(item => item.id === track.id)) {
      queue.push(track);
    }

    recent = [
      track,
      ...recent.filter(item => item.id !== track.id)
    ].slice(0, 20);

    saveStorage("aalxyz-recent", recent);

    updatePlayer();
    updateFavoriteButton();

    if (playerContainer) {
      playerContainer.innerHTML = "";

      const iframe = document.createElement("iframe");

      iframe.src =
        `https://www.youtube-nocookie.com/embed/${encodeURIComponent(track.id)}?autoplay=1&rel=0&playsinline=1`;

      iframe.title = track.title || "YouTube music player";
      iframe.allow =
        "autoplay; encrypted-media; picture-in-picture; fullscreen";
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = "strict-origin-when-cross-origin";

      playerContainer.appendChild(iframe);
    }

    if (audio) {
      audio.pause();
    }

    $("playerOverlay")?.classList.add("open");

    renderQueue();
    renderRecent();
    renderLibrary();
  }

  // =====================================
  // PLAYER DISPLAY
  // =====================================

  function updatePlayer() {
    if (!currentTrack) return;

    const title = currentTrack.title || "Unknown";
    const channel = currentTrack.channel || "Unknown artist";
    const cover = currentTrack.thumbnail || "";

    setText("miniTitle", title);
    setText("miniArtist", channel);
    setText("nowTitle", title);
    setText("nowArtist", channel);
    setText("sourceLabel", "YOUTUBE");

    const miniCover = $("miniCover");
    const largeCover = $("largeCover");

    if (cover) {
      if (miniCover) {
        miniCover.style.backgroundImage = `url("${cover}")`;
        miniCover.style.backgroundSize = "cover";
        miniCover.style.backgroundPosition = "center";
      }

      if (largeCover) {
        largeCover.style.backgroundImage = `url("${cover}")`;
        largeCover.style.backgroundSize = "cover";
        largeCover.style.backgroundPosition = "center";
      }
    }

    $("miniPlayer")?.classList.remove("hidden");
  }

  // =====================================
  // QUEUE
  // =====================================

  function renderQueue() {
    const list = $("queueList");
    if (!list) return;

    list.innerHTML = "";

    if (!queue.length) {
      showEmpty(list, "Antrean musik masih kosong.");
    } else {
      queue.forEach(track => {
        list.appendChild(makeTrackRow(track, {
          cover: true,
          playButton: true
        }));
      });
    }

    setText("queueCount", String(queue.length));
  }

  $("clearQueue")?.addEventListener("click", () => {
    queue = [];
    renderQueue();
  });

  // =====================================
  // RECENTLY PLAYED
  // =====================================

  function renderRecent() {
    const list = $("recentList");
    if (!list) return;

    list.innerHTML = "";

    if (!recent.length) {
      showEmpty(list, "Belum ada musik yang diputar.");
      return;
    }

    recent.forEach(track => {
      list.appendChild(makeTrackRow(track, {
        cover: true,
        playButton: true
      }));
    });
  }

  // =====================================
  // FAVORITES
  // =====================================

  function saveFavorites() {
    saveStorage("aalxyz-favorites", favorites);
  }

  function updateFavoriteButton() {
    const button = $("favoriteBtn");
    if (!button || !currentTrack) return;

    const exists = favorites.some(
      item => item.id === currentTrack.id
    );

    button.textContent = exists ? "♥" : "♡";
    button.setAttribute(
      "aria-label",
      exists ? "Hapus dari favorit" : "Tambah ke favorit"
    );
  }

  $("favoriteBtn")?.addEventListener("click", () => {
    if (!currentTrack) return;

    const exists = favorites.some(
      item => item.id === currentTrack.id
    );

    if (exists) {
      favorites = favorites.filter(
        item => item.id !== currentTrack.id
      );
    } else {
      favorites.push(currentTrack);
    }

    saveFavorites();
    updateFavoriteButton();
    renderLibrary();
  });

  function renderLibrary() {
    const list = $("libraryList");
    if (!list) return;

    const active = document.querySelector("[data-library].active");
    const type = active?.dataset.library || "favorites";

    list.innerHTML = "";

    const items = type === "recent" ? recent : favorites;

    if (!items.length) {
      showEmpty(
        list,
        type === "recent"
          ? "Belum ada musik yang diputar."
          : "Belum ada musik favorit."
      );
      return;
    }

    items.forEach(track => {
      list.appendChild(makeTrackRow(track));
    });
  }

  // =====================================
  // NAVIGATION
  // =====================================

  function openPage(pageName) {
    document.querySelectorAll(".page").forEach(page => {
      page.classList.remove("active");
    });

    const page = $("page-" + pageName);
    if (page) page.classList.add("active");

    document.querySelectorAll("[data-page]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageName
      );
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => {
      openPage(button.dataset.page);
    });
  });

  document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => {
      openPage(button.dataset.go);
    });
  });

  // =====================================
  // SEARCH FORM
  // =====================================

  form?.addEventListener("submit", event => {
    event.preventDefault();
    searchMusic(input?.value || "");
  });

  document.querySelectorAll("[data-query]").forEach(button => {
    button.addEventListener("click", () => {
      openPage("search");
      searchMusic(button.dataset.query || "");
    });
  });

  document.querySelectorAll("[data-artist]").forEach(button => {
    button.addEventListener("click", () => {
      openPage("search");
      searchMusic(button.dataset.artist || "");
    });
  });

  $("exploreBtn")?.addEventListener("click", () => {
    openPage("search");
  });

  // =====================================
  // DARK MODE
  // =====================================

  $("themeBtn")?.addEventListener("click", () => {
    document.body.classList.toggle("dark");

    localStorage.setItem(
      "aalxyz-dark",
      document.body.classList.contains("dark")
    );
  });

  if (localStorage.getItem("aalxyz-dark") === "true") {
    document.body.classList.add("dark");
  }

  // =====================================
  // PLAYER OVERLAY CONTROLS
  // =====================================

  $("closePlayer")?.addEventListener("click", () => {
    $("playerOverlay")?.classList.remove("open");
  });

  $("openPlayer")?.addEventListener("click", () => {
    if (currentTrack) {
      $("playerOverlay")?.classList.add("open");
    }
  });

  $("miniPlay")?.addEventListener("click", () => {
    if (currentTrack) {
      $("playerOverlay")?.classList.add("open");
    }
  });

  $("mainPlay")?.addEventListener("click", () => {
    if (currentTrack) {
      playTrack(currentTrack);
    }
  });

  $("miniNext")?.addEventListener("click", nextTrack);
  $("nextBtn")?.addEventListener("click", nextTrack);

  $("miniPrev")?.addEventListener("click", previousTrack);
  $("prevBtn")?.addEventListener("click", previousTrack);

  function nextTrack() {
    if (!currentTrack || queue.length < 2) return;

    const index = queue.findIndex(
      item => item.id === currentTrack.id
    );

    const nextIndex = (index + 1) % queue.length;
    playTrack(queue[nextIndex]);
  }

  function previousTrack() {
    if (!currentTrack || queue.length < 2) return;

    const index = queue.findIndex(
      item => item.id === currentTrack.id
    );

    const previousIndex =
      (index - 1 + queue.length) % queue.length;

    playTrack(queue[previousIndex]);
  }

  // =====================================
  // PLAYLISTS
  // =====================================

  function savePlaylists() {
    saveStorage("aalxyz-playlists", playlists);
  }

  function renderPlaylists() {
    const list = $("playlistList");
    if (!list) return;

    list.innerHTML = "";

    if (!playlists.length) {
      showEmpty(list, "Belum ada playlist. Buat playlist pertamamu.");
      return;
    }

    playlists.forEach((playlist, index) => {
      const card = document.createElement("div");
      card.className = "playlist-card";

      const art = document.createElement("div");
      art.className = "playlist-art";
      art.textContent = "♫";

      const name = document.createElement("b");
      name.textContent = playlist.name;

      const count = document.createElement("small");
      count.textContent = `${(playlist.tracks || []).length} musik`;

      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Hapus";

      button.addEventListener("click", () => {
        playlists.splice(index, 1);
        savePlaylists();
        renderPlaylists();
      });

      card.append(art, name, count, button);
      list.appendChild(card);
    });
  }

  $("playlistForm")?.addEventListener("submit", event => {
    event.preventDefault();

    const nameInput = $("playlistName");
    const name = nameInput?.value.trim();

    if (!name) return;

    playlists.push({
      name,
      tracks: []
    });

    savePlaylists();
    renderPlaylists();

    if (nameInput) nameInput.value = "";
  });

  // =====================================
  // LIBRARY TABS
  // =====================================

  document.querySelectorAll("[data-library]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-library]").forEach(item => {
        item.classList.remove("active");
      });

      button.classList.add("active");
      renderLibrary();
    });
  });

  // =====================================
  // REMOVE UNUSED INFO MODAL EVENTS
  // =====================================

  // Tidak ada popup profil/info di versi ini.

  // =====================================
  // INITIALIZE
  // =====================================

  renderQueue();
  renderRecent();
  renderPlaylists();
  renderLibrary();

  if (status) {
    status.textContent = "Cari musik favorit kamu.";
  }

  console.log("AALXYZ MUSIC berhasil dimuat.");
});
                          
