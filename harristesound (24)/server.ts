import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import multer from "multer";
import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  deleteDoc 
} from "firebase/firestore";

const app = express();
const PORT = 3000;

// Enable JSON parser and URL-encoded parser with increased payload limits
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve uploaded audio files
app.use("/uploads", express.static(uploadsDir));

// Configure multer for audio uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const rawId = req.body.id || req.query.id || ("audio_" + Date.now());
    const safeId = String(rawId).trim().replace(/[\/\s]/g, '_');
    cb(null, `${safeId}.mp3`);
  },
});
const upload = multer({ storage });

// Initialize Firebase Firestore on server
const firebaseConfigPath = path.join(process.cwd(), "firebase-applet-config.json");
let firestoreDb: any = null;

if (fs.existsSync(firebaseConfigPath)) {
  try {
    const config = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf-8"));
    const fbApp = initializeApp(config, "server-app");
    firestoreDb = getFirestore(fbApp, config.firestoreDatabaseId || undefined);
    console.log("Firestore initialized on server for database:", config.firestoreDatabaseId);
  } catch (err) {
    console.error("Failed to initialize Firebase Firestore on server:", err);
  }
}

function safeDocId(id: string): string {
  return String(id || '').replace(/[\/\s]/g, '_');
}

// Simple JSON-backed persistent store fallback
const DB_FILE = path.join(process.cwd(), "db_store.json");

interface DBStore {
  cantiquesStore: any[];
  choraleProfilesStore: Record<string, any>;
  pendingChoralesStore: any[];
  donationsStore: any[];
  withdrawalsStore: any[];
}

function loadDB(): DBStore {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(data);
      return {
        cantiquesStore: Array.isArray(parsed.cantiquesStore) ? parsed.cantiquesStore : [],
        choraleProfilesStore: parsed.choraleProfilesStore || {},
        pendingChoralesStore: Array.isArray(parsed.pendingChoralesStore) ? parsed.pendingChoralesStore : [],
        donationsStore: Array.isArray(parsed.donationsStore) ? parsed.donationsStore : [],
        withdrawalsStore: Array.isArray(parsed.withdrawalsStore) ? parsed.withdrawalsStore : []
      };
    }
  } catch (e) {
    console.error("Failed to load db_store.json:", e);
  }
  return {
    cantiquesStore: [],
    choraleProfilesStore: {},
    pendingChoralesStore: [],
    donationsStore: [],
    withdrawalsStore: []
  };
}

let db = loadDB();

function saveDB() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf-8");
  } catch (e) {
    console.error("Failed to save db_store.json:", e);
  }
}

async function syncCantiquesFromFirestore() {
  if (!firestoreDb) return;
  try {
    const BANNED_IDS = ['cantique-1', 'cantique-2', 'cantique-3'];
    const BANNED_TITLES = ['Akoba Bregbo', 'Papa Harris Kpassou', 'Hosanna le Roi des Rois'];

    const snap = await getDocs(collection(firestoreDb, "cantiques"));
    const items: any[] = [];
    snap.forEach((d) => {
      const data = d.data();
      if (data && data.id) {
        if (BANNED_IDS.includes(data.id) || BANNED_TITLES.includes(data.title)) {
          deleteDoc(doc(firestoreDb, "cantiques", d.id)).catch(() => {});
          return;
        }
        let audioUrl = data.audioUrl || "";
        const safeId = safeDocId(data.id);
        const localFilePath = path.join(uploadsDir, `${safeId}.mp3`);
        if (fs.existsSync(localFilePath)) {
          audioUrl = `/uploads/${safeId}.mp3`;
        } else if (audioUrl.startsWith("blob:")) {
          audioUrl = `/uploads/${safeId}.mp3`;
        }
        items.push({
          ...data,
          audioUrl
        });
      }
    });

    db.cantiquesStore = db.cantiquesStore.filter(c => !BANNED_IDS.includes(c.id) && !BANNED_TITLES.includes(c.title));

    if (items.length > 0) {
      const map = new Map<string, any>();
      db.cantiquesStore.forEach(c => map.set(c.id, c));
      items.forEach(c => map.set(c.id, c));
      db.cantiquesStore = Array.from(map.values()).filter(c => !BANNED_IDS.includes(c.id) && !BANNED_TITLES.includes(c.title));
    }
    saveDB();
  } catch (e) {
    console.error("Error syncing cantiques from Firestore:", e);
  }
}

async function syncChoralesFromFirestore() {
  if (!firestoreDb) return;
  try {
    const snap = await getDocs(collection(firestoreDb, "chorales"));
    snap.forEach((d) => {
      const data = d.data();
      if (data && (data.nomChorale || data.name || d.id)) {
        const choraleName = data.nomChorale || data.name || d.id;
        db.choraleProfilesStore[choraleName] = {
          ...(db.choraleProfilesStore[choraleName] || {}),
          ...data,
          nomChorale: choraleName
        };
      }
    });

    const pendingSnap = await getDocs(collection(firestoreDb, "pendingChorales"));
    const pendings: any[] = [];
    pendingSnap.forEach((d) => pendings.push(d.data()));
    if (pendings.length > 0) {
      const pMap = new Map<string, any>();
      db.pendingChoralesStore.forEach(p => pMap.set(p.nomChorale, p));
      pendings.forEach(p => pMap.set(p.nomChorale, p));
      db.pendingChoralesStore = Array.from(pMap.values());
    }
    saveDB();
  } catch (e) {
    console.error("Error syncing chorales from Firestore:", e);
  }
}

// Initial sync at server boot
syncCantiquesFromFirestore().catch(console.error);
syncChoralesFromFirestore().catch(console.error);

// API: Get all cantiques
app.get(["/api/cantiques", "/api/get_cantiques"], async (req, res) => {
  await syncCantiquesFromFirestore();
  res.json({ success: true, data: db.cantiquesStore });
});

// API: Save or update a cantique
app.post("/api/save_cantique", async (req, res) => {
  const data = req.body;
  if (data && data.id) {
    let audioUrl = data.audioUrl || "";
    const safeId = safeDocId(data.id);
    const uploadedFilePath = path.join(uploadsDir, `${safeId}.mp3`);

    // If base64 audioData is provided and disk file doesn't exist yet, save it to disk
    if (data.audioData && typeof data.audioData === 'string' && data.audioData.startsWith('data:audio') && !fs.existsSync(uploadedFilePath)) {
      try {
        const matches = data.audioData.match(/^data:(.+);base64,(.+)$/);
        if (matches && matches[2]) {
          const buffer = Buffer.from(matches[2], 'base64');
          fs.writeFileSync(uploadedFilePath, buffer);
          audioUrl = `/uploads/${safeId}.mp3`;
        }
      } catch (err) {
        console.warn("Could not save base64 audio to file disk:", err);
      }
    }

    if (fs.existsSync(uploadedFilePath)) {
      audioUrl = `/uploads/${safeId}.mp3`;
    } else if (audioUrl.startsWith("blob:")) {
      const existing = db.cantiquesStore.find(c => c.id === data.id);
      if (existing && existing.audioUrl && !existing.audioUrl.startsWith("blob:")) {
        audioUrl = existing.audioUrl;
      } else {
        audioUrl = `/uploads/${safeId}.mp3`;
      }
    } else if (audioUrl.includes("/uploads/")) {
      audioUrl = "/uploads/" + audioUrl.split("/uploads/")[1];
    }

    let coverUrl = data.coverUrl || data.image || "";
    if (coverUrl.includes("/uploads/")) {
      coverUrl = "/uploads/" + coverUrl.split("/uploads/")[1];
    }

    const cleanedData = {
      ...data,
      audioUrl,
      coverUrl
    };

    const idx = db.cantiquesStore.findIndex(c => c.id === data.id);
    if (idx >= 0) {
      db.cantiquesStore[idx] = cleanedData;
    } else {
      db.cantiquesStore.unshift(cleanedData);
    }
    saveDB();

    if (firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, "cantiques", safeDocId(data.id)), cleanedData);
      } catch (e) {
        console.error("Firestore save_cantique error:", e);
      }
    }
  }
  res.json({ success: true });
});

// API: Delete a cantique
app.post("/api/delete_cantique", async (req, res) => {
  const { id } = req.body;
  if (id) {
    db.cantiquesStore = db.cantiquesStore.filter(c => c.id !== id);
    saveDB();

    if (firestoreDb) {
      try {
        await deleteDoc(doc(firestoreDb, "cantiques", safeDocId(id)));
      } catch (e) {
        console.error("Firestore delete_cantique error:", e);
      }
    }
  }
  res.json({ success: true });
});

// API: Register pending chorale
app.post("/api/register_chorale", async (req, res) => {
  const item = req.body;
  if (item && item.nomChorale) {
    const existingIndex = db.pendingChoralesStore.findIndex(c => c.nomChorale === item.nomChorale);
    const newItem = {
      id: item.id || `pending_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      nomChorale: item.nomChorale,
      nomEglise: item.nomEglise || item.eglise || '',
      ville: item.ville || 'Abidjan',
      nomMaitreChoeur: item.nomMaitreChoeur || item.maitreChoeur || '',
      nomPresidentEglise: item.nomPresidentEglise || item.presidentEglise || '',
      telephone: item.telephone || '',
      email: item.email || 'contact@harristesound.ci',
      description: item.description || '',
      created_at: new Date().toISOString(),
      status: item.status || 'pending'
    };
    if (existingIndex >= 0) {
      db.pendingChoralesStore[existingIndex] = newItem;
    } else {
      db.pendingChoralesStore.unshift(newItem);
    }

    const targetStatus = item.status || ((item.paid === true || item.paid === 1) ? 'active' : 'pending');
    const targetPaid = item.paid === true || item.paid === 1 || targetStatus === 'active';

    db.choraleProfilesStore[item.nomChorale] = {
      ...(db.choraleProfilesStore[item.nomChorale] || {}),
      nomChorale: item.nomChorale,
      eglise: newItem.nomEglise,
      ville: newItem.ville,
      maitreChoeur: newItem.nomMaitreChoeur,
      presidentEglise: newItem.nomPresidentEglise,
      telephone: newItem.telephone,
      email: newItem.email,
      description: newItem.description,
      creationYear: new Date().getFullYear(),
      membersCount: 30,
      status: targetStatus,
      paid: targetPaid
    };

    saveDB();

    if (firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, "pendingChorales", safeDocId(newItem.id)), newItem);
        await setDoc(doc(firestoreDb, "chorales", safeDocId(item.nomChorale)), db.choraleProfilesStore[item.nomChorale]);
      } catch (e) {
        console.error("Firestore register_chorale error:", e);
      }
    }
  }
  res.json({ success: true, message: "Demande enregistrée avec succès dans la base de données !" });
});

// API: Get pending chorales
app.get("/api/get_pending_chorales", async (req, res) => {
  await syncChoralesFromFirestore();
  res.json({ success: true, data: db.pendingChoralesStore });
});

// API: Approve chorale
app.post("/api/approve_chorale", async (req, res) => {
  const { id, nomChorale } = req.body;
  const name = nomChorale || (id ? db.pendingChoralesStore.find(p => p.id === id)?.nomChorale : null);
  
  if (name) {
    db.pendingChoralesStore = db.pendingChoralesStore.map(p => {
      if (p.nomChorale === name || p.id === id) {
        return { ...p, status: 'approved' };
      }
      return p;
    });

    const existing = db.choraleProfilesStore[name] || {};
    db.choraleProfilesStore[name] = {
      ...existing,
      status: 'active',
      paid: true
    };
    saveDB();

    if (firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, "chorales", safeDocId(name)), db.choraleProfilesStore[name]);
      } catch (e) {
        console.error("Firestore approve_chorale error:", e);
      }
    }
  }
  res.json({ success: true, message: `Chorale « ${name} » approuvée !` });
});

// API: Get all chorale profiles
app.get(["/api/get_all_chorales", "/api/get_chorale_profiles"], async (req, res) => {
  await syncChoralesFromFirestore();
  const list = Object.entries(db.choraleProfilesStore).map(([nomChorale, prof]) => ({
    nomChorale,
    nomEglise: prof.eglise || prof.nomEglise || '',
    ville: prof.ville || 'Abidjan',
    maitreChoeur: prof.maitreChoeur || prof.nomMaitreChoeur || '',
    presidentEglise: prof.presidentEglise || prof.nomPresidentEglise || '',
    telephone: prof.telephone || '',
    email: prof.email || '',
    description: prof.description || '',
    creationYear: prof.creationYear || 2026,
    membersCount: prof.membersCount || 30,
    status: prof.status || 'active',
    paid: prof.paid === true ? 1 : 0
  }));
  res.json({ success: true, data: list });
});

// API: Save or update a chorale profile
app.post("/api/save_chorale_profile", async (req, res) => {
  const data = req.body;
  const name = data.name || data.nomChorale;
  if (name) {
    db.choraleProfilesStore[name] = {
      ...(db.choraleProfilesStore[name] || {}),
      ...data
    };
    saveDB();

    if (firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, "chorales", safeDocId(name)), db.choraleProfilesStore[name]);
      } catch (e) {
        console.error("Firestore save_chorale_profile error:", e);
      }
    }
  }
  res.json({ success: true });
});

// Store base64 / audio buffers in memory for cross-device streaming fallback
const audioDataStore = new Map<string, string>();

// API: Stream audio by ID
app.get("/api/stream_audio", (req, res) => {
  const rawId = req.query.id || req.query.trackId;
  if (!rawId) return res.status(400).send("ID missing");
  const safeId = safeDocId(String(rawId));

  const localFilePath = path.join(uploadsDir, `${safeId}.mp3`);
  if (fs.existsSync(localFilePath)) {
    return res.sendFile(localFilePath);
  }

  const inMemBase64 = audioDataStore.get(safeId);
  if (inMemBase64) {
    const matches = inMemBase64.match(/^data:(.+);base64,(.+)$/);
    if (matches) {
      const buffer = Buffer.from(matches[2], 'base64');
      res.setHeader('Content-Type', matches[1] || 'audio/mpeg');
      return res.send(buffer);
    }
  }

  const cantique = db.cantiquesStore.find(c => c.id === safeId || safeDocId(c.id) === safeId);
  if (cantique && cantique.audioUrl && cantique.audioUrl.startsWith('data:audio')) {
    const matches = cantique.audioUrl.match(/^data:(.+);base64,(.+)$/);
    if (matches) {
      const buffer = Buffer.from(matches[2], 'base64');
      res.setHeader('Content-Type', matches[1] || 'audio/mpeg');
      return res.send(buffer);
    }
  }

  res.status(404).send("Audio track not found");
});

// API: Upload an audio file
app.post("/api/upload_audio", upload.single("audio"), (req, res) => {
  try {
    const rawId = req.body?.id || req.query?.id || (`audio_${Date.now()}`);
    const safeId = safeDocId(String(rawId));

    if (req.body?.audioData && typeof req.body.audioData === 'string' && req.body.audioData.startsWith('data:audio')) {
      audioDataStore.set(safeId, req.body.audioData);
    }

    if (req.file) {
      let filename = req.file.filename;
      if (rawId) {
        const targetPath = path.join(uploadsDir, `${safeId}.mp3`);
        if (req.file.path !== targetPath) {
          try {
            fs.renameSync(req.file.path, targetPath);
            filename = `${safeId}.mp3`;
          } catch (err) {
            console.warn("Could not rename file, using multer filename:", err);
          }
        }
        try {
          const fileBuf = fs.readFileSync(targetPath);
          const base64Data = `data:audio/mp3;base64,${fileBuf.toString('base64')}`;
          audioDataStore.set(safeId, base64Data);
        } catch (e) {}
      }
      const relativePath = `/uploads/${safeId}.mp3`;
      return res.json({ success: true, url: relativePath, audioUrl: relativePath });
    }

    if (audioDataStore.has(safeId)) {
      const relativePath = `/uploads/${safeId}.mp3`;
      return res.json({ success: true, url: relativePath, audioUrl: relativePath });
    }

    return res.status(400).json({ success: false, error: "No audio file or data received." });
  } catch (error: any) {
    console.error("Failed to upload audio:", error);
    res.status(500).json({ success: false, error: "Failed to upload audio." });
  }
});

// API: Clear database / memory
app.get("/api/clear_database", async (req, res) => {
  db = {
    cantiquesStore: [],
    choraleProfilesStore: {},
    pendingChoralesStore: [],
    donationsStore: [],
    withdrawalsStore: []
  };
  saveDB();
  if (fs.existsSync(uploadsDir)) {
    try {
      const files = fs.readdirSync(uploadsDir);
      for (const file of files) {
        fs.unlinkSync(path.join(uploadsDir, file));
      }
    } catch (e) {}
  }

  if (firestoreDb) {
    try {
      const cantiquesSnap = await getDocs(collection(firestoreDb, "cantiques"));
      for (const d of cantiquesSnap.docs) {
        await deleteDoc(doc(firestoreDb, "cantiques", d.id));
      }
      const choralesSnap = await getDocs(collection(firestoreDb, "chorales"));
      for (const d of choralesSnap.docs) {
        await deleteDoc(doc(firestoreDb, "chorales", d.id));
      }
      const pendingSnap = await getDocs(collection(firestoreDb, "pending_chorales"));
      for (const d of pendingSnap.docs) {
        await deleteDoc(doc(firestoreDb, "pending_chorales", d.id));
      }
      const pendingSnap2 = await getDocs(collection(firestoreDb, "pendingChorales"));
      for (const d of pendingSnap2.docs) {
        await deleteDoc(doc(firestoreDb, "pendingChorales", d.id));
      }
    } catch (e) {
      console.error("Firestore clear error:", e);
    }
  }

  res.json({ success: true });
});

// Favicon handler to avoid 404 browser logs
app.get("/favicon.ico", (req, res) => {
  const iconPath = path.join(process.cwd(), "public", "icon.svg");
  if (fs.existsSync(iconPath)) {
    res.sendFile(iconPath);
  } else {
    res.status(204).end();
  }
});

// Legacy PHP / api.php endpoint compatibility
app.all(["/api.php", "/inscription_chorale.php", "/inscription_streamer.php"], (req, res) => {
  const action = req.query.action || req.body?.action || req.path.replace('/', '').replace('.php', '');
  
  if (action === "get_cantiques" || action === "cantiques") {
    return res.json({ success: true, data: db.cantiquesStore });
  }
  if (action === "save_cantique") {
    const data = req.body;
    if (data && data.id) {
      const idx = db.cantiquesStore.findIndex(c => c.id === data.id);
      if (idx >= 0) { db.cantiquesStore[idx] = data; }
      else { db.cantiquesStore.unshift(data); }
      saveDB();
    }
    return res.json({ success: true, message: "Cantique enregistré avec succès !" });
  }
  if (action === "delete_cantique") {
    const { id } = req.body || {};
    if (id) {
      db.cantiquesStore = db.cantiquesStore.filter(c => c.id !== id);
      saveDB();
    }
    return res.json({ success: true, message: "Cantique supprimé avec succès !" });
  }
  if (action === "get_chorale_profiles") {
    return res.json({ success: true, data: db.choraleProfilesStore });
  }
  if (action === "save_chorale_profile") {
    const data = req.body;
    const name = data?.name || data?.nomChorale;
    if (name) {
      db.choraleProfilesStore[name] = { ...(db.choraleProfilesStore[name] || {}), ...data };
      saveDB();
    }
    return res.json({ success: true });
  }
  if (action === "get_all_chorales") {
    const list = Object.entries(db.choraleProfilesStore).map(([nomChorale, prof]) => ({
      nomChorale,
      nomEglise: prof.eglise || prof.nomEglise || '',
      ville: prof.ville || 'Abidjan',
      maitreChoeur: prof.maitreChoeur || prof.nomMaitreChoeur || '',
      presidentEglise: prof.presidentEglise || prof.nomPresidentEglise || '',
      telephone: prof.telephone || '',
      email: prof.email || '',
      description: prof.description || '',
      creationYear: prof.creationYear || 2026,
      membersCount: prof.membersCount || 30,
      status: prof.status || 'active',
      paid: prof.paid === true ? 1 : 0
    }));
    return res.json({ success: true, data: list });
  }
  if (action === "get_pending_chorales") {
    return res.json({ success: true, data: db.pendingChoralesStore });
  }
  if (action === "register_chorale" || action === "inscription_chorale") {
    const item = req.body;
    if (item && item.nomChorale) {
      const existingIndex = db.pendingChoralesStore.findIndex(c => c.nomChorale === item.nomChorale);
      const newItem = {
        id: item.id || `pending_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        nomChorale: item.nomChorale,
        nomEglise: item.nomEglise || item.eglise || '',
        ville: item.ville || 'Abidjan',
        nomMaitreChoeur: item.nomMaitreChoeur || item.maitreChoeur || '',
        nomPresidentEglise: item.nomPresidentEglise || item.presidentEglise || '',
        telephone: item.telephone || '',
        email: item.email || 'contact@harristesound.ci',
        description: item.description || '',
        created_at: new Date().toISOString(),
        status: item.status || 'pending'
      };
      if (existingIndex >= 0) {
        db.pendingChoralesStore[existingIndex] = newItem;
      } else {
        db.pendingChoralesStore.unshift(newItem);
      }
      db.choraleProfilesStore[item.nomChorale] = {
        eglise: newItem.nomEglise,
        ville: newItem.ville,
        maitreChoeur: newItem.nomMaitreChoeur,
        presidentEglise: newItem.nomPresidentEglise,
        telephone: newItem.telephone,
        email: newItem.email,
        description: newItem.description,
        creationYear: new Date().getFullYear(),
        membersCount: 30,
        status: item.status || 'pending',
        paid: item.paid === true || item.paid === 1
      };
      saveDB();
    }
    return res.json({ success: true, message: "Enregistrement effectué avec succès !" });
  }
  if (action === "clear_database") {
    db = { cantiquesStore: [], choraleProfilesStore: {}, pendingChoralesStore: [], donationsStore: [], withdrawalsStore: [] };
    saveDB();
    return res.json({ success: true });
  }
  return res.json({ success: true, data: db.cantiquesStore });
});

// JSON 404 Handler for non-existent API routes
app.all("/api/*", (req, res) => {
  res.status(404).json({ success: false, error: "Route API non trouvée" });
});

// Smart handler for /uploads audio files across disk, memory, and store
app.all("/uploads/*", (req, res) => {
  const reqPath = req.path;
  const filename = path.basename(reqPath);
  const safeId = filename.replace(/\.mp3$/i, '').trim().replace(/[\/\s]/g, '_');
  const filePath = path.join(uploadsDir, filename);

  // 1. Serve from disk if available
  if (fs.existsSync(filePath)) {
    return res.sendFile(filePath);
  }

  // 2. Serve from memory store
  const inMemBase64 = audioDataStore.get(safeId);
  if (inMemBase64) {
    const matches = inMemBase64.match(/^data:(.+);base64,(.+)$/);
    if (matches) {
      const buffer = Buffer.from(matches[2], 'base64');
      res.setHeader('Content-Type', matches[1] || 'audio/mpeg');
      return res.send(buffer);
    }
  }

  // 3. Serve from db store
  const cantique = db.cantiquesStore.find(c => c.id === safeId || safeDocId(c.id) === safeId);
  if (cantique && cantique.audioUrl && cantique.audioUrl.startsWith('data:audio')) {
    const matches = cantique.audioUrl.match(/^data:(.+);base64,(.+)$/);
    if (matches) {
      const buffer = Buffer.from(matches[2], 'base64');
      res.setHeader('Content-Type', matches[1] || 'audio/mpeg');
      return res.send(buffer);
    }
  }

  res.status(404).json({ success: false, error: "Fichier audio non trouvé" });
});

// Mount Vite middleware or serve static files
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.use("/uploads", express.static(uploadsDir));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
