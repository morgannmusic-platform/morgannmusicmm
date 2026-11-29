const WORKER_URL = "https://api.worker.mm-cp.uk";
const MORGANN_ARTIST_ID = 1;
const CACHE_KEY_ARTIST = "mm_artist_cache_v3";
const CACHE_KEY_RELEASES = "mm_releases_cache_v3";

document.addEventListener("DOMContentLoaded", () => {
    hydrateFromCache();
    fetchArtistInfo();
    fetchReleases();
});

function formatImageUrl(url) {
    if (!url) return "";
    const cleanUrl = url.trim();
    if (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://") || cleanUrl.startsWith("data:")) {
        return cleanUrl;
    }
    const relativePath = cleanUrl.replace(/^\/+/, "");
    if (relativePath.startsWith("api/files/")) {
        return `${WORKER_URL}/${relativePath}`;
    }
    return `${WORKER_URL}/api/files/${encodeURIComponent(relativePath)}`;
}

function hydrateFromCache() {
    try {
        const cachedDesc = localStorage.getItem(CACHE_KEY_ARTIST);
        if (cachedDesc) {
            document.getElementById("artist-description").innerText = cachedDesc;
        }
        const cachedReleases = localStorage.getItem(CACHE_KEY_RELEASES);
        if (cachedReleases) {
            renderReleases(JSON.parse(cachedReleases));
        }
    } catch (_) {
        // Ignorer si localStorage indisponible
    }
}

async function fetchArtistInfo() {
    const fallbackDesc = "Producteur et artiste indépendant basé dans la vallée du Rhône, créant des univers entre pop, électronique et musique instrumentale.";
    try {
        const response = await fetch(`${WORKER_URL}/api/artists`);
        if (!response.ok) throw new Error("Erreur HTTP");

        const data = await response.json();
        const artists = data.artists || [];
        const mmArtist = artists.find(a => Number(a.id) === MORGANN_ARTIST_ID);

        const desc = (mmArtist && mmArtist.description) ? mmArtist.description : fallbackDesc;
        document.getElementById("artist-description").innerText = desc;
        localStorage.setItem(CACHE_KEY_ARTIST, desc);
    } catch (err) {
        if (!localStorage.getItem(CACHE_KEY_ARTIST)) {
            document.getElementById("artist-description").innerText = fallbackDesc;
        }
    }
}

function renderCoverMedia(release, imgElId, motionElId, skeletonId) {
    const imgEl = document.getElementById(imgElId);
    const motionEl = document.getElementById(motionElId);
    const skeletonEl = document.getElementById(skeletonId);

    const animatedUrlRaw = release.animatedCoverUrl || release.animated_cover_url || release.appleMotion11 || release.appleMotion34;
    const coverUrlRaw = release.coverUrl || release.cover_url;

    const animatedUrl = formatImageUrl(animatedUrlRaw);
    const coverUrl = formatImageUrl(coverUrlRaw);

    if (animatedUrl) {
        motionEl.src = animatedUrl;
        motionEl.classList.remove("hidden");
        motionEl.addEventListener("loadeddata", () => {
            if (skeletonEl) skeletonEl.style.display = "none";
        }, { once: true });
        motionEl.addEventListener("error", () => {
            motionEl.classList.add("hidden");
            if (coverUrl) {
                imgEl.src = coverUrl;
                imgEl.classList.remove("hidden");
            }
            if (skeletonEl) skeletonEl.style.display = "none";
        }, { once: true });
    } else if (coverUrl) {
        imgEl.src = coverUrl;
        imgEl.classList.remove("hidden");
        imgEl.onload = () => {
            if (skeletonEl) skeletonEl.style.display = "none";
        };
    }
}

function isArtistOne(release) {
    // 1. Champ ID direct (nombre ou string)
    const directId = release.artistId ?? release.artist_id ?? (release.artist && release.artist.id);
    if (directId !== undefined && directId !== null) {
        return Number(directId) === MORGANN_ARTIST_ID;
    }

    // 2. Tableau d'artistes ou d'IDs (ou chaîne JSON sérialisée depuis D1)
    let artistsList = release.artists || release.artistIds || release.artist_ids;
    if (typeof artistsList === "string") {
        try {
            artistsList = JSON.parse(artistsList);
        } catch (_) {
            artistsList = artistsList.split(",").map(s => s.trim());
        }
    }
    if (Array.isArray(artistsList)) {
        return artistsList.some(a => {
            const id = (typeof a === "object" && a !== null) ? (a.id ?? a.artistId ?? a.artist_id) : a;
            return Number(id) === MORGANN_ARTIST_ID;
        });
    }

    // 3. Dernier recours strict sur le nom d'artiste principal (sans userUid)
    const name = (release.artistName || release.artist_name || "").toLowerCase().trim();
    return name === "morgann music";
}

function normalizeStatus(release) {
    const raw = release.status || release.statut || "";
    return String(raw).toLowerCase().trim();
}

function renderReleases(releases) {
    const mmReleases = releases.filter(isArtistOne);
    const months = ["JANVIER", "FÉVRIER", "MARS", "AVRIL", "MAI", "JUIN", "JUILLET", "AOÛT", "SEPTEMBRE", "OCTOBRE", "NOVEMBRE", "DÉCEMBRE"];

    // Dernière sortie : statut "direct"
    const directReleases = mmReleases
        .filter(r => normalizeStatus(r) === "direct")
        .sort((a, b) => new Date(b.releaseDate || 0) - new Date(a.releaseDate || 0));

    // Prochaine sortie : statut "livré"
    const deliveredReleases = mmReleases
        .filter(r => {
            const st = normalizeStatus(r);
            return st === "livré" || st === "livre";
        })
        .sort((a, b) => new Date(a.releaseDate || 0) - new Date(b.releaseDate || 0));

    // Affichage Dernière Sortie
    const lastSection = document.getElementById("last-release-section");
    if (directReleases.length > 0) {
        lastSection.style.display = "block";
        const last = directReleases[0];

        document.getElementById("last-title").innerText = last.title || "Sans titre";
        document.getElementById("last-artist").innerText = last.artistName || "Morgann Music";

        const dateLabel = document.getElementById("last-date-label");
        if (last.releaseDate) {
            const lastDateObj = new Date(last.releaseDate);
            dateLabel.innerText = `Sorti le ${lastDateObj.getDate()} ${months[lastDateObj.getMonth()].toLowerCase()} ${lastDateObj.getFullYear()}`;
            dateLabel.classList.remove("hidden");
        }

        renderCoverMedia(last, "last-cover", "last-motion", "last-cover-skeleton");

        if (last.spotifyUrl) {
            const btnSp = document.getElementById("last-spotify");
            btnSp.href = last.spotifyUrl;
            btnSp.classList.remove("hidden");
        }

        if (last.appleUrl) {
            const btnAp = document.getElementById("last-apple");
            btnAp.href = last.appleUrl;
            btnAp.classList.remove("hidden");
        }

        const btnSmartlink = document.getElementById("last-smartlink");
        if (btnSmartlink && last.id !== undefined) {
            btnSmartlink.href = `https://link.morgannmusic.uk/sortie?id=${encodeURIComponent(last.id)}`;
        }
    } else {
        lastSection.style.display = "none";
    }

    // Affichage Prochaine Sortie
    const nextSection = document.getElementById("next-release-section");
    if (deliveredReleases.length > 0) {
        nextSection.style.display = "block";
        const next = deliveredReleases[0];

        document.getElementById("next-title").innerText = next.title || "Sans titre";
        document.getElementById("next-artist").innerText = next.artistName || "Morgann Music";

        renderCoverMedia(next, "next-cover", "next-motion", "next-cover-skeleton");

        if (next.releaseDate) {
            const dateObj = new Date(next.releaseDate);
            document.getElementById("next-day").innerText = dateObj.getDate();
            document.getElementById("next-month").innerText = months[dateObj.getMonth()];
            document.getElementById("next-year").innerText = dateObj.getFullYear();
            document.getElementById("next-date-box").classList.remove("hidden");

            const gcalTitle = encodeURIComponent(`${next.title} — ${next.artistName || "Morgann Music"}`);
            const gcalDate = dateObj.toISOString().replace(/-|:|\.\d\d\d/g, "");
            const btnGcal = document.getElementById("next-gcal");
            btnGcal.href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${gcalTitle}&dates=${gcalDate}/${gcalDate}`;
            btnGcal.classList.remove("hidden");
        }
    } else {
        nextSection.style.display = "none";
    }
}

async function fetchReleases() {
    try {
        const response = await fetch(`${WORKER_URL}/api/releases`);
        if (!response.ok) return;

        const data = await response.json();
        const releases = data.releases || [];
        localStorage.setItem(CACHE_KEY_RELEASES, JSON.stringify(releases));
        renderReleases(releases);
    } catch (err) {
        console.error("Erreur de récupération des sorties :", err);
    }
}