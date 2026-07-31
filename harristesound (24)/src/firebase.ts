import { Cantique } from "./types";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, collection, onSnapshot, doc, setDoc, deleteDoc, getDocs } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import firebaseConfig from "../firebase-applet-config.json";

// Initialize Firebase App, Firestore and Storage instances
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || undefined);
export const storage = getStorage(app, firebaseConfig.storageBucket || undefined);

const API_BASE = "/api";

function safeDocId(id: string): string {
  return String(id || '').trim().replace(/[\/\s]/g, '_');
}

/**
 * Real-time listener for cantiques collection in Firestore
 */
export function subscribeFirestoreCantiques(callback: (cantiques: Cantique[]) => void): () => void {
  try {
    const BANNED_IDS = ['cantique-1', 'cantique-2', 'cantique-3'];
    const BANNED_TITLES = ['Akoba Bregbo', 'Papa Harris Kpassou', 'Hosanna le Roi des Rois'];

    const cantiquesCol = collection(db, "cantiques");
    return onSnapshot(cantiquesCol, (snapshot) => {
      const items: Cantique[] = [];
      snapshot.forEach((docSnap) => {
        const item = docSnap.data();
        const id = item.id || docSnap.id;
        const title = item.title || "";

        if (BANNED_IDS.includes(id) || BANNED_TITLES.includes(title)) {
          deleteDoc(doc(db, "cantiques", docSnap.id)).catch(() => {});
          return;
        }

        let rawAudio = item.audioData || item.audioUrl || `/uploads/${safeDocId(id)}.mp3`;
        if (typeof rawAudio === 'string') {
          if (rawAudio.startsWith('https://firebasestorage.googleapis.com') || rawAudio.startsWith('data:audio') || rawAudio.startsWith('http://') || rawAudio.startsWith('https://')) {
            // Keep direct absolute / cloud / base64 URLs intact
          } else if (rawAudio.includes('/uploads/')) {
            rawAudio = '/uploads/' + rawAudio.split('/uploads/')[1];
          } else if (rawAudio.startsWith('blob:')) {
            rawAudio = `/uploads/${safeDocId(id)}.mp3`;
          }
        }
        let rawImage = item.coverUrl || item.image || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&q=80&w=400";
        if (typeof rawImage === 'string' && rawImage.includes('/uploads/')) {
          rawImage = '/uploads/' + rawImage.split('/uploads/')[1];
        }

        items.push({
          id,
          title: title || "Titre inconnu",
          chorale: item.choraleName || item.artist || item.chorale || "Chorale Harriste",
          album: item.album || "Single",
          category: item.category || "Louange",
          image: rawImage,
          audioUrl: rawAudio,
          duration: item.duration ? (typeof item.duration === 'string' ? item.duration : `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, '0')}`) : "3:45",
          year: item.year || 2026,
          lyrics: item.lyrics || "",
          meaning: item.meaning || "",
          language: item.language || "Adjoukrou"
        });
      });

      // Update local storage cache
      localStorage.setItem('harristesound_cached_cantiques', JSON.stringify(items));
      localStorage.setItem('harristesound_hymns', JSON.stringify(items));

      callback(items);
    }, (error) => {
      console.warn("Firestore cantiques snapshot error:", error);
    });
  } catch (err) {
    console.error("Failed to setup cantiques listener:", err);
    return () => {};
  }
}

/**
 * Real-time listener for chorales collection in Firestore
 */
export function subscribeFirestoreChorales(callback: (profiles: Record<string, any>) => void): () => void {
  try {
    const choralesCol = collection(db, "chorales");
    return onSnapshot(choralesCol, (snapshot) => {
      const map: Record<string, any> = {};
      snapshot.forEach((docSnap) => {
        const item = docSnap.data();
        const choraleName = item.nomChorale || item.name || docSnap.id;
        if (choraleName) {
          map[choraleName] = {
            nomChorale: choraleName,
            eglise: item.eglise || item.nomEglise || '',
            ville: item.ville || 'Abidjan',
            maitreChoeur: item.maitreChoeur || item.nomMaitreChoeur || '',
            presidentEglise: item.presidentEglise || item.nomPresidentEglise || '',
            telephone: item.telephone || '',
            email: item.email || '',
            description: item.description || '',
            creationYear: item.creationYear || 2026,
            membersCount: item.membersCount || 30,
            status: item.status || 'active',
            paid: item.paid !== false
          };
        }
      });

      localStorage.setItem('harristesound_cached_chorales', JSON.stringify(map));
      localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(map));

      callback(map);
    }, (error) => {
      console.warn("Firestore chorales snapshot error:", error);
    });
  } catch (err) {
    console.error("Failed to setup chorales listener:", err);
    return () => {};
  }
}

/**
 * Real-time listener for pendingChorales collection in Firestore
 */
export function subscribeFirestorePendingChorales(callback: (pending: any[]) => void): () => void {
  try {
    const pendingCol = collection(db, "pendingChorales");
    return onSnapshot(pendingCol, (snapshot) => {
      const items: any[] = [];
      snapshot.forEach((docSnap) => {
        const item = docSnap.data();
        if (item && (item.nomChorale || docSnap.id)) {
          items.push({
            id: item.id || docSnap.id,
            nomChorale: item.nomChorale || docSnap.id,
            nomEglise: item.nomEglise || item.eglise || '',
            ville: item.ville || 'Abidjan',
            nomMaitreChoeur: item.nomMaitreChoeur || item.maitreChoeur || '',
            nomPresidentEglise: item.nomPresidentEglise || item.presidentEglise || '',
            telephone: item.telephone || '',
            email: item.email || 'contact@harristesound.ci',
            description: item.description || '',
            date: item.submittedAt || item.date || new Date().toISOString().split('T')[0],
            status: item.status || 'pending'
          });
        }
      });

      localStorage.setItem('harristesound_pending_chorales', JSON.stringify(items));

      callback(items);
    }, (error) => {
      console.warn("Firestore pendingChorales snapshot error:", error);
    });
  } catch (err) {
    console.error("Failed to setup pendingChorales listener:", err);
    return () => {};
  }
}

/**
 * Fetch all cantiques from server API or localStorage cache
 */
export async function getFirestoreCantiques(): Promise<Cantique[]> {
  const BANNED_IDS = ['cantique-1', 'cantique-2', 'cantique-3'];
  const BANNED_TITLES = ['Akoba Bregbo', 'Papa Harris Kpassou', 'Hosanna le Roi des Rois'];

  try {
    const res = await fetch(`${API_BASE}/get_cantiques`);
    if (res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const formatted: Cantique[] = json.data
          .filter((item: any) => !BANNED_IDS.includes(item.id) && !BANNED_TITLES.includes(item.title))
          .map((item: any) => {
            let rawAudio = item.audioUrl || "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3";
            if (typeof rawAudio === 'string' && rawAudio.includes('/uploads/')) {
              rawAudio = '/uploads/' + rawAudio.split('/uploads/')[1];
            }
            let rawImage = item.coverUrl || item.image || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&q=80&w=400";
            if (typeof rawImage === 'string' && rawImage.includes('/uploads/')) {
              rawImage = '/uploads/' + rawImage.split('/uploads/')[1];
            }

            return {
              id: item.id || `c_${item.title}`,
              title: item.title,
              chorale: item.choraleName || item.artist || "Chorale Harriste",
              album: item.album || "Single",
              category: item.category || "Louange",
              image: rawImage,
              audioUrl: rawAudio,
              duration: item.duration ? (typeof item.duration === 'string' ? item.duration : `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, '0')}`) : "3:45",
              year: item.year || 2026,
              plays: item.plays || 0,
              likes: item.likes || 0,
              lyrics: item.lyrics || "",
              meaning: item.meaning || item.lyrics || "",
              language: item.language || "Adjoukrou"
            };
          });

        // Update local storage cache
        localStorage.setItem('harristesound_cached_cantiques', JSON.stringify(formatted));
        localStorage.setItem('harristesound_hymns', JSON.stringify(formatted));
        return formatted;
      }
    }
  } catch (e) {
    console.info("Server API unreachable, using local storage cache:", e);
  }

  try {
    const saved = localStorage.getItem('harristesound_cached_cantiques') || localStorage.getItem('harristesound_hymns');
    const list: Cantique[] = saved ? JSON.parse(saved) : [];
    return list.filter(item => !BANNED_IDS.includes(item.id) && !BANNED_TITLES.includes(item.title));
  } catch (e) {
    return [];
  }
}

/**
 * Save a cantique metadata to server API & localStorage & Firestore directly
 */
export async function saveFirestoreCantique(cantique: Cantique): Promise<void> {
  // Normalize audioUrl and coverUrl to relative or cloud paths
  let cleanAudio = cantique.audioUrl;
  let audioDataPayload = (cantique as any).audioData || "";

  if (typeof cleanAudio === 'string') {
    if (cleanAudio.startsWith('data:audio')) {
      audioDataPayload = cleanAudio;
      // If base64 URL is large, use relative path for Firestore document to avoid 1MB limit
      if (cleanAudio.length > 500000) {
        cleanAudio = `/uploads/${safeDocId(cantique.id)}.mp3`;
      }
    } else if (cleanAudio.startsWith('https://firebasestorage.googleapis.com') || cleanAudio.startsWith('http://') || cleanAudio.startsWith('https://')) {
      // Keep cloud or HTTP URL as-is
    } else if (cleanAudio.includes('/uploads/')) {
      cleanAudio = '/uploads/' + cleanAudio.split('/uploads/')[1];
    } else if (cleanAudio.startsWith('blob:')) {
      cleanAudio = `/uploads/${safeDocId(cantique.id)}.mp3`;
    }
  }
  let cleanCover = cantique.image;
  if (typeof cleanCover === 'string' && cleanCover.includes('/uploads/')) {
    cleanCover = '/uploads/' + cleanCover.split('/uploads/')[1];
  }

  const cleanCantique = { ...cantique, audioUrl: cleanAudio, image: cleanCover };

  // Always update localStorage first for instantaneous UI update
  try {
    const saved = localStorage.getItem('harristesound_cached_cantiques') || localStorage.getItem('harristesound_hymns');
    const list: Cantique[] = saved ? JSON.parse(saved) : [];
    const index = list.findIndex(c => c.id === cleanCantique.id);
    if (index >= 0) {
      list[index] = cleanCantique;
    } else {
      list.unshift(cleanCantique);
    }
    localStorage.setItem('harristesound_cached_cantiques', JSON.stringify(list));
    localStorage.setItem('harristesound_hymns', JSON.stringify(list));
  } catch (e) {
    console.warn("Could not cache cantique in localStorage:", e);
  }

  // Write directly to Firestore for real-time listener propagation across devices
  try {
    const docRef = doc(db, "cantiques", safeDocId(cleanCantique.id));
    // Firestore max doc size is 1MB. Only keep audioData in doc if < 200KB.
    const safeAudioData = (audioDataPayload && audioDataPayload.length < 200000) ? audioDataPayload : "";
    await setDoc(docRef, {
      id: cleanCantique.id,
      title: cleanCantique.title,
      choraleName: cleanCantique.chorale,
      artist: cleanCantique.chorale,
      album: cleanCantique.album,
      category: cleanCantique.category,
      audioUrl: cleanCantique.audioUrl,
      audioData: safeAudioData,
      coverUrl: cleanCantique.image,
      duration: 210,
      lyrics: cleanCantique.lyrics || '',
      meaning: cleanCantique.meaning || '',
      language: cleanCantique.language || 'Adjoukrou',
      createdAt: new Date().toISOString()
    });
  } catch (e) {
    console.warn("Direct Firestore cantique write notice:", e);
  }

  // Sync to server API
  try {
    await fetch(`${API_BASE}/save_cantique`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: cleanCantique.id,
        title: cleanCantique.title,
        artist: cleanCantique.chorale,
        choraleName: cleanCantique.chorale,
        album: cleanCantique.album,
        category: cleanCantique.category,
        audioUrl: cleanCantique.audioUrl,
        audioData: audioDataPayload,
        coverUrl: cleanCantique.image,
        duration: 210,
        lyrics: cleanCantique.lyrics || '',
        meaning: cleanCantique.meaning || '',
        language: cleanCantique.language || 'Adjoukrou'
      })
    });
  } catch (e) {
    console.warn("Server save cantique sync error:", e);
  }
}

/**
 * Delete a cantique from server API & localStorage & Firestore
 */
export async function deleteFirestoreCantique(id: string): Promise<void> {
  try {
    const saved = localStorage.getItem('harristesound_cached_cantiques') || localStorage.getItem('harristesound_hymns');
    if (saved) {
      const list: Cantique[] = JSON.parse(saved);
      const filtered = list.filter(c => c.id !== id);
      localStorage.setItem('harristesound_cached_cantiques', JSON.stringify(filtered));
      localStorage.setItem('harristesound_hymns', JSON.stringify(filtered));
    }
  } catch (e) {
    console.warn("Could not update local storage cache for deletion:", e);
  }

  // Direct delete from Firestore
  try {
    await deleteDoc(doc(db, "cantiques", safeDocId(id)));
  } catch (e) {
    console.warn("Direct Firestore delete cantique notice:", e);
  }

  try {
    await fetch(`${API_BASE}/delete_cantique`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
  } catch (e) {
    console.warn("Server delete cantique sync error:", e);
  }
}

/**
 * Register a new chorale to server API & Firestore
 */
export async function registerChoraleApi(choraleData: any): Promise<{ success: boolean; message: string }> {
  // Direct write to Firestore chorales & pendingChorales
  if (choraleData && choraleData.nomChorale) {
    const choraleName = choraleData.nomChorale;
    const isApproved = choraleData.status === 'active' || choraleData.paid === true || choraleData.paid === 1;
    const targetStatus = isApproved ? 'active' : (choraleData.status || 'pending');

    try {
      await setDoc(doc(db, "pendingChorales", safeDocId(choraleName)), {
        id: choraleData.id || `p_${Date.now()}`,
        nomChorale: choraleName,
        nomEglise: choraleData.nomEglise || choraleData.eglise || '',
        ville: choraleData.ville || 'Abidjan',
        nomMaitreChoeur: choraleData.nomMaitreChoeur || choraleData.maitreChoeur || '',
        nomPresidentEglise: choraleData.nomPresidentEglise || choraleData.presidentEglise || '',
        telephone: choraleData.telephone || '',
        email: choraleData.email || '',
        description: choraleData.description || '',
        status: targetStatus,
        submittedAt: new Date().toISOString()
      });

      await setDoc(doc(db, "chorales", safeDocId(choraleName)), {
        nomChorale: choraleName,
        eglise: choraleData.nomEglise || choraleData.eglise || '',
        ville: choraleData.ville || 'Abidjan',
        maitreChoeur: choraleData.nomMaitreChoeur || choraleData.maitreChoeur || '',
        presidentEglise: choraleData.nomPresidentEglise || choraleData.presidentEglise || '',
        telephone: choraleData.telephone || '',
        email: choraleData.email || '',
        description: choraleData.description || '',
        creationYear: 2026,
        membersCount: 30,
        status: targetStatus,
        paid: isApproved
      });
    } catch (e) {
      console.warn("Direct Firestore register chorale notice:", e);
    }
  }

  try {
    const res = await fetch(`${API_BASE}/register_chorale`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(choraleData)
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.warn("Server register chorale error:", e);
  }
  return { success: true, message: "Demande enregistrée avec succès !" };
}

/**
 * Approve pending chorale on server API & Firestore
 */
export async function approveChoraleApi(idOrData: any): Promise<void> {
  const name = typeof idOrData === 'object' ? (idOrData.nomChorale || idOrData.name) : (typeof idOrData === 'string' ? idOrData : '');
  if (name) {
    try {
      await setDoc(doc(db, "chorales", safeDocId(name)), {
        nomChorale: name,
        status: 'active',
        paid: true
      }, { merge: true });
    } catch (e) {
      console.warn("Direct Firestore approve notice:", e);
    }
  }

  try {
    const payload = typeof idOrData === 'object' 
      ? idOrData 
      : { id: idOrData, nomChorale: typeof idOrData === 'string' ? idOrData : '' };
    await fetch(`${API_BASE}/approve_chorale`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    console.warn("Server approve chorale error:", e);
  }
}

/**
 * Get pending chorales from server API
 */
export async function getPendingChoralesApi(): Promise<any[]> {
  try {
    const res = await fetch(`${API_BASE}/get_pending_chorales`);
    if (res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        return json.data;
      }
    }
  } catch (e) {
    console.warn("Server get pending chorales error:", e);
  }
  return [];
}

/**
 * Upload an audio file/blob across Firebase Storage, server API, and Data URL
 */
export async function uploadAudioToStorage(id: string, fileBlob: Blob): Promise<string> {
  const safeId = safeDocId(id);

  // 1. Try Firebase Storage FIRST for permanent, global HTTPS URL
  try {
    if (storage) {
      const storageRef = ref(storage, `cantiques_audio/${safeId}.mp3`);
      await uploadBytes(storageRef, fileBlob);
      const downloadUrl = await getDownloadURL(storageRef);
      if (downloadUrl) {
        console.log("Audio uploaded successfully to Firebase Storage:", downloadUrl);
        return downloadUrl;
      }
    }
  } catch (err) {
    console.warn("Firebase Storage upload notice, using server backup:", err);
  }

  // 2. Convert to Base64 data URL string if file size allows
  let dataUrl = "";
  if (fileBlob.size < 8000000) {
    try {
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(fileBlob);
      });
    } catch (e) {
      console.warn("Base64 audio conversion notice:", e);
    }
  }

  // 3. Try server disk & memory upload via FormData
  try {
    const formData = new FormData();
    formData.append('id', safeId);
    formData.append('audio', fileBlob, `${safeId}.mp3`);
    if (dataUrl) {
      formData.append('audioData', dataUrl);
    }

    const res = await fetch(`/api/upload_audio?id=${encodeURIComponent(safeId)}`, {
      method: 'POST',
      body: formData
    });
    const result = await res.json();
    if (result.success && (result.url || result.audioUrl)) {
      const u = result.url || result.audioUrl;
      const cleanUrl = u.startsWith('/') ? u : `/${u}`;
      console.log("Audio uploaded successfully to server disk:", cleanUrl);
      return cleanUrl;
    }
  } catch (error) {
    console.warn("Server FormData audio upload error:", error);
  }

  return `/uploads/${safeId}.mp3`;
}

/**
 * Fetch all chorale profiles from XAMPP MySQL or localStorage
 */
export async function getFirestoreChoraleProfiles(): Promise<Record<string, any>> {
  try {
    const res = await fetch(`${API_BASE}/get_all_chorales`);
    if (res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const map: Record<string, any> = {};
        json.data.forEach((item: any) => {
          map[item.nomChorale] = {
            eglise: item.nomEglise,
            ville: item.ville,
            maitreChoeur: item.maitreChoeur,
            presidentEglise: item.presidentEglise,
            telephone: item.telephone,
            email: item.email,
            description: item.description,
            creationYear: item.creationYear || 2026,
            membersCount: item.membersCount || 30,
            status: item.status || 'active',
            paid: item.paid !== false
          };
        });
        localStorage.setItem('harristesound_cached_chorales', JSON.stringify(map));
        localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(map));
        return map;
      }
    }
  } catch (e) {
    console.info("Server API not available for chorales, using local cache");
  }

  try {
    const saved = localStorage.getItem('harristesound_cached_chorales') || localStorage.getItem('harristesound_chorale_profiles');
    return saved ? JSON.parse(saved) : {};
  } catch (e) {
    return {};
  }
}

/**
 * Save a chorale profile to server API, localStorage and Firestore
 */
export async function saveFirestoreChoraleProfile(name: string, profile: any): Promise<void> {
  try {
    const saved = localStorage.getItem('harristesound_cached_chorales') || localStorage.getItem('harristesound_chorale_profiles');
    const profiles = saved ? JSON.parse(saved) : {};
    profiles[name] = profile;
    localStorage.setItem('harristesound_cached_chorales', JSON.stringify(profiles));
    localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(profiles));
  } catch (e) {
    console.warn("Could not cache chorale in localStorage:", e);
  }

  try {
    await setDoc(doc(db, "chorales", safeDocId(name)), {
      nomChorale: name,
      eglise: profile.eglise || profile.nomEglise || '',
      ville: profile.ville || 'Abidjan',
      maitreChoeur: profile.maitreChoeur || profile.nomMaitreChoeur || '',
      presidentEglise: profile.presidentEglise || profile.nomPresidentEglise || '',
      telephone: profile.telephone || '',
      email: profile.email || '',
      description: profile.description || '',
      status: profile.status || 'active',
      paid: profile.paid !== false
    }, { merge: true });
  } catch (e) {
    console.warn("Direct Firestore chorale save notice:", e);
  }

  try {
    await fetch(`${API_BASE}/register_chorale`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nomChorale: name,
        nomEglise: profile.eglise || profile.nomEglise || '',
        ville: profile.ville || 'Abidjan',
        nomMaitreChoeur: profile.maitreChoeur || profile.nomMaitreChoeur || '',
        nomPresidentEglise: profile.presidentEglise || profile.nomPresidentEglise || '',
        telephone: profile.telephone || '',
        email: profile.email || '',
        description: profile.description || ''
      })
    });
  } catch (e) {
    console.warn("Server save chorale error:", e);
  }
}

/**
 * Clean all stored local and cloud data
 */
export async function clearXampDatabase(): Promise<boolean> {
  try {
    try {
      const deletePromises: Promise<any>[] = [];

      const cantiquesSnap = await getDocs(collection(db, "cantiques"));
      cantiquesSnap.forEach((docSnap) => {
        deletePromises.push(deleteDoc(doc(db, "cantiques", docSnap.id)));
      });

      const choralesSnap = await getDocs(collection(db, "chorales"));
      choralesSnap.forEach((docSnap) => {
        deletePromises.push(deleteDoc(doc(db, "chorales", docSnap.id)));
      });

      const pendingSnap1 = await getDocs(collection(db, "pending_chorales"));
      pendingSnap1.forEach((docSnap) => {
        deletePromises.push(deleteDoc(doc(db, "pending_chorales", docSnap.id)));
      });

      const pendingSnap2 = await getDocs(collection(db, "pendingChorales"));
      pendingSnap2.forEach((docSnap) => {
        deletePromises.push(deleteDoc(doc(db, "pendingChorales", docSnap.id)));
      });

      await Promise.allSettled(deletePromises);
    } catch (e) {
      console.warn("Direct firestore clear notice:", e);
    }

    await fetch(`${API_BASE}/clear_database`);

    try {
      if (typeof window !== 'undefined' && window.indexedDB) {
        window.indexedDB.deleteDatabase('HarristeSoundAudioDB');
      }
    } catch (e) {}

    localStorage.removeItem('harristesound_cached_cantiques');
    localStorage.removeItem('harristesound_hymns');
    localStorage.removeItem('harristesound_cached_chorales');
    localStorage.removeItem('harristesound_chorale_profiles');
    localStorage.removeItem('harristesound_pending_chorales');
    localStorage.removeItem('harristesound_current_track_id');
    localStorage.removeItem('harristesound_has_selected');
    localStorage.removeItem('harristesound_albums');
    localStorage.removeItem('harristesound_downloaded_ids');
    return true;
  } catch (error) {
    return false;
  }
}
