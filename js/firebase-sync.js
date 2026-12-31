/* ============================================================================
   DEXORA — Real-Time Firebase Firestore Sync Adapter
   Syncs Link, Rylo, Daddy, Mommy, and Big Fella parties across separate devices using
   Cloud Firestore onSnapshot listeners, with localStorage cache fallback.
   ============================================================================ */

(function () {
  const SDK_VERSION = '10.14.1';
  const ALLOWED_PROFILES = ['link', 'rylo', 'daddy', 'mommy', 'bigfella'];

  function hasValidConfig(cfg) {
    return !!(
      cfg &&
      typeof cfg.apiKey === 'string' && cfg.apiKey.trim().length > 10 &&
      typeof cfg.projectId === 'string' && cfg.projectId.trim().length > 2
    );
  }

  class FirestoreSync {
    constructor(config, callbacks = {}) {
      this.config = config || null;
      this.onRemoteParty = callbacks.onRemoteParty || (() => {});
      this.onTriviaScores = callbacks.onTriviaScores || (() => {});
      this.onAdventureProgress = callbacks.onAdventureProgress || (() => {});
      this.onStatus = callbacks.onStatus || (() => {});
      this.configured = hasValidConfig(this.config);
      this.status = this.configured ? 'connecting' : 'unconfigured';
      this.statusMessage = this.configured
        ? 'Connecting to cloud database…'
        : 'Cloud sync pending Firebase setup (saved locally).';
      this.db = null;
      this.fs = null;
      this.ready = false;
      this.unsubs = [];
      this.deniedProfiles = new Set();
      this.syncedProfiles = new Set();
      this.triviaSyncSupported = null;
      this.adventureSyncSupported = null;
      this.initPromise = null;
    }

    setStatus(status, message) {
      this.status = status;
      this.statusMessage = message;
      try { this.onStatus(status, message); } catch {}
    }

    refreshStatus() {
      if (this.deniedProfiles.size > 0) {
        const names = Array.from(this.deniedProfiles).map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' & ');
        this.setStatus('error', `Publish updated Firestore rules to sync ${names}`);
        return;
      }
      if (this.syncedProfiles.size > 0) {
        this.setStatus('synced', 'Cloud synced · Live across devices');
      }
    }

    async init() {
      if (!this.configured) {
        this.setStatus('unconfigured', 'Cloud sync not connected yet — saved on this device.');
        return false;
      }
      if (this.initPromise) return this.initPromise;

      this.initPromise = (async () => {
        try {
          this.setStatus('connecting', 'Connecting to cloud database…');
          const [{ initializeApp, getApps }, fs] = await Promise.all([
            import(`https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-app.js`),
            import(`https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-firestore.js`)
          ]);
          const app = getApps().length ? getApps()[0] : initializeApp(this.config);
          this.db = fs.getFirestore(app);
          this.fs = fs;
          this.ready = true;

          this.megaSyncSupported = null; // null=unknown, true=allowed, false=rules only allow pokemonIds/updatedAt
          for (const profileId of ALLOWED_PROFILES) {
            const ref = fs.doc(this.db, 'parties', profileId);
            const unsub = fs.onSnapshot(
              ref,
              (snap) => {
                this.deniedProfiles.delete(profileId);
                this.syncedProfiles.add(profileId);
                if (snap.exists()) {
                  const data = snap.data();
                  if (Array.isArray(data.pokemonIds)) {
                    const megaFormId = ('megaFormId' in data) ? (data.megaFormId || null) : undefined;
                    this.onRemoteParty(profileId, data.pokemonIds, data.updatedAt || null, megaFormId);
                  }
                }
                this.refreshStatus();
              },
              (err) => {
                console.warn(`Firestore listener error (${profileId}):`, err);
                if (err && err.code === 'permission-denied') {
                  this.deniedProfiles.add(profileId);
                  this.refreshStatus();
                } else {
                  this.setStatus('error', 'Cloud sync interrupted — using local copy.');
                }
              }
            );
            this.unsubs.push(unsub);
          }

          // Optional silent listener for Trivia high scores (never disrupts party sync if rules block it)
          const triviaRef = fs.doc(this.db, 'trivia', 'highscores');
          const triviaUnsub = fs.onSnapshot(
            triviaRef,
            (snap) => {
              this.triviaSyncSupported = true;
              if (snap.exists()) {
                this.onTriviaScores(snap.data());
              }
            },
            (err) => {
              if (err && err.code === 'permission-denied') {
                this.triviaSyncSupported = false;
              }
            }
          );
          this.unsubs.push(triviaUnsub);

          // Optional silent listeners for Adventure Mode progress (never disrupts party sync if rules block it)
          for (const profileId of ALLOWED_PROFILES) {
            const advRef = fs.doc(this.db, 'adventure', profileId);
            const advUnsub = fs.onSnapshot(
              advRef,
              (snap) => {
                this.adventureSyncSupported = true;
                if (snap.exists()) {
                  this.onAdventureProgress(profileId, snap.data());
                }
              },
              (err) => {
                if (err && err.code === 'permission-denied') {
                  this.adventureSyncSupported = false;
                }
              }
            );
            this.unsubs.push(advUnsub);
          }

          return true;
        } catch (err) {
          console.warn('Firebase init failed:', err);
          this.setStatus('error', 'Could not reach cloud database — saved locally.');
          return false;
        }
      })();

      return this.initPromise;
    }

    async saveTriviaScores(scores, topScores = null) {
      if (!this.configured || this.triviaSyncSupported === false) return false;
      if (!this.ready) await this.init();
      if (!this.ready || !this.db || !this.fs || this.triviaSyncSupported === false) return false;
      const ref = this.fs.doc(this.db, 'trivia', 'highscores');
      const mapEntry = (e) => e ? {
        score: Number(e.score),
        profileId: String(e.profileId),
        name: String(e.name),
        avatarId: Number(e.avatarId) || 25,
        at: Number(e.at) || Date.now()
      } : null;
      const buildPayload = (modes, includeTop) => {
        const payload = { updatedAt: this.fs.serverTimestamp() };
        for (const m of modes) {
          const topArr = topScores && Array.isArray(topScores[m])
            ? topScores[m].slice(0, 3).map(mapEntry).filter(Boolean)
            : (scores && scores[m] ? [mapEntry(scores[m])] : []);
          payload[m] = topArr[0] || (scores && scores[m] ? mapEntry(scores[m]) : null);
          if (includeTop) payload[`${m}Top`] = topArr;
        }
        return payload;
      };
      try {
        if (this.topTriviaSyncSupported !== false) {
          try {
            await this.fs.setDoc(ref, buildPayload(['easy', 'medium', 'hard', 'extreme'], true));
            this.triviaSyncSupported = true;
            this.extremeTriviaSyncSupported = true;
            this.topTriviaSyncSupported = true;
            return true;
          } catch (topErr) {
            if (topErr && topErr.code === 'permission-denied') {
              this.topTriviaSyncSupported = false;
            } else {
              throw topErr;
            }
          }
        }
        if (this.extremeTriviaSyncSupported !== false) {
          try {
            await this.fs.setDoc(ref, buildPayload(['easy', 'medium', 'hard', 'extreme'], false));
            this.triviaSyncSupported = true;
            this.extremeTriviaSyncSupported = true;
            return true;
          } catch (extErr) {
            if (extErr && extErr.code === 'permission-denied') {
              this.extremeTriviaSyncSupported = false;
            } else {
              throw extErr;
            }
          }
        }
        await this.fs.setDoc(ref, buildPayload(['easy', 'medium', 'hard'], false));
        this.triviaSyncSupported = true;
        return true;
      } catch (err) {
        if (err && err.code === 'permission-denied') {
          this.triviaSyncSupported = false;
        }
        return false;
      }
    }

    async saveParty(profileId, pokemonIds, megaFormId = null) {
      if (!ALLOWED_PROFILES.includes(profileId)) return false;
      if (!this.configured) return false;
      if (!this.ready) await this.init();
      if (!this.ready || !this.db || !this.fs) return false;

      const cleanIds = pokemonIds
        .map(Number)
        .filter(id => Number.isInteger(id) && id >= 1 && id <= 1025)
        .slice(0, 6);
      const cleanMega = (Number.isInteger(megaFormId) && megaFormId >= 10000 && megaFormId <= 11000)
        ? megaFormId
        : null;
      const ref = this.fs.doc(this.db, 'parties', profileId);

      try {
        this.setStatus('syncing', 'Saving to cloud…');
        if (this.megaSyncSupported !== false) {
          try {
            await this.fs.setDoc(ref, {
              pokemonIds: cleanIds,
              megaFormId: cleanMega,
              updatedAt: this.fs.serverTimestamp()
            });
            this.megaSyncSupported = true;
            this.deniedProfiles.delete(profileId);
            this.syncedProfiles.add(profileId);
            this.refreshStatus();
            return true;
          } catch (megaErr) {
            if (megaErr && megaErr.code === 'permission-denied') {
              // Older published Firestore rules don't allow megaFormId yet — fall back silently
              this.megaSyncSupported = false;
            } else {
              throw megaErr;
            }
          }
        }

        await this.fs.setDoc(ref, {
          pokemonIds: cleanIds,
          updatedAt: this.fs.serverTimestamp()
        });
        this.deniedProfiles.delete(profileId);
        this.syncedProfiles.add(profileId);
        this.refreshStatus();
        return true;
      } catch (err) {
        console.warn(`Firestore save failed (${profileId}):`, err);
        if (err && err.code === 'permission-denied') {
          this.deniedProfiles.add(profileId);
          this.refreshStatus();
        } else {
          this.setStatus('error', 'Cloud save failed — kept locally.');
        }
        return false;
      }
    }

    async saveAdventureProgress(profileId, highestCleared, completedAt = null) {
      if (!ALLOWED_PROFILES.includes(profileId)) return false;
      if (!this.configured || this.adventureSyncSupported === false) return false;
      if (!this.ready) await this.init();
      if (!this.ready || !this.db || !this.fs || this.adventureSyncSupported === false) return false;

      const cleanHC = Math.max(0, Math.min(100, Math.floor(Number(highestCleared) || 0)));
      const cleanCompletedAt = completedAt ? Number(completedAt) : null;
      const ref = this.fs.doc(this.db, 'adventure', profileId);
      try {
        await this.fs.setDoc(ref, {
          highestCleared: cleanHC,
          completedAt: cleanCompletedAt,
          updatedAt: this.fs.serverTimestamp()
        });
        this.adventureSyncSupported = true;
        return true;
      } catch (err) {
        if (err && err.code === 'permission-denied') {
          this.adventureSyncSupported = false;
        }
        return false;
      }
    }

    destroy() {
      for (const unsub of this.unsubs) {
        try { unsub(); } catch {}
      }
      this.unsubs = [];
    }
  }

  window.DEX_FIREBASE = {
    FirestoreSync,
    hasValidConfig,
    ALLOWED_PROFILES
  };
})();
