(function () {
  const splashScreen = document.getElementById("splashScreen");
  const dashboardScreen = document.getElementById("dashboardScreen");
  const entriesScreen = document.getElementById("entriesScreen");
  const authModal = document.getElementById("authModal");
  const openAuthButton = document.getElementById("openAuthButton");
  const closeAuthButton = document.getElementById("closeAuthButton");
  const registerTab = document.getElementById("registerTab");
  const loginTab = document.getElementById("loginTab");
  const registerForm = document.getElementById("registerForm");
  const loginForm = document.getElementById("loginForm");
  const authStatus = document.getElementById("authStatus");
  const logoutButton = document.getElementById("logoutButton");
  const openEntriesButton = document.getElementById("openEntriesButton");
  const backToDashboardButton = document.getElementById("backToDashboardButton");
  const entryForm = document.getElementById("entryForm");
  const entryContributor = document.getElementById("entryContributor");
  const backgroundPlayer = document.getElementById("backgroundPlayer");

  const currentUserName = document.getElementById("currentUserName");
  const missingPercent = document.getElementById("missingPercent");
  const missingAmount = document.getElementById("missingAmount");
  const progressText = document.getElementById("progressText");
  const progressRing = document.getElementById("progressRing");
  const jeniTotal = document.getElementById("jeniTotal");
  const jeremyTotal = document.getElementById("jeremyTotal");
  const entriesCount = document.getElementById("entriesCount");
  const entriesList = document.getElementById("entriesList");

  const goalAmount = Number(window.appSettings?.goalAmount) || 40000;
  const playlist = Array.isArray(window.appSettings?.musicPlaylist) ? window.appSettings.musicPlaylist : [];
  const localDbKey = "ahorros-jeni-jeremy-local-db";

  let firebaseReady = false;
  let auth = null;
  let db = null;
  let appUser = null;
  let savingsEntries = [];
  let playlistIndex = 0;

  startSplashSequence();
  bindSplashPointerEffect();
  setupTabs();
  setupAudioPlayer();
  setupFirebase();
  bindUIEvents();
  restoreLocalSession();

  function startSplashSequence() {
    window.setTimeout(() => {
      splashScreen.classList.add("ready");
      openAuthButton.classList.remove("hidden");
    }, 950);
  }

  function bindSplashPointerEffect() {
    splashScreen.addEventListener("pointermove", (event) => {
      const x = (event.clientX / window.innerWidth) * 100;
      const y = (event.clientY / window.innerHeight) * 100;
      document.documentElement.style.setProperty("--mouse-x", `${x}%`);
      document.documentElement.style.setProperty("--mouse-y", `${y}%`);
    });
  }

  function setupTabs() {
    registerTab.addEventListener("click", () => setAuthMode("register"));
    loginTab.addEventListener("click", () => setAuthMode("login"));
  }

  function setAuthMode(mode) {
    const isRegister = mode === "register";
    registerTab.classList.toggle("active", isRegister);
    loginTab.classList.toggle("active", !isRegister);
    registerForm.classList.toggle("active", isRegister);
    loginForm.classList.toggle("active", !isRegister);
    setStatus("");
  }

  function setupAudioPlayer() {
    if (!playlist.length) {
      return;
    }

    backgroundPlayer.src = playlist[playlistIndex];
    backgroundPlayer.volume = 0.35;

    backgroundPlayer.addEventListener("ended", () => {
      playlistIndex = (playlistIndex + 1) % playlist.length;
      backgroundPlayer.src = playlist[playlistIndex];
      backgroundPlayer.play().catch(() => {});
    });
  }

  function tryPlayMusic() {
    if (!playlist.length) {
      return;
    }

    backgroundPlayer.play().catch(() => {
      setStatus("La musica se activara cuando el navegador permita reproducirla.", "error");
    });
  }

  function setupFirebase() {
    const config = window.firebaseConfig || {};
    const hasFirebaseConfig = Object.values(config).every(Boolean);

    if (!window.firebase || !hasFirebaseConfig) {
      setStatus("Modo local activo. Cuando pegues tu Firebase, aqui se guardara en la nube.", "success");
      return;
    }

    try {
      firebase.initializeApp(config);
      auth = firebase.auth();
      db = firebase.firestore();
      firebaseReady = true;

      auth.onAuthStateChanged(async (user) => {
        if (!user) {
          return;
        }

        const profile = await getRemoteUserProfile(user.uid);
        appUser = {
          id: user.uid,
          email: user.email,
          name: profile?.name || user.email,
          partnerName: profile?.partnerName || "Jenifer"
        };

        entryContributor.value = appUser.partnerName;
        await refreshEntries();
        showScreen("dashboard");
        tryPlayMusic();
      });
    } catch (error) {
      console.error(error);
      setStatus("Firebase no pudo iniciar. La app seguira en modo local.", "error");
    }
  }

  function bindUIEvents() {
    openAuthButton.addEventListener("click", () => authModal.classList.remove("hidden"));
    closeAuthButton.addEventListener("click", () => authModal.classList.add("hidden"));
    logoutButton.addEventListener("click", handleLogout);
    openEntriesButton.addEventListener("click", () => showScreen("entries"));
    backToDashboardButton.addEventListener("click", () => showScreen("dashboard"));

    registerForm.addEventListener("submit", handleRegister);
    loginForm.addEventListener("submit", handleLogin);
    entryForm.addEventListener("submit", handleEntrySubmit);
  }

  async function handleRegister(event) {
    event.preventDefault();

    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;
    const partnerName = document.getElementById("registerPartner").value;

    if (!name || !email || !password) {
      setStatus("Completa todos los campos para registrarte.", "error");
      return;
    }

    try {
      if (firebaseReady) {
        const userCredential = await auth.createUserWithEmailAndPassword(email, password);
        await saveRemoteUserProfile(userCredential.user.uid, { name, email, partnerName });
        appUser = {
          id: userCredential.user.uid,
          email,
          name,
          partnerName
        };
      } else {
        appUser = localRegister({ name, email, password, partnerName });
      }

      authModal.classList.add("hidden");
      entryContributor.value = partnerName;
      await refreshEntries();
      setStatus("Cuenta creada con exito.", "success");
      showScreen("dashboard");
      tryPlayMusic();
      registerForm.reset();
    } catch (error) {
      console.error(error);
      setStatus(formatAuthError(error), "error");
    }
  }

  async function handleLogin(event) {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    try {
      if (firebaseReady) {
     const userCredential = await firebase.auth()
  .signInWithEmailAndPassword(email, password);
        const profile = await getRemoteUserProfile(userCredential.user.uid);
        appUser = {
          id: userCredential.user.uid,
          email,
          name: profile?.name || email,
          partnerName: profile?.partnerName || "Jenifer"
        };
      } else {
        appUser = localLogin({ email, password });
      }

      authModal.classList.add("hidden");
      entryContributor.value = appUser.partnerName;
      await refreshEntries();
      setStatus("Sesion iniciada.", "success");
      showScreen("dashboard");
      tryPlayMusic();
      loginForm.reset();
    } catch (error) {
      console.error(error);
      setStatus(formatAuthError(error), "error");
    }
  }

  async function handleLogout() {
    try {
      if (firebaseReady && auth?.currentUser) {
        await auth.signOut();
      } else {
        clearLocalSession();
      }
    } catch (error) {
      console.error(error);
    }

    appUser = null;
    savingsEntries = [];
    backgroundPlayer.pause();
    backgroundPlayer.currentTime = 0;
    updateDashboard();
    renderEntries();
    showScreen("splash");
    authModal.classList.remove("hidden");
    setStatus("Volviste al inicio.", "success");
  }

  async function handleEntrySubmit(event) {
    event.preventDefault();

    if (!appUser) {
      setStatus("Primero inicia sesion o registrate.", "error");
      return;
    }

    const contributor = entryContributor.value;
    const amount = Number(document.getElementById("entryAmount").value);
    const note = document.getElementById("entryNote").value.trim();

    if (!amount || amount <= 0) {
      setStatus("Ingresa un monto valido.", "error");
      return;
    }

    const entry = {
      userId: appUser.id,
      contributor,
      amount,
      note,
      createdAt: new Date().toISOString()
    };

    try {
      if (firebaseReady) {
        await db.collection(window.firebaseCollections.savingsEntries).add(entry);
      } else {
        saveLocalEntry(entry);
      }

      entryForm.reset();
      entryContributor.value = appUser.partnerName || "Jenifer";
      await refreshEntries();
      setStatus("Aporte guardado.", "success");
    } catch (error) {
      console.error(error);
      setStatus("No se pudo guardar el aporte.", "error");
    }
  }

  async function refreshEntries() {
    if (!appUser) {
      return;
    }

    if (firebaseReady) {
      const snapshot = await db
        .collection(window.firebaseCollections.savingsEntries)
        .where("userId", "==", appUser.id)
        .get();

      savingsEntries = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } else {
      savingsEntries = getLocalEntries(appUser.id);
    }

    updateDashboard();
    renderEntries();
  }

  function updateDashboard() {
    const totals = savingsEntries.reduce(
      (accumulator, entry) => {
        const normalizedName = normalizeContributor(entry.contributor);
        if (normalizedName === "Jenifer") {
          accumulator.jeni += Number(entry.amount) || 0;
        } else {
          accumulator.jeremy += Number(entry.amount) || 0;
        }
        return accumulator;
      },
      { jeni: 0, jeremy: 0 }
    );

    const total = totals.jeni + totals.jeremy;
    const safeTotal = Math.min(total, goalAmount);
    const missing = Math.max(goalAmount - safeTotal, 0);
    const savedPercent = goalAmount ? (safeTotal / goalAmount) * 100 : 0;
    const missingPercentValue = 100 - savedPercent;
    const totalAngle = (safeTotal / goalAmount) * 360;
    const jeniAngle = goalAmount ? (totals.jeni / goalAmount) * 360 : 0;

    currentUserName.textContent = appUser?.name || "Pareja";
    progressText.textContent = `${formatPlainAmount(total)} / ${goalAmount}`;
    missingPercent.textContent = `${Math.max(0, Math.round(missingPercentValue))}%`;
    missingAmount.textContent = `S/ ${formatCurrency(missing)}`;
    jeniTotal.textContent = `S/ ${formatCurrency(totals.jeni)}`;
    jeremyTotal.textContent = `S/ ${formatCurrency(totals.jeremy)}`;
    progressRing.style.setProperty("--progress-fill", `${Math.max(0, Math.min(totalAngle, 360))}deg`);
    progressRing.style.setProperty("--jeni-fill", `${Math.max(0, Math.min(jeniAngle, 360))}deg`);
  }

  function renderEntries() {
    entriesCount.textContent = `${savingsEntries.length} movimiento${savingsEntries.length === 1 ? "" : "s"}`;

    if (!savingsEntries.length) {
      entriesList.innerHTML = '<div class="empty-state">Todavia no hay entradas guardadas. Agrega la primera desde el panel principal.</div>';
      return;
    }

    const highestEntry = Math.max(...savingsEntries.map((entry) => Number(entry.amount) || 0), 1);

    entriesList.innerHTML = savingsEntries
      .map((entry) => {
        const contributor = normalizeContributor(entry.contributor);
        const colorClass = contributor === "Jenifer" ? "orange" : "blue";
        const fillWidth = Math.max(18, Math.round(((Number(entry.amount) || 0) / highestEntry) * 100));

        return `
          <article class="entry-item ${colorClass}">
            <div class="entry-row">
              <span class="entry-name">${contributor}</span>
              <span class="entry-amount">S/ ${formatCurrency(entry.amount)}</span>
            </div>
            <div class="entry-bar">
              <div class="entry-fill ${colorClass}" style="width:${fillWidth}%"></div>
            </div>
            <div class="entry-meta">
              <span>${entry.note ? sanitize(entry.note) : "Aporte sin nota"}</span>
              <span>${formatDate(entry.createdAt)}</span>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function showScreen(screenName) {
    splashScreen.classList.toggle("active", screenName === "splash");
    dashboardScreen.classList.toggle("active", screenName === "dashboard");
    entriesScreen.classList.toggle("active", screenName === "entries");
  }

  function setStatus(message, type) {
    authStatus.textContent = message;
    authStatus.className = "status-message";
    if (type) {
      authStatus.classList.add(type);
    }
  }

  async function saveRemoteUserProfile(userId, profile) {
    await db.collection(window.firebaseCollections.users).doc(userId).set(
      {
        ...profile,
        createdAt: new Date().toISOString()
      },
      { merge: true }
    );
  }

  async function getRemoteUserProfile(userId) {
    const doc = await db.collection(window.firebaseCollections.users).doc(userId).get();
    return doc.exists ? doc.data() : null;
  }

  function localRegister({ name, email, password, partnerName }) {
    const localDb = readLocalDb();
    const exists = localDb.users.find((user) => user.email.toLowerCase() === email.toLowerCase());

    if (exists) {
      throw new Error("Ese correo ya esta registrado.");
    }

    const user = {
      id: crypto.randomUUID(),
      name,
      email,
      password,
      partnerName
    };

    localDb.users.push(user);
    localDb.session = { userId: user.id };
    writeLocalDb(localDb);
    return user;
  }

  function localLogin({ email, password }) {
    const localDb = readLocalDb();
    const user = localDb.users.find(
      (item) => item.email.toLowerCase() === email.toLowerCase() && item.password === password
    );

    if (!user) {
      throw new Error("Correo o contrasena incorrectos.");
    }

    localDb.session = { userId: user.id };
    writeLocalDb(localDb);
    return user;
  }

  function saveLocalEntry(entry) {
    const localDb = readLocalDb();
    localDb.entries.push({
      id: crypto.randomUUID(),
      ...entry
    });
    writeLocalDb(localDb);
  }

  function getLocalEntries(userId) {
    const localDb = readLocalDb();
    return localDb.entries
      .filter((entry) => entry.userId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function restoreLocalSession() {
    if (firebaseReady) {
      return;
    }

    const localDb = readLocalDb();
    if (!localDb.session?.userId) {
      return;
    }

    const user = localDb.users.find((item) => item.id === localDb.session.userId);
    if (!user) {
      return;
    }

    appUser = user;
    entryContributor.value = user.partnerName || "Jenifer";
    refreshEntries();
    showScreen("dashboard");
    tryPlayMusic();
  }

  function clearLocalSession() {
    const localDb = readLocalDb();
    localDb.session = null;
    writeLocalDb(localDb);
  }

  function readLocalDb() {
    try {
      return JSON.parse(localStorage.getItem(localDbKey)) || { users: [], entries: [], session: null };
    } catch (error) {
      console.error(error);
      return { users: [], entries: [], session: null };
    }
  }

  function writeLocalDb(data) {
    localStorage.setItem(localDbKey, JSON.stringify(data));
  }

  function normalizeContributor(value) {
    return String(value).toLowerCase().includes("jer")
      ? "Jeremy"
      : "Jenifer";
  }

  function formatCurrency(value) {
    return Number(value || 0).toLocaleString("es-PE", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  }

  function formatPlainAmount(value) {
    return Number(value || 0).toLocaleString("es-PE", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
  }

  function formatDate(value) {
    return new Date(value).toLocaleDateString("es-PE", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  }

  function formatAuthError(error) {
    const message = error?.message || "No se pudo completar la accion.";

    if (message.includes("email-already-in-use")) {
      return "Ese correo ya esta en uso.";
    }

    if (message.includes("invalid-login-credentials") || message.includes("wrong-password")) {
      return "Correo o contrasena incorrectos.";
    }

    if (message.includes("weak-password")) {
      return "La contrasena debe tener al menos 6 caracteres.";
    }

    return message;
  }

  function sanitize(text) {
    const container = document.createElement("div");
    container.textContent = text;
    return container.innerHTML;
  }
})();