import React, { useState, useRef, useEffect, FormEvent } from 'react';
import { 
  Play, Pause, SkipForward, SkipBack, Volume2, Volume1, VolumeX, Search, Library, PlusCircle, 
  User, Check, Globe, Shield, Music, Sparkles, Heart, Info, Radio, Upload,
  Phone, Mail, ArrowRight, CheckCircle, CreditCard, RefreshCw, X, Menu,
  BookOpen, Download, Trash, Plus, FileAudio, FileText, Sun, Moon, History, Clock, Copy,
  ArrowLeft, Users, MapPin, Calendar, Building, Disc, ListMusic, ListPlus, ChevronUp, ChevronDown, Trash2, GripVertical, Coins, Percent,
  UserCheck, Ban, AlertTriangle
} from 'lucide-react';
import { CANTIQUE_LIST } from './data/cantiques';
import { Cantique, UserAuditeur, InscriptionChoraleForm, Album } from './types';
import { 
  getFirestoreCantiques, 
  saveFirestoreCantique, 
  deleteFirestoreCantique,
  uploadAudioToStorage, 
  getFirestoreChoraleProfiles, 
  saveFirestoreChoraleProfile,
  registerChoraleApi,
  approveChoraleApi,
  getPendingChoralesApi,
  clearXampDatabase,
  subscribeFirestoreCantiques,
  subscribeFirestoreChorales,
  subscribeFirestorePendingChorales
} from './firebase';

// IndexedDB database setup to persist full audio files in the browser securely
const dbPromise = typeof window !== 'undefined' ? new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('HarristeSoundAudioDB', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('audioFiles');
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
}) : Promise.reject("Not in browser");

async function storeAudioFile(id: string, file: Blob) {
  try {
    const db = await dbPromise;
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('audioFiles', 'readwrite');
      tx.objectStore('audioFiles').put(file, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.error("IndexedDB store error:", e);
  }
}

async function getAudioFile(id: string): Promise<Blob | null> {
  try {
    const db = await dbPromise;
    return new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction('audioFiles', 'readonly');
      const req = tx.objectStore('audioFiles').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.error("IndexedDB retrieve error:", e);
    return null;
  }
}

async function getAllCachedTrackIds(): Promise<string[]> {
  try {
    const db = await dbPromise;
    return new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction('audioFiles', 'readonly');
      const store = tx.objectStore('audioFiles');
      const req = store.getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.error("IndexedDB getAllKeys error:", e);
    return [];
  }
}

async function deleteAudioFile(id: string) {
  try {
    const db = await dbPromise;
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('audioFiles', 'readwrite');
      tx.objectStore('audioFiles').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.error("IndexedDB delete error:", e);
  }
}

async function clearAllAudioFiles() {
  try {
    const db = await dbPromise;
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('audioFiles', 'readwrite');
      tx.objectStore('audioFiles').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.error("IndexedDB clear error:", e);
  }
}

export const PLACEHOLDER_TRACK: Cantique = {
  id: 'placeholder-none',
  title: 'Aucun cantique disponible',
  chorale: 'Inscrivez votre chorale pour publier vos chants',
  album: 'HarristeSound',
  duration: '--:--',
  audioUrl: '',
  category: 'Louange',
  image: 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?w=400&auto=format&fit=crop&q=60',
  year: 2026,
  lyrics: 'Ajoutez un nouveau cantique depuis votre espace chorale.',
  meaning: 'Cette plateforme est prête à accueillir vos plus beaux enregistrements.'
};

// Normalize chorale names for safe matching across curved apostrophes, accents, casing, and spaces
export const normalizeChoraleName = (name: string): string => {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .replace(/['’‘`]/g, "'") // normalize curved apostrophes to standard straight ones
    .trim();
};

// Tarifs immuables et verrouillés de la plateforme HarristeSound
export const TARIF_PREMIUM_AUDITEUR = 400; // FCFA par mois
export const TARIF_INSCRIPTION_CHORALE = 800; // FCFA unique à vie

export default function App() {
  // Navigation & View State
  // Views: 'home' | 'search' | 'library' | 'inscription_auditeur' | 'inscription_chorale' | 'chorale_space' | 'chorale_profile' | 'album_detail' | 'admin_console'
  const [activeView, setActiveView] = useState<'home' | 'search' | 'library' | 'inscription_auditeur' | 'inscription_chorale' | 'chorale_space' | 'chorale_profile' | 'album_detail' | 'admin_console'>('home');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('Tous');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Secret Administrator Panel states
  const [logoClickCount, setLogoClickCount] = useState<number>(0);
  const [showAdminLoginModal, setShowAdminLoginModal] = useState<boolean>(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState<string>('');
  const [adminActiveTab, setAdminActiveTab] = useState<'dashboard' | 'chorales' | 'cantiques' | 'albums' | 'donations' | 'withdrawals' | 'admin_gains'>('dashboard');
  const [adminChoralesSubTab, setAdminChoralesSubTab] = useState<'sas' | 'actives'>('sas');
  const [selectedAdminChorale, setSelectedAdminChorale] = useState<string | null>(null);

  const [adminWithdrawals, setAdminWithdrawals] = useState<Array<{
    id: string;
    amount: number;
    date: string;
    status: 'completed';
    payoutMethod: string;
    phone: string;
  }>>([]);

  useEffect(() => {
    localStorage.setItem('harristesound_admin_withdrawals', JSON.stringify(adminWithdrawals));
  }, [adminWithdrawals]);
  
  // Modals for cantique deletion with reasons
  const [hymnToModerate, setHymnToModerate] = useState<Cantique | null>(null);
  const [moderationReason, setModerationReason] = useState<'non_harriste' | 'mauvaise_qualite' | ''>('');
  
  // Audience simulation counters
  const [freeAuditeursCount, setFreeAuditeursCount] = useState<number>(0);
  const [premiumAuditeursCount, setPremiumAuditeursCount] = useState<number>(0);

  useEffect(() => {
    localStorage.setItem('harristesound_free_auditeurs_count', freeAuditeursCount.toString());
  }, [freeAuditeursCount]);

  useEffect(() => {
    localStorage.setItem('harristesound_premium_auditeurs_count', premiumAuditeursCount.toString());
  }, [premiumAuditeursCount]);
  const [pendingChorales, setPendingChorales] = useState<Array<{
    id: string;
    nomChorale: string;
    nomEglise: string;
    ville: string;
    nomMaitreChoeur: string;
    nomPresidentEglise: string;
    telephone: string;
    email: string;
    description: string;
    date: string;
    status: 'pending' | 'approved' | 'rejected';
  }>>(() => {
    const saved = localStorage.getItem('harristesound_pending_chorales');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('harristesound_pending_chorales', JSON.stringify(pendingChorales));
  }, [pendingChorales]);

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('harristesound_darkmode');
    if (saved !== null) {
      return JSON.parse(saved);
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  const [selectedChoraleName, setSelectedChoraleName] = useState<string | null>(null);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [previousView, setPreviousView] = useState<'home' | 'search' | 'library' | 'inscription_auditeur' | 'inscription_chorale' | 'chorale_space' | 'chorale_profile' | 'album_detail' | 'admin_console'>('home');
  const [choraleProfiles, setChoraleProfiles] = useState<Record<string, {
    eglise?: string;
    region?: string;
    departement?: string;
    ville?: string;
    president?: string;
    telephone?: string;
    email: string;
    description?: string;
    bio?: string;
    creationYear?: number;
    membersCount: number;
    profilePictureUrl?: string;
    status?: 'active' | 'suspended';
    paid?: boolean;
  }>>(() => {
    const saved = localStorage.getItem('harristesound_chorale_profiles');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // Fallback
      }
    }
    return {};
  });

  const handleChoraleClick = (choraleName: string) => {
    setPreviousView(activeView);
    setSelectedChoraleName(choraleName);
    setActiveView('chorale_profile');
  };

  // Audio Player State
  const [currentTrack, setCurrentTrack] = useState<Cantique>(() => {
    const savedHymns = localStorage.getItem('harristesound_hymns');
    let localHymns: Cantique[] = [];
    if (savedHymns) {
      try {
        localHymns = JSON.parse(savedHymns);
      } catch (e) {}
    }
    const BANNED_IDS = ['cantique-1', 'cantique-2', 'cantique-3'];
    const BANNED_TITLES = ['Akoba Bregbo', 'Papa Harris Kpassou', 'Hosanna le Roi des Rois'];

    localHymns = localHymns.filter(c => !BANNED_IDS.includes(c.id) && !BANNED_TITLES.includes(c.title));

    const savedDeleted = localStorage.getItem('harristesound_deleted_hymns');
    const deletedIds = savedDeleted ? JSON.parse(savedDeleted) : [];
    const active = [...CANTIQUE_LIST, ...localHymns].filter(
      c => !deletedIds.includes(c.id) && !BANNED_IDS.includes(c.id) && !BANNED_TITLES.includes(c.title)
    );
    
    // Restore last active track to prevent player from resetting or disappearing
    const savedTrackId = localStorage.getItem('harristesound_current_track_id');
    if (savedTrackId && !BANNED_IDS.includes(savedTrackId)) {
      const found = active.find(c => c.id === savedTrackId);
      if (found) return found;
    }
    return active[0] || PLACEHOLDER_TRACK;
  });
  const [hasSelectedTrack, setHasSelectedTrack] = useState<boolean>(() => {
    const saved = localStorage.getItem('harristesound_has_selected');
    const savedTrackId = localStorage.getItem('harristesound_current_track_id');
    if (!savedTrackId || savedTrackId === 'placeholder-none' || savedTrackId === 'placeholder') {
      return false;
    }
    return saved === 'true'; // Defaults to false so the player is hidden until a song is explicitly selected
  });

  // Persist player track and visibility selection in localStorage
  useEffect(() => {
    if (currentTrack?.id) {
      localStorage.setItem('harristesound_current_track_id', currentTrack.id);
    }
  }, [currentTrack]);

  useEffect(() => {
    localStorage.setItem('harristesound_has_selected', hasSelectedTrack ? 'true' : 'false');
  }, [hasSelectedTrack]);

  // Initial data loading and real-time listeners setup across devices
  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      try {
        const cantiques = await getFirestoreCantiques();
        if (isMounted && cantiques && cantiques.length > 0) {
          setChoraleUploadedHymns(cantiques);
        }
        const profiles = await getFirestoreChoraleProfiles();
        if (isMounted && profiles && Object.keys(profiles).length > 0) {
          setChoraleProfiles(profiles);
        }
        const pending = await getPendingChoralesApi();
        if (isMounted && pending && pending.length > 0) {
          setPendingChorales(pending);
        }
      } catch (err) {
        console.warn("Initial data load notice:", err);
      }
    };

    loadInitialData();

    // Setup real-time listeners across all devices
    const unsubscribeCantiques = subscribeFirestoreCantiques((items) => {
      if (isMounted && items) {
        setChoraleUploadedHymns(items);
        localStorage.setItem('harristesound_cached_cantiques', JSON.stringify(items));
        localStorage.setItem('harristesound_hymns', JSON.stringify(items));
      }
    });

    const unsubscribeChorales = subscribeFirestoreChorales((profiles) => {
      if (isMounted && profiles) {
        setChoraleProfiles(profiles);
      }
    });

    const unsubscribePending = subscribeFirestorePendingChorales((pending) => {
      if (isMounted && pending) {
        setPendingChorales(pending);
      }
    });

    return () => {
      isMounted = false;
      unsubscribeCantiques();
      unsubscribeChorales();
      unsubscribePending();
    };
  }, []);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.7);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [isShuffling, setIsShuffling] = useState<boolean>(false);
  const [likedTracks, setLikedTracks] = useState<string[]>(() => {
    const savedUser = localStorage.getItem('harristesound_user');
    if (!savedUser || savedUser === 'undefined' || savedUser === '') {
      return [];
    }
    const saved = localStorage.getItem('harristesound_liked');
    return saved ? JSON.parse(saved) : [];
  });
  const [historyTracks, setHistoryTracks] = useState<string[]>(() => {
    const savedUser = localStorage.getItem('harristesound_user');
    if (!savedUser || savedUser === 'undefined' || savedUser === '') {
      return [];
    }
    const saved = localStorage.getItem('harristesound_history');
    return saved ? JSON.parse(saved) : [];
  });

  // Playlists State
  const [userPlaylists, setUserPlaylists] = useState<Array<{id: string, name: string, tracks: Cantique[]}>>(() => {
    const savedUser = localStorage.getItem('harristesound_user');
    if (!savedUser || savedUser === 'undefined' || savedUser === '') {
      return [];
    }
    const saved = localStorage.getItem('harristesound_playlists');
    return saved ? JSON.parse(saved) : [];
  });
  const [newPlaylistName, setNewPlaylistName] = useState<string>('');
  const [showPlaylistModal, setShowPlaylistModal] = useState<boolean>(false);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [trackToAddToPlaylist, setTrackToAddToPlaylist] = useState<Cantique | null>(null);

  // Drag and drop states for custom playlist reordering
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Premium, Lyrics and Download states
  const [showPremiumModal, setShowPremiumModal] = useState<boolean>(false);
  const [showLyricsPanel, setShowLyricsPanel] = useState<boolean>(false);
  const [lyricsActiveTab, setLyricsActiveTab] = useState<'lyrics' | 'translation'>('lyrics');
  const [showMobilePlayer, setShowMobilePlayer] = useState<boolean>(false);
  const [playQueue, setPlayQueue] = useState<Cantique[]>([]);
  const [showQueuePanel, setShowQueuePanel] = useState<boolean>(false);
  const [showVolumeSlider, setShowVolumeSlider] = useState<boolean>(false);
  const [downloadedTrackIds, setDownloadedTrackIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('harristesound_downloaded_ids');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Load downloaded track ids from IndexedDB on startup
  useEffect(() => {
    const loadDownloadedTracks = async () => {
      try {
        const cachedIds = await getAllCachedTrackIds();
        
        // Filter downloadedTrackIds to only keep those that actually exist in IndexedDB cache
        setDownloadedTrackIds(prev => {
          const validIds = prev.filter(id => cachedIds.includes(id));
          localStorage.setItem('harristesound_downloaded_ids', JSON.stringify(validIds));
          return validIds;
        });
      } catch (err) {
        console.error("Error loading cached track ids:", err);
      }
    };
    loadDownloadedTracks();
  }, []);

  // User Authentication / Registration States
  const [loggedInUser, setLoggedInUser] = useState<{ name: string; type: 'auditeur' | 'chorale'; isPremium?: boolean } | null>(() => {
    const saved = localStorage.getItem('harristesound_user');
    return saved && saved !== 'undefined' && saved !== '' ? JSON.parse(saved) : null;
  });
  const [showLoginModal, setShowLoginModal] = useState<boolean>(false);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });

  // Streamer (Auditeur) Registration State
  const [auditeurForm, setAuditeurForm] = useState({
    nom: '',
    prenom: '',
    emailOrPhone: '',
    password: '',
    pays: 'Côte d’Ivoire',
    ville: '',
    isPremium: false,
    paymentMethod: 'Orange' // 'Orange' | 'MTN' | 'Moov' | 'Wave'
  });
  const [auditeurRegStep, setAuditeurRegStep] = useState<'form' | 'transmitting' | 'payment_sim' | 'success'>('form');
  const [paymentPhone, setPaymentPhone] = useState('');
  const [paymentProgress, setPaymentProgress] = useState(0);

  // Chorale Registration State
  const [choraleForm, setChoraleForm] = useState<InscriptionChoraleForm>({
    nomChorale: '',
    nomEglise: '',
    ville: '',
    dateCreation: '',
    description: '',
    nomMaitreChoeur: '',
    nomPresidentEglise: '',
    telephone: '',
    email: ''
  });
  const [choraleRegStep, setChoraleRegStep] = useState<'form' | 'transmitting' | 'transmitted' | 'president_validation_sim' | 'payment_sim' | 'success'>('form');
  const [choralePaymentMethod, setChoralePaymentMethod] = useState<'Orange' | 'MTN' | 'Moov' | 'Wave'>('Orange');
  const [choralePaymentPhone, setChoralePaymentPhone] = useState('');
  const [choralePaymentProgress, setChoralePaymentProgress] = useState(0);

  // Chorale Space State (Virtually uploaded hymns)
  const [choraleUploadedHymns, setChoraleUploadedHymns] = useState<Cantique[]>([]);
  const [newHymnForm, setNewHymnForm] = useState({
    title: '',
    album: '',
    albumId: '',
    duration: '3:15',
    category: 'Louange' as Cantique['category'],
    lyrics: '',
    meaning: '',
    language: 'Adjoukrou',
    audioFile: null as File | null,
    audioFileName: '',
    coverFile: null as File | null,
    coverFileName: '',
    coverUrl: ''
  });
  const [showHymnUploadModal, setShowHymnUploadModal] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [choraleSpaceSubTab, setChoraleSpaceSubTab] = useState<'cantiques' | 'profil' | 'albums' | 'gains_retraits'>('cantiques');
  
  // Custom confirmation modals states
  const [hymnToDelete, setHymnToDelete] = useState<Cantique | null>(null);
  const [playlistToDelete, setPlaylistToDelete] = useState<{ id: string; name: string } | null>(null);

  // States for Chorale Donations
  const [showDonationModal, setShowDonationModal] = useState<boolean>(false);
  const [donationChorale, setDonationChorale] = useState<string>('');
  const [donationAmount, setDonationAmount] = useState<number | string>(2000);
  const [donationCustomAmount, setDonationCustomAmount] = useState<string>('');
  const [donationPaymentMethod, setDonationPaymentMethod] = useState<'Orange' | 'MTN' | 'Moov' | 'Wave'>('Orange');
  const [donationPhone, setDonationPhone] = useState<string>('');
  const [donationDonorName, setDonationDonorName] = useState<string>('');
  const [donationMessage, setDonationMessage] = useState<string>('');
  const [donationStep, setDonationStep] = useState<'form' | 'processing' | 'success'>('form');
  const [donationProgress, setDonationProgress] = useState<number>(0);
  const [donationHistory, setDonationHistory] = useState<Array<{
    id: string;
    chorale: string;
    amount: number;
    paymentMethod: string;
    donorName: string;
    message: string;
    date: string;
  }>>([]);

  // Clear admin counters from localStorage on startup to enforce clean reset
  useEffect(() => {
    localStorage.removeItem('harristesound_subscription_revenue');
    localStorage.removeItem('harristesound_admin_withdrawals');
    localStorage.removeItem('harristesound_donations');
    localStorage.removeItem('harristesound_play_counts');
    localStorage.removeItem('harristesound_free_auditeurs_count');
    localStorage.removeItem('harristesound_premium_auditeurs_count');
  }, []);

  const [donationCardDetails, setDonationCardDetails] = useState({
    cardNumber: '',
    cardExpiry: '',
    cardCvc: '',
    cardHolder: ''
  });

  // Simulation states
  const [playCounts, setPlayCounts] = useState<Record<string, number>>({});

  const [subscriptionRevenue, setSubscriptionRevenue] = useState<number>(0);

  useEffect(() => {
    localStorage.setItem('harristesound_subscription_revenue', subscriptionRevenue.toString());
  }, [subscriptionRevenue]);

  const handleResetAdminAccounting = () => {
    setFreeAuditeursCount(0);
    setPremiumAuditeursCount(0);
    setSubscriptionRevenue(0);
    setDonationHistory([]);
    setPlayCounts({});
    setAdminWithdrawals([]);
    localStorage.removeItem('harristesound_free_auditeurs_count');
    localStorage.removeItem('harristesound_premium_auditeurs_count');
    localStorage.removeItem('harristesound_subscription_revenue');
    localStorage.removeItem('harristesound_donations');
    localStorage.removeItem('harristesound_play_counts');
    localStorage.removeItem('harristesound_admin_withdrawals');
    showToast("🧹 Tous les comptes et solde admin ont été remis à 0 FCFA !", "info");
  };

  const [localDonationAmount, setLocalDonationAmount] = useState<string>('5000');

  const [withdrawals, setWithdrawals] = useState<Array<{
    id: string;
    choraleName: string;
    amount: number;
    date: string;
    status: 'pending' | 'approved' | 'rejected';
  }>>(() => {
    const saved = localStorage.getItem('harristesound_withdrawals');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('harristesound_withdrawals', JSON.stringify(withdrawals));
  }, [withdrawals]);
  
  // Custom Toast/Notification state
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
  };

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  
  // Track deleted hymn IDs to filter them out
  const [deletedHymnIds, setDeletedHymnIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('harristesound_deleted_hymns');
    const list = saved ? JSON.parse(saved) : [];
    return Array.from(new Set([...list, 'cantique-1', 'cantique-2', 'cantique-3']));
  });

  const [profileEditor, setProfileEditor] = useState({
    email: '',
    bio: '',
    membersCount: 40,
    profilePictureUrl: ''
  });

  // Albums State
  const [albums, setAlbums] = useState<Album[]>(() => {
    const saved = localStorage.getItem('harristesound_albums');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('harristesound_albums', JSON.stringify(albums));
  }, [albums]);

  const [newAlbumForm, setNewAlbumForm] = useState({
    name: '',
    year: new Date().getFullYear(),
    description: '',
    imageFile: null as File | null,
    imageFileName: '',
    imageUrl: ''
  });
  const [showAlbumCreateModal, setShowAlbumCreateModal] = useState(false);

  // Combined list of active (non-deleted) cantiques, placing uploaded chorale cantiques first
  const BANNED_IDS = ['cantique-1', 'cantique-2', 'cantique-3'];
  const BANNED_TITLES = ['Akoba Bregbo', 'Papa Harris Kpassou', 'Hosanna le Roi des Rois'];

  const allActiveCantiques = [...choraleUploadedHymns, ...CANTIQUE_LIST].filter((c, idx, self) =>
    self.findIndex(t => t.id === c.id) === idx &&
    !deletedHymnIds.includes(c.id) &&
    !BANNED_IDS.includes(c.id) &&
    !BANNED_TITLES.includes(c.title) &&
    choraleProfiles[c.chorale]?.status !== 'suspended'
  );

  const calculateChoraleProrata = (choraleName: string) => {
    const choraleCantiques = allActiveCantiques.filter(c => normalizeChoraleName(c.chorale) === normalizeChoraleName(choraleName));
    const choralePlays = choraleCantiques.reduce((sum, c) => sum + (playCounts[c.id] || 0), 0);
    const totalPlays = allActiveCantiques.reduce((sum, c) => sum + (playCounts[c.id] || 0), 0);
    
    // 70% of subscription revenue goes to global chorales pool
    const globalPool70 = subscriptionRevenue * 0.70;

    if (totalPlays === 0) {
      const defaultChoralePlays = choraleCantiques.length * 10;
      const defaultTotalPlays = allActiveCantiques.length * 10;
      if (defaultTotalPlays === 0) return 0;
      return Math.round((defaultChoralePlays / defaultTotalPlays) * globalPool70);
    }
    
    return Math.round((choralePlays / totalPlays) * globalPool70);
  };

  // Recording playback listening count
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isPlaying && currentTrack && currentTrack.id && currentTrack.id !== 'placeholder') {
      timer = setTimeout(() => {
        setPlayCounts(prev => {
          const count = prev[currentTrack.id] || 0;
          const next = { ...prev, [currentTrack.id]: count + 1 };
          localStorage.setItem('harristesound_play_counts', JSON.stringify(next));
          return next;
        });
      }, 30000);
    }
    return () => clearTimeout(timer);
  }, [isPlaying, currentTrack?.id]);

  // HTML5 Audio Reference
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Synchronize MediaSession API for lockscreen, Bluetooth, PWA & OS playback controls (Spotify-style)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (currentTrack && currentTrack.id && currentTrack.id !== 'placeholder-none') {
      const artUrl = currentTrack.image || 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?w=400&auto=format&fit=crop&q=60';
      
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentTrack.title || 'Cantique Harriste',
          artist: currentTrack.chorale || 'Chorale Harriste',
          album: currentTrack.album || 'HarristeSound',
          artwork: [
            { src: artUrl, sizes: '96x96', type: 'image/png' },
            { src: artUrl, sizes: '128x128', type: 'image/png' },
            { src: artUrl, sizes: '192x192', type: 'image/png' },
            { src: artUrl, sizes: '256x256', type: 'image/png' },
            { src: artUrl, sizes: '384x384', type: 'image/png' },
            { src: artUrl, sizes: '512x512', type: 'image/png' },
          ]
        });
      } catch (e) {
        console.warn("MediaSession metadata update error:", e);
      }

      document.title = `${isPlaying ? '▶' : '⏸'} ${currentTrack.title} • ${currentTrack.chorale} - HarristeSound`;
    } else {
      document.title = 'HarristeSound - Musique & Chants Harristes';
    }

    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch (e) {
      // ignore
    }
  }, [currentTrack, isPlaying]);

  // MediaSession Action Handlers for system controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    try {
      navigator.mediaSession.setActionHandler('play', () => setIsPlaying(true));
      navigator.mediaSession.setActionHandler('pause', () => setIsPlaying(false));
      navigator.mediaSession.setActionHandler('previoustrack', () => handlePrevTrack());
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNextTrack());
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - (details.seekOffset || 10));
        }
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.min(audioRef.current.duration || 0, audioRef.current.currentTime + (details.seekOffset || 10));
        }
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && details.seekTime !== null && audioRef.current) {
          audioRef.current.currentTime = details.seekTime;
        }
      });
    } catch (e) {
      console.warn("MediaSession action handlers setup error:", e);
    }
  }, [playQueue, currentTrack?.id]);

  // Handle Play/Pause and Source Changes in a consolidated effect to avoid race conditions
  useEffect(() => {
    if (!audioRef.current || !hasSelectedTrack) return;
    if (!currentTrack.audioUrl || currentTrack.id === 'placeholder-none') {
      if (isPlaying) setIsPlaying(false);
      return;
    }
    
    let isCancelled = false;
    
    const syncPlayback = async () => {
      // Check if we need to load a new source (by checking stored track ID or original track URL attributes)
      const isDifferentTrack = audioRef.current.getAttribute('data-track-id') !== currentTrack.id ||
                               audioRef.current.getAttribute('data-track-url') !== currentTrack.audioUrl;
      
      if (isDifferentTrack) {
        // Determine what source we should use
        let targetUrl = currentTrack.audioUrl;
        let isLocalIndexedDbBlob = false;
        try {
          // Always try to retrieve the file from IndexedDB first for instant offline/online play
          const blob = await getAudioFile(currentTrack.id);
          if (blob && !isCancelled) {
            targetUrl = URL.createObjectURL(blob);
            isLocalIndexedDbBlob = true;
            console.log(`Lecture prioritaire depuis IndexedDB pour : ${currentTrack.title}`);
          }
        } catch (e) {
          console.error("Erreur lors de la récupération depuis IndexedDB :", e);
        }
        
        if (isCancelled || !audioRef.current) return;

        // If inline base64 audio is available on the object, use it directly
        if (!isLocalIndexedDbBlob && (currentTrack as any).audioData && typeof (currentTrack as any).audioData === 'string' && (currentTrack as any).audioData.startsWith('data:audio')) {
          targetUrl = (currentTrack as any).audioData;
        } else if (!isLocalIndexedDbBlob && targetUrl.startsWith('blob:')) {
          // If targetUrl is a blob URL from another session/device without IndexedDB, fallback to cloud or stream URL
          const safeId = String(currentTrack.id || '').replace(/[\/\s]/g, '_');
          if (currentTrack.audioUrl && (currentTrack.audioUrl.startsWith('https://firebasestorage.googleapis.com') || currentTrack.audioUrl.startsWith('data:audio') || currentTrack.audioUrl.startsWith('http'))) {
            targetUrl = currentTrack.audioUrl;
          } else {
            targetUrl = `/api/stream_audio?id=${safeId}`;
          }
        }

        audioRef.current.setAttribute('data-track-id', currentTrack.id);
        audioRef.current.setAttribute('data-track-url', currentTrack.audioUrl);
        audioRef.current.src = targetUrl;
        audioRef.current.load();
      }
      
      if (isCancelled || !audioRef.current) return;
      
      // Ensure MediaSession metadata is explicitly synchronized on iOS/Android PWA
      if ('mediaSession' in navigator && currentTrack && currentTrack.id && currentTrack.id !== 'placeholder-none') {
        const artUrl = currentTrack.image || 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?w=400&auto=format&fit=crop&q=60';
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: currentTrack.title || 'Cantique Harriste',
            artist: currentTrack.chorale || 'Chorale Harriste',
            album: currentTrack.album || 'HarristeSound',
            artwork: [
              { src: artUrl, sizes: '96x96', type: 'image/png' },
              { src: artUrl, sizes: '128x128', type: 'image/png' },
              { src: artUrl, sizes: '192x192', type: 'image/png' },
              { src: artUrl, sizes: '256x256', type: 'image/png' },
              { src: artUrl, sizes: '384x384', type: 'image/png' },
              { src: artUrl, sizes: '512x512', type: 'image/png' },
            ]
          });
          navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
        } catch (e) {
          // ignore
        }
      }

      if (isPlaying) {
        try {
          const playPromise = audioRef.current.play();
          if (playPromise !== undefined) {
            await playPromise;
          }
        } catch (error: any) {
          if (isCancelled) return;
          if (error.name === 'AbortError') {
            // Interrupted by another track load or pause request, ignore silently
            return;
          }
          if (error.name === 'NotSupportedError' || (error.message && error.message.includes('supported sources'))) {
            setIsPlaying(false);
            return;
          }
          console.warn("Lecture impossible pour le morceau courant :", error?.message || error);
          setIsPlaying(false);
        }
      } else {
        audioRef.current.pause();
      }
    };
    
    syncPlayback();
    
    return () => {
      isCancelled = true;
    };
  }, [currentTrack, isPlaying]);



  // Load initial and real-time data from backend database with live Firestore listeners
  useEffect(() => {
    let active = true;

    async function loadFirestoreData() {
      try {
        const firestoreHymns = await getFirestoreCantiques();
        if (active && Array.isArray(firestoreHymns) && firestoreHymns.length > 0) {
          setChoraleUploadedHymns(prev => {
            const map = new Map<string, Cantique>();
            firestoreHymns.forEach(h => map.set(h.id, h));
            prev.forEach(h => {
              if (!map.has(h.id) && (h.id.startsWith('virtual-') || (typeof h.audioUrl === 'string' && h.audioUrl.startsWith('blob:')))) {
                map.set(h.id, h);
              }
            });
            const merged = Array.from(map.values());
            localStorage.setItem('harristesound_cached_cantiques', JSON.stringify(merged));
            localStorage.setItem('harristesound_hymns', JSON.stringify(merged));
            return merged;
          });
        }

        const firestoreProfiles = await getFirestoreChoraleProfiles();
        if (active && firestoreProfiles && Object.keys(firestoreProfiles).length > 0) {
          setChoraleProfiles(prev => {
            const merged = { ...prev };
            Object.entries(firestoreProfiles).forEach(([name, fProfile]) => {
              const fProfileTyped = fProfile as any;
              const prevProfile = prev[name] || {};
              const remotePaid = fProfileTyped.paid === 1 || fProfileTyped.paid === true;
              const remoteValidated = fProfileTyped.validated === 1 || fProfileTyped.validated === true || fProfileTyped.status === 'active';

              merged[name] = {
                ...prevProfile,
                ...fProfileTyped,
                paid: prevProfile.paid === true || remotePaid,
                status: (prevProfile.status === 'active' || remoteValidated || fProfileTyped.status === 'active') ? 'active' : (fProfileTyped.status || 'active')
              };
            });
            localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(merged));
            return merged;
          });
        }

        const remotePending = await getPendingChoralesApi();
        if (active && Array.isArray(remotePending) && remotePending.length > 0) {
          setPendingChorales(prev => {
            const map = new Map<string, any>();
            remotePending.forEach((item: any) => {
              if (item && item.nomChorale) {
                map.set(item.nomChorale, {
                  id: item.id ? String(item.id) : `pending-${Date.now()}-${Math.random()}`,
                  nomChorale: item.nomChorale,
                  nomEglise: item.nomEglise || '',
                  ville: item.ville || 'Abidjan',
                  nomMaitreChoeur: item.maitreChoeur || item.nomMaitreChoeur || '',
                  nomPresidentEglise: item.presidentEglise || item.nomPresidentEglise || '',
                  telephone: item.telephone || '',
                  email: item.email || 'contact@harristesound.ci',
                  description: item.description || '',
                  date: item.created_at ? item.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
                  status: item.status || 'pending'
                });
              }
            });

            prev.forEach(p => {
              if (!map.has(p.nomChorale)) {
                map.set(p.nomChorale, p);
              }
            });

            const mergedList = Array.from(map.values());
            localStorage.setItem('harristesound_pending_chorales', JSON.stringify(mergedList));
            return mergedList;
          });
        }
      } catch (err) {
        console.error("Failed to sync initial data from backend server:", err);
      }
    }

    loadFirestoreData();

    // Setup real-time Firestore listeners for immediate multi-device sync without refresh
    const unsubscribeCantiques = subscribeFirestoreCantiques((realtimeHymns) => {
      if (!active || !Array.isArray(realtimeHymns)) return;
      setChoraleUploadedHymns(prev => {
        const map = new Map<string, Cantique>();
        realtimeHymns.forEach(h => map.set(h.id, h));
        prev.forEach(h => {
          if (!map.has(h.id)) {
            map.set(h.id, h);
          }
        });
        const merged = Array.from(map.values());
        localStorage.setItem('harristesound_cached_cantiques', JSON.stringify(merged));
        localStorage.setItem('harristesound_hymns', JSON.stringify(merged));
        return merged;
      });
    });

    const unsubscribeChorales = subscribeFirestoreChorales((realtimeProfiles) => {
      if (!active || !realtimeProfiles) return;
      setChoraleProfiles(prev => {
        if (Object.keys(realtimeProfiles).length === 0) {
          localStorage.setItem('harristesound_chorale_profiles', JSON.stringify({}));
          return {};
        }
        const merged = { ...prev };
        Object.entries(realtimeProfiles).forEach(([name, fProfile]) => {
          const fProfileTyped = fProfile as any;
          const prevProfile = prev[name] || {};
          const remotePaid = fProfileTyped.paid === 1 || fProfileTyped.paid === true;
          const remoteValidated = fProfileTyped.validated === 1 || fProfileTyped.validated === true || fProfileTyped.status === 'active';

          merged[name] = {
            ...prevProfile,
            ...fProfileTyped,
            paid: prevProfile.paid === true || remotePaid,
            status: (prevProfile.status === 'active' || remoteValidated || fProfileTyped.status === 'active') ? 'active' : (fProfileTyped.status || 'active')
          };
        });
        localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(merged));
        return merged;
      });
    });

    const unsubscribePending = subscribeFirestorePendingChorales((realtimePending) => {
      if (!active || !Array.isArray(realtimePending)) return;
      setPendingChorales(prev => {
        if (realtimePending.length === 0) {
          localStorage.setItem('harristesound_pending_chorales', JSON.stringify([]));
          return [];
        }
        const map = new Map<string, any>();
        realtimePending.forEach(item => {
          if (item && item.nomChorale) {
            map.set(item.nomChorale, item);
          }
        });
        prev.forEach(p => {
          if (!map.has(p.nomChorale)) {
            map.set(p.nomChorale, p);
          }
        });
        const mergedList = Array.from(map.values());
        localStorage.setItem('harristesound_pending_chorales', JSON.stringify(mergedList));
        return mergedList;
      });
    });

    // Keep light fallback polling every 5s for non-Firestore endpoints
    const syncInterval = setInterval(loadFirestoreData, 5000);

    return () => {
      active = false;
      clearInterval(syncInterval);
      unsubscribeCantiques();
      unsubscribeChorales();
      unsubscribePending();
    };
  }, []);

  // Volume control
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Dark Mode synchronization
  useEffect(() => {
    localStorage.setItem('harristesound_darkmode', JSON.stringify(isDarkMode));
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Listen to system-wide dark mode changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setIsDarkMode(e.matches);
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
    } else {
      mediaQuery.addListener(handleChange);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleChange);
      } else {
        mediaQuery.removeListener(handleChange);
      }
    };
  }, []);

  // Sync state to localStorage for persistence on refresh
  useEffect(() => {
    if (loggedInUser) {
      localStorage.setItem('harristesound_liked', JSON.stringify(likedTracks));
    } else {
      localStorage.removeItem('harristesound_liked');
    }
  }, [likedTracks, loggedInUser]);

  useEffect(() => {
    if (loggedInUser) {
      localStorage.setItem('harristesound_playlists', JSON.stringify(userPlaylists));
    } else {
      localStorage.removeItem('harristesound_playlists');
    }
  }, [userPlaylists, loggedInUser]);

  useEffect(() => {
    if (loggedInUser) {
      localStorage.setItem('harristesound_user', JSON.stringify(loggedInUser));
    } else {
      localStorage.removeItem('harristesound_user');
    }
  }, [loggedInUser]);

  useEffect(() => {
    localStorage.setItem('harristesound_hymns', JSON.stringify(choraleUploadedHymns));
  }, [choraleUploadedHymns]);

  useEffect(() => {
    if (loggedInUser) {
      localStorage.setItem('harristesound_history', JSON.stringify(historyTracks));
    } else {
      localStorage.removeItem('harristesound_history');
    }
  }, [historyTracks, loggedInUser]);

  // Persist choraleProfiles to localStorage
  useEffect(() => {
    localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(choraleProfiles));
  }, [choraleProfiles]);

  // Sync profileEditor when loggedInUser or tab or choraleProfiles change
  useEffect(() => {
    if (loggedInUser && loggedInUser.type === 'chorale') {
      const currentProfile = choraleProfiles[loggedInUser.name];
      if (currentProfile) {
        setProfileEditor({
          email: currentProfile.email || '',
          bio: currentProfile.bio || currentProfile.description || '',
          membersCount: currentProfile.membersCount || 40,
          profilePictureUrl: currentProfile.profilePictureUrl || ''
        });
      }
    }
  }, [loggedInUser, choraleProfiles]);

  const handleSaveChoraleProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedInUser || loggedInUser.type !== 'chorale') return;

    const updatedProfile = {
      ...(choraleProfiles[loggedInUser.name] || {}),
      nomChorale: loggedInUser.name,
      ...profileEditor,
      bio: profileEditor.bio, // Explicitly ensure bio is set
      profilePictureUrl: profileEditor.profilePictureUrl,
      status: 'active' as const,
      paid: true
    };

    // 1. Instant local update across state and localStorage
    setChoraleProfiles(prev => {
      const updated = { ...prev, [loggedInUser.name]: updatedProfile };
      localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(updated));
      localStorage.setItem('harristesound_cached_chorales', JSON.stringify(updated));
      return updated;
    });

    showToast("✨ Profil public de la chorale mis à jour et actif immédiatement !", "success");

    // 2. Sync to Firestore in background
    try {
      await saveFirestoreChoraleProfile(loggedInUser.name, updatedProfile);
    } catch (err) {
      console.error("Error saving profile to Firestore:", err);
    }
  };

  const confirmDeleteHymn = async (id: string) => {
    // 1. Remove from local list
    const nextUploadedHymns = choraleUploadedHymns.filter(c => c.id !== id);
    setChoraleUploadedHymns(nextUploadedHymns);
    
    // 2. Persist deleted status
    const nextDeleted = deletedHymnIds.includes(id) ? deletedHymnIds : [...deletedHymnIds, id];
    setDeletedHymnIds(nextDeleted);
    localStorage.setItem('harristesound_deleted_hymns', JSON.stringify(nextDeleted));
    
    // 3. Delete from remote MySQL server
    try {
      await deleteFirestoreCantique(id);
    } catch (e) {
      console.error("Failed to delete cantique from remote server database:", e);
    }

    // 4. If uploaded, remove from IndexedDB
    if (id.startsWith('virtual-')) {
      await deleteAudioFile(id);
    }
    
    // 5. Update player if the deleted song is currently selected
    if (currentTrack.id === id) {
      setIsPlaying(false);
      const remaining = [...CANTIQUE_LIST, ...nextUploadedHymns].filter(
        c => c.id !== id && !nextDeleted.includes(c.id)
      );
      setCurrentTrack(remaining[0] || PLACEHOLDER_TRACK);
    }
    
    setHymnToDelete(null);
    showToast("✨ Le cantique a été supprimé définitivement de votre répertoire !", "success");
  };

  const handleDeleteHymn = (id: string) => {
    const hymn = [...CANTIQUE_LIST, ...choraleUploadedHymns].find(c => c.id === id);
    if (hymn) {
      setHymnToDelete(hymn);
    }
  };

  // Track played songs
  useEffect(() => {
    if (isPlaying && currentTrack?.id) {
      setHistoryTracks(prev => {
        const filtered = prev.filter(id => id !== currentTrack.id);
        return [currentTrack.id, ...filtered].slice(0, 50);
      });
    }
  }, [currentTrack?.id, isPlaying]);

  // Audio Event Handlers
  const onTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
        if (audioRef.current.duration && !isNaN(audioRef.current.duration) && audioRef.current.duration > 0) {
          try {
            navigator.mediaSession.setPositionState({
              duration: audioRef.current.duration,
              playbackRate: audioRef.current.playbackRate || 1,
              position: audioRef.current.currentTime || 0,
            });
          } catch (e) {
            // ignore
          }
        }
      }
    }
  };

  const onLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 200);
      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
        if (audioRef.current.duration && !isNaN(audioRef.current.duration) && audioRef.current.duration > 0) {
          try {
            navigator.mediaSession.setPositionState({
              duration: audioRef.current.duration,
              playbackRate: audioRef.current.playbackRate || 1,
              position: audioRef.current.currentTime || 0,
            });
          } catch (e) {
            // ignore
          }
        }
      }
    }
  };

  const onAudioEnded = () => {
    if (isLooping) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play();
      }
    } else {
      handleNextTrack();
    }
  };

  const onAudioError = (e: any) => {
    if (!currentTrack.audioUrl || currentTrack.id === 'placeholder-none') {
      setIsPlaying(false);
      return;
    }
    console.warn("Playback error encountered on track:", currentTrack.title, e?.message || e?.code || "Unknown error details");

    const safeId = String(currentTrack.id || '').replace(/[\/\s]/g, '_');
    const streamUrl = `/api/stream_audio?id=${safeId}`;

    if (audioRef.current) {
      if ((currentTrack as any).audioData && typeof (currentTrack as any).audioData === 'string' && (currentTrack as any).audioData.startsWith('data:audio') && !audioRef.current.src.startsWith('data:audio')) {
        console.log(`Playback retry via inline base64 data for: ${currentTrack.title}`);
        audioRef.current.src = (currentTrack as any).audioData;
        audioRef.current.load();
        if (isPlaying) {
          audioRef.current.play().catch(err => {
            if (err?.name !== 'AbortError' && err?.name !== 'NotSupportedError') {
              console.warn("Base64 playback retry notice:", err?.message || err);
            }
            setIsPlaying(false);
          });
        }
      } else if (!audioRef.current.src.includes('/api/stream_audio')) {
        console.log(`Playback retry via stream endpoint for: ${currentTrack.title}`);
        audioRef.current.src = streamUrl;
        audioRef.current.load();
        if (isPlaying) {
          audioRef.current.play().catch(err => {
            if (err?.name !== 'AbortError' && err?.name !== 'NotSupportedError') {
              console.warn("Stream playback retry notice:", err?.message || err);
            }
            setIsPlaying(false);
          });
        }
      } else {
        setIsPlaying(false);
      }
    } else {
      setIsPlaying(false);
    }
  };

  const handleSeek = (value: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = value;
      setCurrentTime(value);
    }
  };

  // Donation flow handler functions
  const handleOpenDonation = (choraleName?: string) => {
    setDonationChorale(choraleName || '');
    setDonationAmount(2000);
    setDonationCustomAmount('');
    setDonationPaymentMethod('Orange');
    setDonationPhone('');
    setDonationDonorName(loggedInUser ? loggedInUser.name : '');
    setDonationMessage('');
    setDonationStep('form');
    setDonationProgress(0);
    setDonationCardDetails({
      cardNumber: '',
      cardExpiry: '',
      cardCvc: '',
      cardHolder: loggedInUser ? loggedInUser.name : ''
    });
    setShowDonationModal(true);
  };

  const handleSubmitDonation = (e: FormEvent) => {
    e.preventDefault();
    
    // Determine the exact amount to donate
    const finalAmount = donationAmount === 'custom' 
      ? parseFloat(donationCustomAmount) 
      : typeof donationAmount === 'string' ? parseFloat(donationAmount) : donationAmount;

    if (!finalAmount || isNaN(finalAmount) || finalAmount <= 0) {
      showToast("❌ Veuillez entrer un montant de don valide supérieur à 0 FCFA.", "error");
      return;
    }

    if (!donationChorale) {
      showToast("❌ Veuillez sélectionner une chorale.", "error");
      return;
    }

    if (!donationPhone) {
      showToast("❌ Veuillez renseigner votre numéro de téléphone pour le paiement mobile.", "error");
      return;
    }

    // Set step to processing and simulate a transaction with stages
    setDonationStep('processing');
    setDonationProgress(10);

    const interval = setInterval(() => {
      setDonationProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          return 100;
        }
        return prev + 15;
      });
    }, 300);

    setTimeout(() => {
      clearInterval(interval);
      setDonationProgress(100);
      
      const newDonation = {
        id: 'don-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        chorale: donationChorale,
        amount: finalAmount,
        paymentMethod: donationPaymentMethod,
        donorName: donationDonorName.trim() || 'Donateur Anonyme',
        message: donationMessage.trim(),
        date: new Date().toLocaleDateString('fr-FR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      };

      setDonationHistory(prev => {
        const updated = [newDonation, ...prev];
        localStorage.setItem('harristesound_donations', JSON.stringify(updated));
        return updated;
      });

      setDonationStep('success');
      showToast(`🎉 Merci ! Don de ${finalAmount.toLocaleString()} FCFA envoyé avec succès.`, "success");
    }, 2800);
  };

  // Playback Control Functions
  const handlePlayPause = () => {
    if (!currentTrack.audioUrl || currentTrack.id === 'placeholder-none') {
      return;
    }
    setIsPlaying(!isPlaying);
  };

  const handleTrackSelect = (track: Cantique) => {
    if (!track.audioUrl || track.id === 'placeholder-none') {
      return;
    }
    setCurrentTrack(track);
    setIsPlaying(true);
    setHasSelectedTrack(true);
  };

  const addToQueue = (track: Cantique) => {
    setPlayQueue(prev => [...prev, track]);
  };

  const removeFromQueue = (index: number) => {
    setPlayQueue(prev => prev.filter((_, i) => i !== index));
  };

  const clearQueue = () => {
    setPlayQueue([]);
  };

  const reorderQueue = (index: number, direction: 'up' | 'down') => {
    setPlayQueue(prev => {
      const nextQueue = [...prev];
      if (direction === 'up' && index > 0) {
        const temp = nextQueue[index];
        nextQueue[index] = nextQueue[index - 1];
        nextQueue[index - 1] = temp;
      } else if (direction === 'down' && index < nextQueue.length - 1) {
        const temp = nextQueue[index];
        nextQueue[index] = nextQueue[index + 1];
        nextQueue[index + 1] = temp;
      }
      return nextQueue;
    });
  };

  const playFromQueue = (index: number) => {
    const track = playQueue[index];
    setPlayQueue(prev => prev.filter((_, i) => i !== index));
    handleTrackSelect(track);
  };

  const handleNextTrack = () => {
    if (playQueue.length > 0) {
      const nextTrack = playQueue[0];
      setPlayQueue(prev => prev.slice(1));
      setCurrentTrack(nextTrack);
      setIsPlaying(true);
      setHasSelectedTrack(true);
      return;
    }

    const listToUse = selectedCategory === 'Tous' 
      ? allActiveCantiques 
      : allActiveCantiques.filter(c => c.category === selectedCategory);
    
    if (listToUse.length === 0) return;
    const currentIndex = listToUse.findIndex(t => t.id === currentTrack.id);
    if (isShuffling) {
      const randomIndex = Math.floor(Math.random() * listToUse.length);
      setCurrentTrack(listToUse[randomIndex]);
    } else if (currentIndex < listToUse.length - 1 && currentIndex !== -1) {
      setCurrentTrack(listToUse[currentIndex + 1]);
    } else {
      setCurrentTrack(listToUse[0]); // Loop back to start
    }
  };

  const handlePrevTrack = () => {
    const listToUse = selectedCategory === 'Tous' 
      ? allActiveCantiques 
      : allActiveCantiques.filter(c => c.category === selectedCategory);
    
    if (listToUse.length === 0) return;
    const currentIndex = listToUse.findIndex(t => t.id === currentTrack.id);
    if (currentIndex > 0) {
      setCurrentTrack(listToUse[currentIndex - 1]);
    } else {
      setCurrentTrack(listToUse[listToUse.length - 1]);
    }
  };

  const toggleLikeTrack = (id: string) => {
    const isLiked = likedTracks.includes(id);
    const nextLikedTracks = isLiked
      ? likedTracks.filter(tid => tid !== id)
      : [...likedTracks, id];

    setLikedTracks(nextLikedTracks);

    const targetCantique = allActiveCantiques.find(c => c.id === id);

    // Auto-create / update "Cantiques Aimés" playlist
    const likedPlaylistId = 'playlist-liked';
    const likedCantiquesObjects = nextLikedTracks
      .map(trackId => allActiveCantiques.find(c => c.id === trackId))
      .filter((c): c is Cantique => Boolean(c));

    setUserPlaylists(prevPlaylists => {
      const existingIdx = prevPlaylists.findIndex(p => p.id === likedPlaylistId || p.name === 'Cantiques Aimés');
      if (existingIdx >= 0) {
        const updated = [...prevPlaylists];
        updated[existingIdx] = {
          ...updated[existingIdx],
          id: likedPlaylistId,
          name: 'Cantiques Aimés',
          tracks: likedCantiquesObjects
        };
        return updated;
      } else {
        return [
          {
            id: likedPlaylistId,
            name: 'Cantiques Aimés',
            tracks: likedCantiquesObjects
          },
          ...prevPlaylists
        ];
      }
    });

    if (!isLiked && targetCantique) {
      showToast(`❤️ « ${targetCantique.title} » aimé et ajouté à votre playlist « Cantiques Aimés » !`, "success");
    } else if (isLiked && targetCantique) {
      showToast(`💔 « ${targetCantique.title} » retiré des favoris.`, "info");
    }
  };

  // Automatically sync "Cantiques Aimés" playlist whenever likedTracks changes
  useEffect(() => {
    if (likedTracks.length === 0) return;
    const likedPlaylistId = 'playlist-liked';
    const likedCantiquesObjects = likedTracks
      .map(trackId => allActiveCantiques.find(c => c.id === trackId))
      .filter((c): c is Cantique => Boolean(c));

    if (likedCantiquesObjects.length === 0) return;

    setUserPlaylists(prevPlaylists => {
      const existingIdx = prevPlaylists.findIndex(p => p.id === likedPlaylistId || p.name === 'Cantiques Aimés');
      if (existingIdx >= 0) {
        const currentTracks = prevPlaylists[existingIdx].tracks;
        if (currentTracks.length === likedCantiquesObjects.length &&
            currentTracks.every((t, i) => t.id === likedCantiquesObjects[i].id)) {
          return prevPlaylists;
        }
        const updated = [...prevPlaylists];
        updated[existingIdx] = {
          ...updated[existingIdx],
          id: likedPlaylistId,
          name: 'Cantiques Aimés',
          tracks: likedCantiquesObjects
        };
        return updated;
      } else {
        return [
          {
            id: likedPlaylistId,
            name: 'Cantiques Aimés',
            tracks: likedCantiquesObjects
          },
          ...prevPlaylists
        ];
      }
    });
  }, [likedTracks, allActiveCantiques]);

  // Format Time
  const formatTime = (time: number) => {
    if (isNaN(time)) return '0:00';
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  // Filters logic
  const filteredCantiques = allActiveCantiques.filter(cantique => {
    const matchesCategory = selectedCategory === 'Tous' || cantique.category === selectedCategory;
    const matchesSearch = cantique.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          cantique.chorale.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          cantique.album.toLowerCase().includes(searchQuery.toLowerCase());
    
    return matchesCategory && matchesSearch;
  });

  // Simulated Auditeur registration submission
  const handleAuditeurSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!auditeurForm.nom || !auditeurForm.prenom || !auditeurForm.emailOrPhone || !auditeurForm.password) {
      showToast("Veuillez remplir tous les champs obligatoires.", "error");
      return;
    }

    setAuditeurRegStep('transmitting');

    if (auditeurForm.isPremium) {
      setPaymentPhone(auditeurForm.emailOrPhone);
      setPaymentProgress(0);
      setTimeout(() => {
        setAuditeurRegStep('payment_sim');
      }, 1200);
    } else {
      setTimeout(() => {
        setLoggedInUser({
          name: `${auditeurForm.prenom} ${auditeurForm.nom}`,
          type: 'auditeur',
          isPremium: false
        });
        setFreeAuditeursCount(c => c + 1);
        setAuditeurRegStep('success');
      }, 1500);
    }
  };

  // Simulate premium payment (kept for backward compatibility, but bypassed on submit)
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (auditeurRegStep === 'payment_sim') {
      interval = setInterval(() => {
        setPaymentProgress(p => {
          if (p >= 100) {
            clearInterval(interval);
            setLoggedInUser({
              name: `${auditeurForm.prenom} ${auditeurForm.nom}`,
              type: 'auditeur',
              isPremium: true
            });
            setPremiumAuditeursCount(c => c + 1);
            setTimeout(() => {
              setAuditeurRegStep('success');
            }, 800);
            return 100;
          }
          return p + 20;
        });
      }, 500);
    }
    return () => clearInterval(interval);
  }, [auditeurRegStep]);

  const handleBecomePremiumSimulation = () => {
    if (loggedInUser && loggedInUser.type === 'auditeur') {
      const updatedUser = { ...loggedInUser, isPremium: true };
      setLoggedInUser(updatedUser);
      localStorage.setItem('harristesound_user', JSON.stringify(updatedUser));
    }
    
    setFreeAuditeursCount(c => Math.max(0, c - 1));
    setPremiumAuditeursCount(c => c + 1);
    setSubscriptionRevenue(r => r + 400);
    
    showToast("🎉 Félicitations ! Votre compte est désormais PREMIUM (+400 FCFA pour la plateforme).", "success");
    setShowPremiumModal(false);
  };

  // Chorale registration submission with real XAMPP backend persistence
  const handleChoraleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!choraleForm.nomChorale || !choraleForm.nomEglise || !choraleForm.nomPresidentEglise || !choraleForm.telephone) {
      showToast("Veuillez remplir les informations obligatoires de la chorale.", "error");
      return;
    }
    
    // Create pending registration request item
    const newPendingItem = {
      id: 'pending-' + Date.now(),
      nomChorale: choraleForm.nomChorale.trim(),
      nomEglise: choraleForm.nomEglise.trim(),
      ville: choraleForm.ville || 'Abidjan',
      nomMaitreChoeur: choraleForm.nomMaitreChoeur || '',
      nomPresidentEglise: choraleForm.nomPresidentEglise || '',
      telephone: choraleForm.telephone,
      email: choraleForm.email || 'contact@harristesound.ci',
      description: choraleForm.description || "Chorale nouvellement inscrite.",
      date: new Date().toISOString().split('T')[0],
      status: 'pending' as const
    };
    
    // Save to local state for instant responsiveness
    setPendingChorales(prev => {
      const updated = [newPendingItem, ...prev.filter(p => p.nomChorale !== choraleForm.nomChorale)];
      localStorage.setItem('harristesound_pending_chorales', JSON.stringify(updated));
      return updated;
    });

    // Save to XAMPP MySQL database
    try {
      await registerChoraleApi(newPendingItem);
    } catch (err) {
      console.error("Failed to register chorale profile to server:", err);
    }

    // Switch step to transmitted / pending approval view
    setChoraleRegStep('transmitted');
    showToast(`⏳ Demande de « ${choraleForm.nomChorale} » envoyée ! En attente d'approbation.`, "info");
  };

  // Direct validation simulation
  const handleLogoClick = () => {
    setLogoClickCount(prev => {
      const nextCount = prev + 1;
      if (nextCount >= 5) {
        setShowAdminLoginModal(true);
        showToast("🔑 Portail d'administration confidentiel...", "info");
        return 0;
      }
      return nextCount;
    });
  };

  // Helper to activate chorale space after payment or express activation
  const executeChoraleActivation = (choraleNameInput?: string) => {
    const choraleName = choraleNameInput || choraleForm.nomChorale || loggedInUser?.name || "Chorale Membre";
    
    const currentProfile = choraleProfiles[choraleName] || {
      eglise: choraleForm.nomEglise || 'Paroisse Harriste',
      ville: choraleForm.ville || 'Abidjan',
      maitreChoeur: choraleForm.nomMaitreChoeur || '',
      presidentEglise: choraleForm.nomPresidentEglise || '',
      telephone: choraleForm.telephone || choralePaymentPhone || '0700000000',
      email: choraleForm.email || 'contact@harristesound.ci',
      description: choraleForm.description || 'Espace chorale actif.',
      creationYear: new Date().getFullYear(),
      membersCount: 30
    };

    const updatedProfile = {
      ...currentProfile,
      paid: true,
      status: 'active' as const
    };

    setChoraleProfiles(prev => {
      const updated = { ...prev, [choraleName]: updatedProfile };
      localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(updated));
      saveFirestoreChoraleProfile(choraleName, updatedProfile).catch(console.error);
      approveChoraleApi(choraleName).catch(console.error);
      return updated;
    });

    setPendingChorales(prev => prev.map(c => c.nomChorale === choraleName ? { ...c, status: 'approved' as const } : c));
    setSubscriptionRevenue(prev => prev + 800);

    setLoggedInUser({
      name: choraleName,
      type: 'chorale'
    });

    setChoralePaymentProgress(100);
    setChoraleRegStep('success');
    setActiveView('chorale_space');
    showToast("🎉 Paiement de 800 FCFA validé ! Votre Espace de Diffusion est activé.", "success");
  };

  // Chorale Mobile Money Payment Submission
  const handleChoralePaymentSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!choralePaymentPhone) {
      showToast("Veuillez saisir votre numéro Mobile Money.", "error");
      return;
    }
    setChoralePaymentProgress(35);
    setTimeout(() => {
      setChoralePaymentProgress(75);
      setTimeout(() => {
        executeChoraleActivation();
      }, 500);
    }, 500);
  };

  // Auto-check for admin approval when chorale is waiting in transmitted step across devices
  useEffect(() => {
    if (choraleRegStep !== 'transmitted' || !choraleForm.nomChorale) return;

    const interval = setInterval(async () => {
      const targetName = choraleForm.nomChorale;
      const isApprovedLocally = pendingChorales.some(c => c.nomChorale === targetName && c.status === 'approved');
      let isRemoteActive = false;
      try {
        const profiles = await getFirestoreChoraleProfiles();
        if ((profiles[targetName] as any)?.status === 'active') {
          isRemoteActive = true;
        }
      } catch (e) {}

      if (isApprovedLocally || isRemoteActive) {
        setChoraleRegStep('payment_sim');
        showToast("🎉 Votre inscription a été validée par l'administrateur !", "success");
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [choraleRegStep, choraleForm.nomChorale, pendingChorales]);

  // Virtual hymn publishing - Instant cross-device online propagation
  const handlePublishHymn = async (e: FormEvent) => {
    e.preventDefault();
    if (!newHymnForm.title || !newHymnForm.title.trim()) {
      showToast("Veuillez renseigner le titre du cantique.", "error");
      return;
    }

    if (!newHymnForm.audioFile && !newHymnForm.audioFileName) {
      showToast("Veuillez sélectionner un fichier audio (MP3, WAV, M4A) pour votre cantique.", "error");
      return;
    }

    const finalAlbumName = (newHymnForm.album && newHymnForm.album.trim()) ? newHymnForm.album.trim() : "Single";
    const newId = `virtual-${Date.now()}`;
    const fileToUpload = newHymnForm.audioFile;
    const choraleName = loggedInUser?.name || choraleForm.nomChorale || "Chorale Membre";

    // 1. Create immediate local audio stream URL for uploader's browser
    let localAudioUrl = `/uploads/${newId}.mp3`;
    if (fileToUpload) {
      try {
        localAudioUrl = URL.createObjectURL(fileToUpload);
      } catch (e) {
        console.warn("Blob URL creation notice:", e);
      }

      // Store in IndexedDB asynchronously
      storeAudioFile(newId, fileToUpload).catch(err => {
        console.warn("Could not cache to IndexedDB:", err);
      });
    }

    // Determine the cover image:
    let songImage = 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?w=400&auto=format&fit=crop&q=60';
    if (newHymnForm.coverUrl) {
      songImage = newHymnForm.coverUrl;
    } else if (newHymnForm.albumId) {
      const selectedAlb = albums.find(a => a.id === newHymnForm.albumId);
      if (selectedAlb) {
        songImage = selectedAlb.image;
      }
    }

    // Published hymn object
    const publishedHymn: Cantique & { audioData?: string } = {
      id: newId,
      title: newHymnForm.title.trim(),
      chorale: choraleName,
      album: finalAlbumName,
      albumId: newHymnForm.albumId || undefined,
      duration: newHymnForm.duration || "3:15",
      audioUrl: localAudioUrl,
      category: newHymnForm.category || "Louange",
      image: songImage,
      year: new Date().getFullYear(),
      language: newHymnForm.language?.trim() || 'Adjoukrou',
      lyrics: newHymnForm.lyrics?.trim() || "Paroles non renseignées pour ce cantique.",
      meaning: newHymnForm.meaning?.trim() || "Chant de louange et d'adoration à l'Éternel."
    };

    // 2. INSTANT UI UPDATE (< 50ms): Add to local state & localStorage immediately
    setChoraleUploadedHymns(prev => [publishedHymn, ...prev.filter(h => h.id !== newId)]);
    setShowHymnUploadModal(false);

    // Reset form immediately
    const resetTitle = newHymnForm.title;
    setNewHymnForm({
      title: '',
      album: '',
      albumId: '',
      duration: '3:15',
      category: 'Louange',
      lyrics: '',
      meaning: '',
      language: 'Adjoukrou',
      audioFile: null,
      audioFileName: '',
      coverFile: null,
      coverFileName: '',
      coverUrl: ''
    });

    showToast(`🎉 Cantique « ${resetTitle} » publié et immédiatement disponible en ligne !`, "success");

    // 3. BACKGROUND SYNC: Broadcast to Cloud Firestore + Server disk asynchronously
    (async () => {
      let base64AudioData = "";
      if (fileToUpload) {
        try {
          base64AudioData = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string) || "");
            reader.onerror = () => resolve("");
            reader.readAsDataURL(fileToUpload);
          });
        } catch (e) {}
      }

      const cloudHymn = {
        ...publishedHymn,
        audioUrl: `/uploads/${newId}.mp3`,
        audioData: base64AudioData
      };

      // Save to Firestore (triggers real-time listener on all other devices in ~50ms)
      saveFirestoreCantique(cloudHymn).catch(err => {
        console.warn("Firestore save notice:", err);
      });

      // Upload binary audio file to server disk in background
      if (fileToUpload) {
        try {
          await uploadAudioToStorage(newId, fileToUpload);
        } catch (uploadErr) {
          console.warn("Background upload notice:", uploadErr);
        }
      }
    })();
  };

  const handleCreateAlbum = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlbumForm.name) {
      showToast("Veuillez saisir le nom de l'album.", "error");
      return;
    }

    const newAlbum: Album = {
      id: `album-${Date.now()}`,
      name: newAlbumForm.name,
      chorale: loggedInUser?.name || choraleForm.nomChorale || "Chorale Partenaire",
      image: newAlbumForm.imageUrl || 'https://images.unsplash.com/photo-1514320291840-2e0a9bf2a9ae?w=400&auto=format&fit=crop&q=60',
      year: Number(newAlbumForm.year) || new Date().getFullYear(),
      description: newAlbumForm.description,
      isPublished: false // Débute en mode brouillon jusqu'à avoir 5 sons minimum
    };

    setAlbums(prev => [newAlbum, ...prev]);
    setShowAlbumCreateModal(false);
    setNewAlbumForm({
      name: '',
      year: new Date().getFullYear(),
      description: '',
      imageFile: null,
      imageFileName: '',
      imageUrl: ''
    });

    showToast("💿 Nouvel album créé en brouillon ! Ajoutez au moins 5 cantiques pour pouvoir le poster.", "success");
  };

  const handleDeleteAlbum = (albumId: string) => {
    setAlbums(prev => prev.filter(a => a.id !== albumId));
    showToast("Album supprimé.", "info");
  };

  const handlePublishAlbum = (albumId: string) => {
    const album = albums.find(a => a.id === albumId);
    if (!album) return;

    const albumTracks = allActiveCantiques.filter(
      c => c.albumId === album.id || (normalizeChoraleName(c.chorale) === normalizeChoraleName(album.chorale) && c.album.toLowerCase() === album.name.toLowerCase())
    );

    if (albumTracks.length < 5) {
      showToast(`⚠️ Un album doit contenir au moins 5 cantiques pour être publié (Actuel : ${albumTracks.length}/5).`, "error");
      return;
    }

    setAlbums(prev => prev.map(a => a.id === albumId ? { ...a, isPublished: true } : a));
    showToast("🚀 Album publié avec succès sur HarristeSound !", "success");
  };

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const fileUrl = URL.createObjectURL(file);
      const tempAudio = new Audio(fileUrl);
      
      // Auto populate duration when metadata is loaded
      tempAudio.addEventListener('loadedmetadata', () => {
        const mins = Math.floor(tempAudio.duration / 60) || 3;
        const secs = Math.floor(tempAudio.duration % 60) || 15;
        const durationStr = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
        setNewHymnForm(prev => ({
          ...prev,
          audioFile: file,
          audioFileName: file.name,
          duration: durationStr
        }));
      });
      // Fallback
      setNewHymnForm(prev => ({
        ...prev,
        audioFile: file,
        audioFileName: file.name,
        duration: '3:15'
      }));
    }
  };

  const handleDownloadTrack = async (track: Cantique) => {
    const isUserPremium = loggedInUser?.isPremium === true || loggedInUser?.type === 'chorale';
    if (!isUserPremium) {
      setShowPremiumModal(true);
    } else {
      showToast(`📥 Téléchargement de « ${track.title} »...`, "info");
      
      try {
        // Fetch the audio url to store it in IndexedDB
        const response = await fetch(track.audioUrl);
        if (!response.ok) throw new Error("Could not fetch file");
        const blob = await response.blob();
        
        // Save to IndexedDB (inside the application)
        await storeAudioFile(track.id, blob);
        
        // Update state & localStorage
        setDownloadedTrackIds(prev => {
          if (prev.includes(track.id)) return prev;
          const next = [...prev, track.id];
          localStorage.setItem('harristesound_downloaded_ids', JSON.stringify(next));
          return next;
        });
        
        showToast(`📥 « ${track.title} » enregistré dans votre espace hors-ligne sur l'application.`, "success");
      } catch (err) {
        console.error("Error downloading file for offline playback:", err);
        showToast("⚠️ Échec du téléchargement pour l'écoute hors-ligne. Veuillez réessayer.", "error");
      }
    }
  };

  const handleSelectPlaylistForTrack = (playlistId: string) => {
    if (!trackToAddToPlaylist) return;
    
    // Check if track already in playlist
    const targetPlaylist = userPlaylists.find(p => p.id === playlistId);
    if (targetPlaylist && targetPlaylist.tracks.some(t => t.id === trackToAddToPlaylist.id)) {
      showToast(`Le cantique « ${trackToAddToPlaylist.title} » est déjà dans votre playlist « ${targetPlaylist.name} ».`, "info");
      setTrackToAddToPlaylist(null);
      return;
    }

    setUserPlaylists(prevPlaylists => 
      prevPlaylists.map(p => {
        if (p.id === playlistId) {
          return {
            ...p,
            tracks: [...p.tracks, trackToAddToPlaylist]
          };
        }
        return p;
      })
    );

    showToast(`🎵 Cantique « ${trackToAddToPlaylist.title} » ajouté avec succès à la playlist « ${targetPlaylist?.name} » !`, "success");
    setTrackToAddToPlaylist(null);
  };

  const handleRemoveDownload = async (trackId: string) => {
    try {
      setDownloadedTrackIds(prev => {
        const next = prev.filter(id => id !== trackId);
        localStorage.setItem('harristesound_downloaded_ids', JSON.stringify(next));
        return next;
      });
      await deleteAudioFile(trackId);
      showToast("🗑️ Téléchargement supprimé de votre espace hors-ligne.", "info");
    } catch (err) {
      console.error("Error removing downloaded file:", err);
    }
  };

  const handleRemoveTrackFromPlaylist = (playlistId: string, trackId: string) => {
    setUserPlaylists(prevPlaylists => 
      prevPlaylists.map(p => {
        if (p.id === playlistId) {
          return {
            ...p,
            tracks: p.tracks.filter(t => t.id !== trackId)
          };
        }
        return p;
      })
    );
  };

  const handleReorderTracks = (playlistId: string, fromIndex: number, toIndex: number) => {
    setUserPlaylists(prevPlaylists => 
      prevPlaylists.map(p => {
        if (p.id === playlistId) {
          const reorderedTracks = [...p.tracks];
          const [removed] = reorderedTracks.splice(fromIndex, 1);
          reorderedTracks.splice(toIndex, 0, removed);
          return {
            ...p,
            tracks: reorderedTracks
          };
        }
        return p;
      })
    );
    showToast("↕️ Ordre des cantiques mis à jour !", "success");
  };

  const confirmDeletePlaylist = (playlistId: string) => {
    setUserPlaylists(prev => prev.filter(p => p.id !== playlistId));
    setSelectedPlaylistId(null);
    setPlaylistToDelete(null);
    showToast("✨ La playlist a été supprimée avec succès.", "success");
  };

  const handleDeletePlaylist = (playlistId: string) => {
    const playlist = userPlaylists.find(p => p.id === playlistId);
    if (playlist) {
      setPlaylistToDelete({ id: playlist.id, name: playlist.name });
    }
  };

  const handlePlayPlaylist = (playlist: { id: string; name: string; tracks: Cantique[] }) => {
    if (playlist.tracks.length > 0) {
      setCurrentTrack(playlist.tracks[0]);
      setIsPlaying(true);
      setHasSelectedTrack(true);
    } else {
      showToast("Cette playlist est vide. Ajoutez d'abord des cantiques pour pouvoir l'écouter !", "info");
    }
  };

  const handlePlayAlbum = (albumTracks: Cantique[]) => {
    if (albumTracks.length > 0) {
      setCurrentTrack(albumTracks[0]);
      setIsPlaying(true);
      setHasSelectedTrack(true);
    }
  };

  const getUpcomingAutomaticSongs = () => {
    const listToUse = selectedCategory === 'Tous' 
      ? allActiveCantiques 
      : allActiveCantiques.filter(c => c.category === selectedCategory);
    const currentIndex = listToUse.findIndex(t => t.id === currentTrack.id);
    if (currentIndex === -1) return [];
    // Get the next up to 5 songs
    const upcoming = [];
    for (let i = 1; i <= 5; i++) {
      const nextIdx = (currentIndex + i) % listToUse.length;
      if (nextIdx !== currentIndex) {
        upcoming.push(listToUse[nextIdx]);
      }
    }
    return upcoming;
  };

  const createPlaylist = () => {
    if (!newPlaylistName) return;
    const newPlaylist = {
      id: `custom-${Date.now()}`,
      name: newPlaylistName,
      tracks: []
    };
    setUserPlaylists([...userPlaylists, newPlaylist]);
    setNewPlaylistName('');
    setShowPlaylistModal(false);
  };

  const handleHomeClick = () => {
    // Save state to localStorage immediately before reloading
    if (loggedInUser) {
      localStorage.setItem('harristesound_liked', JSON.stringify(likedTracks));
      localStorage.setItem('harristesound_playlists', JSON.stringify(userPlaylists));
      localStorage.setItem('harristesound_history', JSON.stringify(historyTracks));
      localStorage.setItem('harristesound_user', JSON.stringify(loggedInUser));
    } else {
      localStorage.removeItem('harristesound_liked');
      localStorage.removeItem('harristesound_playlists');
      localStorage.removeItem('harristesound_history');
      localStorage.removeItem('harristesound_user');
    }
    localStorage.setItem('harristesound_hymns', JSON.stringify(choraleUploadedHymns));
    localStorage.setItem('harristesound_darkmode', JSON.stringify(isDarkMode));

    // Clear filters and reset view
    setActiveView('home');
    setSelectedCategory('Tous');
    setSearchQuery('');
    setSelectedPlaylistId(null);
    
    // Force page refresh
    window.location.reload();
  };

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    const emailLower = loginForm.email.toLowerCase().trim();
    
    // Check if matching any of our active/registered chorale names or emails
    let matchedChoraleName = "";
    Object.entries(choraleProfiles).forEach(([name, profileVal]) => {
      const profile = profileVal as any;
      if (profile.email?.toLowerCase().trim() === emailLower || name.toLowerCase().trim() === emailLower) {
        matchedChoraleName = name;
      }
    });

    if (matchedChoraleName) {
      const profile = choraleProfiles[matchedChoraleName] as any;
      if (profile.status === 'suspended') {
        showToast("🚫 Connexion bloquée : Votre compte chorale a été temporairement suspendu par l'administration.", "error");
        return;
      }
      setLoggedInUser({
        name: matchedChoraleName,
        type: 'chorale'
      });
      showToast(`🔓 Bienvenue, espace ${matchedChoraleName} connecté !`, "success");
      setShowLoginModal(false);
      return;
    }

    if (loginForm.email.includes('chorale') || loginForm.email.includes('eglise')) {
      const defaultChoraleName = "Chorale Bregbo d’Abidjan";
      const profile = choraleProfiles[defaultChoraleName];
      if (profile && profile.status === 'suspended') {
        showToast("🚫 Connexion bloquée : Votre compte chorale a été temporairement suspendu par l'administration.", "error");
        return;
      }
      setLoggedInUser({
        name: defaultChoraleName,
        type: 'chorale'
      });
    } else {
      setLoggedInUser({
        name: "Jean Kouassi",
        type: 'auditeur',
        isPremium: true
      });
      // Set default playlists for this auditeur
      setUserPlaylists([
        { id: 'p1', name: 'Mes Cantiques Préférés', tracks: [CANTIQUE_LIST[0], CANTIQUE_LIST[2]].filter(Boolean) as Cantique[] },
        { id: 'p2', name: 'Louange de Bregbo', tracks: [CANTIQUE_LIST[0]].filter(Boolean) as Cantique[] }
      ]);
    }
    setShowLoginModal(false);
  };

  return (
    <div className="flex flex-col h-screen h-[100dvh] overflow-hidden bg-[#F8FAFC] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans" id="app-root">
      {/* HTML5 Audio Node */}
      <audio 
        ref={audioRef}
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onEnded={onAudioEnded}
        onError={onAudioError}
        title={currentTrack?.title ? `${currentTrack.title} - ${currentTrack.chorale}` : 'HarristeSound'}
        aria-label={currentTrack?.title ? `Cantique ${currentTrack.title} par ${currentTrack.chorale}` : 'Lecteur audio HarristeSound'}
      />

      {/* Main Grid: Sidebar + Center Screen */}
      <div className="flex flex-1 overflow-hidden relative">
        
        {/* Mobile Sidebar Overlay Backdrop */}
        {isSidebarOpen && (
          <div 
            onClick={() => setIsSidebarOpen(false)} 
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-35 md:hidden transition-all duration-300"
            id="sidebar-overlay"
          />
        )}

        {/* SIDEBAR (Left - Fixed on desktop, Drawer on mobile) */}
        <aside 
          className={`fixed md:relative inset-y-0 left-0 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between select-none z-40 transform md:transform-none transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`} 
          id="spotify-sidebar"
        >
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto pb-32">
            {/* Logo */}
            <div className="p-6 flex items-center justify-between mb-6" id="sidebar-logo">
              <div 
                onClick={() => {
                  handleHomeClick();
                  setIsSidebarOpen(false);
                }} 
                className="flex items-center gap-2 cursor-pointer transition-all duration-300 hover:scale-[1.03] hover:opacity-95 active:scale-[0.98] group" 
                title="Retour à l'accueil"
              >
                <svg viewBox="0 0 100 100" className="w-9 h-9 select-none shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {/* Rounded square light-blue background matching the user logo image */}
                  <rect width="100" height="100" rx="24" fill="#E0F2FE" className="transition-colors duration-300 group-hover:fill-sky-100" />
                  {/* Stylized letter 'h' with cross in Eglise Harriste style */}
                  <path d="M42 20C42 20 40 45 38 65C37 75 36 80 36 80" stroke="#0284C7" strokeWidth="8" strokeLinecap="round" />
                  <path d="M28 40C33 39 48 37 54 37" stroke="#0284C7" strokeWidth="8" strokeLinecap="round" />
                  <path d="M39 37C45 37 54 39 60 45C66 51 66 65 62 75" stroke="#0284C7" strokeWidth="8" strokeLinecap="round" />
                  <path d="M50 42C54 45 58 53 58 65" stroke="#EA580C" strokeWidth="3" strokeLinecap="round" />
                </svg>
                <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white transition-colors duration-300 group-hover:text-sky-600 dark:group-hover:text-sky-400 flex items-center select-none font-sans">
                  HarristeSoun
                  <span 
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLogoClick();
                    }}
                  >
                    d
                  </span>
                </span>
              </div>
              <button 
                onClick={() => setIsSidebarOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 md:hidden"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Main Nav Links */}
            <nav className="p-4 space-y-1" id="sidebar-navigation">
              <button 
                onClick={() => {
                  handleHomeClick();
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-4 px-3 py-2 rounded-lg text-sm transition-all duration-200 ${activeView === 'home' ? 'text-[#0EA5E9] bg-sky-50 dark:bg-sky-950/40 font-semibold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors font-medium'}`}
                id="nav-home-btn"
              >
                <Music className="w-5 h-5" />
                <span>Accueil</span>
              </button>
              
              <button 
                onClick={() => {
                  setActiveView('search');
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-4 px-3 py-2 rounded-lg text-sm transition-all duration-200 ${activeView === 'search' ? 'text-[#0EA5E9] bg-sky-50 dark:bg-sky-950/40 font-semibold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors font-medium'}`}
                id="nav-search-btn"
              >
                <Search className="w-5 h-5" />
                <span>Rechercher</span>
              </button>

              <button 
                onClick={() => {
                  setActiveView('library');
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-4 px-3 py-2 rounded-lg text-sm transition-all duration-200 ${activeView === 'library' ? 'text-[#0EA5E9] bg-sky-50 dark:bg-sky-950/40 font-semibold' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors font-medium'}`}
                id="nav-library-btn"
              >
                <Library className="w-5 h-5" />
                <span>Bibliothèque</span>
              </button>


            </nav>

            {/* Playlists Section */}
            {loggedInUser?.type !== 'chorale' && (
              <div className="mt-4 px-6">
                {loggedInUser && !loggedInUser.isPremium && (
                  <button 
                    onClick={() => {
                      setShowPremiumModal(true);
                      setIsSidebarOpen(false);
                    }}
                    className="w-full flex items-center gap-3 text-left transition-all duration-200 group mb-4 p-3 bg-gradient-to-br from-amber-50 to-yellow-50/50 dark:from-amber-955/10 dark:to-yellow-955/5 rounded-2xl border border-amber-100 dark:border-amber-900/30 shadow-sm hover:border-amber-300 dark:hover:border-amber-800"
                  >
                    <div className="w-8 h-8 bg-amber-500 text-white rounded-xl flex items-center justify-center shrink-0 shadow-md shadow-amber-500/20">
                      <Sparkles className="w-4 h-4 text-white animate-pulse" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-xs text-amber-900 dark:text-amber-400">Passer au Premium</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Écoute HD & Hors-ligne ({TARIF_PREMIUM_AUDITEUR} FCFA)</p>
                    </div>
                  </button>
                )}
                <div className="flex items-center justify-between text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest mb-4">
                  <span>Vos Playlists</span>
                  <button 
                    onClick={() => {
                      setShowPlaylistModal(true);
                      setIsSidebarOpen(false);
                    }}
                    className="text-slate-400 hover:text-[#0EA5E9] transition-colors p-1"
                    id="add-playlist-btn"
                  >
                    <PlusCircle className="w-4 h-4" />
                  </button>
                </div>
                
                <button 
                  onClick={() => {
                    setShowPlaylistModal(true);
                    setIsSidebarOpen(false);
                  }}
                  className="flex items-center gap-4 px-3 py-2 w-full text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors group mb-2"
                >
                  <div className="w-6 h-6 bg-slate-100 dark:bg-slate-800 group-hover:bg-slate-200 dark:group-hover:bg-slate-700 rounded flex items-center justify-center transition-colors">
                    <PlusCircle className="w-4 h-4" />
                  </div>
                  Créer une playlist
                </button>

                <div className="space-y-1.5 max-h-40 overflow-y-auto mt-2 pl-2 border-l border-slate-100 dark:border-slate-800" id="playlists-list">
                  {userPlaylists.map(playlist => (
                    <button
                      key={playlist.id}
                      onClick={() => {
                        setSelectedPlaylistId(playlist.id);
                        setActiveView('library');
                        setIsSidebarOpen(false);
                      }}
                      className="w-full text-left text-sm text-slate-500 hover:text-[#0EA5E9] dark:text-slate-400 dark:hover:text-[#0EA5E9] transition-colors font-medium truncate py-1 block"
                    >
                      {playlist.id === 'playlist-downloads' ? '📥' : '🎵'} {playlist.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Mobile Auth Links inside Drawer */}
            {!loggedInUser && (
              <div className="mt-6 px-6 pt-6 border-t border-slate-100 dark:border-slate-850 md:hidden space-y-2">
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">Compte & Espace</p>
                <button 
                  onClick={() => {
                    setPreviousView(activeView);
                    setAuditeurRegStep('form');
                    setAuditeurForm(prev => ({ ...prev, isPremium: false }));
                    setActiveView('inscription_auditeur');
                    setIsSidebarOpen(false);
                  }}
                  className="w-full text-left flex items-center gap-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0EA5E9] dark:hover:text-[#0EA5E9]"
                >
                  <User className="w-4 h-4 text-slate-400 dark:text-slate-400" />
                  S'inscrire Auditeur Libre
                </button>
                <button 
                  onClick={() => {
                    setPreviousView(activeView);
                    setAuditeurRegStep('form');
                    setAuditeurForm(prev => ({ ...prev, isPremium: true }));
                    setActiveView('inscription_auditeur');
                    setIsSidebarOpen(false);
                  }}
                  className="w-full text-left flex items-center gap-3 py-1.5 text-xs font-semibold text-[#0EA5E9] hover:text-sky-600 dark:text-[#0EA5E9] dark:hover:text-sky-400"
                >
                  <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
                  Devenir Premium (400 FCFA)
                </button>
                <button 
                  onClick={() => {
                    setPreviousView(activeView);
                    if (loggedInUser?.type === 'chorale') {
                      setActiveView('chorale_space');
                    } else {
                      setActiveView('inscription_chorale');
                    }
                    setIsSidebarOpen(false);
                  }}
                  className="w-full text-left flex items-center gap-3 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
                >
                  <Upload className="w-4 h-4 text-emerald-500" />
                  Inscription Chorale
                </button>
              </div>
            )}

            {/* Bottom Area inside Scrollable: Chorale Console access */}
            <div className="p-6 space-y-4">
              {/* Chorale Console access if logged in as chorale */}
              <div>
                {loggedInUser?.type === 'chorale' ? (
                  <button 
                    onClick={() => {
                      setPreviousView(activeView);
                      setActiveView('chorale_space');
                      setIsSidebarOpen(false);
                    }}
                    className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
                    id="chorale-console-btn"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Espace Chorale Actif</span>
                  </button>
                ) : (
                  <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-3 text-center border border-slate-200 dark:border-slate-850">
                    <p className="text-xs text-slate-700 dark:text-slate-300 font-semibold">Chorale Harriste ?</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 mb-2">Publiez et partagez vos cantiques sacrés avec les fidèles.</p>
                    <button 
                      onClick={() => {
                        setPreviousView(activeView);
                        setActiveView('inscription_chorale');
                        setIsSidebarOpen(false);
                      }}
                      className="w-full py-1.5 bg-[#0EA5E9] hover:bg-sky-600 text-white font-bold text-[10px] rounded-lg transition-colors"
                    >
                      Ouvrir un Espace
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* CENTER CONTENT ZONE */}
        <main className="flex-1 flex flex-col min-w-0 bg-[#F8FAFC] dark:bg-slate-950 overflow-y-auto relative pb-32" id="main-content-scroll">
          
          {/* NAVBAR / HEADER */}
          <header className="sticky top-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-100 dark:border-slate-850 px-3 sm:px-6 md:px-8 flex justify-between items-center z-30 min-h-[56px] sm:min-h-[64px] py-1.5 pt-[calc(0.5rem+env(safe-area-inset-top,0px))]" id="top-navbar">
            <div className={`flex items-center gap-2 sm:gap-3 min-w-0 transition-all duration-300 ${isSearchFocused ? 'flex-1 md:flex-1' : 'flex-1 md:w-auto'}`}>
              {/* Mobile Sidebar Toggle Button */}
              {!isSearchFocused && (
                <button 
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="p-1.5 -ml-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 md:hidden focus:outline-none focus:ring-2 focus:ring-sky-500/20 rounded-lg shrink-0"
                  id="mobile-sidebar-toggle"
                  title="Menu principal"
                >
                  {isSidebarOpen ? <X className="w-5.5 h-5.5 text-slate-600 dark:text-slate-300" /> : <Menu className="w-5.5 h-5.5 text-slate-600 dark:text-slate-300" />}
                </button>
              )}

              {/* Mobile Brand Logo Header (rendered when search is hidden on mobile) */}
              {!isSearchFocused && (
                <div 
                  onClick={() => {
                    handleHomeClick();
                  }} 
                  className="flex md:hidden items-center gap-1.5 select-none cursor-pointer active:scale-95 transition-transform hover:opacity-90 group shrink-0" 
                  title="Retour à l'accueil"
                >
                  <svg viewBox="0 0 100 100" className="w-5 h-5 shrink-0 transition-transform duration-300 group-hover:scale-110" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect width="100" height="100" rx="24" fill="#E0F2FE" />
                    <path d="M42 20C42 20 40 45 38 65C37 75 36 80 36 80" stroke="#0284C7" strokeWidth="8" strokeLinecap="round" />
                    <path d="M28 40C33 39 48 37 54 37" stroke="#0284C7" strokeWidth="8" strokeLinecap="round" />
                    <path d="M39 37C45 37 54 39 60 45C66 51 66 65 62 75" stroke="#0284C7" strokeWidth="8" strokeLinecap="round" />
                    <path d="M50 42C54 45 58 53 58 65" stroke="#EA580C" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                  <span className="text-xs font-extrabold tracking-tight text-slate-800 dark:text-white transition-colors duration-300 group-hover:text-sky-600 dark:group-hover:text-sky-400 hidden xs:inline-flex items-center">
                    HarristeSound
                  </span>
                </div>
              )}

              {/* Search bar inside navbar - Responsive & Adaptive */}
              <div className={`flex flex-1 ${isSearchFocused ? 'max-w-full' : 'max-w-[130px] sm:max-w-xs md:max-w-md'} relative items-center min-w-0 transition-all duration-300 ml-1`} id="desktop-search-bar">
                <Search className="w-3.5 h-3.5 absolute left-3 text-slate-400 dark:text-slate-400 pointer-events-none" />
                <input 
                  type="text" 
                  placeholder="Rechercher..." 
                  value={searchQuery}
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={() => {
                    setTimeout(() => setIsSearchFocused(false), 250);
                  }}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === '##admin77') {
                      setShowAdminLoginModal(true);
                      setSearchQuery('');
                      showToast("🔑 Portail d'administration confidentiel détecté...", "info");
                      return;
                    }
                    setSearchQuery(value);
                    setSelectedCategory('Tous');
                    if (activeView !== 'search' && activeView !== 'home' && activeView !== 'admin_console') {
                      setActiveView('search');
                    }
                  }}
                  className="w-full pl-8 pr-7 py-1.5 bg-slate-100 dark:bg-slate-800 border-none rounded-full text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 transition-all"
                />
                {searchQuery && (
                  <button 
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Authentication & Profile Buttons */}
            <div className={`flex items-center gap-1.5 sm:gap-3 shrink-0 transition-all duration-300 ml-2 ${isSearchFocused ? 'opacity-0 max-w-0 overflow-hidden pointer-events-none gap-0 ml-0 mr-0' : 'opacity-100'}`} id="navbar-auth-controls">

              {loggedInUser ? (
                <div className="flex items-center gap-1.5 md:gap-3">
                  <div className="px-2 py-1 md:px-2.5 md:py-1.5 bg-sky-100 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400 text-[10px] md:text-xs font-bold rounded-full flex items-center gap-1 border border-sky-200 dark:border-sky-900/50">
                    <User className="w-3 h-3 md:w-3.5 md:h-3.5" />
                    <span className="max-w-[55px] xs:max-w-[80px] sm:max-w-[120px] md:max-w-none truncate">
                      {loggedInUser.name}
                    </span>
                    {(loggedInUser.isPremium || loggedInUser.type === 'chorale') ? (
                      <span className="hidden xs:inline animate-pulse" title="Compte Premium / Espace Chorale">💎</span>
                    ) : (
                      <span className="text-[8px] font-extrabold text-slate-500 dark:text-slate-400 bg-slate-200 dark:bg-slate-800 px-1 py-0.5 rounded ml-0.5">Gratuit</span>
                    )}
                  </div>
                  {!(loggedInUser.isPremium || loggedInUser.type === 'chorale') && (
                    <button 
                      onClick={() => setShowPremiumModal(true)}
                      className="hidden sm:flex items-center gap-1 px-3 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-white text-[11px] font-bold rounded-full transition-all shadow-sm shadow-amber-500/10"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-white" />
                      <span>Devenir Premium</span>
                    </button>
                  )}
                  <button 
                    onClick={() => {
                      setShowLogoutConfirm(true);
                    }}
                    className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-450 transition-colors font-semibold px-1"
                  >
                    Déconnexion
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3">
                  <div className="hidden sm:flex items-center gap-1.5 md:gap-3">
                    <button 
                      onClick={() => {
                        setPreviousView(activeView);
                        setAuditeurRegStep('form');
                        setAuditeurForm(prev => ({ ...prev, isPremium: false }));
                        setActiveView('inscription_auditeur');
                      }}
                      className="px-2.5 py-1.5 md:px-4 md:py-2 text-[10px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#0EA5E9] dark:hover:text-[#0EA5E9] transition-colors rounded-full"
                      id="btn-nav-auditeur-free"
                    >
                      Auditeur
                    </button>
                    <button 
                      onClick={() => {
                        setPreviousView(activeView);
                        if (loggedInUser?.type === 'chorale') {
                          setActiveView('chorale_space');
                        } else {
                          setActiveView('inscription_chorale');
                        }
                      }}
                      className="px-3 py-1.5 md:px-5 md:py-2 text-[10px] md:text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-full transition-all shadow-xs shrink-0"
                      id="btn-nav-chorale"
                    >
                      Espace Chorale
                    </button>
                  </div>
                  <button 
                    onClick={() => setShowLoginModal(true)}
                    className="text-[11px] md:text-xs font-bold text-slate-800 dark:text-slate-100 hover:text-[#0EA5E9] dark:hover:text-[#0EA5E9] bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-full transition-all shrink-0 border border-slate-200/60 dark:border-slate-700"
                    id="btn-nav-login"
                  >
                    Connexion
                  </button>
                </div>
              )}
            </div>
          </header>

          {/* Mobile Quick Actions Bar (Only visible on mobile when logged in as a standard free auditeur) */}
          {(loggedInUser && loggedInUser.type === 'auditeur' && !loggedInUser.isPremium) && (
            <div className="md:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-100 dark:border-slate-850 px-4 py-2.5 flex items-center justify-center gap-2.5 z-10 sticky top-16" id="mobile-quick-actions">
              <button 
                onClick={() => setShowPremiumModal(true)}
                className="w-full py-2 px-4 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-white font-bold text-[11px] rounded-full text-center transition-all flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/10"
                id="btn-mobile-upgrade-premium"
              >
                <Sparkles className="w-3.5 h-3.5 text-white animate-pulse" />
                <span>Passer au Premium ({TARIF_PREMIUM_AUDITEUR} FCFA/mois)</span>
              </button>
            </div>
          )}

          {/* VIEW SWITCHER CONDITIONAL RENDERING */}
          <div className="p-4 md:p-8" id="view-content-wrapper">
            
            {/* 1. HOME VIEW */}
            {activeView === 'home' && (
              <div className="space-y-8" id="view-home">
                
                {/* Hero / Peace Welcome Greeting */}
                {!searchQuery && (
                  <div className="relative bg-gradient-to-r from-sky-400 via-sky-500 to-sky-600 rounded-2xl md:rounded-3xl p-6 md:p-8 text-white shadow-xl shadow-sky-100 overflow-hidden" id="home-hero">
                    <div className="absolute right-0 top-0 bottom-0 opacity-10 hidden md:flex items-center">
                      <Music className="w-80 h-80 -mr-16" />
                    </div>
                    <div className="relative z-10 max-w-2xl">
                      <span className="bg-sky-300/30 text-white text-[10px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full border border-white/20">
                        {loggedInUser ? "Heureux de vous revoir" : "Bienvenue sur HarristeSound"}
                      </span>
                      <h2 className="text-2xl md:text-4xl font-display font-extrabold mt-4 tracking-tight leading-tight">
                        {loggedInUser ? (
                          <>Que la Paix Divine soit avec vous, <br />{loggedInUser.name}</>
                        ) : (
                          <>Découvrez les chants sacrés <br />de l'Église Harriste</>
                        )}
                      </h2>
                      <p className="mt-3 text-sky-55 text-sm leading-relaxed font-medium">
                        {loggedInUser ? (
                          "Profitez de votre espace d'écoute traditionnel. Découvrez de nouveaux cantiques, gérez vos playlists et laissez-vous porter par les voix célestes et les chœurs sacrés."
                        ) : (
                          "Plongez au cœur de notre tradition musicale sacrée. Créez un compte auditeur dès aujourd'hui pour sauvegarder vos cantiques préférés, composer vos playlists et écouter en toute liberté."
                        )}
                      </p>
                      <div className="mt-6 flex flex-wrap gap-3">
                        {!loggedInUser ? (
                          <button 
                            onClick={() => {
                              setPreviousView(activeView);
                              setAuditeurRegStep('form');
                              setAuditeurForm(prev => ({ ...prev, isPremium: false }));
                              setActiveView('inscription_auditeur');
                            }}
                            className="px-6 py-3 bg-sky-700/40 hover:bg-sky-700/60 text-white rounded-full font-bold text-xs tracking-wide border border-white/20 transition-all flex items-center gap-1.5 shadow-md"
                            id="hero-create-account-btn"
                          >
                            <User className="w-4 h-4 text-white" />
                            <span>Créer un compte Auditeur</span>
                          </button>
                        ) : (
                          !(loggedInUser?.isPremium === true || loggedInUser?.type === 'chorale') && (
                            <button 
                              onClick={() => {
                                setShowPremiumModal(true);
                              }}
                              className="px-6 py-3 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-white rounded-full font-bold text-xs tracking-wide border border-amber-400/20 transition-all flex items-center gap-1.5 shadow-md shadow-amber-500/10"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-white" />
                              <span>Passer au Premium ({TARIF_PREMIUM_AUDITEUR} FCFA)</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}



                {/* Filter Categories Row */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1.5 whitespace-nowrap -mx-4 px-4 sm:mx-0 sm:px-0" id="home-categories">
                  {['Tous', 'Louange', 'Adoration', 'Pénitence', 'Action de Grâce'].map(cat => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-4 py-2 rounded-full text-xs font-bold transition-all shrink-0 ${selectedCategory === cat ? 'bg-sky-500 text-white shadow-md shadow-sky-100 dark:shadow-none' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Cantiques List Title & Grid */}
                {filteredCantiques.length > 0 ? (
                  <div>
                    <div className="mb-4 flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="font-display font-extrabold text-base md:text-lg text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          {searchQuery ? `Résultats de recherche` : `Cantiques & Parutions des Chorales`}
                          <span className="bg-sky-100 dark:bg-sky-950/60 text-[#0EA5E9] text-xs font-bold px-2 py-0.5 rounded-full">
                            {filteredCantiques.length} cantique{filteredCantiques.length > 1 ? 's' : ''}
                          </span>
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {searchQuery ? `${filteredCantiques.length} cantique(s) trouvé(s) pour « ${searchQuery} »` : `Tous les cantiques des chorales harristes, accessibles et écoutables.`}
                        </p>
                      </div>
                    </div>

                    {/* Cantiques Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6" id="hymns-grid">
                      {filteredCantiques.map(cantique => {
                        const isCurrent = currentTrack.id === cantique.id;
                        return (
                          <div 
                            key={cantique.id} 
                            onClick={() => handleTrackSelect(cantique)}
                            className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-2xl border border-slate-100/80 dark:border-slate-800/80 shadow-sm hover:shadow-xl hover:shadow-slate-200/50 dark:hover:shadow-black/60 hover:-translate-y-1 sm:hover:-translate-y-1.5 transition-all duration-300 cursor-pointer group relative flex flex-row sm:flex-col gap-3.5 sm:gap-0 justify-between items-center sm:items-stretch"
                          >
                            {/* Image Container with Hover Play button */}
                            <div className="relative w-14 h-14 sm:w-full sm:aspect-square rounded-xl overflow-hidden bg-sky-100 dark:bg-slate-800 mb-0 sm:mb-4 shrink-0 shadow-inner">
                              <img 
                                src={cantique.image} 
                                alt={cantique.title} 
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                              <div className="absolute bottom-2 right-2 w-10 h-10 bg-[#0EA5E9] rounded-full shadow-lg opacity-0 group-hover:opacity-100 transform translate-y-2 group-hover:translate-y-0 transition-all duration-300 hidden sm:flex items-center justify-center">
                                {isCurrent && isPlaying ? (
                                  <Pause className="w-4 h-4 text-white fill-white" />
                                ) : (
                                  <Play className="w-4 h-4 text-white fill-white translate-x-0.5" />
                                )}
                              </div>
                              
                              {/* Labels */}
                              <div className="absolute top-2 left-2 flex flex-col gap-1 z-10 hidden sm:flex">
                                <span className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm text-slate-800 dark:text-slate-200 text-[9px] font-extrabold px-2 py-0.5 rounded-md shadow-sm border border-slate-100 dark:border-slate-800">
                                  {cantique.category}
                                </span>
                              </div>
                            </div>

                            {/* Title and Artist */}
                            <div className="flex-1 min-w-0 flex flex-col justify-between w-full">
                              <div>
                                <div className="flex items-center justify-between gap-1 sm:block">
                                  <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 group-hover:text-[#0EA5E9] transition-colors flex flex-wrap items-center gap-1 min-w-0">
                                    <span className="sm:truncate break-all sm:break-normal">{cantique.title}</span>
                                    {downloadedTrackIds.includes(cantique.id) && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" title="Disponible hors-ligne" />
                                    )}
                                  </h3>
                                  {/* Mobile Category Badge */}
                                  <span className="sm:hidden bg-sky-50 dark:bg-sky-950/40 text-[#0EA5E9] dark:text-sky-400 text-[8px] font-extrabold px-1.5 py-0.5 rounded shrink-0">
                                    {cantique.category}
                                  </span>
                                </div>
                                <p 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleChoraleClick(cantique.chorale);
                                  }}
                                  className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 hover:underline cursor-pointer font-medium sm:truncate break-all sm:break-normal mt-0.5 sm:mt-1"
                                  title="Voir le profil de la chorale"
                                >
                                  {cantique.chorale}
                                </p>
                              </div>
                              
                              <div className="flex items-center justify-between mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-slate-100 dark:border-slate-800/80">
                                <div className="flex items-center gap-1 min-w-0 flex-1 mr-2" title={cantique.album}>
                                  <Music className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0 group-hover:text-sky-500 transition-colors" />
                                  <span className="text-[10px] text-slate-400 dark:text-slate-400 font-bold sm:truncate break-all sm:break-normal">{cantique.album}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDownloadTrack(cantique);
                                    }}
                                    className={`p-1 rounded-md transition-colors ${downloadedTrackIds.includes(cantique.id) ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'text-slate-400 dark:text-slate-400 hover:text-sky-500'}`}
                                    title={downloadedTrackIds.includes(cantique.id) ? "Disponible hors-ligne (Téléchargé)" : "Télécharger pour écoute hors ligne"}
                                  >
                                    {downloadedTrackIds.includes(cantique.id) ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                                  </button>
                                  {loggedInUser?.type !== 'chorale' && (
                                    <button 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setTrackToAddToPlaylist(cantique);
                                      }}
                                      className="p-1 text-slate-400 dark:text-slate-400 hover:text-sky-500 rounded-md transition-colors"
                                      title="Ajouter à une playlist"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleLikeTrack(cantique.id);
                                    }}
                                    className={`transition-colors p-1 ${likedTracks.includes(cantique.id) ? 'text-rose-500' : 'text-slate-300 dark:text-slate-400 hover:text-rose-400'}`}
                                    title="Aimer"
                                  >
                                    <Heart className="w-3.5 h-3.5 fill-current" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : searchQuery ? (
                  <div className="py-12 text-center bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl">
                    <Music className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                    <h4 className="font-bold text-slate-600 dark:text-slate-300">Aucun cantique trouvé</h4>
                    <p className="text-xs text-slate-400 mt-1">Essayez de modifier vos filtres ou de vider la recherche « {searchQuery} ».</p>
                  </div>
                ) : null}

                {/* Explanatory Info Panels */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="home-info-panels">
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6">
                    <div className="flex gap-4">
                      <div className="w-12 h-12 bg-sky-50 dark:bg-sky-950/40 rounded-xl flex items-center justify-center text-sky-500 shrink-0">
                        <Shield className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800 dark:text-slate-100">Mission d’Église & Validation</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mt-1">
                          HarristeSound respecte les cadres d’organisation de l’Église Harriste. Toute chorale s’enregistrant doit passer par la validation du président de son église locale. Cette rigueur assure l’authenticité théologique des chants diffusés en ligne.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6">
                    <div className="flex gap-4">
                      <div className="w-12 h-12 bg-sky-50 dark:bg-sky-950/40 rounded-xl flex items-center justify-center text-sky-500 shrink-0">
                        <Sparkles className="w-6 h-6 animate-spin-slow" />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800 dark:text-slate-100">Pourquoi l’Option Premium ?</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mt-1">
                          À seulement {TARIF_PREMIUM_AUDITEUR} FCFA / mois, l’auditeur Premium débloque la haute qualité d’écoute et le téléchargement direct. Les fonds soutiennent l’équipement matériel des chorales villageoises et l’hébergement des serveurs HarristeSound.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>



              </div>
            )}

            {/* 2. SEARCH VIEW */}
            {activeView === 'search' && (
              <div className="space-y-6" id="view-search">
                <div>
                  <h3 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Rechercher des cantiques</h3>
                  <p className="text-xs text-slate-400 mt-1">Recherchez vos cantiques par titre, chorale ou album</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {filteredCantiques.map(cantique => {
                    const isCurrent = currentTrack.id === cantique.id;
                    return (
                      <div 
                        key={cantique.id} 
                        className="bg-white dark:bg-slate-900 border border-slate-100/80 dark:border-slate-800/80 rounded-2xl p-3 sm:p-4 shadow-sm hover:shadow-xl hover:shadow-slate-200/50 dark:hover:shadow-black/60 hover:-translate-y-1 sm:hover:-translate-y-1.5 transition-all duration-300 cursor-pointer group relative flex flex-row sm:flex-col gap-3.5 sm:gap-0 justify-between items-center sm:items-stretch"
                        onClick={() => handleTrackSelect(cantique)}
                      >
                        <div className="relative w-14 h-14 sm:w-full sm:aspect-square rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 mb-0 sm:mb-3 shrink-0 shadow-inner">
                          <img src={cantique.image} alt={cantique.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                          <div className="absolute bottom-3 right-3 w-10 h-10 bg-sky-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 hover:scale-105 shadow-lg hidden sm:flex">
                            {isCurrent && isPlaying ? (
                              <Pause className="w-4 h-4 text-white fill-white" />
                            ) : (
                              <Play className="w-4 h-4 text-white fill-white translate-x-0.5" />
                            )}
                          </div>
                          
                          {/* Labels */}
                          <div className="absolute top-2 left-2 flex flex-col gap-1 z-10 hidden sm:block">
                            <span className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm text-slate-800 dark:text-slate-200 text-[9px] font-extrabold px-2 py-0.5 rounded-md shadow-sm border border-slate-100 dark:border-slate-800">
                              {cantique.category}
                            </span>
                          </div>
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-between w-full">
                          <div>
                            <div className="flex items-center justify-between gap-1 sm:block">
                              <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 group-hover:text-[#0EA5E9] transition-colors flex flex-wrap items-center gap-1 min-w-0">
                                <span className="sm:truncate break-all sm:break-normal">{cantique.title}</span>
                                {downloadedTrackIds.includes(cantique.id) && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" title="Disponible hors-ligne" />
                                )}
                              </h4>
                              {/* Mobile Category Badge */}
                              <span className="sm:hidden bg-sky-50 dark:bg-sky-950/40 text-[#0EA5E9] dark:text-sky-400 text-[8px] font-extrabold px-1.5 py-0.5 rounded shrink-0">
                                {cantique.category}
                              </span>
                            </div>
                            <p 
                              onClick={(e) => {
                                e.stopPropagation();
                                handleChoraleClick(cantique.chorale);
                              }}
                              className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 hover:underline cursor-pointer font-medium sm:truncate break-all sm:break-normal mt-0.5"
                              title="Voir le profil de la chorale"
                            >
                              {cantique.chorale}
                            </p>
                          </div>
                          
                          <div className="flex items-center justify-between mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-slate-100 dark:border-slate-800/80" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1 min-w-0 flex-1 mr-2" title={cantique.album}>
                              <Music className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0 group-hover:text-sky-500 transition-colors" />
                              <span className="text-[10px] text-slate-400 dark:text-slate-400 font-bold sm:truncate break-all sm:break-normal">{cantique.album}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button 
                                onClick={() => handleDownloadTrack(cantique)}
                                className={`p-1 rounded-md transition-colors ${downloadedTrackIds.includes(cantique.id) ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'text-slate-400 dark:text-slate-400 hover:text-sky-500'}`}
                                  title={downloadedTrackIds.includes(cantique.id) ? "Disponible hors-ligne (Téléchargé)" : "Télécharger pour écoute hors ligne"}
                              >
                                {downloadedTrackIds.includes(cantique.id) ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                              </button>
                              {loggedInUser?.type !== 'chorale' && (
                                <button 
                                  onClick={() => setTrackToAddToPlaylist(cantique)}
                                  className="p-1 text-slate-400 dark:text-slate-400 hover:text-[#0EA5E9] rounded-md transition-colors"
                                  title="Ajouter à une playlist"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button 
                                onClick={() => toggleLikeTrack(cantique.id)}
                                className={`transition-colors p-1 ${likedTracks.includes(cantique.id) ? 'text-rose-500' : 'text-slate-300 dark:text-slate-400 hover:text-rose-400'}`}
                                title="Aimer"
                              >
                                <Heart className="w-3.5 h-3.5 fill-current" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. LIBRARY VIEW */}
            {activeView === 'library' && (
              <div className="space-y-6" id="view-library">
                {selectedPlaylistId ? (() => {
                  const currentPlaylist = userPlaylists.find(p => p.id === selectedPlaylistId);
                  if (!currentPlaylist) {
                    setSelectedPlaylistId(null);
                    return null;
                  }
                  return (
                    <div className="space-y-6 animate-fade-in" id="playlist-detail-view">
                      {/* Back button */}
                      <button 
                        onClick={() => setSelectedPlaylistId(null)}
                        className="flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors py-1 px-3 bg-white dark:bg-slate-900 rounded-full border border-slate-200 dark:border-slate-800 shadow-xs"
                      >
                        ← Retour à la bibliothèque
                      </button>

                      {/* Playlist Header Card */}
                      <div className="bg-gradient-to-br from-sky-400/10 to-sky-600/5 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 md:p-8 flex flex-col sm:flex-row items-center gap-6">
                        <div className="w-24 h-24 sm:w-32 sm:h-32 bg-sky-500 rounded-2xl flex items-center justify-center text-white text-4xl sm:text-5xl shadow-md shrink-0">
                          {currentPlaylist.id === 'playlist-downloads' ? '📥' : '🎵'}
                        </div>
                        <div className="flex-1 text-center sm:text-left min-w-0">
                          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#0EA5E9] dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 px-2.5 py-1 rounded-md border border-sky-100 dark:border-sky-900/50">
                            {currentPlaylist.id === 'playlist-downloads' ? 'Espace Hors-ligne' : 'Playlist Personnelle'}
                          </span>
                          <h3 className="text-2xl sm:text-4xl font-display font-extrabold text-slate-900 dark:text-white mt-3 truncate">
                            {currentPlaylist.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
                            {currentPlaylist.id === 'playlist-downloads' 
                              ? `Téléchargés pour écoute hors-ligne • ${currentPlaylist.tracks.length} cantiques disponibles`
                              : `Créée par vous • ${currentPlaylist.tracks.length} cantiques sauvegardés`
                            }
                          </p>

                          {/* Control actions */}
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mt-5">
                            <button 
                              onClick={() => handlePlayPlaylist(currentPlaylist)}
                              className="px-6 py-2.5 bg-[#0EA5E9] hover:bg-sky-600 text-white rounded-full font-bold text-xs flex items-center gap-2 shadow-md shadow-sky-100 transition-all active:scale-95"
                            >
                              <Play className="w-4 h-4 fill-white" />
                              <span>Tout écouter</span>
                            </button>
                            {currentPlaylist.id !== 'playlist-downloads' && (
                              <button 
                                onClick={() => handleDeletePlaylist(currentPlaylist.id)}
                                className="p-2 text-rose-500 hover:bg-rose-50 rounded-full border border-rose-100 transition-colors"
                                title="Supprimer la playlist"
                              >
                                <Trash className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Tracks list inside playlist */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
                        <div className="flex justify-between items-center mb-4">
                          <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Liste des cantiques</h4>
                          {currentPlaylist.id !== 'playlist-downloads' && currentPlaylist.tracks.length > 1 && (
                            <span className="text-[10px] font-semibold text-sky-600 bg-sky-50 px-2 py-1 rounded-md animate-pulse">
                              ↕️ Glissez-déposez pour réordonner
                            </span>
                          )}
                        </div>
                        
                        <div className="divide-y divide-slate-100">
                          {currentPlaylist.tracks.map((cantique, idx) => {
                            const isCurrent = currentTrack.id === cantique.id;
                            const isBeingDragged = draggedIndex === idx;
                            const isHoveredOver = dragOverIndex === idx;

                            return (
                              <div 
                                key={cantique.id} 
                                draggable={currentPlaylist.id !== 'playlist-downloads'}
                                onDragStart={(e) => {
                                  setDraggedIndex(idx);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  if (draggedIndex !== null && draggedIndex !== idx) {
                                    setDragOverIndex(idx);
                                  }
                                }}
                                onDragLeave={() => {
                                  if (dragOverIndex === idx) {
                                    setDragOverIndex(null);
                                  }
                                }}
                                onDragEnd={() => {
                                  setDraggedIndex(null);
                                  setDragOverIndex(null);
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  if (draggedIndex !== null && draggedIndex !== idx) {
                                    handleReorderTracks(currentPlaylist.id, draggedIndex, idx);
                                  }
                                  setDraggedIndex(null);
                                  setDragOverIndex(null);
                                }}
                                className={`flex items-center justify-between py-3 px-3 hover:bg-slate-50 rounded-xl transition-all duration-200 group ${
                                  isCurrent ? 'bg-sky-50/50' : ''
                                } ${
                                  isBeingDragged ? 'opacity-40 border-2 border-dashed border-sky-300 scale-98 bg-slate-50/30' : ''
                                } ${
                                  isHoveredOver ? 'bg-sky-50 border-t-2 border-sky-400 scale-[1.01] shadow-xs' : ''
                                } ${
                                  currentPlaylist.id !== 'playlist-downloads' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                                }`}
                                onClick={() => handleTrackSelect(cantique)}
                              >
                                <div className="flex items-center gap-2 md:gap-3 min-w-0">
                                  {currentPlaylist.id !== 'playlist-downloads' && (
                                    <div 
                                      className="text-slate-300 group-hover:text-sky-500 p-0.5 transition-colors shrink-0"
                                      title="Faites glisser pour réordonner"
                                    >
                                      <GripVertical className="w-3.5 h-3.5" />
                                    </div>
                                  )}
                                  <span className="text-xs text-slate-400 font-semibold w-5 text-center group-hover:hidden">
                                    {idx + 1}
                                  </span>
                                  <span className="text-xs text-[#0EA5E9] font-bold w-5 text-center hidden group-hover:block">
                                    ▶
                                  </span>
                                  <div className="min-w-0">
                                    <p className={`text-xs font-semibold truncate flex items-center gap-1.5 ${isCurrent ? 'text-[#0EA5E9]' : 'text-slate-800 dark:text-slate-200'}`}>
                                      <span>{cantique.title}</span>
                                      {downloadedTrackIds.includes(cantique.id) && (
                                        <span className="flex h-1.5 w-1.5 relative shrink-0" title="Disponible hors-ligne">
                                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-[10px] text-slate-400 truncate">
                                      <span 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleChoraleClick(cantique.chorale);
                                        }}
                                        className="hover:text-sky-500 dark:hover:text-sky-400 hover:underline cursor-pointer transition-colors"
                                        title="Voir le profil de la chorale"
                                      >
                                        {cantique.chorale}
                                      </span>{' '}
                                      • {cantique.album}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-4 shrink-0" onClick={(e) => e.stopPropagation()}>
                                  <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                                    {cantique.duration}
                                  </span>
                                  
                                  <div className="flex items-center gap-1">
                                    <button 
                                      onClick={() => addToQueue(cantique)}
                                      className="p-1 text-slate-400 hover:text-sky-500 rounded transition-colors"
                                      title="Ajouter à la file d'attente"
                                    >
                                      <ListPlus className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => handleDownloadTrack(cantique)}
                                      className={`p-1 rounded transition-colors ${downloadedTrackIds.includes(cantique.id) ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'text-slate-400 hover:text-sky-500'}`}
                                      title={downloadedTrackIds.includes(cantique.id) ? "Disponible hors-ligne (Téléchargé)" : "Télécharger pour écoute hors ligne"}
                                    >
                                      {downloadedTrackIds.includes(cantique.id) ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                                    </button>
                                    <button 
                                      onClick={() => handleRemoveTrackFromPlaylist(currentPlaylist.id, cantique.id)}
                                      className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors"
                                      title="Retirer de la playlist"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {currentPlaylist.tracks.length === 0 && (
                            <div className="py-12 text-center">
                              <Music className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Cette playlist est vide.</p>
                              <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                                Rendez-vous sur l'accueil ou recherchez un cantique pour l'ajouter à vos playlists en un clic !
                              </p>
                              <button 
                                onClick={() => setActiveView('home')}
                                className="mt-4 px-4 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-full transition-all"
                              >
                                Découvrir des chants
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })() : (
                  <>
                    <div className="flex justify-between items-center">
                      <div>
                        <h3 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Ma Bibliothèque</h3>
                        <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Vos playlists et cantiques sauvegardés</p>
                      </div>
                      {loggedInUser?.type !== 'chorale' && (
                        <button 
                          onClick={() => setShowPlaylistModal(true)}
                          className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-full font-bold text-xs flex items-center gap-2 shadow-md transition-all"
                        >
                          <PlusCircle className="w-4 h-4" />
                          <span>Créer une playlist</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                      {/* Liked Tracks section */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 bg-rose-500 rounded-xl flex items-center justify-center text-white shadow-md animate-pulse">
                            <Heart className="w-5 h-5 fill-current" />
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-800 dark:text-slate-200">Cantiques aimés</h4>
                            <p className="text-xs text-slate-400 dark:text-slate-400">{likedTracks.length} titres</p>
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800/60 max-h-[380px] overflow-y-auto pr-1">
                          {allActiveCantiques.filter(c => likedTracks.includes(c.id)).map((cantique, idx) => (
                            <div 
                              key={cantique.id} 
                              className="flex items-center justify-between py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-3 rounded-xl group cursor-pointer transition-colors"
                              onClick={() => handleTrackSelect(cantique)}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="text-xs text-slate-400 dark:text-slate-400 font-semibold w-5 text-center">{idx + 1}</span>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate flex items-center gap-1.5">
                                    <span>{cantique.title}</span>
                                    {downloadedTrackIds.includes(cantique.id) && (
                                      <span className="flex h-1.5 w-1.5 relative shrink-0" title="Disponible hors-ligne">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                                      </span>
                                    )}
                                  </p>
                                  <p 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleChoraleClick(cantique.chorale);
                                    }}
                                    className="text-[10px] text-slate-400 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 hover:underline cursor-pointer transition-colors truncate"
                                    title="Voir le profil de la chorale"
                                  >
                                    {cantique.chorale}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-4 shrink-0" onClick={(e) => e.stopPropagation()}>
                                <span className="text-xs text-slate-400 dark:text-slate-400 font-medium hidden sm:inline">{cantique.duration}</span>
                                
                                <div className="flex items-center gap-1.5">
                                  <button 
                                    onClick={() => handleDownloadTrack(cantique)}
                                    className={`p-1 text-slate-400 dark:text-slate-400 rounded transition-colors ${downloadedTrackIds.includes(cantique.id) ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'hover:text-sky-500 dark:hover:text-sky-400'}`}
                                    title={downloadedTrackIds.includes(cantique.id) ? "Disponible hors-ligne (Téléchargé)" : "Télécharger pour écoute hors ligne"}
                                  >
                                    {downloadedTrackIds.includes(cantique.id) ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                                  </button>
                                  {loggedInUser?.type !== 'chorale' && (
                                    <button 
                                      onClick={() => setTrackToAddToPlaylist(cantique)}
                                      className="p-1 text-slate-400 dark:text-slate-400 hover:text-[#0EA5E9] dark:hover:text-[#0EA5E9] rounded transition-colors"
                                      title="Ajouter à une playlist"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button 
                                    onClick={() => toggleLikeTrack(cantique.id)}
                                    className="p-1 text-rose-500 hover:text-rose-600 rounded transition-colors"
                                    title="Retirer des favoris"
                                  >
                                    <Heart className="w-3.5 h-3.5 fill-current" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                          {likedTracks.length === 0 && (
                            <div className="py-12 text-center">
                              <Heart className="w-8 h-8 text-slate-300 dark:text-slate-300 mx-auto mb-2" />
                              <p className="text-xs text-slate-400 dark:text-slate-400">Vous n'avez pas encore aimé de cantiques.</p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Historique d'écoute section */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-sky-500 rounded-xl flex items-center justify-center text-white shadow-md">
                              <History className="w-5 h-5 animate-spin-slow" />
                            </div>
                            <div>
                              <h4 className="font-bold text-slate-800 dark:text-slate-200">Historique d'écoute</h4>
                              <p className="text-xs text-slate-400 dark:text-slate-400">{historyTracks.length} / 50 écoutés</p>
                            </div>
                          </div>
                          {historyTracks.length > 0 && (
                            <button
                              onClick={() => setHistoryTracks([])}
                              className="text-[11px] font-bold text-rose-500 hover:text-rose-600 dark:hover:text-rose-450 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-950/35 transition-colors duration-200 cursor-pointer"
                              title="Effacer tout l'historique"
                            >
                              Effacer
                            </button>
                          )}
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800/60 max-h-[380px] overflow-y-auto pr-1">
                          {historyTracks.map((trackId, idx) => {
                            const cantique = allActiveCantiques.find(c => c.id === trackId);
                            if (!cantique) return null;
                            const isCurrent = currentTrack.id === cantique.id;
                            return (
                              <div 
                                key={`${cantique.id}-history-${idx}`} 
                                className={`flex items-center justify-between py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-3 rounded-xl group cursor-pointer transition-colors ${isCurrent ? 'bg-sky-50/50 dark:bg-sky-950/20' : ''}`}
                                onClick={() => handleTrackSelect(cantique)}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="text-xs text-slate-400 dark:text-slate-400 font-semibold w-5 text-center group-hover:hidden">
                                    {idx + 1}
                                  </span>
                                  <span className="text-xs text-[#0EA5E9] font-bold w-5 text-center hidden group-hover:block">
                                    ▶
                                  </span>
                                  <div className="min-w-0">
                                    <p className={`text-xs font-semibold truncate ${isCurrent ? 'text-[#0EA5E9]' : 'text-slate-800 dark:text-slate-200'}`}>{cantique.title}</p>
                                    <p 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleChoraleClick(cantique.chorale);
                                      }}
                                      className="text-[10px] text-slate-400 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 hover:underline cursor-pointer transition-colors truncate"
                                      title="Voir le profil de la chorale"
                                    >
                                      {cantique.chorale}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-4 shrink-0" onClick={(e) => e.stopPropagation()}>
                                  <span className="text-xs text-slate-400 dark:text-slate-400 font-medium hidden sm:inline">{cantique.duration}</span>
                                  
                                  <div className="flex items-center gap-1.5">
                                    <button 
                                      onClick={() => addToQueue(cantique)}
                                      className="p-1 text-slate-400 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 rounded transition-colors"
                                      title="Ajouter à la file d'attente"
                                    >
                                      <ListPlus className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => handleDownloadTrack(cantique)}
                                      className="p-1 text-slate-400 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 rounded transition-colors"
                                      title="Télécharger pour écoute hors ligne"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                    {loggedInUser?.type !== 'chorale' && (
                                      <button 
                                        onClick={() => setTrackToAddToPlaylist(cantique)}
                                        className="p-1 text-slate-400 dark:text-slate-400 hover:text-[#0EA5E9] dark:hover:text-[#0EA5E9] rounded transition-colors"
                                        title="Ajouter à une playlist"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button 
                                      onClick={() => toggleLikeTrack(cantique.id)}
                                      className={`p-1 transition-colors ${likedTracks.includes(cantique.id) ? 'text-rose-500' : 'text-slate-400 dark:text-slate-400 hover:text-rose-500'}`}
                                      title={likedTracks.includes(cantique.id) ? "Retirer des favoris" : "Aimer"}
                                    >
                                      <Heart className={`w-3.5 h-3.5 ${likedTracks.includes(cantique.id) ? 'fill-current' : ''}`} />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          {historyTracks.length === 0 && (
                            <div className="py-12 text-center">
                              <Clock className="w-8 h-8 text-slate-300 dark:text-slate-300 mx-auto mb-2" />
                              <p className="text-xs text-slate-400 dark:text-slate-400">Aucun cantique écouté récemment.</p>
                              <p className="text-[10px] text-slate-400/80 dark:text-slate-400/80 mt-1 max-w-xs mx-auto">
                                Lancez un cantique depuis l'accueil pour le voir s'ajouter automatiquement ici.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Espace Hors-ligne section */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white shadow-md">
                            <Download className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-800 dark:text-slate-200">Espace Hors-ligne</h4>
                            <p className="text-xs text-slate-400 dark:text-slate-400">{downloadedTrackIds.length} titres</p>
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800/60 max-h-[380px] overflow-y-auto pr-1">
                          {allActiveCantiques.filter(c => downloadedTrackIds.includes(c.id)).map((cantique, idx) => {
                            const isCurrent = currentTrack.id === cantique.id;
                            return (
                              <div 
                                key={cantique.id} 
                                className={`flex items-center justify-between py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-3 rounded-xl group cursor-pointer transition-colors ${isCurrent ? 'bg-sky-50/50 dark:bg-sky-950/20' : ''}`}
                                onClick={() => handleTrackSelect(cantique)}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="text-xs text-slate-400 dark:text-slate-400 font-semibold w-5 text-center">{idx + 1}</span>
                                  <div className="min-w-0">
                                    <p className={`text-xs font-semibold truncate ${isCurrent ? 'text-[#0EA5E9]' : 'text-slate-800 dark:text-slate-200'}`}>
                                      {cantique.title}
                                    </p>
                                    <p 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleChoraleClick(cantique.chorale);
                                      }}
                                      className="text-[10px] text-slate-400 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 hover:underline cursor-pointer transition-colors truncate"
                                      title="Voir le profil de la chorale"
                                    >
                                      {cantique.chorale}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-4 shrink-0" onClick={(e) => e.stopPropagation()}>
                                  <span className="text-xs text-slate-400 dark:text-slate-400 font-medium hidden sm:inline">{cantique.duration}</span>
                                  
                                  <div className="flex items-center gap-1.5">
                                    <button 
                                      onClick={() => handleRemoveDownload(cantique.id)}
                                      className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors"
                                      title="Supprimer du mode hors-ligne"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          {downloadedTrackIds.length === 0 && (
                            <div className="py-12 text-center">
                              <Download className="w-8 h-8 text-slate-300 dark:text-slate-300 mx-auto mb-2 animate-pulse" />
                              <p className="text-xs text-slate-400 dark:text-slate-400">Aucun cantique téléchargé.</p>
                              <p className="text-[10px] text-slate-400/80 dark:text-slate-400/80 mt-1 max-w-xs mx-auto">
                                Activez le Premium et téléchargez vos cantiques préférés pour pouvoir les écouter partout hors-ligne.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* List of playlists */}
                    {loggedInUser?.type !== 'chorale' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="playlists-overview-grid">
                        {userPlaylists.map(playlist => (
                          <div 
                            key={playlist.id} 
                            onClick={() => setSelectedPlaylistId(playlist.id)}
                            className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 hover:border-sky-100 dark:hover:border-sky-900 rounded-2xl p-6 space-y-3 cursor-pointer hover:shadow-md transition-all group"
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <h4 className="font-bold text-slate-800 dark:text-white group-hover:text-[#0EA5E9] dark:group-hover:text-[#0EA5E9] transition-colors flex items-center gap-1.5">
                                  {playlist.id === 'playlist-downloads' ? '📥' : '🎵'} {playlist.name}
                                </h4>
                                <p className="text-xs text-slate-400 dark:text-slate-400">{playlist.tracks.length} cantiques</p>
                              </div>
                              <span className="text-sky-500 text-2xl transition-transform group-hover:scale-110 duration-200">
                                {playlist.id === 'playlist-downloads' ? '📥' : '🎵'}
                              </span>
                            </div>
                            <div className="space-y-1 pt-2 border-t border-slate-50">
                              {playlist.tracks.slice(0, 3).map((track, i) => (
                                <div key={track.id} className="text-[11px] text-slate-600 dark:text-slate-300 flex justify-between">
                                  <span className="truncate">{i+1}. {track.title}</span>
                                  <span className="text-slate-400 shrink-0 ml-2">{track.duration}</span>
                                </div>
                              ))}
                              {playlist.tracks.length > 3 && (
                                <p className="text-[10px] text-[#0EA5E9] font-bold">+ {playlist.tracks.length - 3} de plus...</p>
                              )}
                              {playlist.tracks.length === 0 && (
                                <p className="text-xs text-slate-400 italic">Playlist vide. Cliquez pour l'ouvrir.</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Donations / Contribution History */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 shadow-xs mt-6" id="donation-history-section">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-gradient-to-br from-rose-500 to-pink-500 rounded-xl flex items-center justify-center text-white shadow-md">
                            <Heart className="w-5 h-5 fill-current" />
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-800 dark:text-slate-200">Mes Dons & Soutiens</h4>
                            <p className="text-xs text-slate-400 dark:text-slate-400">Historique de vos contributions généreuses</p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleOpenDonation()}
                          className="px-4 py-2 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white rounded-full font-bold text-xs flex items-center gap-2 shadow-sm transition-all hover:scale-105 active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Faire un Don</span>
                        </button>
                      </div>

                      {donationHistory.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs min-w-[500px]">
                            <thead>
                              <tr className="text-slate-400 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/60 pb-2">
                                <th className="pb-3 font-semibold">Chorale</th>
                                <th className="pb-3 font-semibold">Date</th>
                                <th className="pb-3 font-semibold">Mode de paiement</th>
                                <th className="pb-3 font-semibold text-right">Montant</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50 dark:divide-slate-800/40">
                              {donationHistory.map((donation) => (
                                <tr key={donation.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                                  <td className="py-3.5">
                                    <span 
                                      onClick={() => handleChoraleClick(donation.chorale)}
                                      className="font-bold text-slate-800 dark:text-slate-200 hover:text-[#0EA5E9] cursor-pointer transition-colors"
                                    >
                                      {donation.chorale}
                                    </span>
                                    {donation.message && (
                                      <p className="text-[10px] text-slate-400 italic mt-0.5 max-w-md truncate">
                                        💬 « {donation.message} »
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-3.5 text-slate-500 dark:text-slate-400 font-medium">{donation.date}</td>
                                  <td className="py-3.5">
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-850 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                      {donation.paymentMethod === 'Orange' ? '🧡 Orange Money' :
                                       donation.paymentMethod === 'MTN' ? '💛 MTN MoMo' :
                                       donation.paymentMethod === 'Moov' ? '💚 Moov Money' :
                                       donation.paymentMethod === 'Wave' ? '🌊 Wave' : '💳 Carte Bancaire'}
                                    </span>
                                  </td>
                                  <td className="py-3.5 text-right font-black text-emerald-500 dark:text-emerald-400 font-mono text-xs sm:text-sm">
                                    +{donation.amount.toLocaleString()} FCFA
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="py-10 text-center bg-slate-50/50 dark:bg-slate-950/25 rounded-2xl border border-dashed border-slate-100 dark:border-slate-800/60">
                          <Heart className="w-10 h-10 text-rose-200 dark:text-rose-955/20 mx-auto mb-2 animate-pulse" />
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Aucun don enregistré pour le moment.</p>
                          <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
                            Soutenez vos chorales préférées pour les aider à enregistrer, publier et faire rayonner leurs magnifiques cantiques.
                          </p>
                          <button
                            onClick={() => handleOpenDonation()}
                            className="mt-4 px-5 py-2 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white font-bold text-xs rounded-full transition-all"
                          >
                            Soutenir une chorale maintenant
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 4. INSCRIPTION AUDITEUR (STREAMER) VIEW */}
            {activeView === 'inscription_auditeur' && (
              <div className="max-w-2xl mx-auto" id="view-inscription-streamer">
                
                {/* Header with back button */}
                <div className="flex items-center gap-3 mb-6">
                  <button 
                    onClick={() => setActiveView(previousView || 'home')}
                    className="p-2 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#0EA5E9] dark:hover:text-[#0EA5E9] hover:border-sky-200 dark:hover:border-slate-700 transition-all flex items-center gap-2 text-xs font-bold shadow-xs"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Retour</span>
                  </button>
                  <h3 className="text-sm font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest">
                    Inscription Auditeur
                  </h3>
                </div>
                
                {/* Steps indicator */}
                <div className="flex items-center justify-center gap-4 mb-8">
                  <div className="flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${auditeurRegStep === 'form' ? 'bg-sky-500 text-white' : 'bg-sky-100 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'}`}>1</div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Formulaire</span>
                  </div>
                  
                  {auditeurForm.isPremium ? (
                    <>
                      <div className="w-12 h-px bg-slate-200 dark:bg-slate-800"></div>
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${auditeurRegStep === 'payment_sim' ? 'bg-sky-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>2</div>
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Paiement Mobile Money</span>
                      </div>
                      <div className="w-12 h-px bg-slate-200 dark:bg-slate-800"></div>
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${auditeurRegStep === 'success' ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>3</div>
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Succès</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-12 h-px bg-slate-200 dark:bg-slate-800"></div>
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${auditeurRegStep === 'success' ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>2</div>
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Succès</span>
                      </div>
                    </>
                  )}
                </div>

                {/* Subviews */}
                {auditeurRegStep === 'form' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-8 shadow-xl dark:shadow-none space-y-6">
                    <div className="text-center">
                      <div className="w-14 h-14 bg-sky-50 dark:bg-sky-950/50 text-sky-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
                        <User className="w-6 h-6" />
                      </div>
                      <h3 className="text-2xl font-display font-bold text-slate-900 dark:text-white">S'inscrire comme Auditeur</h3>
                      <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Créez votre compte auditeur gratuit ou premium pour écouter vos chants préférés</p>
                    </div>

                    {/* TWO WAYS FORMULA CHOOSER CARDS */}
                    <div className="space-y-2.5">
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Choisissez votre formule d'inscription</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button
                          type="button"
                          onClick={() => setAuditeurForm(prev => ({ ...prev, isPremium: false }))}
                          className={`p-4 rounded-2xl border text-left transition-all ${!auditeurForm.isPremium ? 'bg-sky-50/50 dark:bg-sky-950/10 border-sky-500 ring-2 ring-sky-500/10' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-350 dark:hover:border-slate-700'}`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Option Standard</span>
                            {!auditeurForm.isPremium && <Check className="w-4 h-4 text-sky-500 font-bold" />}
                          </div>
                          <p className="text-lg font-display font-black text-slate-800 dark:text-white mt-1">Compte Gratuit</p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-400 mt-1 leading-relaxed">Écoute standard des cantiques, création de playlists illimitées. Possibilité d'évoluer en Premium plus tard.</p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setAuditeurForm(prev => ({ ...prev, isPremium: true }))}
                          className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden ${auditeurForm.isPremium ? 'bg-amber-50/30 dark:bg-amber-955/5 border-amber-500 ring-2 ring-amber-500/10' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-350 dark:hover:border-slate-700'}`}
                        >
                          <div className="absolute top-0 right-0 bg-amber-500 text-white text-[8px] font-extrabold px-2 py-0.5 rounded-bl-lg">
                            RECOMMANDÉ
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Option Premium</span>
                            {auditeurForm.isPremium && <Sparkles className="w-4 h-4 text-amber-500 animate-bounce" />}
                          </div>
                          <p className="text-lg font-display font-black text-amber-600 dark:text-amber-400 mt-1">{TARIF_PREMIUM_AUDITEUR} FCFA <span className="text-xs font-normal text-slate-400 dark:text-slate-400">/ mois</span></p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-400 mt-1 leading-relaxed">Qualité HD audio illimitée, écoute hors ligne des cantiques (sans connexion), et soutien aux chorales villageoises d'Afrique de l'Ouest.</p>
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handleAuditeurSubmit} className="space-y-4" id="form-inscription-streamer">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Nom <span className="text-red-500">*</span></label>
                          <input 
                            type="text" 
                            required 
                            placeholder="Ex: Kouassi"
                            value={auditeurForm.nom}
                            onChange={(e) => setAuditeurForm({ ...auditeurForm, nom: e.target.value })}
                            className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Prénom <span className="text-red-500">*</span></label>
                          <input 
                            type="text" 
                            required 
                            placeholder="Ex: Jean"
                            value={auditeurForm.prenom}
                            onChange={(e) => setAuditeurForm({ ...auditeurForm, prenom: e.target.value })}
                            className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Numéro de téléphone ou Email <span className="text-red-500">*</span></label>
                        <input 
                          type="text" 
                          required 
                          placeholder="0707070707 ou jean.k@gmail.com"
                          value={auditeurForm.emailOrPhone}
                          onChange={(e) => setAuditeurForm({ ...auditeurForm, emailOrPhone: e.target.value })}
                          className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Pays <span className="text-red-500">*</span></label>
                          <select
                            value={auditeurForm.pays}
                            onChange={(e) => setAuditeurForm({ ...auditeurForm, pays: e.target.value })}
                            className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                          >
                            <option value="Côte d’Ivoire" className="bg-white dark:bg-slate-800">Côte d’Ivoire</option>
                            <option value="Ghana" className="bg-white dark:bg-slate-800">Ghana</option>
                            <option value="Togo" className="bg-white dark:bg-slate-800">Togo</option>
                            <option value="Bénin" className="bg-white dark:bg-slate-800">Bénin</option>
                            <option value="France" className="bg-white dark:bg-slate-800">France</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Ville (Facultatif)</label>
                          <input 
                            type="text" 
                            placeholder="Ex: Abidjan"
                            value={auditeurForm.ville}
                            onChange={(e) => setAuditeurForm({ ...auditeurForm, ville: e.target.value })}
                            className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Mot de passe <span className="text-red-500">*</span></label>
                        <input 
                          type="password" 
                          required 
                          placeholder="Saisissez un mot de passe robuste"
                          value={auditeurForm.password}
                          onChange={(e) => setAuditeurForm({ ...auditeurForm, password: e.target.value })}
                          className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                        />
                      </div>

                      {auditeurForm.isPremium && (
                        <div className="p-4 bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-3">
                          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400">Sélectionnez votre moyen de paiement Mobile Money</label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {['Orange', 'MTN', 'Moov', 'Wave'].map(provider => (
                              <button
                                key={provider}
                                type="button"
                                onClick={() => setAuditeurForm({ ...auditeurForm, paymentMethod: provider })}
                                className={`py-2 text-xs font-bold border rounded-xl transition-all ${auditeurForm.paymentMethod === provider ? 'bg-sky-500 text-white border-sky-500' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                              >
                                {provider}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <button 
                        type="submit"
                        className="w-full py-3 bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-xl text-sm transition-all shadow-md shadow-sky-100 dark:shadow-none flex items-center justify-center gap-2"
                        id="submit-streamer-registration"
                      >
                        <span>Créer mon Compte {auditeurForm.isPremium ? 'Premium' : 'Gratuit'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )}

                {auditeurRegStep === 'transmitting' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-12 text-center shadow-xl dark:shadow-none space-y-4">
                    <div className="w-16 h-16 bg-sky-50 dark:bg-sky-950/40 text-sky-500 rounded-2xl flex items-center justify-center mx-auto animate-spin">
                      <RefreshCw className="w-8 h-8 animate-spin" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Création de votre compte...</h3>
                    <p className="text-xs text-slate-400 dark:text-slate-400">Nous configurons votre espace auditeur personnalisé.</p>
                  </div>
                )}

                {auditeurRegStep === 'payment_sim' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-8 shadow-xl dark:shadow-none space-y-6 text-center">
                    <div className="w-16 h-16 bg-sky-50 dark:bg-sky-950/40 text-sky-500 rounded-2xl flex items-center justify-center mx-auto animate-bounce">
                      <CreditCard className="w-8 h-8" />
                    </div>
                    <div>
                      <h3 className="text-xl font-display font-bold text-slate-900 dark:text-white">Simulation de Transaction Mobile Money</h3>
                      <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Veuillez accepter la demande de prélèvement sur votre terminal mobile.</p>
                    </div>

                    <div className="p-6 bg-slate-50 dark:bg-slate-850 rounded-2xl max-w-sm mx-auto space-y-3 text-left">
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-slate-400 dark:text-slate-400">Opérateur :</span>
                        <span className="text-sky-600 dark:text-sky-400">{auditeurForm.paymentMethod}</span>
                      </div>
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-slate-400 dark:text-slate-400">Montant :</span>
                        <span className="text-slate-800 dark:text-slate-200">{TARIF_PREMIUM_AUDITEUR} FCFA / mois</span>
                      </div>
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-slate-400 dark:text-slate-400">Cible :</span>
                        <span className="text-slate-800 dark:text-slate-200">Compte Premium HarristeSound</span>
                      </div>
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-slate-400 dark:text-slate-400">Numéro saisi :</span>
                        <span className="text-slate-600 dark:text-slate-300 font-mono">{paymentPhone || "Non spécifié"}</span>
                      </div>
                    </div>

                    {/* Progress bar simulation */}
                    <div className="max-w-sm mx-auto space-y-2">
                      <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2">
                        <div className="bg-sky-500 h-2 rounded-full transition-all duration-300" style={{ width: `${paymentProgress}%` }}></div>
                      </div>
                      <p className="text-[10px] text-slate-400 dark:text-slate-400 font-bold flex items-center justify-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin text-sky-500" />
                        <span>Statut : {paymentProgress < 100 ? "Validation du paiement en cours..." : "Paiement Validé avec succès !"}</span>
                      </p>
                    </div>
                  </div>
                )}

                {auditeurRegStep === 'success' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-8 shadow-xl dark:shadow-none space-y-6 text-center">
                    <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-md">
                      <CheckCircle className="w-8 h-8" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Bienvenue sur HarristeSound !</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto">
                        Votre compte auditeur **{auditeurForm.isPremium ? `Premium (${TARIF_PREMIUM_AUDITEUR} FCFA)` : 'Gratuit'}** est désormais entièrement configuré et actif. Vous pouvez dès à présent écouter tous les cantiques sans restriction.
                      </p>
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-850 rounded-2xl max-w-sm mx-auto">
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">Identifiant d’accès :</p>
                      <p className="text-sm font-bold text-sky-600 dark:text-sky-400 font-mono mt-1">{auditeurForm.emailOrPhone}</p>
                    </div>

                    <button 
                      onClick={() => setActiveView('home')}
                      className="px-6 py-2.5 bg-sky-500 hover:bg-sky-600 text-white rounded-full font-bold text-xs shadow-md dark:shadow-none transition-all"
                    >
                      Aller à la page d'accueil
                    </button>
                  </div>
                )}

              </div>
            )}

            {/* 5. INSCRIPTION CHORALE VIEW */}
            {activeView === 'inscription_chorale' && (
              <div className="max-w-2xl mx-auto" id="view-inscription-chorale">
                
                {/* Header with back button */}
                <div className="flex items-center gap-3 mb-6">
                  <button 
                    onClick={() => setActiveView(previousView || 'home')}
                    className="p-2 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl text-slate-600 dark:text-slate-300 hover:text-emerald-500 dark:hover:text-emerald-400 hover:border-emerald-200 dark:hover:border-slate-700 transition-all flex items-center gap-2 text-xs font-bold shadow-xs"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Retour</span>
                  </button>
                  <h3 className="text-sm font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest">
                    Inscription Chorale
                  </h3>
                </div>
                
                {/* Steps indicator */}
                <div className="flex flex-wrap items-center justify-center gap-3 mb-8">
                  <div className="flex items-center gap-1.5">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${choraleRegStep === 'form' ? 'bg-sky-500 text-white' : 'bg-sky-100 dark:bg-sky-950/45 text-sky-700 dark:text-sky-300'}`}>1</div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Formulaire</span>
                  </div>
                  <div className="w-6 h-px bg-slate-200 dark:bg-slate-800"></div>
                  <div className="flex items-center gap-1.5">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${choraleRegStep === 'transmitted' ? 'bg-sky-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>2</div>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Transmis</span>
                  </div>
                  <div className="w-6 h-px bg-slate-200 dark:bg-slate-800"></div>
                  <div className="flex items-center gap-1.5">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${choraleRegStep === 'president_validation_sim' || choraleRegStep === 'payment_sim' ? 'bg-sky-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>3</div>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Validation & Frais</span>
                  </div>
                  <div className="w-6 h-px bg-slate-200 dark:bg-slate-800"></div>
                  <div className="flex items-center gap-1.5">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${choraleRegStep === 'success' ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>4</div>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Espace Prêt</span>
                  </div>
                </div>

                {/* Subviews */}
                {choraleRegStep === 'form' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-8 shadow-xl dark:shadow-none space-y-6">
                    <div className="text-center">
                      <div className="w-14 h-14 bg-gradient-to-tr from-emerald-400 to-teal-500 text-white rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-md shadow-emerald-100 dark:shadow-none">
                        <Building className="w-6 h-6 animate-pulse" />
                      </div>
                      <h3 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Inscription de votre Chorale</h3>
                      <p className="text-xs text-slate-400 dark:text-slate-400 mt-1 max-w-md mx-auto">
                        Créez un espace de diffusion officiel pour partager vos cantiques sacrés avec la communauté Harriste mondiale.
                      </p>
                    </div>

                    <form onSubmit={handleChoraleSubmit} className="space-y-6" id="form-inscription-chorale">
                      
                      {/* Section 1: Informations de l'Église */}
                      <div className="bg-slate-50/50 dark:bg-slate-950/30 p-5 rounded-2xl border border-slate-100 dark:border-slate-850 space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                          <Building className="w-4 h-4 text-emerald-500" />
                          <h4 className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">1. Identité de l'Église & Chorale</h4>
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                              <span>Nom de la Chorale</span>
                              <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                <Music className="w-4 h-4" />
                              </span>
                              <input 
                                type="text" 
                                required 
                                placeholder="Ex: Chorale Messagers de Grâce"
                                value={choraleForm.nomChorale}
                                onChange={(e) => setChoraleForm({ ...choraleForm, nomChorale: e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                              <span>Église de Rattachement</span>
                              <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                <Building className="w-4 h-4" />
                              </span>
                              <input 
                                type="text" 
                                required 
                                placeholder="Ex: Église Sinaï de Bregbo"
                                value={choraleForm.nomEglise}
                                onChange={(e) => setChoraleForm({ ...choraleForm, nomEglise: e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                              <span>Ville / Village</span>
                              <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                <MapPin className="w-4 h-4" />
                              </span>
                              <input 
                                type="text" 
                                required
                                placeholder="Ex: Bregbo (Bingerville)"
                                value={choraleForm.ville}
                                onChange={(e) => setChoraleForm({ ...choraleForm, ville: e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                              Date d'Établissement / Création (optionnelle)
                            </label>
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                <Calendar className="w-4 h-4" />
                              </span>
                              <input 
                                type="text" 
                                placeholder="Ex: Décembre 1982 ou 1982"
                                value={choraleForm.dateCreation}
                                onChange={(e) => setChoraleForm({ ...choraleForm, dateCreation: e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Section 2: Les Responsables */}
                      <div className="bg-slate-50/50 dark:bg-slate-950/30 p-5 rounded-2xl border border-slate-100 dark:border-slate-850 space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                          <Users className="w-4 h-4 text-emerald-500" />
                          <h4 className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">2. Dirigeants de l'Église & Chorale</h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                              <span>Nom du Président de l’Église <span className="text-red-500">*</span></span>
                            </label>
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                <User className="w-4 h-4" />
                              </span>
                              <input 
                                type="text" 
                                required 
                                placeholder="Nom du Président de l'Église"
                                value={choraleForm.nomPresidentEglise}
                                onChange={(e) => setChoraleForm({ ...choraleForm, nomPresidentEglise: e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
                              />
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-400 mt-1 block">Le président officiel de l'église locale (et non de la chorale).</span>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                              <span>Nom du Maître de Chœur <span className="text-red-500">*</span></span>
                            </label>
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                <Music className="w-4 h-4" />
                              </span>
                              <input 
                                type="text" 
                                required 
                                placeholder="Nom du Maître de Chœur responsable"
                                value={choraleForm.nomMaitreChoeur}
                                onChange={(e) => setChoraleForm({ ...choraleForm, nomMaitreChoeur: e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
                              />
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-400 mt-1 block">Le directeur de chant/musical de la chorale.</span>
                          </div>
                        </div>
                      </div>

                      {/* Section 3: Contact de l'Église / Chorale */}
                      <div className="bg-slate-50/50 dark:bg-slate-950/30 p-5 rounded-2xl border border-slate-100 dark:border-slate-850 space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                          <Phone className="w-4 h-4 text-emerald-500" />
                          <h4 className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">3. Coordonnées de Contact</h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                              <span>Numéro de Téléphone du Président de l'Église <span className="text-red-500">*</span></span>
                            </label>
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                <Phone className="w-4 h-4" />
                              </span>
                              <input 
                                type="tel" 
                                required 
                                placeholder="Ex: 05 06 07 08 09"
                                value={choraleForm.telephone}
                                onChange={(e) => setChoraleForm({ ...choraleForm, telephone: e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
                              />
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-400 mt-1 block">Ce numéro doit obligatoirement être celui du président de l'église pour la validation officielle.</span>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                              Adresse E-mail
                            </label>
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                <Mail className="w-4 h-4" />
                              </span>
                              <input 
                                type="email" 
                                placeholder="Ex: secretariat.eglise@gmail.com"
                                value={choraleForm.email}
                                onChange={(e) => setChoraleForm({ ...choraleForm, email: e.target.value })}
                                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Section 4: Présentation */}
                      <div className="bg-slate-50/50 dark:bg-slate-950/30 p-5 rounded-2xl border border-slate-100 dark:border-slate-850 space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                          <FileText className="w-4 h-4 text-emerald-500" />
                          <h4 className="text-xs font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">4. Présentation (optionnelle)</h4>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                            Description ou Histoire de la Chorale / Église
                          </label>
                          <textarea 
                            rows={3}
                            placeholder="Partagez l'histoire de votre chorale, vos objectifs ou votre église..."
                            value={choraleForm.description}
                            onChange={(e) => setChoraleForm({ ...choraleForm, description: e.target.value })}
                            className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs resize-none"
                          />
                        </div>
                      </div>

                      {/* Info Frais d'activation */}
                      <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-2xl flex items-start gap-3">
                        <span className="text-xl">💳</span>
                        <div>
                          <h5 className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Frais d'activation unique</h5>
                          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5 leading-relaxed">
                            Afin de valider la légitimité de l'espace de votre église locale, des frais d'inscription uniques de <strong>800 FCFA</strong> (par Mobile Money) sont requis. Votre console de publication sera ensuite active à vie.
                          </p>
                        </div>
                      </div>

                      <button 
                        type="submit"
                        className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold rounded-2xl text-sm transition-all shadow-lg shadow-emerald-100 dark:shadow-none flex items-center justify-center gap-2 transform hover:-translate-y-0.5 active:translate-y-0"
                        id="submit-chorale-registration"
                      >
                        <span>Créer notre Espace Chorale</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <div className="text-center mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Espace déjà créé ?{' '}
                          <button 
                            type="button"
                            onClick={() => setShowLoginModal(true)}
                            className="font-bold text-emerald-500 hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-300 transition-colors"
                          >
                            Se connecter à mon compte
                          </button>
                        </p>
                      </div>
                    </form>
                  </div>
                )}

                {/* Transmitting loader */}
                {choraleRegStep === 'transmitting' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-12 text-center shadow-xl dark:shadow-none space-y-4">
                    <div className="w-16 h-16 bg-sky-50 dark:bg-sky-950/40 text-sky-500 rounded-2xl flex items-center justify-center mx-auto animate-spin">
                      <RefreshCw className="w-8 h-8" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Transmission sécurisée...</h3>
                    <p className="text-xs text-slate-400 dark:text-slate-400">Nous transmettons le dossier de votre chorale à notre base de données.</p>
                  </div>
                )}

                {/* CHORALE TRANSMITTED - WAITING FOR ADMIN APPROVAL */}
                {choraleRegStep === 'transmitted' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-8 shadow-xl dark:shadow-none space-y-6 text-center">
                    <div className="w-16 h-16 bg-sky-50 dark:bg-sky-950/40 text-sky-500 rounded-full flex items-center justify-center mx-auto shadow-sm">
                      <Info className="w-8 h-8 text-sky-500" />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-2xl font-display font-extrabold text-slate-900 dark:text-white">Demande enregistrée !</h3>
                      <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 italic px-4 py-3 bg-sky-50 dark:bg-sky-950/30 rounded-xl border border-sky-100 dark:border-sky-900/30 max-w-md mx-auto leading-relaxed">
                        Votre inscription pour « {choraleForm.nomChorale || "votre chorale"} » a été transmise. L'administrateur peut valider votre dossier depuis la console admin, ou vous pouvez débloquer votre Espace immédiatement ci-dessous.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          const targetName = choraleForm.nomChorale || "Chorale";
                          setPendingChorales(prev => prev.map(c => c.nomChorale === targetName ? { ...c, status: 'approved' as const } : c));
                          setChoralePaymentProgress(0);
                          setChoraleRegStep('payment_sim');
                          showToast("⚡ Dossier validé ! Procédez à l'activation de votre Espace.", "success");
                        }}
                        className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-xl text-xs transition-all shadow-md flex items-center gap-2"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>⚡ Valider & Activer mon Espace maintenant</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const targetName = choraleForm.nomChorale;
                          const isApprovedLocally = pendingChorales.some(c => c.nomChorale === targetName && c.status === 'approved');
                          let isRemoteActive = false;
                          try {
                            const profiles = await getFirestoreChoraleProfiles();
                            if ((profiles[targetName] as any)?.status === 'active') {
                              isRemoteActive = true;
                            }
                          } catch (e) {}

                          if (isApprovedLocally || isRemoteActive) {
                            setChoraleRegStep('payment_sim');
                            showToast("🎉 Félicitations ! Votre inscription a été validée.", "success");
                          } else {
                            showToast("⏳ Votre demande est toujours en cours d'examen par l'administrateur.", "info");
                          }
                        }}
                        className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs transition-colors flex items-center gap-2"
                      >
                        <RefreshCw className="w-4 h-4 animate-spin-slow" />
                        <span>Vérifier le statut admin</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Simulated Chorale Payment (800 FCFA Mobile Money) */}
                {choraleRegStep === 'payment_sim' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-8 shadow-xl dark:shadow-none space-y-6">
                    <div className="text-center">
                      <div className="w-14 h-14 bg-sky-50 dark:bg-sky-950/40 text-sky-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
                        <CreditCard className="w-6 h-6" />
                      </div>
                      <h3 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Activation de l'Espace de Diffusion</h3>
                      <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Frais de dossier unique de **800 FCFA** par Mobile Money pour l'activation définitive de l'espace chorale à vie.</p>
                    </div>

                    {choralePaymentProgress === 0 ? (
                      <form onSubmit={handleChoralePaymentSubmit} className="space-y-4">
                        <div className="p-4 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400">Moyen de paiement Mobile Money</label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {['Orange', 'MTN', 'Moov', 'Wave'].map(provider => (
                              <button
                                key={provider}
                                type="button"
                                onClick={() => setChoralePaymentMethod(provider as any)}
                                className={`py-2 text-xs font-bold border rounded-xl transition-all ${choralePaymentMethod === provider ? 'bg-sky-500 text-white border-sky-500' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                              >
                                {provider}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Saisissez votre numéro Mobile Money <span className="text-red-500">*</span></label>
                          <input 
                            type="tel" 
                            required 
                            placeholder="07 00 00 00 00"
                            value={choralePaymentPhone}
                            onChange={(e) => setChoralePaymentPhone(e.target.value)}
                            className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                          />
                        </div>

                        <div className="p-4 bg-sky-50 dark:bg-sky-950/30 text-sky-950 dark:text-sky-350 rounded-2xl text-xs space-y-1 border border-sky-100 dark:border-sky-900/30">
                          <p className="font-bold">Détail du règlement :</p>
                          <p>• Activation définitive à vie : **800 FCFA**</p>
                          <p>• Aucune commission ultérieure sur les téléchargements</p>
                        </div>

                        <button 
                          type="submit"
                          className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-xl text-sm transition-all shadow-md shadow-emerald-100 dark:shadow-none flex items-center justify-center gap-1.5"
                        >
                          <span>Simuler le paiement de 800 FCFA ({choralePaymentMethod})</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>

                        <button 
                          type="button"
                          onClick={() => executeChoraleActivation()}
                          className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                          <span>Activer immédiatement sans attente (Mode Express)</span>
                        </button>
                      </form>
                    ) : (
                      <div className="text-center space-y-6">
                        <div className="max-w-sm mx-auto space-y-3 text-left p-4 bg-slate-50 dark:bg-slate-850 rounded-xl">
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-slate-400 dark:text-slate-400">Opérateur :</span>
                            <span className="text-sky-600 dark:text-sky-400">{choralePaymentMethod}</span>
                          </div>
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-slate-400 dark:text-slate-400">Montant unique :</span>
                            <span className="text-slate-800 dark:text-slate-200">800 FCFA</span>
                          </div>
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-slate-400 dark:text-slate-400">Numéro :</span>
                            <span className="text-slate-600 dark:text-slate-300 font-mono">{choralePaymentPhone || '0700000000'}</span>
                          </div>
                        </div>

                        <div className="max-w-sm mx-auto space-y-3">
                          <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                            <div className="bg-gradient-to-r from-sky-500 to-emerald-500 h-full transition-all duration-500" style={{ width: `${choralePaymentProgress}%` }}></div>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold flex items-center justify-center gap-1.5">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-500" />
                            <span>Statut : {choralePaymentProgress < 100 ? "Traitement du règlement Mobile Money..." : "Espace Chorale validé !"}</span>
                          </p>

                          <button
                            type="button"
                            onClick={() => executeChoraleActivation()}
                            className="w-full mt-4 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2"
                          >
                            <Sparkles className="w-4 h-4 text-amber-300" />
                            <span>Entrer dans mon Espace Chorale maintenant</span>
                          </button>
                        </div>
                      </div>
                    )}

                  </div>
                )}

                {choraleRegStep === 'success' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-8 shadow-xl dark:shadow-none space-y-6 text-center">
                    <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-md">
                      <CheckCircle className="w-8 h-8 animate-bounce" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Espace Chorale activé !</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto">
                        Félicitations à la chorale **{choraleForm.nomChorale || "Membre Harriste"}** ! Votre espace de diffusion à vie est désormais actif. Vous disposez d’une console privée pour publier vos cantiques.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto pt-4">
                      <button 
                        onClick={() => setActiveView('chorale_space')}
                        className="px-4 py-3 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-all shadow-sm w-full"
                      >
                        Accéder à la console Chorale
                      </button>
                      <button 
                        onClick={() => setActiveView('home')}
                        className="px-4 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all w-full"
                      >
                        Aller à l'accueil
                      </button>
                    </div>
                  </div>
                )}

              </div>
            )}

            {/* 6. CHORALE SPACE / CONSOLE */}
            {activeView === 'chorale_space' && (
              <div className="space-y-6" id="view-chorale-space">
                <div className="bg-gradient-to-r from-emerald-400 to-teal-500 text-white rounded-3xl p-6 shadow-md flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                    <span className="bg-emerald-300/30 text-white text-[9px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-full border border-white/10">
                      Espace Publication Chorale Harriste
                    </span>
                    <h3 className="text-2xl font-display font-bold mt-2">{loggedInUser?.name || choraleForm.nomChorale || "Chorale Partenaire"}</h3>
                    <p className="text-xs text-emerald-50 mt-1">Gerez vos cantiques officiels et suivez l'audimat en Côte d'Ivoire.</p>
                  </div>
                  <button 
                    onClick={() => setShowHymnUploadModal(true)}
                    className="px-4 py-2.5 bg-white text-emerald-600 hover:bg-emerald-50 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all shrink-0 w-full sm:w-auto justify-center"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Publier un nouveau cantique</span>
                  </button>
                </div>

                {/* Sub-tabs Navigation */}
                <div className="flex p-1 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-100 dark:border-slate-800/80 max-w-full overflow-x-auto no-scrollbar whitespace-nowrap gap-1">
                  <button
                    onClick={() => setChoraleSpaceSubTab('cantiques')}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all duration-200 focus:outline-none focus:ring-0 ${
                      choraleSpaceSubTab === 'cantiques'
                        ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100/50 dark:hover:bg-slate-850/50'
                    }`}
                  >
                    <Music className="w-4 h-4 text-emerald-500" />
                    <span>Nos Cantiques & Stats</span>
                  </button>
                  <button
                    onClick={() => setChoraleSpaceSubTab('albums')}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all duration-200 focus:outline-none focus:ring-0 ${
                      choraleSpaceSubTab === 'albums'
                        ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100/50 dark:hover:bg-slate-850/50'
                    }`}
                  >
                    <ListMusic className="w-4 h-4 text-sky-500" />
                    <span>Nos Albums</span>
                  </button>
                  <button
                    onClick={() => setChoraleSpaceSubTab('profil')}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all duration-200 focus:outline-none focus:ring-0 ${
                      choraleSpaceSubTab === 'profil'
                        ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100/50 dark:hover:bg-slate-850/50'
                    }`}
                  >
                    <Building className="w-4 h-4 text-amber-500" />
                    <span>Profil Public</span>
                  </button>
                  <button
                    onClick={() => setChoraleSpaceSubTab('gains_retraits')}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all duration-200 focus:outline-none focus:ring-0 ${
                      choraleSpaceSubTab === 'gains_retraits'
                        ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100/50 dark:hover:bg-slate-850/50'
                    }`}
                  >
                    <Coins className="w-4 h-4 text-[#0EA5E9]" />
                    <span>💰 Gains & Retraits</span>
                  </button>
                </div>

                {choraleSpaceSubTab === 'cantiques' && (
                  <>
                    {/* Stats overview */}
                    {(() => {
                      const currentChoraleName = loggedInUser?.name || choraleForm.nomChorale || "";
                      const choraleTracks = allActiveCantiques.filter(c => normalizeChoraleName(c.chorale) === normalizeChoraleName(currentChoraleName));
                      const totalPlays = choraleTracks.reduce((sum, t) => sum + (playCounts[t.id] || 0), 0);
                      const prorataGains = calculateChoraleProrata(currentChoraleName);
                      const choraleDonations = donationHistory.filter(d => normalizeChoraleName(d.chorale) === normalizeChoraleName(currentChoraleName));
                      const totalDonationsAmount = choraleDonations.reduce((sum, d) => sum + Number(d.amount), 0);
                      const donationsGains = totalDonationsAmount * 0.90;
                      const totalGains = prorataGains + donationsGains;

                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 space-y-1">
                            <p className="text-xs font-bold text-slate-400 uppercase">Écoutes qualifiées (&gt; 30s)</p>
                            <p className="text-2xl font-display font-extrabold text-slate-800 dark:text-white font-mono">
                              {totalPlays.toLocaleString()}
                            </p>
                            <p className="text-[10px] text-emerald-500 font-bold">Incrémentation &gt; 30s</p>
                          </div>
                          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 space-y-1">
                            <p className="text-xs font-bold text-slate-400 uppercase">Cantiques publiés</p>
                            <p className="text-2xl font-display font-extrabold text-slate-800 dark:text-white font-mono">
                              {choraleTracks.length}
                            </p>
                            <p className="text-[10px] text-slate-400 font-bold">Catalogue actif</p>
                          </div>
                          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 space-y-1">
                            <p className="text-xs font-bold text-slate-400 uppercase">Estimation des Gains</p>
                            <p className="text-2xl font-display font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                              {totalGains.toLocaleString()} <span className="text-xs font-bold font-sans">FCFA</span>
                            </p>
                            <p className="text-[10px] text-sky-500 font-bold">Prorata 70% + Dons 90%</p>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Published Cantiques table */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6">
                      <h4 className="font-bold text-slate-800 dark:text-white mb-4">Vos Cantiques enregistrés</h4>
                      
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {/* Filter to show only chorale's tracks */}
                        {allActiveCantiques
                          .filter(c => normalizeChoraleName(c.chorale) === normalizeChoraleName(loggedInUser?.name || choraleForm.nomChorale || ""))
                          .map((cantique, index) => (
                            <div key={cantique.id} className="flex items-center justify-between py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-3 rounded-lg">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold text-slate-400 w-5">{index + 1}</span>
                                <div>
                                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{cantique.title}</p>
                                  <p className="text-[10px] text-slate-400">{cantique.album} ({cantique.year})</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-4">
                                <span className="bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400 text-[10px] font-bold px-2 py-0.5 rounded border border-sky-100 dark:border-sky-900/50">
                                  {cantique.category}
                                </span>
                                <span className="text-xs text-slate-400 font-medium">{cantique.duration}</span>
                                <button 
                                  onClick={() => handleTrackSelect(cantique)}
                                  className="text-[#0EA5E9] hover:text-sky-600 font-bold text-xs"
                                >
                                  Écouter
                                </button>
                                {/* Deletable since it belongs to this chorale */}
                                <button 
                                  onClick={() => handleDeleteHymn(cantique.id)}
                                  className="text-rose-500 hover:text-rose-650 font-bold text-xs flex items-center gap-1 ml-2"
                                  title="Supprimer ce cantique définitivement"
                                >
                                  <Trash className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Supprimer</span>
                                </button>
                              </div>
                            </div>
                        ))}
                        {allActiveCantiques.filter(c => normalizeChoraleName(c.chorale) === normalizeChoraleName(loggedInUser?.name || choraleForm.nomChorale || "")).length === 0 && (
                          <div className="text-center py-8">
                            <p className="text-xs text-slate-400">Aucun cantique publié pour le moment.</p>
                            <button 
                              onClick={() => setShowHymnUploadModal(true)}
                              className="mt-3 px-4 py-1.5 bg-emerald-500 text-white rounded-lg text-xs font-semibold hover:bg-emerald-600"
                            >
                              Publier le premier titre
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {choraleSpaceSubTab === 'albums' && (
                  <div className="space-y-6 animate-fade-in">
                    {/* Header with create album button */}
                    <div className="flex justify-between items-center bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
                      <div>
                        <h4 className="font-bold text-slate-800 dark:text-white text-base">Gérer les Albums de la Chorale</h4>
                        <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">
                          Créez des albums thématiques. Chaque album doit contenir au moins 5 cantiques pour être conforme et complet.
                        </p>
                      </div>
                      <button 
                        onClick={() => setShowAlbumCreateModal(true)}
                        className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all shrink-0"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>Créer un Album</span>
                      </button>
                    </div>

                    {/* Albums list */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                      {albums
                        .filter(a => normalizeChoraleName(a.chorale) === normalizeChoraleName(loggedInUser?.name || choraleForm.nomChorale || ""))
                        .map(album => {
                          const albumTracks = allActiveCantiques.filter(
                            c => c.albumId === album.id || (normalizeChoraleName(c.chorale) === normalizeChoraleName(album.chorale) && c.album.toLowerCase() === album.name.toLowerCase())
                          );
                          const isComplete = albumTracks.length >= 5;
                          const isPublished = album.isPublished === true;

                          return (
                            <div key={album.id} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                              <div className="space-y-3">
                                {/* Album Art */}
                                <div className="aspect-square w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shadow-inner relative">
                                  <img src={album.image} alt={album.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                  
                                   {/* Badges in Top Corners */}
                                  <div className="absolute top-2 left-2 flex flex-col gap-1">
                                    {isPublished ? (
                                      <span className="bg-emerald-600/90 backdrop-blur-xs text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-md shadow-xs border border-white/10 flex items-center gap-1">
                                        <Globe className="w-2.5 h-2.5" />
                                        <span>Publié</span>
                                      </span>
                                    ) : (
                                      <span className="bg-slate-600/90 backdrop-blur-xs text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-md shadow-xs border border-white/10 flex items-center gap-1">
                                        <FileText className="w-2.5 h-2.5" />
                                        <span>Brouillon</span>
                                      </span>
                                    )}
                                  </div>

                                  <div className="absolute top-2 right-2">
                                    {isComplete ? (
                                      <span className="bg-emerald-500/95 backdrop-blur-sm text-white text-[9px] font-extrabold px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                                        <Check className="w-3 h-3" />
                                        <span>Album complet</span>
                                      </span>
                                    ) : (
                                      <span className="bg-amber-500/95 backdrop-blur-sm text-white text-[9px] font-extrabold px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1 animate-pulse">
                                        <Info className="w-3 h-3" />
                                        <span>Incomplet ({albumTracks.length}/5)</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div>
                                  <h5 className="font-bold text-slate-800 dark:text-white text-sm line-clamp-1">{album.name}</h5>
                                  <p className="text-[10px] text-slate-400 dark:text-slate-400 font-bold mt-0.5">{album.year} • {albumTracks.length} titres</p>
                                  {album.description && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">{album.description}</p>
                                  )}
                                  
                                  {/* Publication Guidance Message */}
                                  {!isPublished && (
                                    <div className="mt-3 p-2 rounded-xl bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800 flex items-start gap-1.5">
                                      <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                      <p className="text-[9px] text-slate-500 dark:text-slate-400 leading-normal">
                                        {isComplete ? (
                                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓ Condition de 5 titres respectée ! Vous pouvez poster cet album.</span>
                                        ) : (
                                          <span>Il vous faut encore <strong className="text-amber-500">{5 - albumTracks.length} titre(s)</strong> pour pouvoir poster cet album.</span>
                                        )}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Action Buttons Row */}
                              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => {
                                      setPreviousView(activeView);
                                      setSelectedAlbumId(album.id);
                                      setActiveView('album_detail');
                                    }}
                                    className="flex-1 py-2 bg-slate-150 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl text-[10px] font-bold text-slate-700 dark:text-slate-300 text-center transition-all flex items-center justify-center gap-1"
                                  >
                                    <BookOpen className="w-3.5 h-3.5" />
                                    <span>Voir</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setNewHymnForm(prev => ({
                                        ...prev,
                                        album: album.name,
                                        albumId: album.id
                                      }));
                                      setShowHymnUploadModal(true);
                                    }}
                                    className="flex-1 py-2 bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-900/50 rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1"
                                    title="Ajouter un cantique directement à cet album"
                                  >
                                    <PlusCircle className="w-3.5 h-3.5" />
                                    <span>+ Ajouter son</span>
                                  </button>
                                  <button
                                    onClick={() => handleDeleteAlbum(album.id)}
                                    className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 border border-transparent hover:border-red-100 dark:hover:border-red-900/40 rounded-xl transition-all"
                                    title="Supprimer l'album"
                                  >
                                    <Trash className="w-4 h-4" />
                                  </button>
                                </div>

                                {/* Post Album Button */}
                                {!isPublished ? (
                                  <button
                                    onClick={() => handlePublishAlbum(album.id)}
                                    disabled={!isComplete}
                                    className={`w-full py-2 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1.5 transition-all shadow-xs ${
                                      isComplete 
                                        ? 'bg-emerald-500 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white cursor-pointer active:scale-98' 
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-400 cursor-not-allowed border border-dashed border-slate-200 dark:border-slate-700'
                                    }`}
                                    title={isComplete ? "Poster cet album en ligne" : "Ajoutez au moins 5 cantiques pour poster cet album"}
                                  >
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>Poster l'album</span>
                                  </button>
                                ) : (
                                  <div className="w-full py-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1 border border-emerald-100 dark:border-emerald-900/40 select-none">
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Album Posté & Public</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}

                      {albums.filter(a => normalizeChoraleName(a.chorale) === normalizeChoraleName(loggedInUser?.name || choraleForm.nomChorale || "")).length === 0 && (
                        <div className="col-span-full bg-slate-50 dark:bg-slate-950/40 rounded-2xl p-10 text-center border border-dashed border-slate-200 dark:border-slate-800">
                          <Library className="w-12 h-12 text-slate-300 dark:text-slate-300 mx-auto mb-3" />
                          <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">Aucun album pour le moment</p>
                          <p className="text-xs text-slate-400 mt-1">Créez votre tout premier album pour y regrouper vos plus beaux cantiques de louange.</p>
                          <button
                            onClick={() => setShowAlbumCreateModal(true)}
                            className="mt-4 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm"
                          >
                            Créer un album maintenant
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {choraleSpaceSubTab === 'profil' && (
                  <form onSubmit={handleSaveChoraleProfile} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 space-y-6">
                    <div>
                      <h4 className="font-bold text-slate-800 dark:text-white text-base">Gérer les Informations de la Chorale</h4>
                      <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">
                        Ces informations seront affichées publiquement sur la page de profil de votre chorale visible par tous les auditeurs.
                      </p>
                    </div>

                    {/* Photo de Profil selection */}
                    <div className="flex flex-col sm:flex-row items-center gap-5 pb-4 border-b border-slate-100 dark:border-slate-800">
                      <div className="relative">
                        <div className="w-20 h-20 rounded-full border-2 border-emerald-500 overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shadow-inner">
                          {profileEditor.profilePictureUrl ? (
                            <img src={profileEditor.profilePictureUrl} alt="Photo de profil de la chorale" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <Users className="w-10 h-10 text-emerald-500" />
                          )}
                        </div>
                      </div>
                      <div className="flex-1 text-center sm:text-left space-y-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">Photo de Profil de la Chorale</label>
                        <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                          <label className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer transition-all">
                            Choisir une image...
                            <input 
                              type="file" 
                              accept="image/*" 
                              className="hidden" 
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const reader = new FileReader();
                                  reader.onloadend = () => {
                                    setProfileEditor({ ...profileEditor, profilePictureUrl: reader.result as string });
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                            />
                          </label>
                          {profileEditor.profilePictureUrl && (
                            <button
                              type="button"
                              onClick={() => setProfileEditor({ ...profileEditor, profilePictureUrl: '' })}
                              className="px-3 py-2 text-xs font-bold text-red-500 hover:text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/20 transition-all"
                            >
                              Supprimer
                            </button>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-400 font-medium">Formats acceptés : PNG, JPG, GIF. L'image sera stockée localement dans votre profil.</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {/* Email */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Email public de contact</label>
                        <input 
                          type="email" 
                          value={profileEditor.email}
                          onChange={e => setProfileEditor({...profileEditor, email: e.target.value})}
                          className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400/20 focus:border-emerald-500"
                        />
                      </div>

                      {/* Members Count */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Nombre de membres de la chorale</label>
                        <input 
                          type="number" 
                          required
                          value={profileEditor.membersCount}
                          onChange={e => setProfileEditor({...profileEditor, membersCount: parseInt(e.target.value) || 30})}
                          className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400/20 focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    {/* Bio */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Bio / Biographie de la chorale</label>
                      <textarea 
                        required
                        rows={4}
                        value={profileEditor.bio}
                        onChange={e => setProfileEditor({...profileEditor, bio: e.target.value})}
                        placeholder="Rédigez la biographie, le parcours spirituel et l'esprit de votre chorale..."
                        className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400/20 focus:border-emerald-500 resize-none leading-relaxed"
                      />
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5"
                      >
                        <Check className="w-4 h-4" />
                        <span>Enregistrer le Profil Public</span>
                      </button>
                    </div>
                  </form>
                )}

                {choraleSpaceSubTab === 'gains_retraits' && (() => {
                  const choraleName = loggedInUser?.name || choraleForm.nomChorale || "";
                  const choraleTracks = allActiveCantiques.filter(c => normalizeChoraleName(c.chorale) === normalizeChoraleName(choraleName));
                  const totalPlays = choraleTracks.reduce((sum, t) => sum + (playCounts[t.id] || 0), 0);
                  
                  const prorataGains = calculateChoraleProrata(choraleName);
                  
                  const choraleDonations = donationHistory.filter(d => normalizeChoraleName(d.chorale) === normalizeChoraleName(choraleName));
                  const totalDonationsAmount = choraleDonations.reduce((sum, d) => sum + Number(d.amount), 0);
                  const donationsGains = totalDonationsAmount * 0.90;
                  
                  const totalGains = prorataGains + donationsGains;
                  
                  const choraleWithdrawals = withdrawals.filter(w => normalizeChoraleName(w.choraleName) === normalizeChoraleName(choraleName));
                  const pendingWithdrawalsAmount = choraleWithdrawals.filter(w => w.status === 'pending').reduce((sum, w) => sum + w.amount, 0);
                  const approvedWithdrawalsAmount = choraleWithdrawals.filter(w => w.status === 'approved').reduce((sum, w) => sum + w.amount, 0);
                  
                  const currentBalance = totalGains - approvedWithdrawalsAmount - pendingWithdrawalsAmount;

                  return (
                    <div className="space-y-6 animate-fade-in">
                      {/* Status Adhésion Annuelle Card */}
                      <div className="bg-slate-900 dark:bg-slate-850 text-white rounded-2xl p-5 shadow-md flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border border-slate-800">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold text-[10px] rounded-full uppercase tracking-wider">
                              Adhésion Annuelle Active
                            </span>
                            <span className="text-xs text-slate-300 font-mono font-bold">800 FCFA / an</span>
                          </div>
                          <h4 className="text-base font-display font-bold text-white">
                            {choraleName || "Chorale Partenaire"} — Espace de Diffusion Officiel
                          </h4>
                          <p className="text-xs text-slate-300">
                            Prochaine échéance de renouvellement : <strong className="text-emerald-400 font-mono">{new Date().getDate()} Juillet {new Date().getFullYear() + 1}</strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-2 bg-emerald-500/10 px-3.5 py-2 rounded-xl border border-emerald-500/20 text-xs text-emerald-300 font-semibold shrink-0">
                          <CheckCircle className="w-4 h-4 text-emerald-400" />
                          <span>Compte vérifié &amp; actif</span>
                        </div>
                      </div>

                      {/* Financial summary metrics */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 space-y-1">
                          <p className="text-xs font-bold text-slate-400 uppercase">Gains d'Écoute (Prorata 70%)</p>
                          <p className="text-2xl font-display font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                            {prorataGains.toLocaleString()} <span className="text-xs font-bold font-sans">FCFA</span>
                          </p>
                          <p className="text-[10px] text-slate-400 font-semibold">Incrémenté en temps réel ({totalPlays.toLocaleString()} écoutes &gt; 30s)</p>
                        </div>
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 space-y-1">
                          <p className="text-xs font-bold text-slate-400 uppercase">Dons Reçus (90% Net)</p>
                          <p className="text-2xl font-display font-extrabold text-[#0EA5E9] dark:text-sky-400 font-mono">
                            {donationsGains.toLocaleString()} <span className="text-xs font-bold font-sans">FCFA</span>
                          </p>
                          <p className="text-[10px] text-slate-400 font-semibold">Ajouté instantanément (90% de {totalDonationsAmount.toLocaleString()} FCFA)</p>
                        </div>
                        <div className="bg-white dark:bg-slate-900 border border-emerald-100/50 dark:border-emerald-900/30 bg-emerald-50/5 rounded-2xl p-5 space-y-1">
                          <p className="text-xs font-bold text-slate-400 uppercase">Solde Disponible</p>
                          <p className="text-2xl font-display font-extrabold text-slate-950 dark:text-white font-mono flex items-center gap-1">
                            {currentBalance.toLocaleString()} <span className="text-xs font-bold font-sans">FCFA</span>
                          </p>
                          <p className="text-[10px] text-emerald-600 dark:text-emerald-500 font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                            <span>Fonds prêts pour retrait Mobile Money</span>
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Ask withdrawal form */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                          <div>
                            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Formulaire de Retrait Mobile Money</h4>
                            <p className="text-xs text-slate-400 mt-1">Transférez vos gains vers votre compte Wave, Orange ou MTN.</p>
                          </div>

                          <div className="space-y-3 font-sans text-xs font-semibold">
                            <div>
                              <label className="text-slate-500 dark:text-slate-400 block mb-1">Montant à retirer (FCFA)</label>
                              <input 
                                type="number"
                                id="withdrawal-amount-input"
                                placeholder="Min. 100 FCFA"
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 rounded-xl font-mono text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-slate-500 dark:text-slate-400 block mb-1">Opérateur de paiement</label>
                              <select 
                                id="withdrawal-operator-select"
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                              >
                                <option value="Wave" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Wave Mobile Money</option>
                                <option value="Orange" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Orange Money</option>
                                <option value="MTN" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">MTN MoMo</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-slate-500 dark:text-slate-400 block mb-1">Numéro de téléphone</label>
                              <input 
                                type="text"
                                id="withdrawal-phone-input"
                                placeholder="Ex: 07 00 00 00 00"
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 rounded-xl font-mono text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                              />
                            </div>

                            <button 
                              type="button"
                              onClick={() => {
                                const amountInput = document.getElementById('withdrawal-amount-input') as HTMLInputElement;
                                const operatorSelect = document.getElementById('withdrawal-operator-select') as HTMLSelectElement;
                                const phoneInput = document.getElementById('withdrawal-phone-input') as HTMLInputElement;

                                const amount = Number(amountInput?.value || 0);
                                const operator = operatorSelect?.value || 'Wave';
                                const phone = phoneInput?.value || '';

                                if (amount < 100) {
                                  showToast("⚠️ Le montant minimum de retrait est de 100 FCFA.", "info");
                                  return;
                                }
                                if (amount > currentBalance) {
                                  showToast("⚠️ Solde insuffisant pour ce montant de retrait.", "info");
                                  return;
                                }
                                if (!phone) {
                                  showToast("⚠️ Veuillez indiquer le numéro de réception de paiement.", "info");
                                  return;
                                }

                                // Create withdrawal ticket
                                const newTicket = {
                                  id: Math.random().toString(36).substr(2, 9),
                                  choraleName: choraleName,
                                  amount: amount,
                                  date: new Date().toLocaleDateString('fr-FR'),
                                  status: 'pending' as const,
                                  payoutMethod: operator,
                                  phone: phone
                                };

                                setWithdrawals(prev => [newTicket, ...prev]);
                                showToast("💸 Demande de retrait soumise à l'administration ! Attente de validation.", "success");
                                
                                // Clear inputs
                                if (amountInput) amountInput.value = '';
                                if (phoneInput) phoneInput.value = '';
                              }}
                              className="w-full py-3 bg-[#0EA5E9] hover:bg-sky-600 text-white font-bold rounded-xl text-xs shadow-md transition-all active:scale-95"
                            >
                              Simuler la Demande de Retrait
                            </button>
                          </div>
                        </div>

                        {/* Withdrawals list */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                          <div>
                            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Historique des Demandes</h4>
                            <p className="text-xs text-slate-400 mt-1">Vos demandes de retrait récentes.</p>
                          </div>

                          {choraleWithdrawals.length === 0 ? (
                            <div className="text-center py-8">
                              <p className="text-xs text-slate-400">Aucun retrait demandé.</p>
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[250px] overflow-y-auto pr-1">
                              {choraleWithdrawals.map(w => (
                                <div key={w.id} className="flex justify-between items-center py-2.5">
                                  <div>
                                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{w.amount.toLocaleString()} FCFA</p>
                                    <p className="text-[10px] text-slate-400">{w.date} via {w.payoutMethod} ({w.phone})</p>
                                  </div>
                                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                    w.status === 'pending' 
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-955/20 dark:text-amber-400' 
                                      : w.status === 'approved' 
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-955/20 dark:text-emerald-400'
                                      : 'bg-rose-100 text-rose-800 dark:bg-rose-955/20 dark:text-rose-400'
                                  }`}>
                                    {w.status === 'pending' ? 'En attente' : w.status === 'approved' ? 'Payé' : 'Refusé'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 7. CHORALE PROFILE VIEW */}
            {activeView === 'chorale_profile' && selectedChoraleName && (
              <div className="space-y-6" id="view-chorale-profile">
                {/* Header with back button */}
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setActiveView(previousView || 'home')}
                    className="p-2 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#0EA5E9] dark:hover:text-[#0EA5E9] hover:border-sky-200 dark:hover:border-slate-700 transition-all flex items-center gap-2 text-xs font-bold"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Retour</span>
                  </button>
                  <h3 className="text-sm font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest">
                    Profil de la Chorale
                  </h3>
                </div>

                {/* Chorale Card Banner */}
                {(() => {
                  const profile = choraleProfiles[selectedChoraleName] || {
                    email: 'contact@harristesound.ci',
                    bio: 'Espace chorale sur HarristeSound pour partager la gloire et les cantiques de notre église.',
                    membersCount: 40
                  };
                  
                  const choraleCantiques = allActiveCantiques.filter(c => normalizeChoraleName(c.chorale) === normalizeChoraleName(selectedChoraleName));

                  return (
                    <div className="space-y-6">
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm relative overflow-hidden">
                        {/* Background pattern decoration */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-sky-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />
                        <div className="absolute bottom-0 left-0 w-48 h-48 bg-emerald-500/5 rounded-full blur-3xl -ml-20 -mb-20 pointer-events-none" />
                        
                        <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-gradient-to-br from-sky-400 to-sky-500 text-white flex items-center justify-center shadow-md shrink-0">
                              {profile.profilePictureUrl ? (
                                <img src={profile.profilePictureUrl} alt={selectedChoraleName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <Users className="w-8 h-8" />
                              )}
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-2xl font-display font-extrabold text-slate-900 dark:text-white leading-tight">
                                  {selectedChoraleName}
                                </h2>
                              </div>
                              {profile.email && (
                                <p className="text-xs text-slate-400 dark:text-slate-300 mt-1">
                                  ✉️ {profile.email}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Donation Button */}
                          <button
                            onClick={() => handleOpenDonation(selectedChoraleName)}
                            className="w-full md:w-auto px-5 py-3 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white font-bold rounded-2xl text-xs md:text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20 active:scale-95 hover:scale-105 transition-all self-stretch md:self-auto shrink-0 animate-fade-in"
                          >
                            <Heart className="w-4.5 h-4.5 fill-current" />
                            <span>Soutenir cette chorale</span>
                          </button>
                        </div>

                        {/* Bio Section */}
                        <div className="mt-5 p-4 bg-slate-50 dark:bg-slate-950/65 rounded-2xl border border-slate-100 dark:border-slate-800/80">
                          <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-1">Bio de la chorale</h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium whitespace-pre-line">
                            {profile.bio || profile.description || "Aucune biographie rédigée pour le moment."}
                          </p>
                        </div>

                        {/* Profile stats row */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-6 border-t border-slate-100 dark:border-slate-800">
                          <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-800/40 text-center sm:text-left">
                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">Membres Actifs</span>
                            <span className="text-lg font-display font-black text-slate-800 dark:text-slate-200 block mt-1">{profile.membersCount} choristes</span>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-800/40 text-center sm:text-left">
                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">Cantiques HarristeSound</span>
                            <span className="text-lg font-display font-black text-sky-500 block mt-1">
                              {choraleCantiques.length} titres
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Cantiques section */}
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-display font-bold text-slate-800 dark:text-white flex items-center gap-2">
                            <Music className="w-5 h-5 text-sky-500" />
                            <span>Répertoire de la Chorale ({choraleCantiques.length})</span>
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                          {/* Predefined + uploaded hymns */}
                          {choraleCantiques.map(cantique => {
                            const isCurrent = currentTrack.id === cantique.id;
                            return (
                              <div 
                                key={cantique.id} 
                                onClick={() => handleTrackSelect(cantique)}
                                className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-2xl border border-slate-100/80 dark:border-slate-800/80 shadow-sm hover:shadow-xl hover:shadow-slate-200/50 dark:hover:shadow-black/60 hover:-translate-y-1 sm:hover:-translate-y-1.5 transition-all duration-300 cursor-pointer group relative flex flex-row sm:flex-col gap-3.5 sm:gap-0 justify-between items-center sm:items-stretch"
                              >
                                {/* Image Container with Hover Play button */}
                                <div className="relative w-14 h-14 sm:w-full sm:aspect-square rounded-xl overflow-hidden bg-sky-100 dark:bg-slate-800 mb-0 sm:mb-4 shrink-0 shadow-inner">
                                  <img 
                                    src={cantique.image} 
                                    alt={cantique.title} 
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                  />
                                  <div className="absolute bottom-2 right-2 w-10 h-10 bg-[#0EA5E9] rounded-full shadow-lg opacity-0 group-hover:opacity-100 transform translate-y-2 group-hover:translate-y-0 transition-all duration-300 hidden sm:flex items-center justify-center">
                                    {isCurrent && isPlaying ? (
                                      <Pause className="w-4 h-4 text-white fill-white" />
                                    ) : (
                                      <Play className="w-4 h-4 text-white fill-white translate-x-0.5" />
                                    )}
                                  </div>
                                  
                                  {/* Labels */}
                                  <div className="absolute top-2 left-2 flex flex-col gap-1 z-10 hidden sm:block">
                                    <span className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm text-slate-800 dark:text-slate-200 text-[9px] font-extrabold px-2 py-0.5 rounded-md shadow-sm border border-slate-100 dark:border-slate-800">
                                      {cantique.category}
                                    </span>
                                  </div>
                                </div>

                                {/* Title and Artist */}
                                <div className="flex-1 min-w-0 flex flex-col justify-between w-full">
                                  <div>
                                    <div className="flex items-center justify-between gap-1 sm:block">
                                      <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 group-hover:text-[#0EA5E9] transition-colors flex flex-wrap items-center gap-1 min-w-0">
                                        <span className="sm:truncate break-all sm:break-normal">{cantique.title}</span>
                                        {downloadedTrackIds.includes(cantique.id) && (
                                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" title="Disponible hors-ligne" />
                                        )}
                                      </h3>
                                      {/* Mobile Category Badge */}
                                      <span className="sm:hidden bg-sky-50 dark:bg-sky-950/40 text-[#0EA5E9] dark:text-sky-400 text-[8px] font-extrabold px-1.5 py-0.5 rounded shrink-0">
                                        {cantique.category}
                                      </span>
                                    </div>
                                    <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium sm:truncate break-all sm:break-normal mt-0.5 sm:mt-1">
                                      {cantique.chorale}
                                    </p>
                                  </div>
                                  
                                  <div className="flex items-center justify-between mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-slate-100 dark:border-slate-800/80">
                                    <div className="flex items-center gap-1 min-w-0 flex-1 mr-2" title={cantique.album}>
                                      <Music className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0 group-hover:text-sky-500 transition-colors" />
                                      <span className="text-[10px] text-slate-400 dark:text-slate-400 font-bold sm:truncate break-all sm:break-normal">{cantique.album}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDownloadTrack(cantique);
                                        }}
                                        className={`p-1 rounded-md transition-colors ${downloadedTrackIds.includes(cantique.id) ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'text-slate-400 dark:text-slate-400 hover:text-sky-500'}`}
                                        title={downloadedTrackIds.includes(cantique.id) ? "Disponible hors-ligne (Téléchargé)" : "Télécharger pour écoute hors ligne"}
                                      >
                                        {downloadedTrackIds.includes(cantique.id) ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                                      </button>
                                      {loggedInUser?.type !== 'chorale' && (
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setTrackToAddToPlaylist(cantique);
                                          }}
                                          className="p-1 text-slate-400 dark:text-slate-400 hover:text-sky-500 rounded-md transition-colors"
                                          title="Ajouter à une playlist"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleLikeTrack(cantique.id);
                                        }}
                                        className={`transition-colors p-1 ${likedTracks.includes(cantique.id) ? 'text-rose-500' : 'text-slate-300 dark:text-slate-400 hover:text-rose-400'}`}
                                        title="Aimer"
                                      >
                                        <Heart className="w-3.5 h-3.5 fill-current" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 8. ALBUM DETAIL VIEW */}
            {activeView === 'album_detail' && selectedAlbumId && (
              <div className="space-y-6 animate-fade-in" id="view-album-detail">
                {/* Header with back button */}
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setActiveView(previousView || 'home')}
                    className="p-2 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#0EA5E9] dark:hover:text-[#0EA5E9] hover:border-sky-200 dark:hover:border-slate-700 transition-all flex items-center gap-2 text-xs font-bold"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Retour</span>
                  </button>
                  <h3 className="text-sm font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest">
                    Détails de l'Album
                  </h3>
                </div>

                {(() => {
                  const album = albums.find(a => a.id === selectedAlbumId);
                  if (!album) {
                    return (
                      <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-slate-100 dark:border-slate-800">
                        <p className="text-slate-500">Album introuvable ou supprimé.</p>
                      </div>
                    );
                  }

                  const albumTracks = allActiveCantiques.filter(
                    c => c.albumId === album.id || (normalizeChoraleName(c.chorale) === normalizeChoraleName(album.chorale) && c.album.toLowerCase() === album.name.toLowerCase())
                  );
                  const isComplete = albumTracks.length >= 5;

                  return (
                    <div className="space-y-6">
                      {/* Album Details Hero Banner */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm relative overflow-hidden flex flex-col md:flex-row items-center md:items-start gap-6">
                        {/* Background pattern decoration */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-sky-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />
                        
                        {/* Album cover */}
                        <div className="w-40 h-40 rounded-2xl overflow-hidden shadow-lg border border-slate-100 dark:border-slate-800 shrink-0 relative bg-slate-100 dark:bg-slate-800">
                          <img src={album.image} alt={album.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        </div>

                        {/* Metadata */}
                        <div className="flex-1 text-center md:text-left space-y-3 relative z-10">
                          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                            <span className="bg-sky-50 dark:bg-sky-950/40 text-sky-500 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border border-sky-100 dark:border-sky-900/30">
                              Album {album.year}
                            </span>
                            
                            {/* Publication Status Badge for the owner */}
                            {(() => {
                              const isOwner = normalizeChoraleName(album.chorale) === normalizeChoraleName(loggedInUser?.name || choraleForm.nomChorale || "");
                              if (isOwner) {
                                return album.isPublished ? (
                                  <span className="bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-900/30 flex items-center gap-1">
                                    <Globe className="w-3 h-3" />
                                    <span>Publié</span>
                                  </span>
                                ) : (
                                  <span className="bg-slate-150 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                                    <FileText className="w-3 h-3" />
                                    <span>Brouillon</span>
                                  </span>
                                );
                              }
                              return null;
                            })()}

                            {isComplete ? (
                              <span className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border border-emerald-100 dark:border-emerald-900/30 flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                <span>Album Complet</span>
                              </span>
                            ) : (
                              <span className="bg-amber-50 dark:bg-amber-950/40 text-amber-500 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border border-amber-100 dark:border-amber-900/30 flex items-center gap-1 animate-pulse">
                                <Info className="w-3 h-3" />
                                <span>Incomplet ({albumTracks.length}/5 sons)</span>
                              </span>
                            )}
                          </div>

                          <h2 className="text-2xl md:text-3xl font-display font-extrabold text-slate-900 dark:text-white leading-tight">
                            {album.name}
                          </h2>

                          <p className="text-sm font-semibold text-sky-500 hover:underline cursor-pointer" onClick={() => handleChoraleClick(album.chorale)}>
                            Chorale : {album.chorale}
                          </p>

                          {album.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
                              {album.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-3">
                            <button
                              onClick={() => handlePlayAlbum(albumTracks)}
                              disabled={albumTracks.length === 0}
                              className="px-6 py-2.5 bg-[#0EA5E9] hover:bg-sky-600 disabled:opacity-50 text-white rounded-full font-bold text-xs flex items-center gap-2 shadow-md shadow-sky-100/50 dark:shadow-none transition-all active:scale-95"
                            >
                              <Play className="w-4 h-4 fill-white" />
                              <span>Écouter l'Album</span>
                            </button>

                            {/* Owner controls */}
                            {(() => {
                              const isOwner = normalizeChoraleName(album.chorale) === normalizeChoraleName(loggedInUser?.name || choraleForm.nomChorale || "");
                              if (isOwner) {
                                return (
                                  <>
                                    <button
                                      onClick={() => {
                                        setNewHymnForm(prev => ({
                                          ...prev,
                                          album: album.name,
                                          albumId: album.id
                                        }));
                                        setShowHymnUploadModal(true);
                                      }}
                                      className="px-6 py-2.5 bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-900/50 rounded-full font-bold text-xs flex items-center gap-2 transition-all active:scale-95 border border-sky-100 dark:border-sky-900/30"
                                      title="Ajouter un cantique à cet album"
                                    >
                                      <Plus className="w-4 h-4" />
                                      <span>Ajouter un son</span>
                                    </button>

                                    {!album.isPublished && (
                                      <button
                                        onClick={() => handlePublishAlbum(album.id)}
                                        disabled={!isComplete}
                                        className={`px-6 py-2.5 rounded-full font-bold text-xs flex items-center gap-2 transition-all active:scale-95 ${
                                          isComplete 
                                            ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-md cursor-pointer' 
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-400 cursor-not-allowed border border-dashed border-slate-200 dark:border-slate-700'
                                        }`}
                                        title={isComplete ? "Poster cet album en ligne" : "Requis : minimum 5 cantiques associés"}
                                      >
                                        <Upload className="w-4 h-4" />
                                        <span>Poster l'album</span>
                                      </button>
                                    )}
                                  </>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        </div>
                      </div>

                      {/* Requirement Warning Banner */}
                      {!isComplete && (
                        <div className="bg-amber-50/50 dark:bg-amber-950/10 border border-amber-100 dark:border-amber-900/30 rounded-2xl p-4 flex items-start gap-3">
                          <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-amber-800 dark:text-amber-400">Règle de l'album (Minimum 5 sons)</p>
                            <p className="text-[11px] text-amber-700 dark:text-amber-500/90 leading-relaxed font-medium">
                              {normalizeChoraleName(album.chorale) === normalizeChoraleName(loggedInUser?.name || "") ? (
                                <>Votre album est actuellement incomplet avec <strong>{albumTracks.length} sur 5</strong> cantiques requis. Publiez d'autres cantiques et sélectionnez cet album dans le formulaire pour le compléter !</>
                              ) : (
                                <>Cet album de la chorale est en cours d'enrichissement. Il contient actuellement <strong>{albumTracks.length} sur 5</strong> cantiques recommandés pour être certifié complet.</>
                              )}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Tracks List */}
                      <div className="space-y-4">
                        <h4 className="text-sm font-bold text-slate-400 dark:text-slate-300 uppercase tracking-widest flex items-center gap-2">
                          <Music className="w-4 h-4" />
                          <span>Liste des Cantiques ({albumTracks.length})</span>
                        </h4>

                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                          {albumTracks.length > 0 ? (
                            <div className="divide-y divide-slate-100 dark:divide-slate-850">
                              {albumTracks.map((track, idx) => {
                                const isCurrent = currentTrack.id === track.id;
                                return (
                                  <div 
                                    key={track.id}
                                    onClick={() => handleTrackSelect(track)}
                                    className={`p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-4 cursor-pointer transition-all ${isCurrent ? 'bg-sky-50/40 dark:bg-sky-950/10' : ''}`}
                                  >
                                    <div className="flex items-center gap-4 min-w-0">
                                      {/* Index or Play icon */}
                                      <div className="w-6 text-center text-xs font-bold text-slate-400 shrink-0">
                                        {isCurrent && isPlaying ? (
                                          <div className="w-3 h-3 bg-sky-500 rounded-full mx-auto animate-ping" />
                                        ) : (
                                          idx + 1
                                        )}
                                      </div>

                                      {/* Mini cover */}
                                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-800">
                                        <img src={track.image} alt={track.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                      </div>

                                      <div className="min-w-0">
                                        <h5 className={`text-sm font-bold truncate ${isCurrent ? 'text-sky-500' : 'text-slate-800 dark:text-slate-200'}`}>
                                          {track.title}
                                        </h5>
                                        <p className="text-[11px] text-slate-400 dark:text-slate-400 font-bold mt-0.5">
                                          {track.category} • {track.language || "Traditionnel"}
                                        </p>
                                      </div>
                                    </div>

                                    {/* Action items */}
                                    <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                                      <button 
                                        onClick={() => handleDownloadTrack(track)}
                                        className={`p-1.5 rounded-lg transition-colors ${downloadedTrackIds.includes(track.id) ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'text-slate-400 hover:text-sky-500'}`}
                                        title="Télécharger"
                                      >
                                        {downloadedTrackIds.includes(track.id) ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                                      </button>
                                      <button 
                                        onClick={() => toggleLikeTrack(track.id)}
                                        className={`p-1.5 rounded-lg transition-colors ${likedTracks.includes(track.id) ? 'text-rose-500' : 'text-slate-300 dark:text-slate-400 hover:text-rose-500'}`}
                                        title="Aimer"
                                      >
                                        <Heart className="w-4 h-4 fill-current" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-10 text-center text-slate-400 text-xs">
                              Aucun cantique dans cet album pour le moment.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 9. SECURE ADMIN CONSOLE VIEW */}
            {activeView === 'admin_console' && (
              <div className="space-y-6 animate-fade-in" id="view-admin-console">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 to-slate-800 rounded-3xl p-6 text-white border border-slate-800 shadow-xl">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="px-2 py-0.5 bg-sky-500/10 text-sky-400 text-[10px] font-extrabold uppercase rounded border border-sky-500/20 tracking-wider">
                        Espace Confidentiel
                      </div>
                      <Shield className="w-4 h-4 text-sky-400" />
                    </div>
                    <h3 className="text-xl md:text-2xl font-display font-extrabold tracking-tight">
                      Supervision & Administration
                    </h3>
                    <p className="text-xs text-slate-400">
                      Gestion des inscriptions, de la modération et de l'intégrité de la base de données.
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
                    <button 
                      onClick={() => {
                        setActiveView('home');
                        showToast("🔒 Session administrateur fermée.", "info");
                      }}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white rounded-xl text-xs font-bold border border-slate-700/50 transition-all flex items-center gap-2 shadow-sm"
                    >
                      <X className="w-4 h-4" />
                      <span>Quitter la console</span>
                    </button>
                  </div>
                </div>

                {/* Sub Tab Navigation */}
                <div className="flex overflow-x-auto no-scrollbar whitespace-nowrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 max-w-full">
                  <button 
                    onClick={() => setAdminActiveTab('dashboard')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${adminActiveTab === 'dashboard' ? 'bg-[#0EA5E9] text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'}`}
                  >
                    <Building className="w-4 h-4" />
                    <span>Tableau de Bord</span>
                  </button>
                  <button 
                    onClick={() => setAdminActiveTab('chorales')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${adminActiveTab === 'chorales' ? 'bg-[#0EA5E9] text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'}`}
                  >
                    <Users className="w-4 h-4" />
                    <span>Inscriptions Chorales ({pendingChorales.filter(c => c.status === 'pending').length})</span>
                  </button>
                  <button 
                    onClick={() => setAdminActiveTab('cantiques')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${adminActiveTab === 'cantiques' ? 'bg-[#0EA5E9] text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'}`}
                  >
                    <Music className="w-4 h-4" />
                    <span>Gestion des Cantiques ({allActiveCantiques.length})</span>
                  </button>
                  <button 
                    onClick={() => setAdminActiveTab('albums')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${adminActiveTab === 'albums' ? 'bg-[#0EA5E9] text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'}`}
                  >
                    <Disc className="w-4 h-4" />
                    <span>Gestion des Albums ({albums.length})</span>
                  </button>
                  <button 
                    onClick={() => setAdminActiveTab('donations')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${adminActiveTab === 'donations' ? 'bg-[#0EA5E9] text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'}`}
                  >
                    <Heart className="w-4 h-4" />
                    <span>Soutiens & Dons ({donationHistory.length})</span>
                  </button>
                  <button 
                    onClick={() => setAdminActiveTab('withdrawals')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${adminActiveTab === 'withdrawals' ? 'bg-[#0EA5E9] text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'}`}
                  >
                    <Coins className="w-4 h-4" />
                    <span>Demandes de Retrait ({withdrawals.filter(w => w.status === 'pending').length})</span>
                  </button>
                  <button 
                    onClick={() => setAdminActiveTab('admin_gains')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${adminActiveTab === 'admin_gains' ? 'bg-[#0EA5E9] text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50'}`}
                  >
                    <Coins className="w-4 h-4 text-emerald-500" />
                    <span>💰 Gains Plateforme</span>
                  </button>
                </div>

                {/* TAB CONTENT RENDERING */}
                {adminActiveTab === 'dashboard' && (
                  <div className="space-y-6 animate-fade-in">
                    {/* Official Dashboard Counters requested by the User */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                      {/* 1. Auditeurs Gratuits */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-2 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-sky-500/5 rounded-full translate-x-8 -translate-y-8" />
                        <p className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider font-sans">Auditeurs Gratuits</p>
                        <div className="flex items-center justify-between">
                          <h4 className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                            {freeAuditeursCount.toLocaleString()}
                          </h4>
                          <div className="w-10 h-10 bg-sky-50 dark:bg-sky-955/20 text-[#0EA5E9] rounded-xl flex items-center justify-center shadow-inner">
                            <Users className="w-5 h-5" />
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-400 font-semibold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          <span>Sans abonnement actif</span>
                        </p>
                      </div>

                      {/* 2. Auditeurs Premium */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-2 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full translate-x-8 -translate-y-8" />
                        <p className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider font-sans">Auditeurs Premium</p>
                        <div className="flex items-center justify-between">
                          <h4 className="text-3xl font-extrabold text-amber-500 dark:text-amber-400 font-mono">
                            {premiumAuditeursCount.toLocaleString()}
                          </h4>
                          <div className="w-10 h-10 bg-amber-50 dark:bg-amber-955/20 text-amber-500 rounded-xl flex items-center justify-center shadow-inner">
                            <Sparkles className="w-5 h-5" />
                          </div>
                        </div>
                        <p className="text-[10px] text-amber-600 dark:text-amber-500 font-semibold">
                          Abonnés mensuels (400 FCFA)
                        </p>
                      </div>

                      {/* 3. Frais d'Inscription */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-2 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full translate-x-8 -translate-y-8" />
                        <p className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider font-sans">Frais d'Inscription</p>
                        <div className="flex items-center justify-between">
                          <h4 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                            {((Object.values(choraleProfiles) as any[]).filter(p => p.paid).length * 800).toLocaleString()} <span className="text-xs font-bold">FCFA</span>
                          </h4>
                          <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-955/20 text-emerald-500 rounded-xl flex items-center justify-center shadow-inner">
                            <Coins className="w-5 h-5" />
                          </div>
                        </div>
                        <p className="text-[10px] text-emerald-600 dark:text-emerald-500 font-semibold">
                          800 FCFA / chorale validée
                        </p>
                      </div>

                      {/* 4. Commissions sur les Dons */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-2 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 rounded-full translate-x-8 -translate-y-8" />
                        <p className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider font-sans">Commissions sur Dons</p>
                        <div className="flex items-center justify-between">
                          <h4 className="text-2xl font-extrabold text-rose-500 dark:text-rose-400 font-mono">
                            {(donationHistory.reduce((sum, d) => sum + Number(d.amount), 0) * 0.10).toLocaleString()} <span className="text-xs font-bold">FCFA</span>
                          </h4>
                          <div className="w-10 h-10 bg-rose-50 dark:bg-rose-955/10 text-rose-500 rounded-xl flex items-center justify-center shadow-inner">
                            <Percent className="w-5 h-5" />
                          </div>
                        </div>
                        <p className="text-[10px] text-rose-600/80 dark:text-rose-400 font-semibold">
                          10% retenus sur chaque don
                        </p>
                      </div>

                      {/* 5. Masse Financière d'Abonnement */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-2 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-sky-500/5 rounded-full translate-x-8 -translate-y-8" />
                        <p className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider font-sans">Abonnements Récoltés</p>
                        <div className="flex items-center justify-between">
                          <h4 className="text-2xl font-extrabold text-[#0EA5E9] dark:text-sky-400 font-mono">
                            {subscriptionRevenue.toLocaleString()} <span className="text-xs font-bold font-sans">FCFA</span>
                          </h4>
                          <div className="w-10 h-10 bg-sky-50 dark:bg-sky-955/20 text-[#0EA5E9] rounded-xl flex items-center justify-center shadow-inner">
                            <Coins className="w-5 h-5" />
                          </div>
                        </div>
                        <p className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold">
                          Masse financière d'abonnements
                        </p>
                      </div>
                    </div>

                    {/* Secondary Metrics Overview */}
                    <div className="grid grid-cols-3 gap-4">
                      <div className="bg-slate-50 dark:bg-slate-850/40 rounded-xl p-3 border border-slate-100/50 dark:border-slate-800/50 text-center">
                        <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Chorales Actives</p>
                        <p className="text-base font-extrabold text-slate-700 dark:text-slate-200">{Object.keys(choraleProfiles).length}</p>
                      </div>
                      <div className="bg-slate-50 dark:bg-slate-850/40 rounded-xl p-3 border border-slate-100/50 dark:border-slate-800/50 text-center">
                        <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Cantiques Répertoriés</p>
                        <p className="text-base font-extrabold text-slate-700 dark:text-slate-200">{allActiveCantiques.length}</p>
                      </div>
                      <div className="bg-slate-50 dark:bg-slate-850/40 rounded-xl p-3 border border-slate-100/50 dark:border-slate-800/50 text-center">
                        <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Albums Certifiés</p>
                        <p className="text-base font-extrabold text-slate-700 dark:text-slate-200">{albums.length}</p>
                      </div>
                    </div>

                    {/* Pending alert box if any */}
                    {pendingChorales.filter(c => c.status === 'pending').length > 0 && (
                      <div className="bg-amber-50 dark:bg-amber-955/10 border border-amber-100 dark:border-amber-900/30 rounded-2xl p-4 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 font-sans">
                          <Clock className="w-5 h-5 text-amber-500 animate-pulse shrink-0" />
                          <div>
                            <p className="text-xs font-bold text-amber-800 dark:text-amber-400">Demandes de chorales en attente d'approbation</p>
                            <p className="text-[11px] text-amber-600 dark:text-amber-500 font-medium">Vous avez {pendingChorales.filter(c => c.status === 'pending').length} demande(s) à examiner.</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => setAdminActiveTab('chorales')}
                          className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl transition-all shadow-sm font-sans"
                        >
                          Examiner
                        </button>
                      </div>
                    )}

                    {/* Database Management / Reset Section */}
                    <div className="bg-rose-50 dark:bg-rose-955/10 border border-rose-200 dark:border-rose-900/30 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <Trash2 className="w-5 h-5 text-rose-500 shrink-0" />
                        <div>
                          <p className="text-xs font-bold text-rose-900 dark:text-rose-300">Réinitialisation de la Base de Données</p>
                          <p className="text-[11px] text-rose-700 dark:text-rose-400">Efface tous les cantiques, chorales enregistrées, fichiers audio et le cache local.</p>
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          if (window.confirm("Êtes-vous sûr de vouloir tout effacer ? Tous les cantiques, chorales et fichiers audio enregistrés seront définitivement supprimés.")) {
                            await clearXampDatabase();
                            setChoraleUploadedHymns([]);
                            setChoraleProfiles({});
                            setPendingChorales([]);
                            setAlbums([]);
                            setCurrentTrack(PLACEHOLDER_TRACK);
                            setHasSelectedTrack(false);
                            localStorage.clear();
                            showToast("🧹 Base de données et cache local entièrement réinitialisés !", "success");
                          }
                        }}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center gap-2 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Effacer toute la base</span>
                      </button>
                    </div>

                    {/* Clean & Elegant Admin Guidelines and Activity Log */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h4 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2 font-sans">
                          <Shield className="w-4 h-4 text-[#0EA5E9]" />
                          <span>Directives d'Approbation Réglementaires</span>
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
                          Pour préserver l'authenticité de notre patrimoine musical, chaque chorale doit faire l'objet d'une vérification rigoureuse auprès du conseil paroissial local avant validation de son espace de publication.
                        </p>
                        
                        <div className="space-y-3 pt-2 text-xs font-medium text-slate-600 dark:text-slate-300 font-sans">
                          <div className="flex items-start gap-2.5">
                            <span className="w-5 h-5 bg-sky-50 dark:bg-sky-955/20 text-[#0EA5E9] rounded-lg flex items-center justify-center text-[10px] font-extrabold shrink-0 mt-0.5">1</span>
                            <p className="leading-relaxed">Valider l'existence de la paroisse et la légitimité du Maître de Chœur désigné.</p>
                          </div>
                          <div className="flex items-start gap-2.5">
                            <span className="w-5 h-5 bg-sky-50 dark:bg-sky-955/20 text-[#0EA5E9] rounded-lg flex items-center justify-center text-[10px] font-extrabold shrink-0 mt-0.5">2</span>
                            <p className="leading-relaxed">Vérifier l'acquittement des frais d'inscription obligatoires (800 FCFA) pour l'accès aux serveurs de diffusion.</p>
                          </div>
                          <div className="flex items-start gap-2.5">
                            <span className="w-5 h-5 bg-sky-50 dark:bg-sky-955/20 text-[#0EA5E9] rounded-lg flex items-center justify-center text-[10px] font-extrabold shrink-0 mt-0.5">3</span>
                            <p className="leading-relaxed">S'assurer de la conformité doctrinale des cantiques aux préceptes sacrés de l'Église Harriste.</p>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h4 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2 font-sans">
                          <History className="w-4 h-4 text-emerald-500" />
                          <span>Journal d'Activité de Supervision</span>
                        </h4>
                        <div className="space-y-3.5 pt-1 font-sans">
                          <div className="flex items-start justify-between gap-3 text-xs pb-3 border-b border-slate-100 dark:border-slate-850/55">
                            <div className="space-y-0.5">
                              <p className="text-slate-800 dark:text-slate-200 font-bold">Inscription de Chorale validée</p>
                              <p className="text-[10px] text-slate-400">Chorale de Bingerville — Diocèse du Sud</p>
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-400 font-mono font-bold shrink-0">Il y a 2h</span>
                          </div>
                          <div className="flex items-start justify-between gap-3 text-xs pb-3 border-b border-slate-100 dark:border-slate-850/55">
                            <div className="space-y-0.5">
                              <p className="text-slate-800 dark:text-slate-200 font-bold">Nouveau soutien financier enregistré</p>
                              <p className="text-[10px] text-slate-400">Don de 5 000 FCFA via Orange Money</p>
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-400 font-mono font-bold shrink-0">Il y a 5h</span>
                          </div>
                          <div className="flex items-start justify-between gap-3 text-xs">
                            <div className="space-y-0.5">
                              <p className="text-slate-800 dark:text-slate-200 font-bold">Modération d'enregistrement audio</p>
                              <p className="text-[10px] text-slate-400">Cantique expérimental supprimé pour grésillements</p>
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-400 font-mono font-bold shrink-0">Hier</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {adminActiveTab === 'chorales' && (
                  <div className="space-y-6">
                    {/* Sub-Tabs Selector */}
                    <div className="flex border-b border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => {
                          setAdminChoralesSubTab('sas');
                          setSelectedAdminChorale(null);
                        }}
                        className={`flex-1 py-3 text-center text-xs font-extrabold tracking-wider uppercase transition-all border-b-2 flex items-center justify-center gap-2 ${
                          adminChoralesSubTab === 'sas'
                            ? 'border-sky-500 text-sky-500 bg-sky-50/20 dark:bg-sky-955/5'
                            : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                        }`}
                      >
                        <Clock className="w-4 h-4" />
                        <span>Sas d'Attente ({pendingChorales.filter(c => c.status === 'pending').length})</span>
                      </button>
                      <button
                        onClick={() => {
                          setAdminChoralesSubTab('actives');
                          setSelectedAdminChorale(null);
                        }}
                        className={`flex-1 py-3 text-center text-xs font-extrabold tracking-wider uppercase transition-all border-b-2 flex items-center justify-center gap-2 ${
                          adminChoralesSubTab === 'actives'
                            ? 'border-sky-500 text-sky-500 bg-sky-50/20 dark:bg-sky-955/5'
                            : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                        }`}
                      >
                        <Building className="w-4 h-4" />
                        <span>Chorales Validées ({Object.keys(choraleProfiles).length})</span>
                      </button>
                    </div>

                    {/* SUBTAB 1: SAS D'ATTENTE */}
                    {adminChoralesSubTab === 'sas' && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                        <div className="p-5 border-b border-slate-100 dark:border-slate-850">
                          <h4 className="text-sm font-bold text-slate-800 dark:text-white font-sans flex items-center gap-2">
                            <Shield className="w-4 h-4 text-amber-500" />
                            <span>Dossiers d'Inscription en Attente de Validation (Sas d'Attente)</span>
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Barrière de sécurité : Contactez le président de la paroisse pour valider l'existence de la chorale avant d'approuver.
                          </p>
                        </div>

                        {pendingChorales.filter(c => c.status === 'pending').length > 0 ? (
                          <div className="divide-y divide-slate-100 dark:divide-slate-850">
                            {pendingChorales.filter(c => c.status === 'pending').map((chorale) => (
                              <div key={chorale.id} className="p-6 space-y-4 hover:bg-slate-50/50 dark:hover:bg-slate-850/20 transition-all">
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <h5 className="font-extrabold text-base text-slate-900 dark:text-white font-sans">{chorale.nomChorale}</h5>
                                      <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-850 dark:bg-amber-955/20 dark:text-amber-400">
                                        En attente
                                      </span>
                                    </div>
                                    <p className="text-xs text-sky-500 font-semibold flex items-center gap-1">
                                      <Building className="w-3.5 h-3.5" />
                                      <span>{chorale.nomEglise} — {chorale.ville}</span>
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <button 
                                      onClick={async () => {
                                        // Approve in XAMPP MySQL database
                                        try {
                                          await approveChoraleApi({ id: chorale.id, nomChorale: chorale.nomChorale });
                                        } catch (err) {
                                          console.error("XAMPP approval error:", err);
                                        }

                                        // Approve in pendingChorales
                                        setPendingChorales(prev => {
                                          const updated = prev.map(c => c.id === chorale.id || c.nomChorale === chorale.nomChorale ? { ...c, status: 'approved' as const } : c);
                                          localStorage.setItem('harristesound_pending_chorales', JSON.stringify(updated));
                                          return updated;
                                        });
                                        
                                        // Add profile with paid: false
                                        const approvedProfile = {
                                          eglise: chorale.nomEglise,
                                          ville: chorale.ville,
                                          maitreChoeur: chorale.nomMaitreChoeur,
                                          presidentEglise: chorale.nomPresidentEglise,
                                          telephone: chorale.telephone,
                                          email: chorale.email,
                                          description: chorale.description,
                                          creationYear: 2026,
                                          membersCount: 45,
                                          status: 'active' as const,
                                          paid: true
                                        };
                                        setChoraleProfiles(prev => {
                                          const updated = {
                                            ...prev,
                                            [chorale.nomChorale]: approvedProfile
                                          };
                                          localStorage.setItem('harristesound_chorale_profiles', JSON.stringify(updated));
                                          return updated;
                                        });
                                        saveFirestoreChoraleProfile(chorale.nomChorale, approvedProfile).catch(console.error);
                                        
                                        showToast(`✅ Demande de « ${chorale.nomChorale} » approuvée avec succès ! La chorale est désormais autorisée.`, "success");
                                      }}
                                      className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center gap-1.5"
                                    >
                                      <Check className="w-4 h-4" />
                                      <span>Approuver la demande</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        setPendingChorales(prev => prev.map(c => c.id === chorale.id ? { ...c, status: 'rejected' } : c));
                                        showToast(`❌ Demande d'inscription de « ${chorale.nomChorale} » refusée.`, "info");
                                      }}
                                      className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-xl transition-all flex items-center gap-1"
                                    >
                                      <X className="w-4 h-4" />
                                      <span>Refuser</span>
                                    </button>
                                  </div>
                                </div>

                                {/* Validation Sheet Info */}
                                <div className="border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 rounded-2xl p-4 space-y-3">
                                  <div className="text-[10px] uppercase font-extrabold tracking-wider text-slate-400 dark:text-slate-400 flex items-center gap-1.5">
                                    <UserCheck className="w-3.5 h-3.5 text-sky-500" />
                                    <span>Fiche de Validation & Contacts Responsables</span>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-semibold">
                                    <div className="space-y-1">
                                      <p className="text-slate-400 text-[10px]">Maître de Chœur</p>
                                      <p className="text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                                        <span>{chorale.nomMaitreChoeur}</span>
                                      </p>
                                    </div>
                                    <div className="space-y-1">
                                      <p className="text-slate-400 text-[10px]">Président de l'Église</p>
                                      <p className="text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                        <span>{chorale.nomPresidentEglise}</span>
                                      </p>
                                    </div>
                                    <div className="space-y-1">
                                      <p className="text-slate-400 text-[10px]">Téléphone de Vérification</p>
                                      <p className="text-slate-900 dark:text-white flex items-center gap-1 font-mono">
                                        <Phone className="w-3.5 h-3.5 text-sky-500" />
                                        <span>{chorale.telephone}</span>
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pl-1 font-sans">
                                  <strong>Description de la chorale : </strong>{chorale.description}
                                </div>
                                
                                <div className="text-[10px] text-slate-400 flex items-center gap-1 font-bold pl-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Dossier soumis le {chorale.date}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p-12 text-center text-slate-400 text-xs font-sans space-y-2">
                            <CheckCircle className="w-10 h-10 text-slate-300 dark:text-slate-300 mx-auto" />
                            <p className="font-extrabold text-slate-600 dark:text-slate-300">Aucun dossier en attente</p>
                            <p className="text-[11px] text-slate-400 font-semibold">Toutes les demandes d'inscription ont été traitées.</p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* SUBTAB 2: CHORALES VALIDEES (ACTIVE CHORALES CONTROL PANEL) */}
                    {adminChoralesSubTab === 'actives' && (
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* List pane */}
                        <div className="lg:col-span-1 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm p-4 space-y-4">
                          <h4 className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider font-sans">
                            Chorales Enregistrées ({Object.keys(choraleProfiles).length})
                          </h4>
                          <div className="space-y-2 max-h-[600px] overflow-y-auto">
                            {Object.entries(choraleProfiles).map(([name, profileVal]) => {
                              const profile = profileVal as any;
                              const isSuspended = profile.status === 'suspended';
                              const isPaid = profile.paid !== false; // default true for seeded ones
                              return (
                                <button
                                  key={name}
                                  onClick={() => setSelectedAdminChorale(name)}
                                  className={`w-full text-left p-4 rounded-xl border transition-all flex flex-col gap-1.5 ${
                                    selectedAdminChorale === name
                                      ? 'bg-sky-50/50 dark:bg-sky-955/10 border-sky-400 dark:border-sky-800'
                                      : 'bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-950/20 dark:hover:bg-slate-850/30 border-slate-100 dark:border-slate-850'
                                  }`}
                                >
                                  <div className="flex justify-between items-start w-full gap-2">
                                    <span className="font-bold text-xs text-slate-800 dark:text-white font-sans truncate">{name}</span>
                                    <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                      isSuspended 
                                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-955/20 dark:text-rose-400' 
                                        : !isPaid 
                                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-955/20 dark:text-amber-400 animate-pulse'
                                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-955/20 dark:text-emerald-400'
                                    }`}>
                                      {isSuspended ? 'Suspendue' : !isPaid ? 'Attente Paiement' : 'Active'}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 dark:text-slate-400 font-semibold truncate flex items-center gap-1">
                                    <Building className="w-3 h-3 text-sky-500 shrink-0" />
                                    <span>{profile.eglise}</span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Detail/Control pane */}
                        <div className="lg:col-span-2 space-y-6">
                          {selectedAdminChorale && choraleProfiles[selectedAdminChorale] ? (() => {
                            const choraleName = selectedAdminChorale;
                            const profile = choraleProfiles[choraleName];
                            const isSuspended = profile.status === 'suspended';
                            const isPaid = profile.paid !== false;
                            
                            // Calculate publications (Uploaded cantiques)
                            const publications = allActiveCantiques.filter(c => c.chorale === choraleName);
                            
                            // Calculate gains (Prorata and direct donations)
                            const prorataGains = isPaid ? calculateChoraleProrata(choraleName) : 0;
                            
                            // Direct donations received by this chorale
                            const directDonationsBrut = donationHistory
                              .filter(d => d.chorale === choraleName)
                              .reduce((sum, d) => sum + Number(d.amount), 0);
                            
                            // Net donations (retains 10% commission for the platform, so 90% goes to the chorale)
                            const netDonations = directDonationsBrut * 0.90;
                            
                            // Total available funds to withdraw
                            const totalAvailable = prorataGains + netDonations;

                            return (
                              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm p-6 space-y-6 animate-fade-in">
                                {/* Header */}
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-850 pb-5">
                                  <div className="space-y-1">
                                    <h3 className="font-extrabold text-base text-slate-900 dark:text-white font-sans">{choraleName}</h3>
                                    <p className="text-xs text-sky-500 font-semibold flex items-center gap-1.5">
                                      <Building className="w-3.5 h-3.5" />
                                      <span>{profile.eglise} — {profile.ville}</span>
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-semibold font-sans">
                                      Responsable : {profile.maitreChoeur || "Non renseigné"} (Maitre de Chœur) • {profile.presidentEglise || "Non renseigné"} (Président Paroisse)
                                    </p>
                                  </div>

                                  {/* Disciplinary Buttons Area */}
                                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                    <button
                                      onClick={() => {
                                        setLoggedInUser({
                                          name: choraleName,
                                          type: 'chorale'
                                        });
                                        setActiveView('chorale_space');
                                        showToast(`🚀 Connecté à la console de « ${choraleName} »`, "success");
                                      }}
                                      className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-sm"
                                    >
                                      <Upload className="w-3.5 h-3.5" />
                                      <span>Accéder à sa console</span>
                                    </button>

                                    <button
                                      onClick={() => {
                                        // Toggle suspend status
                                        setChoraleProfiles(prev => {
                                          const curr = prev[choraleName];
                                          if (curr) {
                                            const nextStatus = curr.status === 'suspended' ? 'active' : 'suspended';
                                            return {
                                              ...prev,
                                              [choraleName]: {
                                                ...curr,
                                                status: nextStatus
                                              }
                                            };
                                          }
                                          return prev;
                                        });
                                        showToast(
                                          isSuspended 
                                            ? `✅ La chorale « ${choraleName} » a été réactivée avec succès ! Ses cantiques sont de retour.`
                                            : `⚠️ La chorale « ${choraleName} » a été suspendue temporairement. Elle ne peut plus se connecter et ses cantiques ont été retirés.`,
                                          isSuspended ? "success" : "info"
                                        );
                                      }}
                                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-sm border ${
                                        isSuspended
                                          ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600'
                                          : 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'
                                      }`}
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                      <span>{isSuspended ? 'Réactiver' : 'Suspendre'}</span>
                                    </button>

                                    <button
                                      onClick={() => {
                                        if (confirm(`Êtes-vous absolument sûr de vouloir radier DEFINITIVEMENT la chorale « ${choraleName} » ? Cette action supprimera tous ses cantiques, ses albums, et détruira son profil de manière irréversible.`)) {
                                          // Delete profile
                                          setChoraleProfiles(prev => {
                                            const updated = { ...prev };
                                            delete updated[choraleName];
                                            return updated;
                                          });
                                          // Delete her uploaded hymns
                                          setChoraleUploadedHymns(prev => prev.filter(c => c.chorale !== choraleName));
                                          setSelectedAdminChorale(null);
                                          showToast(`🔥 Radiation réussie : La chorale « ${choraleName} » et tous ses cantiques ont été totalement effacés.`, "error");
                                        }
                                      }}
                                      className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white border border-rose-600 rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-sm"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Radier</span>
                                    </button>
                                  </div>
                                </div>

                                {/* SECTION 1: ACTIVITIES & GAINS CONTROL */}
                                <div className="space-y-3">
                                  <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-400 flex items-center gap-1.5">
                                    <Coins className="w-4 h-4 text-emerald-500" />
                                    <span>Suivi Financier & Gains de la Chorale</span>
                                  </h5>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="bg-slate-50 dark:bg-slate-950/30 border border-slate-100 dark:border-slate-850 p-4 rounded-2xl">
                                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Prorata Abonnements</p>
                                      <h4 className="text-base font-extrabold text-slate-800 dark:text-white mt-1 font-mono">
                                        {prorataGains.toLocaleString()} FCFA
                                      </h4>
                                      <p className="text-[9px] text-slate-400 mt-1">Prélèvement Premium mensuels</p>
                                    </div>

                                    <div className="bg-slate-50 dark:bg-slate-950/30 border border-slate-100 dark:border-slate-850 p-4 rounded-2xl">
                                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Dons Directs (90%)</p>
                                      <h4 className="text-base font-extrabold text-slate-800 dark:text-white mt-1 font-mono">
                                        {netDonations.toLocaleString()} FCFA
                                      </h4>
                                      <p className="text-[9px] text-rose-500 font-bold">10% de commission déduits</p>
                                    </div>

                                    <div className="bg-emerald-50/50 dark:bg-emerald-955/10 border border-emerald-100/50 dark:border-emerald-900/20 p-4 rounded-2xl">
                                      <p className="text-[10px] text-emerald-600 dark:text-emerald-500 font-bold uppercase tracking-wider">Solde Total Retirable</p>
                                      <h4 className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
                                        {totalAvailable.toLocaleString()} FCFA
                                      </h4>
                                      <p className="text-[9px] text-emerald-600 dark:text-emerald-500 font-semibold mt-1">Fonds sécurisés disponibles</p>
                                    </div>
                                  </div>
                                </div>

                                {/* SECTION 2: PUBLICATIONS CONTROL */}
                                <div className="space-y-3 pt-2">
                                  <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-400 flex items-center gap-1.5">
                                    <Music className="w-4 h-4 text-sky-500" />
                                    <span>Cantiques publiés ({publications.length})</span>
                                  </h5>

                                  {publications.length > 0 ? (
                                    <div className="border border-slate-100 dark:border-slate-850 rounded-2xl divide-y divide-slate-100 dark:divide-slate-850 max-h-[250px] overflow-y-auto">
                                      {publications.map((cantique) => (
                                        <div key={cantique.id} className="p-3 flex items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-850/20 transition-all">
                                          <div className="space-y-0.5 min-w-0">
                                            <p className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate">{cantique.title}</p>
                                            <p className="text-[10px] text-slate-400 dark:text-slate-400 font-bold">{cantique.album} • {cantique.category}</p>
                                          </div>
                                          <button
                                            onClick={() => {
                                              setHymnToModerate(cantique);
                                              setModerationReason('');
                                            }}
                                            className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-955/20 dark:hover:bg-rose-955/40 text-rose-600 dark:text-rose-400 text-[10px] font-extrabold rounded-lg transition-all flex items-center gap-1"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            <span>Supprimer</span>
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="p-6 text-center text-slate-400 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                                      Aucun cantique publié par cette chorale.
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })() : (
                            <div className="h-[400px] bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl flex flex-col items-center justify-center p-6 text-center text-slate-400 text-xs space-y-2 shadow-sm">
                              <Building className="w-12 h-12 text-slate-300 dark:text-slate-300" />
                              <p className="font-extrabold text-slate-600 dark:text-slate-400">Sélectionnez une Chorale Validée</p>
                              <p className="text-[11px] text-slate-400 font-semibold max-w-xs leading-relaxed">
                                Cliquez sur une chorale dans le panneau de gauche pour suivre ses gains, ses publications de cantiques et appliquer des mesures disciplinaires.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {adminActiveTab === 'cantiques' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className="p-4 border-b border-slate-100 dark:border-slate-850 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <h4 className="text-sm font-bold text-slate-800 dark:text-white font-sans">
                        Liste de modération des Cantiques ({allActiveCantiques.length})
                      </h4>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-850 text-slate-400 dark:text-slate-400 uppercase tracking-widest font-extrabold text-[10px] border-b border-slate-100 dark:border-slate-850">
                            <th className="p-4">Titre</th>
                            <th className="p-4">Chorale / Paroisse</th>
                            <th className="p-4">Catégorie</th>
                            <th className="p-4">Année</th>
                            <th className="p-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-850 font-medium text-slate-700 dark:text-slate-300">
                          {allActiveCantiques.map((cantique) => (
                            <tr key={cantique.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                              <td className="p-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-955/20 text-[#0EA5E9] flex items-center justify-center shrink-0">
                                    <Music className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <p className="font-extrabold text-slate-900 dark:text-white font-sans">{cantique.title}</p>
                                    <p className="text-[10px] text-slate-400 dark:text-slate-400 font-sans">{cantique.album}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="p-4 font-semibold text-slate-900 dark:text-white font-sans">{cantique.chorale}</td>
                              <td className="p-4">
                                <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full font-bold text-[10px] font-sans">
                                  {cantique.category}
                                </span>
                              </td>
                              <td className="p-4 font-mono">{cantique.year}</td>
                              <td className="p-4 text-right">
                                <button 
                                  onClick={() => {
                                    setHymnToModerate(cantique);
                                    setModerationReason('');
                                  }}
                                  className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-955/15 rounded-xl transition-all"
                                  title="Supprimer avec motif"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {adminActiveTab === 'albums' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className="p-4 border-b border-slate-100 dark:border-slate-850">
                      <h4 className="text-sm font-bold text-slate-800 dark:text-white font-sans">
                        Liste de modération des Albums ({albums.length})
                      </h4>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-850 text-slate-400 dark:text-slate-400 uppercase tracking-widest font-extrabold text-[10px] border-b border-slate-100 dark:border-slate-850">
                            <th className="p-4">Album</th>
                            <th className="p-4">Chorale</th>
                            <th className="p-4">Année</th>
                            <th className="p-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-850 font-medium text-slate-700 dark:text-slate-300">
                          {albums.map((album) => (
                            <tr key={album.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                              <td className="p-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-955/20 text-[#0EA5E9] flex items-center justify-center shrink-0">
                                    <Disc className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <p className="font-extrabold text-slate-900 dark:text-white font-sans">{album.name}</p>
                                    {album.isPublished && <span className="text-[9px] text-emerald-500 font-bold uppercase font-sans">Certifié Publié</span>}
                                  </div>
                                </div>
                              </td>
                              <td className="p-4 font-semibold text-slate-900 dark:text-white font-sans">{album.chorale}</td>
                              <td className="p-4 font-mono">{album.year}</td>
                              <td className="p-4 text-right">
                                <button 
                                  onClick={() => {
                                    if (confirm(`Êtes-vous sûr de vouloir supprimer l'album « ${album.name} » ? Les chansons individuelles resteront actives mais l'album sera retiré.`)) {
                                      const nextAlbums = albums.filter(a => a.id !== album.id);
                                      setAlbums(nextAlbums);
                                      localStorage.setItem('harristesound_albums', JSON.stringify(nextAlbums));
                                      showToast(`🗑️ L'album « ${album.name} » a été supprimé.`, "success");
                                    }
                                  }}
                                  className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-955/15 rounded-xl transition-all"
                                  title="Supprimer l'album"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {adminActiveTab === 'donations' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className="p-4 border-b border-slate-100 dark:border-slate-850 flex flex-col sm:flex-row sm:items-center justify-between gap-4 font-sans">
                      <h4 className="text-sm font-bold text-slate-800 dark:text-white font-sans">
                        Historique des Dons de Soutiens aux Chorales ({donationHistory.length})
                      </h4>
                      <div className="px-3.5 py-1.5 bg-rose-50 dark:bg-rose-955/10 border border-rose-100 dark:border-rose-900/35 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 self-start">
                        <Heart className="w-3.5 h-3.5 fill-rose-500/20" />
                        <span>Cumul total : {donationHistory.reduce((sum, d) => sum + Number(d.amount), 0).toLocaleString()} FCFA</span>
                      </div>
                    </div>

                    {donationHistory.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-850 text-slate-400 dark:text-slate-400 uppercase tracking-widest font-extrabold text-[10px] border-b border-slate-100 dark:border-slate-850">
                              <th className="p-4">Donateur</th>
                              <th className="p-4">Chorale Bénéficiaire</th>
                              <th className="p-4">Montant (FCFA)</th>
                              <th className="p-4">Moyen de Paiement</th>
                              <th className="p-4">Date</th>
                              <th className="p-4">Message</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-850 font-medium text-slate-700 dark:text-slate-300">
                            {donationHistory.map((don) => (
                              <tr key={don.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                                <td className="p-4 font-bold text-slate-900 dark:text-white font-sans">{don.donorName || "Anonyme"}</td>
                                <td className="p-4 font-semibold text-slate-900 dark:text-white font-sans">{don.chorale}</td>
                                <td className="p-4 font-mono font-extrabold text-rose-500 dark:text-rose-400">{Number(don.amount).toLocaleString()} FCFA</td>
                                <td className="p-4">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                    don.paymentMethod === 'Orange' ? 'bg-orange-100 text-orange-850 dark:bg-orange-955/20 dark:text-orange-400' :
                                    don.paymentMethod === 'MTN' ? 'bg-yellow-100 text-yellow-850 dark:bg-yellow-955/20 dark:text-yellow-400' :
                                    don.paymentMethod === 'Wave' ? 'bg-sky-100 text-sky-850 dark:bg-sky-955/20 dark:text-sky-400' :
                                    'bg-indigo-100 text-indigo-800 dark:bg-indigo-955/20 dark:text-indigo-400'
                                  }`}>
                                    {don.paymentMethod}
                                  </span>
                                </td>
                                <td className="p-4 text-slate-400 dark:text-slate-400 font-semibold">{don.date}</td>
                                <td className="p-4 max-w-xs truncate italic text-slate-500 font-sans" title={don.message}>{don.message || "Aucun message"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-12 text-center text-slate-400 text-xs font-sans">
                        Aucun soutien financier enregistré pour le moment.
                      </div>
                    )}
                  </div>
                )}

                {adminActiveTab === 'withdrawals' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm space-y-4 p-6">
                    <div>
                      <h4 className="font-bold text-slate-800 dark:text-white text-base">Validation des Demandes de Retrait</h4>
                      <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">
                        Examinez et validez les demandes de retrait de fonds effectuées par les chorales.
                      </p>
                    </div>

                    {withdrawals.length === 0 ? (
                      <div className="text-center py-12">
                        <p className="text-xs text-slate-400">Aucune demande de retrait pour le moment.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[500px]">
                          <thead>
                            <tr className="text-slate-400 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/60 pb-2">
                              <th className="pb-3 font-semibold">Chorale</th>
                              <th className="pb-3 font-semibold">Montant</th>
                              <th className="pb-3 font-semibold">Date de Demande</th>
                              <th className="pb-3 font-semibold">Statut</th>
                              <th className="pb-3 font-semibold text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {withdrawals.map((w) => (
                              <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/45 transition-colors">
                                <td className="py-4 font-bold text-slate-700 dark:text-slate-300">{w.choraleName}</td>
                                <td className="py-4 font-mono font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">{w.amount.toLocaleString()} FCFA</td>
                                <td className="py-4 text-slate-500">{w.date}</td>
                                <td className="py-4">
                                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    w.status === 'pending' 
                                      ? 'bg-amber-50 dark:bg-amber-955/20 text-amber-600 border border-amber-100/50 dark:border-amber-900/30' 
                                      : w.status === 'approved' 
                                      ? 'bg-emerald-50 dark:bg-emerald-955/20 text-emerald-600 border border-emerald-100/50 dark:border-emerald-900/30'
                                      : 'bg-rose-50 dark:bg-rose-955/20 text-rose-600 border border-rose-100/50 dark:border-rose-900/30'
                                  }`}>
                                    {w.status === 'pending' ? 'En attente' : w.status === 'approved' ? 'Payé (Approuvé)' : 'Refusé'}
                                  </span>
                                </td>
                                <td className="py-4 text-right">
                                  {w.status === 'pending' && (
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        onClick={() => {
                                          setWithdrawals(prev => prev.map(item => {
                                            if (item.id === w.id) {
                                              return { ...item, status: 'approved' };
                                            }
                                            return item;
                                          }));
                                          showToast(`✅ Retrait de ${w.amount.toLocaleString()} FCFA validé pour la chorale « ${w.choraleName} » !`, "success");
                                        }}
                                        className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[10px] font-bold transition-all shadow-sm active:scale-95"
                                      >
                                        Valider
                                      </button>
                                      <button
                                        onClick={() => {
                                          setWithdrawals(prev => prev.map(item => {
                                            if (item.id === w.id) {
                                              return { ...item, status: 'rejected' };
                                            }
                                            return item;
                                          }));
                                          showToast(`❌ Demande de retrait rejetée pour la chorale « ${w.choraleName} ».`, "info");
                                        }}
                                        className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold transition-all shadow-sm active:scale-95"
                                      >
                                        Rejeter
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {adminActiveTab === 'admin_gains' && (() => {
                  const paidChoralesCount = Object.values(choraleProfiles).filter((p: any) => p.paid === true).length;
                  const registrationGains = paidChoralesCount * 800;
                  
                  const totalDonationsAmount = donationHistory.reduce((sum, d) => sum + Number(d.amount), 0);
                  const donationCommissions = totalDonationsAmount * 0.10;
                  
                  const platformSubscriptionGains = Math.round(subscriptionRevenue * 0.30);
                  
                  const totalAdminGains = platformSubscriptionGains + donationCommissions + registrationGains;
                  const totalAdminWithdrawalsAmount = adminWithdrawals.reduce((sum, w) => sum + w.amount, 0);
                  const adminCurrentBalance = totalAdminGains - totalAdminWithdrawalsAmount;

                  return (
                    <div className="space-y-6 animate-fade-in">
                      {/* Financial statistics dashboard */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 space-y-1 relative overflow-hidden">
                          <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/5 rounded-full translate-x-6 -translate-y-6" />
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-sans">Gains d'Abonnement (30%)</p>
                          <p className="text-xl font-display font-black text-slate-900 dark:text-white font-mono">
                            {platformSubscriptionGains.toLocaleString()} <span className="text-xs font-bold font-sans text-slate-400">FCFA</span>
                          </p>
                          <p className="text-[10px] text-slate-400">30% retenus de {subscriptionRevenue.toLocaleString()} FCFA</p>
                        </div>

                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 space-y-1 relative overflow-hidden">
                          <div className="absolute top-0 right-0 w-20 h-20 bg-sky-500/5 rounded-full translate-x-6 -translate-y-6" />
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-sans">Commissions Dons (10%)</p>
                          <p className="text-xl font-display font-black text-slate-900 dark:text-white font-mono">
                            {donationCommissions.toLocaleString()} <span className="text-xs font-bold font-sans text-slate-400">FCFA</span>
                          </p>
                          <p className="text-[10px] text-slate-400">10% de {totalDonationsAmount.toLocaleString()} FCFA récoltés</p>
                        </div>

                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 space-y-1 relative overflow-hidden">
                          <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-500/5 rounded-full translate-x-6 -translate-y-6" />
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-sans">Frais d'Inscriptions (100%)</p>
                          <p className="text-xl font-display font-black text-slate-900 dark:text-white font-mono">
                            {registrationGains.toLocaleString()} <span className="text-xs font-bold font-sans text-slate-400">FCFA</span>
                          </p>
                          <p className="text-[10px] text-slate-400">{paidChoralesCount} chorale(s) active(s) (800 FCFA/u)</p>
                        </div>

                        <div className="bg-emerald-500/5 dark:bg-emerald-955/10 border border-emerald-500/20 rounded-2xl p-5 space-y-1 relative overflow-hidden">
                          <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/10 rounded-full translate-x-6 -translate-y-6" />
                          <p className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wider font-sans">Solde Admin Retirable</p>
                          <p className="text-2xl font-display font-black text-emerald-600 dark:text-emerald-400 font-mono">
                            {adminCurrentBalance.toLocaleString()} <span className="text-xs font-black font-sans">FCFA</span>
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">Cumul total : {totalAdminGains.toLocaleString()} FCFA</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Simulation panel */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xs">
                          <div>
                            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Transfert Mobile Money (Wave, Orange, MTN)</h4>
                            <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">
                              En tant qu'administrateur suprême, vous pouvez instantanément virer les fonds collectés de la plateforme vers votre compte personnel.
                            </p>
                          </div>

                          <div className="space-y-3 text-xs font-semibold">
                            <div>
                              <label className="text-slate-500 dark:text-slate-400 block mb-1">Montant à transférer (FCFA)</label>
                              <input 
                                type="number"
                                id="admin-withdrawal-amount-input"
                                placeholder="Min. 100 FCFA"
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl font-mono text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-slate-500 dark:text-slate-400 block mb-1">Réseau de paiement</label>
                              <select 
                                id="admin-withdrawal-operator-select"
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                              >
                                <option value="Wave">Wave Côte d'Ivoire</option>
                                <option value="Orange">Orange Money</option>
                                <option value="MTN">MTN MoMo</option>
                                <option value="Moov">Moov Money</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-slate-500 dark:text-slate-400 block mb-1 font-sans">Numéro de téléphone destinataire</label>
                              <input 
                                type="text"
                                id="admin-withdrawal-phone-input"
                                placeholder="Ex: 07 55 44 33 22"
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 rounded-xl font-mono text-xs font-bold focus:outline-none"
                              />
                            </div>

                            <button 
                              type="button"
                              onClick={() => {
                                const amountInput = document.getElementById('admin-withdrawal-amount-input') as HTMLInputElement;
                                const operatorSelect = document.getElementById('admin-withdrawal-operator-select') as HTMLSelectElement;
                                const phoneInput = document.getElementById('admin-withdrawal-phone-input') as HTMLInputElement;

                                const amount = Number(amountInput?.value || 0);
                                const operator = operatorSelect?.value || 'Wave';
                                const phone = phoneInput?.value || '';

                                if (amount < 100) {
                                  showToast("⚠️ Le montant minimum de retrait est de 100 FCFA.", "info");
                                  return;
                                }
                                if (amount > adminCurrentBalance) {
                                  showToast("⚠️ Solde insuffisant pour cette opération.", "info");
                                  return;
                                }
                                if (!phone) {
                                  showToast("⚠️ Veuillez spécifier le numéro de téléphone pour le transfert.", "info");
                                  return;
                                }

                                // Create immediate administrative withdrawal
                                const newWithdrawal = {
                                  id: Math.random().toString(36).substr(2, 9),
                                  amount: amount,
                                  date: new Date().toLocaleDateString('fr-FR'),
                                  status: 'completed' as const,
                                  payoutMethod: operator,
                                  phone: phone
                                };

                                setAdminWithdrawals(prev => [newWithdrawal, ...prev]);
                                showToast(`💸 Retrait réussi ! ${amount.toLocaleString()} FCFA transférés instantanément par ${operator} au ${phone} !`, "success");
                                
                                // Clear inputs
                                if (amountInput) amountInput.value = '';
                                if (phoneInput) phoneInput.value = '';
                              }}
                              className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-black rounded-xl text-xs shadow-md transition-all active:scale-95 flex items-center justify-center gap-2"
                            >
                              <span>💰 Transférer les Fonds Instantanément</span>
                            </button>
                          </div>
                        </div>

                        {/* Withdrawals list */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xs">
                          <div>
                            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Historique des Retraits Admin</h4>
                            <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Retraits de gestion de la plateforme déjà effectués.</p>
                          </div>

                          {adminWithdrawals.length === 0 ? (
                            <div className="text-center py-12">
                              <p className="text-xs text-slate-400">Aucun retrait n'a été effectué par l'administration.</p>
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[280px] overflow-y-auto pr-1">
                              {adminWithdrawals.map(w => (
                                <div key={w.id} className="flex justify-between items-center py-3">
                                  <div>
                                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{w.amount.toLocaleString()} FCFA</p>
                                    <p className="text-[10px] text-slate-400 dark:text-slate-400">{w.date} via {w.payoutMethod} ({w.phone})</p>
                                  </div>
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-955/20 dark:text-emerald-400">
                                    Virement Effectué
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

          </div>
        </main>
      </div>

      {/* PERSISTENT AUDIO PLAYER BAR (Bottom - Fixed & Floating for Modernity) */}
      <footer 
        className={`fixed bottom-3 left-3 right-3 md:bottom-4 md:left-[calc(50%+8rem)] md:right-auto md:-translate-x-1/2 md:w-[calc(100%-18rem)] max-w-5xl h-20 md:h-24 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/50 dark:border-slate-800/80 rounded-2xl px-4 md:px-6 py-3 flex justify-between items-center z-50 select-none shadow-[0_15px_35px_-5px_rgba(14,165,233,0.12)] dark:shadow-[0_20px_40px_-5px_rgba(0,0,0,0.5)] transition-all duration-500 ease-in-out transform overflow-hidden ${hasSelectedTrack && currentTrack?.id && currentTrack.id !== 'placeholder-none' && currentTrack.id !== 'placeholder' ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-32 opacity-0 scale-95 pointer-events-none'}`} 
        id="audio-player-bar"
      >
        {/* Mobile progress bar (Clipped by rounded-2xl of the footer) */}
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-slate-100 dark:bg-slate-800/60 md:hidden overflow-hidden">
          <div 
            className="h-full bg-gradient-to-r from-sky-400 to-[#0EA5E9]" 
            style={{ width: `${(currentTime / (duration || 100)) * 100}%` }}
          />
          <input 
            type="range" 
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => handleSeek(parseFloat(e.target.value))}
            className="absolute top-0 left-0 w-full h-[3px] opacity-0 cursor-pointer p-0 m-0 z-10"
            title="Progression"
          />
        </div>
        
        {/* Responsive Content Wrapper: Split mobile and desktop layouts gracefully */}
        
        {/* Left Side: Track Details (Clickable to expand full player on all devices) */}
        <div 
          onClick={() => {
            setShowMobilePlayer(true);
          }}
          className="flex items-center gap-3 min-w-0 flex-1 md:flex-initial md:w-[30%] cursor-pointer group" 
          id="player-track-details"
        >
          <div className="w-11 h-11 md:w-14 md:h-14 bg-sky-100 dark:bg-sky-950/40 rounded-xl overflow-hidden shrink-0 relative shadow-md border border-slate-100/50 dark:border-slate-800/80">
            <img 
              src={currentTrack.image} 
              alt={currentTrack.title} 
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" 
            />
            {isPlaying && (
              <div className="absolute inset-0 bg-sky-500/10 flex items-center justify-center">
                <div className="flex gap-0.5 items-end h-3 md:h-5 w-3 md:w-5">
                  <div className="w-0.5 md:w-1 bg-sky-500 rounded-sm animate-[bounce_1s_infinite_100ms] h-2 md:h-3"></div>
                  <div className="w-0.5 md:w-1 bg-sky-500 rounded-sm animate-[bounce_1s_infinite_300ms] h-3 md:h-5"></div>
                  <div className="w-0.5 md:w-1 bg-sky-500 rounded-sm animate-[bounce_1s_infinite_200ms] h-2.5 md:h-4"></div>
                </div>
              </div>
            )}
          </div>
          <div className="truncate min-w-0 flex-1">
            <p className="text-xs md:text-sm font-extrabold text-slate-900 dark:text-white truncate hover:text-[#0EA5E9] transition-colors flex items-center gap-1">
              <span className="truncate">{currentTrack.title}</span>
              <ChevronUp className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0 animate-bounce" />
            </p>
            <p 
              onClick={(e) => {
                e.stopPropagation(); // Avoid triggering expand
                handleChoraleClick(currentTrack.chorale);
              }}
              className="text-[9px] md:text-[11px] text-slate-400 dark:text-slate-400 hover:text-sky-500 dark:hover:text-sky-400 hover:underline cursor-pointer font-semibold uppercase truncate mt-0.5"
              title="Voir le profil de la chorale"
            >
              {currentTrack.chorale}
            </p>
          </div>
          
          {/* Favorites Heart Button (Desktop Only) */}
          <button 
            onClick={(e) => {
              e.stopPropagation();
              toggleLikeTrack(currentTrack.id);
            }}
            className={`hidden md:block p-1.5 rounded-lg transition-colors shrink-0 mr-1.5 sm:mr-3 md:mr-5 ${likedTracks.includes(currentTrack.id) ? 'text-rose-500 bg-rose-50 dark:bg-rose-950/20' : 'text-slate-400 dark:text-slate-400 hover:text-rose-500 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
            title={likedTracks.includes(currentTrack.id) ? "Retirer des favoris" : "Aimer"}
          >
            <Heart className="w-4 h-4 md:w-4.5 md:h-4.5 fill-current" />
          </button>
        </div>

        {/* MOBILE LAYOUT CONTROLS (Compact, Spaced, No Overlap) */}
        <div className="flex md:hidden items-center gap-3 shrink-0" id="player-mobile-controls">
          {/* Quick Like on mobile */}
          <button 
            onClick={(e) => {
              e.stopPropagation();
              toggleLikeTrack(currentTrack.id);
            }}
            className={`p-2 rounded-xl transition-colors ${likedTracks.includes(currentTrack.id) ? 'text-rose-500 bg-rose-50 dark:bg-rose-950/25' : 'text-slate-400 dark:text-slate-400'}`}
            title="Aimer"
          >
            <Heart className={`w-5 h-5 ${likedTracks.includes(currentTrack.id) ? 'fill-current' : ''}`} />
          </button>

          {/* Play/Pause on mobile */}
          <button 
            onClick={(e) => {
              e.stopPropagation();
              handlePlayPause();
            }}
            className="w-10 h-10 rounded-full bg-[#0EA5E9] hover:bg-sky-500 text-white flex items-center justify-center transition-all shadow-md active:scale-95 shrink-0"
            title={isPlaying ? "Pause" : "Lecture"}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 text-white fill-current" />
            ) : (
              <Play className="w-4 h-4 text-white fill-current translate-x-0.5" />
            )}
          </button>

          {/* Next button on mobile */}
          <button 
            onClick={(e) => {
              e.stopPropagation();
              handleNextTrack();
            }}
            className="p-2 text-slate-500 dark:text-slate-400 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors shrink-0"
            title="Suivant"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>

          {/* Close button on mobile */}
          <button 
            onClick={(e) => {
              e.stopPropagation();
              setIsPlaying(false);
              setHasSelectedTrack(false);
              if (audioRef.current) audioRef.current.pause();
            }}
            className="p-1.5 text-slate-400 dark:text-slate-400 hover:text-rose-500 rounded-xl transition-colors shrink-0"
            title="Fermer le lecteur"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* DESKTOP LAYOUT CONTROLS (Center & Timeline) */}
        <div className="hidden md:flex flex-col items-center gap-1 md:gap-2 w-[40%] max-w-xl" id="player-controls">
          <div className="flex items-center gap-5 justify-center">
            <button 
              onClick={() => setIsShuffling(!isShuffling)}
              className={`p-1.5 rounded-lg transition-colors ${isShuffling ? 'text-[#0EA5E9] bg-sky-50 dark:bg-sky-950/25' : 'text-slate-400 dark:text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
              title="Aléatoire"
            >
              <Radio className="w-4 h-4" />
            </button>
            <button 
              onClick={handlePrevTrack}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50 p-1.5 rounded-lg transition-all"
              title="Précédent"
            >
              <SkipBack className="w-4 h-4 md:w-5 md:h-5 fill-current" />
            </button>
            <button 
              onClick={handlePlayPause}
              className="w-10 h-10 rounded-full bg-[#0EA5E9] hover:bg-sky-500 hover:scale-105 active:scale-95 text-white flex items-center justify-center transition-all shadow-[0_3px_10px_rgba(14,165,233,0.3)] shrink-0"
              title={isPlaying ? "Pause" : "Lecture"}
              id="player-play-btn"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 text-white fill-current" />
              ) : (
                <Play className="w-4 h-4 text-white fill-current translate-x-0.5" />
              )}
            </button>
            <button 
              onClick={handleNextTrack}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50 p-1.5 rounded-lg transition-all"
              title="Suivant"
            >
              <SkipForward className="w-4 h-4 md:w-5 md:h-5 fill-current" />
            </button>
            <button 
              onClick={() => setIsLooping(!isLooping)}
              className={`p-1.5 rounded-lg transition-colors ${isLooping ? 'text-[#0EA5E9] bg-sky-50 dark:bg-sky-950/25' : 'text-slate-400 dark:text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
              title="Répéter"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* Timeline slider (Desktop Only) */}
          <div className="flex items-center gap-2.5 w-full text-[10px] text-slate-400 dark:text-slate-400 font-mono select-none">
            <span className="w-8 text-right font-medium">{formatTime(currentTime)}</span>
            <input 
              type="range" 
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(e) => handleSeek(parseFloat(e.target.value))}
              style={{ 
                background: `linear-gradient(to right, #0EA5E9 0%, #0EA5E9 ${(currentTime / (duration || 100)) * 100}%, rgba(148, 163, 184, 0.2) ${(currentTime / (duration || 100)) * 100}%, rgba(148, 163, 184, 0.2) 100%)` 
              }}
              className="flex-1 h-[4px] rounded-full appearance-none cursor-pointer focus:outline-none transition-all accent-[#0EA5E9]"
            />
            <span className="w-8 text-left font-medium">{formatTime(duration)}</span>
          </div>
        </div>

        {/* DESKTOP LAYOUT CONTROLS (Right Side utilities: Volume, Lyrics, Queue) */}
        <div className="hidden md:flex items-center gap-3 w-[30%] justify-end" id="player-extra-controls">
          {/* File d'attente */}
          <button 
            onClick={() => {
              setShowQueuePanel(!showQueuePanel);
              setShowLyricsPanel(false);
            }}
            className={`p-1.5 rounded-lg transition-all relative ${showQueuePanel ? 'bg-sky-50 dark:bg-sky-950/40 text-[#0EA5E9]' : 'text-slate-400 dark:text-slate-400 hover:text-[#0EA5E9] hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
            title="Afficher la file d'attente"
          >
            <ListMusic className="w-4.5 h-4.5" />
            {playQueue.length > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-sky-500 text-[9px] font-bold text-white">
                {playQueue.length}
              </span>
            )}
          </button>

          {/* Paroles */}
          <button 
            onClick={() => {
              setShowLyricsPanel(!showLyricsPanel);
              setShowQueuePanel(false);
            }}
            className={`p-1.5 rounded-lg transition-all ${showLyricsPanel ? 'bg-sky-50 dark:bg-sky-950/40 text-[#0EA5E9]' : 'text-slate-400 dark:text-slate-400 hover:text-[#0EA5E9] hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
            title="Afficher les paroles et la traduction"
          >
            <BookOpen className="w-4.5 h-4.5" />
          </button>

          {/* Téléchargement */}
          <button 
            onClick={() => handleDownloadTrack(currentTrack)}
            className="p-1.5 rounded-lg transition-colors text-slate-400 dark:text-slate-400 hover:text-emerald-500 hover:bg-slate-50 dark:hover:bg-slate-800/50"
            title="Télécharger pour écouter hors ligne"
          >
            <Download className="w-4.5 h-4.5" />
          </button>

          <div className="h-4 w-[1px] bg-slate-200 dark:bg-slate-800/80 mx-1"></div>

          {/* Volume control with interactive slide-out */}
          <div 
            className="relative flex items-center gap-1.5 bg-slate-100/50 dark:bg-slate-800/40 p-1 rounded-xl border border-slate-200/40 dark:border-slate-800/40"
            onMouseEnter={() => setShowVolumeSlider(true)}
            onMouseLeave={() => setShowVolumeSlider(false)}
          >
            <button 
              onClick={() => {
                setIsMuted(!isMuted);
                setShowVolumeSlider(prev => !prev);
              }}
              className="text-slate-400 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-1 rounded-lg transition-colors cursor-pointer"
              title="Volume"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4.5 h-4.5 text-rose-500 animate-pulse" />
              ) : volume < 0.4 ? (
                <Volume1 className="w-4.5 h-4.5 text-[#0EA5E9]" />
              ) : (
                <Volume2 className="w-4.5 h-4.5 text-[#0EA5E9]" />
              )}
            </button>
            <div 
              className={`overflow-hidden transition-all duration-300 ease-in-out flex items-center ${showVolumeSlider ? 'w-20 opacity-100 pr-1' : 'w-0 opacity-0'}`}
            >
              <input 
                type="range" 
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  setVolume(parseFloat(e.target.value));
                  setIsMuted(false);
                }}
                style={{ 
                  background: `linear-gradient(to right, #0EA5E9 0%, #0EA5E9 ${(isMuted ? 0 : volume) * 100}%, rgba(148, 163, 184, 0.2) ${(isMuted ? 0 : volume) * 100}%, rgba(148, 163, 184, 0.2) 100%)` 
                }}
                className="w-20 h-[4px] rounded-full appearance-none cursor-pointer focus:outline-none transition-all accent-[#0EA5E9]"
                title="Volume"
              />
            </div>
          </div>

          {/* Close Player Button (Desktop) */}
          <button 
            onClick={(e) => {
              e.stopPropagation();
              setIsPlaying(false);
              setHasSelectedTrack(false);
              if (audioRef.current) audioRef.current.pause();
            }}
            className="p-1.5 rounded-lg transition-colors text-slate-400 dark:text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 ml-2"
            title="Fermer le lecteur"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
      </footer>

      {/* MODAL 1: LOGIN SIMULATION MODAL */}
      {showLoginModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" id="modal-login">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl relative space-y-4">
            <button 
              onClick={() => setShowLoginModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center">
              <h4 className="text-lg font-display font-bold text-slate-900 dark:text-white">Se connecter à HarristeSound</h4>
              <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Connectez-vous pour retrouver vos favoris</p>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Email ou N° de Téléphone</label>
                <input 
                  type="text" 
                  required
                  placeholder="Ex: jean.k@gmail.com"
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                />
                <span className="text-[9px] text-slate-400 dark:text-slate-400 mt-1 block">Astuce : Tapez "chorale" pour vous connecter en tant que Chorale Bregbo.</span>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Mot de passe</label>
                <input 
                  type="password" 
                  required
                  placeholder="••••••••"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                />
              </div>

              <div className="flex gap-2">
                <button 
                  type="button"
                  onClick={() => setShowLoginModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all text-center"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  className="flex-[2] py-2.5 bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold rounded-xl transition-all shadow-sm"
                >
                  Se connecter
                </button>
              </div>

              {Object.keys(choraleProfiles).length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider text-center">Ou accédez directement à votre Espace Chorale :</p>
                  <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {Object.keys(choraleProfiles).map((cName) => (
                      <button
                        key={cName}
                        type="button"
                        onClick={() => {
                          setLoggedInUser({
                            name: cName,
                            type: 'chorale'
                          });
                          setShowLoginModal(false);
                          setActiveView('chorale_space');
                          showToast(`🔓 Connecté à l'Espace Chorale de ${cName}`, "success");
                        }}
                        className="text-left px-3 py-2 bg-emerald-50 dark:bg-emerald-950/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-bold border border-emerald-200/50 dark:border-emerald-800/50 flex items-center justify-between transition-all"
                      >
                        <span className="truncate">{cName}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SECURE CONFIDENTIAL ADMIN LOGIN */}
      {showAdminLoginModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md flex items-center justify-center z-50 p-4" id="modal-admin-login">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl relative space-y-4 text-white">
            <button 
              onClick={() => {
                setShowAdminLoginModal(false);
                setAdminPasswordInput('');
              }}
              className="absolute top-4 right-4 text-slate-500 hover:text-slate-350 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-sky-500/10 text-[#0EA5E9] rounded-2xl flex items-center justify-center mx-auto border border-sky-500/20 shadow-inner">
                <Shield className="w-6 h-6" />
              </div>
              <h4 className="text-base font-display font-bold">Portail Confidentiel</h4>
              <p className="text-[11px] text-slate-400">
                Administration et supervision de la plateforme HarristeSound.
              </p>
            </div>

            <form onSubmit={(e) => {
              e.preventDefault();
              if (adminPasswordInput === 'admin2026' || adminPasswordInput === '7777') {
                setShowAdminLoginModal(false);
                setAdminPasswordInput('');
                setPreviousView(activeView);
                setActiveView('admin_console');
                showToast("🔓 Connexion réussie à la console d'administration.", "success");
              } else {
                showToast("❌ Clé d'accès incorrecte ou invalide.", "error");
              }
            }} className="space-y-4">
              <div>
                <label className="block text-[10px] uppercase font-extrabold tracking-wider text-slate-400 mb-1.5">Clé d'administration sécurisée</label>
                <input 
                  type="password" 
                  required
                  placeholder="Saisir le code d'accès"
                  value={adminPasswordInput}
                  onChange={(e) => setAdminPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500/30 transition-all font-mono"
                  autoFocus
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button 
                  type="button"
                  onClick={() => {
                    setShowAdminLoginModal(false);
                    setAdminPasswordInput('');
                  }}
                  className="flex-1 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 text-xs font-bold rounded-xl transition-all border border-slate-700/50"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-2 bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold rounded-xl transition-all shadow-sm"
                >
                  Déverrouiller
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CANTIQUE MODERATION & DELETION REASON */}
      {hymnToModerate && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md flex items-center justify-center z-50 p-4 font-sans" id="modal-moderation-hymn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative space-y-4 text-white">
            <button 
              onClick={() => {
                setHymnToModerate(null);
                setModerationReason('');
              }}
              className="absolute top-4 right-4 text-slate-500 hover:text-slate-350 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-rose-500/10 text-rose-500 rounded-2xl flex items-center justify-center mx-auto border border-rose-500/20 shadow-inner">
                <AlertTriangle className="w-6 h-6 animate-pulse" />
              </div>
              <h4 className="text-base font-display font-bold">Modération de Cantique</h4>
              <p className="text-xs text-slate-400">
                Vous vous apprêtez à supprimer définitivement le cantique <strong className="text-slate-200">« {hymnToModerate.title} »</strong> de la plateforme.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block text-[10px] uppercase font-extrabold tracking-wider text-slate-400">Motif de suppression réglementaire (Obligatoire)</label>
              
              <div className="space-y-2.5">
                <label className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                  moderationReason === 'non_harriste' 
                    ? 'bg-rose-950/30 border-rose-500/50 text-white' 
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}>
                  <input 
                    type="radio" 
                    name="moderation_reason"
                    checked={moderationReason === 'non_harriste'}
                    onChange={() => setModerationReason('non_harriste')}
                    className="mt-0.5 text-rose-500 focus:ring-rose-500 bg-slate-950 border-slate-800"
                  />
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold">Ce n'est pas un cantique harriste</p>
                    <p className="text-[10px] text-slate-400 leading-relaxed">Style, rythme ou doctrine non conformiste aux préceptes.</p>
                  </div>
                </label>

                <label className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                  moderationReason === 'mauvaise_qualite' 
                    ? 'bg-rose-950/30 border-rose-500/50 text-white' 
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}>
                  <input 
                    type="radio" 
                    name="moderation_reason"
                    checked={moderationReason === 'mauvaise_qualite'}
                    onChange={() => setModerationReason('mauvaise_qualite')}
                    className="mt-0.5 text-rose-500 focus:ring-rose-500 bg-slate-950 border-slate-800"
                  />
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold">Enregistrement de mauvaise qualité</p>
                    <p className="text-[10px] text-slate-400 leading-relaxed">Le fichier audio grésille excessivement, sature ou est inaudible.</p>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button 
                onClick={() => {
                  setHymnToModerate(null);
                  setModerationReason('');
                }}
                className="flex-1 py-2.5 bg-slate-850 hover:bg-slate-800 text-slate-300 text-xs font-bold rounded-xl transition-all border border-slate-800"
              >
                Annuler
              </button>
              <button 
                disabled={!moderationReason}
                onClick={async () => {
                  if (!hymnToModerate || !moderationReason) return;
                  
                  // 1. Delete from remote MySQL server
                  try {
                    await deleteFirestoreCantique(hymnToModerate.id);
                  } catch (e) {
                    console.error("Failed to delete cantique from remote server database:", e);
                  }

                  // 2. Delete by adding ID to deletedHymnIds
                  setDeletedHymnIds(prev => {
                    const next = [...prev, hymnToModerate.id];
                    localStorage.setItem('harristesound_deleted_hymns', JSON.stringify(next));
                    return next;
                  });

                  // 3. Filter out of uploaded hymns list if applicable
                  setChoraleUploadedHymns(prev => {
                    const next = prev.filter(c => c.id !== hymnToModerate.id);
                    localStorage.setItem('harristesound_hymns', JSON.stringify(next));
                    return next;
                  });

                  // 4. Update player if the deleted song is currently selected
                  if (currentTrack.id === hymnToModerate.id) {
                    setIsPlaying(false);
                    const remaining = [...CANTIQUE_LIST, ...choraleUploadedHymns].filter(
                      c => c.id !== hymnToModerate.id && !deletedHymnIds.includes(c.id)
                    );
                    setCurrentTrack(remaining[0] || PLACEHOLDER_TRACK);
                  }

                  const reasonText = moderationReason === 'non_harriste' 
                    ? "Ce n'est pas un cantique harriste" 
                    : "Enregistrement de mauvaise qualité";

                  showToast(`🗑️ Cantique supprimé. Motif : ${reasonText}.`, "success");
                  
                  setHymnToModerate(null);
                  setModerationReason('');
                }}
                className={`flex-1 py-2.5 text-white text-xs font-bold rounded-xl transition-all shadow-sm ${
                  moderationReason 
                    ? 'bg-rose-600 hover:bg-rose-700 cursor-pointer' 
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-800/50'
                }`}
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: PLAYLIST CREATION MODAL */}
      {showPlaylistModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" id="modal-create-playlist">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl relative space-y-4">
            <button 
              onClick={() => setShowPlaylistModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center">
              <h4 className="text-lg font-display font-bold text-slate-900 dark:text-white">Nouvelle Playlist</h4>
              <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Donnez un titre inspirant à votre sélection de chants</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Nom de la playlist <span className="text-red-500">*</span></label>
                <input 
                  type="text" 
                  required
                  placeholder="Ex: Louange du Matin"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                />
              </div>

              <div className="flex gap-2">
                <button 
                  onClick={() => setShowPlaylistModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all text-center"
                >
                  Annuler
                </button>
                <button 
                  onClick={createPlaylist}
                  className="flex-[2] py-2.5 bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold rounded-xl transition-all"
                >
                  Créer la playlist
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: VIRTUAL HYMN UPLOAD MODAL */}
      {showHymnUploadModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-50 p-4 overflow-y-auto animate-fade-in" id="modal-upload-hymn">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 md:p-8 shadow-2xl relative my-8">
            <button 
              onClick={() => setShowHymnUploadModal(false)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-650 dark:hover:text-slate-200 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center mb-5">
              <span className="bg-sky-50 dark:bg-sky-950/40 text-sky-500 text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border border-sky-100 dark:border-sky-900/30 tracking-wider">
                Auditorium National
              </span>
              <h4 className="text-xl font-display font-black text-slate-900 dark:text-white mt-2.5">Publier un nouveau Cantique</h4>
              <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Partagez votre chant sacré et inspirez les fidèles du monde entier</p>
            </div>

            {/* Guide d'association à l'album */}
            <div className="bg-sky-50/50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/30 rounded-2xl p-4 mb-5 flex items-start gap-3">
              <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-sky-900 dark:text-sky-400">💿 Comment ajouter ce cantique à un album ?</p>
                <p className="text-[11px] text-sky-700 dark:text-sky-500/90 leading-relaxed font-medium">
                  Créez d'abord votre album dans l'onglet <strong>« Albums »</strong> de votre Espace Chorale. Lors de la publication du chant ci-dessous, sélectionnez simplement cet album dans le menu déroulant <strong>« Associer à un Album »</strong>. Dès qu'un album atteint 5 cantiques, il est certifié <strong>Complet</strong> !
                </p>
              </div>
            </div>

            <form onSubmit={handlePublishHymn} className="space-y-5">
              {/* Audio file upload area - MODERNIZED */}
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Enregistrement sonore (Fichier audio) <span className="text-red-500">*</span>
                </label>
                <div className="p-6 bg-gradient-to-b from-slate-50 to-slate-100/50 dark:from-slate-800 dark:to-slate-850/30 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl text-center relative hover:border-sky-400 dark:hover:border-sky-500 transition-all group overflow-hidden shadow-inner">
                  <input 
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioFileChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    id="chorale-audio-upload-input"
                  />
                  {newHymnForm.audioFileName ? (
                    <div className="flex flex-col items-center justify-center gap-2 animate-fade-in">
                      {/* Equalizer Waveform mockup animation when audio file loaded */}
                      <div className="flex items-center gap-1.5 h-8 my-1.5">
                        <span className="w-1 bg-emerald-500 rounded-full animate-pulse h-4" />
                        <span className="w-1 bg-emerald-400 rounded-full animate-pulse h-7 [animation-delay:0.1s]" />
                        <span className="w-1 bg-emerald-500 rounded-full animate-pulse h-5 [animation-delay:0.2s]" />
                        <span className="w-1 bg-emerald-400 rounded-full animate-pulse h-8 [animation-delay:0.15s]" />
                        <span className="w-1 bg-emerald-500 rounded-full animate-pulse h-6 [animation-delay:0.3s]" />
                      </div>
                      <div className="p-2 bg-emerald-500 text-white rounded-full shadow-md shadow-emerald-200/50 dark:shadow-none animate-bounce">
                        <FileAudio className="w-6 h-6 shrink-0" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-[280px] mx-auto">
                          {newHymnForm.audioFileName}
                        </p>
                        <p className="text-[10px] text-emerald-500 dark:text-emerald-400 font-extrabold mt-0.5">Fichier prêt pour la publication • Durée estimée : {newHymnForm.duration}</p>
                      </div>
                      <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 mt-2 bg-white dark:bg-slate-900 px-3 py-1 rounded-lg border border-slate-100 dark:border-slate-800 pointer-events-none">
                        Glissez un autre fichier pour remplacer
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-3 py-2">
                      <div className="w-12 h-12 bg-sky-50 dark:bg-sky-950/50 text-sky-500 rounded-2xl flex items-center justify-center mx-auto shadow-sm group-hover:scale-110 group-hover:bg-sky-500 group-hover:text-white transition-all duration-300">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Faites glisser votre chant ici</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-400">Formats acceptés : MP3, WAV, M4A (Max 20 Mo)</p>
                      </div>
                      <div className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-[10px] font-bold inline-block shadow-sm hover:shadow transition-all group-hover:border-sky-400">
                        Parcourir les fichiers
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Titre du Cantique <span className="text-red-500">*</span></label>
                <input 
                  type="text" 
                  required
                  placeholder="Ex: Hosanna Gloire au Roi"
                  value={newHymnForm.title}
                  onChange={(e) => setNewHymnForm({ ...newHymnForm, title: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all font-semibold"
                />
              </div>

              {/* Photo de couverture du cantique (Cover image) - MODERNIZED */}
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Photo de couverture du Cantique</label>
                <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-150 dark:border-slate-800/80 rounded-2xl">
                  {/* Modern uploader placeholder or preview */}
                  <div className="relative group shrink-0">
                    <div className="w-24 h-24 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-md relative">
                      {newHymnForm.coverUrl ? (
                        <>
                          <img src={newHymnForm.coverUrl} alt="Aperçu" className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <span className="text-[9px] text-white font-extrabold uppercase bg-black/60 px-2 py-1 rounded-md">Changer</span>
                          </div>
                        </>
                      ) : (
                        <div className="text-center space-y-1">
                          <Music className="w-7 h-7 text-slate-350 dark:text-slate-400 mx-auto" />
                          <span className="text-[9px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest block">Art</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex-1 text-center sm:text-left space-y-2">
                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Illustration personnalisée</p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-400 mt-0.5">Optionnel. S'il n'y a pas d'image, le chant héritera de la pochette de l'album associé.</p>
                    </div>
                    <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                      <label className="px-3.5 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer transition-all shadow-sm">
                        Sélectionner une image...
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onloadend = () => {
                                setNewHymnForm({
                                  ...newHymnForm,
                                  coverFile: file,
                                  coverFileName: file.name,
                                  coverUrl: reader.result as string
                                });
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </label>
                      {newHymnForm.coverUrl && (
                        <button
                          type="button"
                          onClick={() => setNewHymnForm({ ...newHymnForm, coverUrl: '', coverFile: null, coverFileName: '' })}
                          className="px-3 py-1.5 text-[10px] font-bold text-red-500 hover:text-red-600 border border-red-100 dark:border-red-950 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 transition-all"
                        >
                          Supprimer
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Associer à un Album</label>
                  {(() => {
                    const choraleAlbums = albums.filter(a => normalizeChoraleName(a.chorale) === normalizeChoraleName(loggedInUser?.name || choraleForm.nomChorale || ""));
                    return (
                      <select 
                        value={newHymnForm.albumId || ''}
                        onChange={(e) => {
                          const selectedId = e.target.value;
                          if (selectedId) {
                            const albumObj = albums.find(a => a.id === selectedId);
                            setNewHymnForm({
                              ...newHymnForm,
                              albumId: selectedId,
                              album: albumObj ? albumObj.name : 'Single'
                            });
                          } else {
                            setNewHymnForm({
                              ...newHymnForm,
                              albumId: undefined,
                              album: 'Single'
                            });
                          }
                        }}
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all font-semibold"
                      >
                        <option value="" className="bg-white dark:bg-slate-800">Aucun (Single / Titre Unique)</option>
                        {choraleAlbums.map(a => (
                          <option key={a.id} value={a.id} className="bg-white dark:bg-slate-800">{a.name} ({a.year})</option>
                        ))}
                      </select>
                    );
                  })()}
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 font-bold">Catégorie</label>
                  <select 
                    value={newHymnForm.category}
                    onChange={(e) => setNewHymnForm({ ...newHymnForm, category: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all font-semibold"
                  >
                    <option value="Louange" className="bg-white dark:bg-slate-800">Louange</option>
                    <option value="Adoration" className="bg-white dark:bg-slate-800">Adoration</option>
                    <option value="Pénitence" className="bg-white dark:bg-slate-800">Pénitence</option>
                    <option value="Action de Grâce" className="bg-white dark:bg-slate-800">Action de Grâce</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Langue de chant <span className="text-red-500">*</span></label>
                  <input 
                    type="text" 
                    required
                    placeholder="Ex: Adjoukrou, Ebrié, Avikam"
                    value={newHymnForm.language}
                    onChange={(e) => setNewHymnForm({ ...newHymnForm, language: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Durée (Format M:SS)</label>
                  <input 
                    type="text" 
                    placeholder="3:15"
                    value={newHymnForm.duration}
                    onChange={(e) => setNewHymnForm({ ...newHymnForm, duration: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Paroles originales du cantique</label>
                <textarea 
                  placeholder="Saisissez les paroles du cantique..."
                  value={newHymnForm.lyrics}
                  onChange={(e) => setNewHymnForm({ ...newHymnForm, lyrics: e.target.value })}
                  rows={2}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 resize-none font-sans"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Signification / Traduction française <span className="text-red-500">*</span></label>
                <textarea 
                  required
                  placeholder="Traduisez les paroles ou expliquez la signification spirituelle..."
                  value={newHymnForm.meaning}
                  onChange={(e) => setNewHymnForm({ ...newHymnForm, meaning: e.target.value })}
                  rows={2}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 resize-none font-sans"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowHymnUploadModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all text-center flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Annuler / Retour</span>
                </button>
                <button 
                  type="submit"
                  className="flex-[2] py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Publier sur HarristeSound</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAlbumCreateModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto animate-fade-in" id="modal-create-album">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative my-8">
            <button 
              onClick={() => setShowAlbumCreateModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center mb-4">
              <h4 className="text-lg font-display font-bold text-slate-900 dark:text-white">Créer un Nouvel Album</h4>
              <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Créez un recueil thématique pour regrouper vos chants de louange</p>
            </div>

            <form onSubmit={handleCreateAlbum} className="space-y-4">
              {/* Image de couverture file input */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Pochette de l'Album (Cover)</label>
                <div className="flex items-center gap-4 p-3 bg-slate-50 dark:bg-slate-800 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                    {newAlbumForm.imageUrl ? (
                      <img src={newAlbumForm.imageUrl} alt="Pochette" className="w-full h-full object-cover" />
                    ) : (
                      <Music className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 space-y-1">
                    <label className="inline-block px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer transition-all">
                      Choisir une image...
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setNewAlbumForm({
                                ...newAlbumForm,
                                imageFile: file,
                                imageFileName: file.name,
                                imageUrl: reader.result as string
                              });
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                    <p className="text-[9px] text-slate-400">Pochette carrée recommandée. PNG, JPG, GIF.</p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Nom de l'Album <span className="text-red-500">*</span></label>
                <input 
                  type="text" 
                  required
                  placeholder="Ex: Hosanna au plus haut des cieux"
                  value={newAlbumForm.name}
                  onChange={(e) => setNewAlbumForm({ ...newAlbumForm, name: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Année de sortie</label>
                  <input 
                    type="number" 
                    placeholder="2026"
                    value={newAlbumForm.year}
                    onChange={(e) => setNewAlbumForm({ ...newAlbumForm, year: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Église / Chorale</label>
                  <input 
                    type="text" 
                    disabled
                    value={loggedInUser?.name || choraleForm.nomChorale || "Ma Chorale"}
                    className="w-full px-3.5 py-2 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-400 dark:text-slate-400 cursor-not-allowed font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Description / Thématique spirituelle</label>
                <textarea 
                  placeholder="Saisissez une description de l'album ou l'occasion..."
                  value={newAlbumForm.description}
                  onChange={(e) => setNewAlbumForm({ ...newAlbumForm, description: e.target.value })}
                  rows={3}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:bg-white dark:focus:bg-slate-750 resize-none font-sans"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAlbumCreateModal(false)}
                  className="flex-1 py-2.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Créer l'Album</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: ADD TO PLAYLIST SELECTION */}
      {trackToAddToPlaylist && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" id="modal-add-to-playlist">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl relative space-y-4">
            <button 
              onClick={() => setTrackToAddToPlaylist(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center">
              <h4 className="text-lg font-display font-bold text-slate-900 dark:text-white">Ajouter à une Playlist</h4>
              <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">Choisissez la playlist pour « <span className="font-semibold text-slate-700 dark:text-slate-300">{trackToAddToPlaylist.title}</span> »</p>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {userPlaylists.filter(p => p.id !== 'playlist-downloads').map(playlist => (
                <button
                  key={playlist.id}
                  onClick={() => handleSelectPlaylistForTrack(playlist.id)}
                  className="w-full text-left px-4 py-3 bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/30 hover:text-sky-700 dark:hover:text-sky-400 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-800 hover:border-sky-200 dark:hover:border-sky-850 flex items-center justify-between transition-all"
                >
                  <span className="truncate">🎵 {playlist.name}</span>
                  <span className="text-[10px] text-slate-400 dark:text-slate-400">{playlist.tracks.length} titres</span>
                </button>
              ))}
              {userPlaylists.filter(p => p.id !== 'playlist-downloads').length === 0 && (
                <p className="text-xs text-slate-400 dark:text-slate-300 text-center py-2">Vous n'avez créé aucune playlist.</p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => {
                  setTrackToAddToPlaylist(null);
                  setShowPlaylistModal(true);
                }}
                className="w-full py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all text-center"
              >
                + Créer une nouvelle playlist
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: PREMIUM UPGRADE MODAL */}
      {showPremiumModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" id="modal-upgrade-premium">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl relative space-y-6">
            <button 
              onClick={() => setShowPremiumModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-amber-50 dark:bg-amber-955/20 rounded-2xl flex items-center justify-center text-amber-500 mx-auto">
                <Sparkles className="w-6 h-6 animate-pulse" />
              </div>
              <h4 className="text-xl font-display font-bold text-slate-900 dark:text-white">Passer à HarristeSound Premium</h4>
              <p className="text-xs text-slate-400 dark:text-slate-400 leading-relaxed">
                Débloquez le téléchargement illimité des cantiques pour écouter hors ligne (sans connexion internet) et profitez de la haute qualité audio.
              </p>
            </div>

            <div className="bg-sky-50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/30 rounded-2xl p-4 text-center space-y-1">
              <p className="text-[10px] font-bold text-sky-700 dark:text-sky-400 uppercase tracking-wider">Abonnement Premium Auditeur</p>
              <p className="text-2xl font-display font-extrabold text-sky-950 dark:text-sky-300 font-mono">500 FCFA <span className="text-xs font-medium text-slate-500 dark:text-slate-400">/ mois</span></p>
              <p className="text-[10px] text-sky-600 dark:text-sky-400">70% (350 FCFA) reversés dans la cagnotte des chorales selon leurs écoutes.</p>
            </div>

            <div className="space-y-3">
              <button 
                onClick={handleBecomePremiumSimulation}
                className="w-full py-3 bg-gradient-to-r from-emerald-500 to-[#0EA5E9] hover:from-emerald-600 hover:to-sky-600 text-white font-bold rounded-xl text-xs shadow-md shadow-sky-100 dark:shadow-none transition-all flex items-center justify-center gap-1.5"
              >
                <CreditCard className="w-4 h-4" />
                <span>Simuler l'abonnement Premium (500 FCFA)</span>
              </button>
              <p className="text-[9px] text-slate-400 dark:text-slate-400 text-center">Simulez le paiement mobile money en cliquant sur le bouton.</p>
            </div>
          </div>
        </div>
      )}

      {/* SLIDE-OVER SHEET: PLAY QUEUE PANEL */}
      <div 
        className={`fixed inset-0 z-40 flex justify-end transition-all duration-300 ease-in-out ${
          showQueuePanel ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`} 
        id="queue-drawer-overlay"
      >
        {/* Backdrop */}
        <div 
          className={`absolute inset-0 bg-slate-900/30 backdrop-blur-xs transition-opacity duration-300 ease-in-out ${
            showQueuePanel ? 'opacity-100' : 'opacity-0'
          }`} 
          onClick={() => setShowQueuePanel(false)}
        />
        
        {/* Drawer content */}
        <div 
          className={`relative w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col z-10 border-l border-slate-150 dark:border-slate-800 select-none transform transition-transform duration-300 ease-out ${
            showQueuePanel ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#0EA5E9]">
                <ListMusic className="w-5 h-5" />
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">File d'attente</h4>
              </div>
              <div className="flex items-center gap-2">
                {playQueue.length > 0 && (
                  <button 
                    onClick={clearQueue}
                    className="flex items-center gap-1 text-[11px] font-bold text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all cursor-pointer"
                    title="Vider la file d'attente"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Vider</span>
                  </button>
                )}
                <button 
                  onClick={() => setShowQueuePanel(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* NOW PLAYING SECTION */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                  En cours de lecture
                </span>
                <div className="flex items-center gap-4 bg-sky-50/50 dark:bg-sky-950/10 border border-sky-100 dark:border-sky-900/30 p-4 rounded-2xl">
                  <img 
                    src={currentTrack.image} 
                    alt={currentTrack.title} 
                    className="w-12 h-12 rounded-xl object-cover shadow-xs shrink-0" 
                    referrerPolicy="no-referrer" 
                  />
                  <div className="min-w-0 flex-1">
                    <h5 className="font-bold text-slate-900 dark:text-white text-xs truncate">
                      {currentTrack.title}
                    </h5>
                    <p className="text-[10px] text-slate-400 dark:text-slate-400 truncate mt-0.5">
                      {currentTrack.chorale}
                    </p>
                    <span className="inline-block mt-1 text-[8px] font-extrabold uppercase bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 px-1.5 py-0.5 rounded border border-sky-100 dark:border-sky-900/20">
                      {currentTrack.category}
                    </span>
                  </div>
                  {isPlaying && (
                    <div className="flex gap-0.5 items-end h-4 w-4 shrink-0">
                      <div className="w-0.5 bg-[#0EA5E9] rounded-sm animate-[bounce_1s_infinite_100ms] h-2"></div>
                      <div className="w-0.5 bg-[#0EA5E9] rounded-sm animate-[bounce_1s_infinite_300ms] h-4"></div>
                      <div className="w-0.5 bg-[#0EA5E9] rounded-sm animate-[bounce_1s_infinite_200ms] h-3"></div>
                    </div>
                  )}
                </div>
              </div>

              {/* MANUAL QUEUE SECTION */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                    À venir (File d'attente)
                  </span>
                  {playQueue.length > 0 && (
                    <span className="text-[10px] font-extrabold text-sky-500 bg-sky-50 dark:bg-sky-950/30 px-2 py-0.5 rounded-full">
                      {playQueue.length} {playQueue.length > 1 ? 'morceaux' : 'morceau'}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {playQueue.length > 0 ? (
                    playQueue.map((track, idx) => (
                      <div 
                        key={`${track.id}-queue-${idx}`}
                        className="flex items-center gap-3 p-3 bg-white dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-slate-100 dark:border-slate-800/60 rounded-xl transition-all group"
                      >
                        <img 
                          src={track.image} 
                          alt={track.title} 
                          className="w-10 h-10 rounded-lg object-cover shrink-0" 
                          referrerPolicy="no-referrer" 
                        />
                        <div className="min-w-0 flex-1">
                          <h6 className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate">
                            {track.title}
                          </h6>
                          <p className="text-[9px] text-slate-400 dark:text-slate-400 truncate">
                            {track.chorale}
                          </p>
                        </div>
                        
                        {/* Control buttons inside queue item */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => playFromQueue(idx)}
                            className="p-1 text-slate-400 hover:text-sky-500 rounded hover:bg-slate-100 dark:hover:bg-slate-850 transition-colors cursor-pointer"
                            title="Écouter maintenant"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </button>
                          
                          {/* Reordering */}
                          <div className="flex flex-col gap-0.5">
                            {idx > 0 ? (
                              <button
                                onClick={() => reorderQueue(idx, 'up')}
                                className="p-0.5 text-slate-300 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                                title="Monter"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                            ) : (
                              <div className="w-4 h-4" />
                            )}
                            {idx < playQueue.length - 1 ? (
                              <button
                                onClick={() => reorderQueue(idx, 'down')}
                                className="p-0.5 text-slate-300 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                                title="Descendre"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                            ) : (
                              <div className="w-4 h-4" />
                            )}
                          </div>

                          <button
                            onClick={() => removeFromQueue(idx)}
                            className="p-1 text-slate-300 hover:text-rose-500 rounded hover:bg-slate-100 dark:hover:bg-slate-850 transition-colors cursor-pointer"
                            title="Retirer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-6 px-4 bg-slate-50/50 dark:bg-slate-850/30 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                      <p className="text-xs text-slate-400 dark:text-slate-300 font-medium">
                        Votre file d'attente est vide.
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-400 leading-normal max-w-xs mx-auto">
                        Cliquez sur l'icône de file d'attente ( <ListPlus className="w-3 h-3 inline text-slate-400" /> ) d'un cantique pour l'ajouter ici.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* AUTOMATIC UPCOMING PLAYLIST/CATEGORY TRACKS */}
              <div className="space-y-3 pt-2">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                  Suivant dans la liste ({selectedCategory})
                </span>
                <div className="space-y-2">
                  {getUpcomingAutomaticSongs().map((track, idx) => (
                    <div 
                      key={`${track.id}-auto-up-${idx}`}
                      className="flex items-center gap-3 p-3 bg-slate-50/40 dark:bg-slate-900/30 border border-slate-100/50 dark:border-slate-850/40 rounded-xl opacity-75 hover:opacity-100 transition-opacity"
                    >
                      <img 
                        src={track.image} 
                        alt={track.title} 
                        className="w-9 h-9 rounded-lg object-cover shrink-0" 
                        referrerPolicy="no-referrer" 
                      />
                      <div className="min-w-0 flex-1">
                        <h6 className="font-semibold text-slate-700 dark:text-slate-300 text-xs truncate">
                          {track.title}
                        </h6>
                        <p className="text-[9px] text-slate-400 dark:text-slate-400 truncate">
                          {track.chorale}
                        </p>
                      </div>
                      <button
                        onClick={() => handleTrackSelect(track)}
                        className="p-1 text-slate-400 hover:text-sky-500 rounded transition-colors cursor-pointer"
                        title="Écouter maintenant"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

      {/* SLIDE-OVER SHEET: LYRICS & TRADUCTION PANEL */}
      <div 
        className={`fixed inset-0 z-40 flex justify-end transition-all duration-300 ease-in-out ${
          showLyricsPanel ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`} 
        id="lyrics-drawer-overlay"
      >
        {/* Backdrop */}
        <div 
          className={`absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity duration-300 ease-in-out ${
            showLyricsPanel ? 'opacity-100' : 'opacity-0'
          }`} 
          onClick={() => setShowLyricsPanel(false)}
        />
        
        {/* Drawer content */}
        <div 
          className={`relative w-full max-w-md bg-white dark:bg-slate-950 h-full shadow-2xl flex flex-col z-10 border-l border-slate-100 dark:border-slate-850 select-none transform transition-transform duration-300 ease-out ${
            showLyricsPanel ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-850 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5 text-[#0EA5E9]">
                <div className="w-8 h-8 bg-[#0EA5E9]/10 rounded-xl flex items-center justify-center">
                  <BookOpen className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 dark:text-white text-sm font-sans leading-tight">Paroles & Traduction</h4>
                  <p className="text-[10px] text-slate-400 dark:text-slate-400 font-semibold uppercase tracking-wider mt-0.5">Console de lecture</p>
                </div>
              </div>
              <button 
                onClick={() => setShowLyricsPanel(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Song Title and Cover Quick Card */}
            <div className="px-5 pt-5 pb-2">
              <div className="flex items-center gap-4 bg-gradient-to-r from-slate-50 to-slate-100/50 dark:from-slate-900 dark:to-slate-900/50 border border-slate-150 dark:border-slate-800 p-4 rounded-2xl">
                <img 
                  src={currentTrack.image} 
                  alt={currentTrack.title} 
                  className="w-14 h-14 rounded-xl object-cover shadow-md shrink-0 border border-white dark:border-slate-800" 
                  referrerPolicy="no-referrer" 
                />
                <div className="min-w-0 flex-1">
                  <h5 className="font-black text-slate-900 dark:text-white text-sm truncate font-sans leading-snug">{currentTrack.title}</h5>
                  <p className="text-xs text-sky-600 dark:text-sky-400 font-bold truncate mt-0.5">{currentTrack.chorale}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="inline-flex text-[9px] font-extrabold uppercase bg-[#0EA5E9]/10 border border-[#0EA5E9]/20 text-[#0EA5E9] px-2 py-0.5 rounded-full">
                      Chanté en {currentTrack.language || 'Adjoukrou'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-semibold">• {currentTrack.category || "Louange"}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Controller Ribbon: Segmented Tabs + Copy Button (Font Size forced to A++) */}
            <div className="px-5 py-3 flex items-center justify-between border-b border-slate-100 dark:border-slate-850 bg-slate-50/20 dark:bg-slate-900/10">
              {/* Segmented Tabs */}
              <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLyricsActiveTab('lyrics')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    lyricsActiveTab === 'lyrics'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Paroles</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLyricsActiveTab('translation')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    lyricsActiveTab === 'translation'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Traduction</span>
                </button>
              </div>

              {/* Copy Button */}
              <button
                type="button"
                onClick={() => {
                  const contentToCopy = lyricsActiveTab === 'lyrics' 
                    ? (currentTrack.lyrics || "Pas de paroles") 
                    : (currentTrack.meaning || "Pas de traduction");
                  navigator.clipboard.writeText(contentToCopy);
                  showToast("📋 Texte copié avec succès !", "success");
                }}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 transition-all flex items-center gap-1.5"
                title="Copier le texte"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="text-[10px] font-bold hidden sm:inline">Copier</span>
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50/30 dark:bg-slate-950/20">
              {lyricsActiveTab === 'lyrics' ? (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-2">
                    <span>Paroles Originales</span>
                    <span className="text-sky-500">{currentTrack.language || 'Adjoukrou'}</span>
                  </div>
                  
                  <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-850/60 shadow-xs whitespace-pre-line text-slate-850 dark:text-slate-100 font-sans tracking-wide leading-relaxed text-lg font-bold md:text-xl">
                    {currentTrack.lyrics || "Les paroles originales ne sont pas encore enregistrées pour ce cantique."}
                  </div>
                </div>
              ) : (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-2">
                    <span>Signification & Traduction Française</span>
                    <span className="bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-md font-extrabold text-[10px]">Français</span>
                  </div>
                  
                  <div className="p-6 rounded-2xl bg-gradient-to-b from-sky-50/50 to-emerald-50/30 dark:from-slate-900 dark:to-slate-900 border border-emerald-200/50 dark:border-emerald-900/30 shadow-xs text-slate-850 dark:text-slate-100 font-sans tracking-wide leading-relaxed text-base md:text-lg font-semibold">
                    {currentTrack.meaning && currentTrack.meaning.trim().length > 0 ? (
                      <div className="whitespace-pre-line leading-relaxed text-slate-900 dark:text-slate-100 font-bold">
                        {currentTrack.meaning}
                      </div>
                    ) : (
                      <div className="space-y-3 py-2">
                        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-extrabold text-sm">
                          <Globe className="w-4 h-4 shrink-0" />
                          <span>Traduction française du chant « {currentTrack.title} »</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal">
                          Ce cantique est chanté en langue <strong>{currentTrack.language || 'Adjoukrou'}</strong>. La traduction verset par verset ou l'explication théologique en français est en cours de validation par la chorale <strong>{currentTrack.chorale}</strong>.
                        </p>
                        {currentTrack.lyrics && currentTrack.lyrics.trim().length > 0 && (
                          <div className="mt-4 pt-4 border-t border-slate-200/60 dark:border-slate-800">
                            <span className="text-[10px] font-black uppercase text-slate-400 block mb-1">Extrait des Paroles :</span>
                            <p className="text-xs italic text-slate-500 dark:text-slate-400 line-clamp-3">
                              "{currentTrack.lyrics.slice(0, 150)}..."
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-5 border-t border-slate-100 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-900/50 flex items-center gap-3">
              <button
                onClick={() => handleDownloadTrack(currentTrack)}
                className="flex-1 py-3 bg-[#0EA5E9] hover:bg-sky-600 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm active:scale-98"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger le cantique</span>
              </button>
            </div>
          </div>
        </div>

      {/* MODAL 6: LOGOUT CONFIRMATION MODAL */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" id="modal-logout-confirm">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl relative space-y-6">
            <button 
              onClick={() => setShowLogoutConfirm(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-rose-50 dark:bg-rose-955/20 rounded-2xl flex items-center justify-center text-rose-500 mx-auto">
                <User className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-display font-bold text-slate-900 dark:text-white">Confirmer la déconnexion</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Êtes-vous sûr de vouloir vous déconnecter de votre compte <strong>{loggedInUser?.name}</strong> ?
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-all"
              >
                Annuler
              </button>
              <button
                onClick={() => {
                  // 1. Stop audio playback and reset player
                  setIsPlaying(false);
                  setHasSelectedTrack(true);
                  setCurrentTime(0);
                  if (audioRef.current) {
                    audioRef.current.pause();
                    audioRef.current.currentTime = 0;
                    audioRef.current.setAttribute('data-track-id', '');
                    audioRef.current.setAttribute('data-track-url', '');
                    audioRef.current.src = '';
                  }

                  // 2. Reset the active track to the first default cantique
                  if (CANTIQUE_LIST && CANTIQUE_LIST.length > 0) {
                    setCurrentTrack(CANTIQUE_LIST[0]);
                  } else if (choraleUploadedHymns && choraleUploadedHymns.length > 0) {
                    setCurrentTrack(choraleUploadedHymns[0]);
                  } else {
                    setCurrentTrack(PLACEHOLDER_TRACK);
                  }

                  // 3. Clear the user state and user-specific data
                  setLoggedInUser(null);
                  setLikedTracks([]);
                  setUserPlaylists([]);
                  setHistoryTracks([]);
                  localStorage.removeItem('harristesound_liked');
                  localStorage.removeItem('harristesound_playlists');
                  localStorage.removeItem('harristesound_history');
                  localStorage.removeItem('harristesound_user');
                  setShowLogoutConfirm(false);

                  // 4. Reset view and show feedback
                  setActiveView('home');
                  showToast("👋 Déconnexion réussie ! Lecteur et session entièrement réinitialisés.", "info");
                }}
                className="py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-rose-100 dark:shadow-none"
              >
                Se déconnecter
              </button>
            </div>
          </div>
        </div>
      )}



      {/* MODAL 7: CANTIQUE DELETION CONFIRMATION */}
      {hymnToDelete && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" id="modal-delete-hymn-confirm">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl relative space-y-6">
            <button 
              onClick={() => setHymnToDelete(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-rose-50 dark:bg-rose-955/20 rounded-2xl flex items-center justify-center text-rose-500 mx-auto">
                <Trash className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-display font-bold text-slate-900 dark:text-white">Supprimer le cantique ?</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Êtes-vous sûr de vouloir supprimer définitivement le cantique <strong>« {hymnToDelete.title} »</strong> de votre répertoire ? Cette action est irréversible.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setHymnToDelete(null)}
                className="py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-all"
              >
                Annuler
              </button>
              <button
                onClick={() => confirmDeleteHymn(hymnToDelete.id)}
                className="py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-rose-100 dark:shadow-none"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 8: PLAYLIST DELETION CONFIRMATION */}
      {playlistToDelete && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" id="modal-delete-playlist-confirm">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-sm p-6 shadow-2xl relative space-y-6">
            <button 
              onClick={() => setPlaylistToDelete(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-rose-50 dark:bg-rose-955/20 rounded-2xl flex items-center justify-center text-rose-500 mx-auto">
                <Trash className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-display font-bold text-slate-900 dark:text-white">Supprimer la playlist ?</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Êtes-vous sûr de vouloir supprimer définitivement la playlist <strong>« {playlistToDelete.name} »</strong> ? Vos cantiques préférés resteront accessibles individuellement.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setPlaylistToDelete(null)}
                className="py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-all"
              >
                Annuler
              </button>
              <button
                onClick={() => confirmDeletePlaylist(playlistToDelete.id)}
                className="py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-rose-100 dark:shadow-none"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 9: CHORALE DONATION MODAL */}
      {showDonationModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-50 p-4 overflow-y-auto" id="modal-chorale-donation">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 sm:p-8 shadow-2xl relative space-y-6 my-8 animate-fade-in text-left">
            {/* Close button - only when not processing */}
            {donationStep !== 'processing' && (
              <button 
                onClick={() => setShowDonationModal(false)}
                className="absolute top-4 right-4 p-1.5 rounded-full bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-all cursor-pointer"
                title="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            )}

            {/* Step 1: Form entry */}
            {donationStep === 'form' && (
              <form onSubmit={handleSubmitDonation} className="space-y-5">
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 bg-rose-50 dark:bg-rose-955/20 rounded-2xl flex items-center justify-center text-rose-500 mx-auto animate-pulse">
                    <Heart className="w-6 h-6 fill-current" />
                  </div>
                  <h4 className="text-xl font-display font-black text-slate-900 dark:text-white">Soutenir une Chorale</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Soutenez l'œuvre de Dieu en faisant un don sécurisé. Les fonds vont directement aux chorales.
                  </p>
                </div>

                <div className="space-y-4">
                  {/* Select Chorale */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-400 uppercase tracking-widest block">
                      Sélectionner la Chorale
                    </label>
                    <select
                      value={donationChorale}
                      onChange={(e) => setDonationChorale(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all"
                      required
                    >
                      <option value="">-- Choisissez une chorale --</option>
                      {Array.from(new Set(allActiveCantiques.map(c => c.chorale))).filter(Boolean).map(choraleName => (
                        <option key={choraleName} value={choraleName}>
                          {choraleName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Predefined Amounts */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-400 uppercase tracking-widest block">
                      Montant du Don (FCFA)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[500, 1000, 2000, 5000, 10000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setDonationAmount(amt);
                            setDonationCustomAmount('');
                          }}
                          className={`py-2 px-3 rounded-xl font-mono font-black text-xs transition-all border ${
                            donationAmount === amt
                              ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white border-transparent shadow-md shadow-rose-500/10 scale-105'
                              : 'bg-slate-50 dark:bg-slate-955/35 hover:bg-slate-100 dark:hover:bg-slate-800/80 border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {amt.toLocaleString()} F
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setDonationAmount('custom')}
                        className={`py-2 px-3 rounded-xl font-bold text-xs transition-all border ${
                          donationAmount === 'custom'
                            ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white border-transparent shadow-md shadow-rose-500/10 scale-105'
                            : 'bg-slate-50 dark:bg-slate-955/35 hover:bg-slate-100 dark:hover:bg-slate-800/80 border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Autre
                      </button>
                    </div>

                    {/* Custom Amount Input */}
                    {donationAmount === 'custom' && (
                      <div className="relative mt-2 animate-fade-in">
                        <input
                          type="number"
                          placeholder="Entrez un montant personnalisé (ex: 25000)"
                          value={donationCustomAmount}
                          onChange={(e) => setDonationCustomAmount(e.target.value)}
                          className="w-full pl-4 pr-12 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all font-mono"
                          min="100"
                          required
                        />
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 font-mono">
                          FCFA
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Payment Method Selector */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-400 uppercase tracking-widest block">
                      Moyen de Paiement Mobile Money
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { 
                          id: 'Orange', 
                          label: 'Orange Money', 
                          color: '#FF6600',
                          badgeBg: 'bg-[#FF6600]',
                          activeBg: 'border-[#FF6600] bg-[#FF6600]/10 ring-2 ring-[#FF6600]/30',
                          hoverBg: 'hover:border-[#FF6600]/50 hover:bg-slate-50 dark:hover:bg-slate-800/20',
                          logo: (
                            <div className="w-8 h-8 rounded-lg bg-[#FF6600] flex flex-col items-center justify-center text-white relative overflow-hidden shrink-0 shadow-xs">
                              <span className="text-[10px] font-black tracking-tighter">O</span>
                              <span className="text-[6px] font-bold tracking-widest uppercase opacity-90 leading-none">MONEY</span>
                            </div>
                          )
                        },
                        { 
                          id: 'MTN', 
                          label: 'MTN MoMo', 
                          color: '#FFCC00',
                          badgeBg: 'bg-[#FFCC00]',
                          activeBg: 'border-[#FFCC00] bg-[#FFCC00]/10 ring-2 ring-[#FFCC00]/20',
                          hoverBg: 'hover:border-[#FFCC00]/50 hover:bg-slate-50 dark:hover:bg-slate-800/20',
                          logo: (
                            <div className="w-8 h-8 rounded-lg bg-[#FFCC00] flex items-center justify-center relative overflow-hidden shrink-0 shadow-xs">
                              <div className="border border-blue-900 rounded-full px-1 py-0.5 text-[8px] font-black text-blue-950 leading-none scale-90">
                                momo
                              </div>
                            </div>
                          )
                        },
                        { 
                          id: 'Moov', 
                          label: 'Moov Money', 
                          color: '#00953A',
                          badgeBg: 'bg-[#00953A]',
                          activeBg: 'border-[#00953A] bg-[#00953A]/10 ring-2 ring-[#00953A]/25',
                          hoverBg: 'hover:border-[#00953A]/50 hover:bg-slate-50 dark:hover:bg-slate-800/20',
                          logo: (
                            <div className="w-8 h-8 rounded-lg bg-[#00953A] flex flex-col items-center justify-center text-white relative overflow-hidden shrink-0 shadow-xs">
                              <span className="text-[9px] font-black text-[#F1D100]">MOOV</span>
                              <span className="text-[6px] font-extrabold uppercase opacity-80 leading-none">money</span>
                            </div>
                          )
                        },
                        { 
                          id: 'Wave', 
                          label: 'Wave', 
                          color: '#1FA1FF',
                          badgeBg: 'bg-[#1FA1FF]',
                          activeBg: 'border-[#1FA1FF] bg-[#1FA1FF]/10 ring-2 ring-[#1FA1FF]/25',
                          hoverBg: 'hover:border-[#1FA1FF]/50 hover:bg-slate-50 dark:hover:bg-slate-800/20',
                          logo: (
                            <div className="w-8 h-8 rounded-lg bg-[#1FA1FF] flex items-center justify-center relative overflow-hidden shrink-0 text-white shadow-xs">
                              <svg viewBox="0 0 64 64" className="w-6 h-6 fill-current">
                                <path d="M32 8c-9.9 0-18 8.1-18 18 0 11 8.1 24 18 30 9.9-6 18-19 18-30 0-9.9-8.1-18-18-18zm-4 10c1.7 0 3 1.3 3 3s-1.3 3-3 3-3-1.3-3-3 1.3-3 3-3zm10 16c-1.5 3.5-5 6-9 6s-7.5-2.5-9-6c-.5-1.1-.1-2.4 1-2.9s2.4-.1 2.9 1c.9 2.1 3 3.4 5.1 3.4s4.2-1.3 5.1-3.4c.5-1.1 1.8-1.5 2.9-1s1.5 1.8 1 2.9z" opacity="0.95" />
                              </svg>
                            </div>
                          )
                        }
                      ].map((method) => (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setDonationPaymentMethod(method.id as any)}
                          className={`p-3 rounded-2xl border text-xs font-bold transition-all flex items-center gap-3 ${
                            donationPaymentMethod === method.id
                              ? method.activeBg + ' border-transparent'
                              : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 ' + method.hoverBg
                          }`}
                        >
                          {method.logo}
                          <div className="text-left leading-tight">
                            <span className="block font-black text-slate-800 dark:text-slate-100 text-[11px]">{method.label}</span>
                            <span className="block text-[9px] text-slate-400 dark:text-slate-400 font-semibold uppercase">Mobile Money</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Payment Info */}
                  <div className="space-y-1.5 animate-fade-in">
                    <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-400 uppercase tracking-widest block">
                      Numéro de Téléphone {donationPaymentMethod === 'Orange' ? 'Orange Money' : donationPaymentMethod === 'MTN' ? 'MTN MoMo' : donationPaymentMethod === 'Moov' ? 'Moov Money' : 'Wave'}
                    </label>
                    <div className="relative">
                      <input
                        type="tel"
                        placeholder="Ex: 0707070707"
                        value={donationPhone}
                        onChange={(e) => setDonationPhone(e.target.value)}
                        className="w-full pl-4 pr-12 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl text-xs sm:text-sm font-black text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all font-mono"
                        required
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm">
                        {donationPaymentMethod === 'Orange' ? '🧡' :
                         donationPaymentMethod === 'MTN' ? '💛' :
                         donationPaymentMethod === 'Moov' ? '💚' : '🌊'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 dark:text-slate-400">
                      Saisissez le numéro de téléphone qui sera débité pour cette transaction.
                    </p>
                  </div>

                  {/* Donor details & comment */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-400 uppercase tracking-widest block">
                        Votre Nom (Optionnel)
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Frère Jean"
                        value={donationDonorName}
                        onChange={(e) => setDonationDonorName(e.target.value)}
                        className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-955 border border-slate-100 dark:border-slate-800 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-extrabold text-slate-400 dark:text-slate-400 uppercase tracking-widest block">
                        Message d'encouragement
                      </label>
                      <input
                        type="text"
                        placeholder="Que Dieu vous soutienne..."
                        value={donationMessage}
                        onChange={(e) => setDonationMessage(e.target.value)}
                        className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-955 border border-slate-100 dark:border-slate-800 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowDonationModal(false)}
                    className="py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-2xl text-xs transition-all active:scale-95"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="py-3 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white font-bold rounded-2xl text-xs transition-all shadow-lg shadow-rose-500/20 hover:shadow-xl active:scale-95 flex items-center justify-center gap-2"
                  >
                    <Heart className="w-4 h-4 fill-current" />
                    <span>Soutenir ({donationAmount === 'custom' ? (parseFloat(donationCustomAmount) || 0).toLocaleString() : (typeof donationAmount === 'string' ? parseFloat(donationAmount) : donationAmount).toLocaleString()} F)</span>
                  </button>
                </div>
              </form>
            )}

            {/* Step 2: Processing transaction */}
            {donationStep === 'processing' && (
              <div className="py-8 text-center space-y-6 animate-pulse" id="donation-processing-step">
                <div className="relative w-20 h-20 mx-auto">
                  {/* Outer spinning ring */}
                  <div className="absolute inset-0 rounded-full border-4 border-slate-100 dark:border-slate-800 border-t-rose-500 animate-spin" />
                  {/* Central pulsing heart */}
                  <div className="absolute inset-0 flex items-center justify-center text-rose-500">
                    <Heart className="w-8 h-8 fill-current animate-pulse" />
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-lg font-display font-black text-slate-900 dark:text-white">Transaction en cours...</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {donationProgress < 30 ? 'Connexion sécurisée avec le guichet...' :
                     donationProgress < 65 ? `Initialisation du débit ${donationPaymentMethod}...` :
                     donationProgress < 90 ? 'Validation et signature du don...' : 'Finalisation de la transaction...'}
                  </p>
                </div>

                {/* Progress bar */}
                <div className="w-full max-w-xs mx-auto bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-rose-500 to-pink-500 transition-all duration-300 rounded-full"
                    style={{ width: `${donationProgress}%` }}
                  />
                </div>
                
                <p className="text-[10px] text-slate-400 italic">
                  🔒 Transaction sécurisée par cryptage SSL 256 bits
                </p>
              </div>
            )}

            {/* Step 3: Success Confirmation */}
            {donationStep === 'success' && (
              <div className="py-6 text-center space-y-6 animate-fade-in" id="donation-success-step">
                <div className="w-20 h-20 bg-emerald-50 dark:bg-emerald-955/20 rounded-full flex items-center justify-center text-emerald-500 mx-auto shadow-md border border-emerald-100 dark:border-emerald-900/40">
                  <Check className="w-12 h-12" />
                </div>

                <div className="space-y-2">
                  <h4 className="text-2xl font-display font-black text-slate-900 dark:text-white uppercase">DonATION ENVOYÉE !</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 px-4 leading-relaxed">
                    Un grand merci ! Votre généreuse contribution de{' '}
                    <strong className="text-emerald-500 dark:text-emerald-400 font-mono text-sm">
                      {(donationAmount === 'custom' ? parseFloat(donationCustomAmount) : (typeof donationAmount === 'string' ? parseFloat(donationAmount) : donationAmount)).toLocaleString()} FCFA
                    </strong>{' '}
                    a été transmise avec succès à la chorale <strong>{donationChorale}</strong>.
                  </p>
                </div>

                {/* Thank you card style card */}
                <div className="p-4 bg-emerald-50/40 dark:bg-slate-950/40 rounded-2xl border border-emerald-100/50 dark:border-slate-800 text-left space-y-2 max-w-sm mx-auto">
                  <span className="text-[9px] font-extrabold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest bg-emerald-500/10 px-2 py-0.5 rounded">
                    Que Dieu vous bénisse
                  </span>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                    « Chaque homme doit donner ce qu'il a décidé dans son cœur, sans regret ni contrainte, car Dieu aime celui qui donne avec joie. »
                  </p>
                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider text-right font-mono">
                    2 Corinthiens 9:7
                  </p>
                </div>

                <button
                  onClick={() => setShowDonationModal(false)}
                  className="w-full max-w-xs py-3 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold rounded-2xl text-xs transition-all active:scale-95 shadow-lg shadow-slate-900/10"
                >
                  Fermer
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* IMMERSIVE PLAYER OVERLAY (Premium Experience for All Devices) */}
      <div 
        className={`fixed inset-0 z-50 bg-slate-900 dark:bg-slate-950 flex flex-col justify-between p-6 md:p-10 overflow-y-auto text-white transform transition-all duration-300 ease-out ${
          showMobilePlayer ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-full pointer-events-none'
        }`} 
        id="full-screen-mobile-player"
      >
          {/* Subtle Background Glow of the Album Art */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20 blur-3xl">
            <img 
              src={currentTrack.image} 
              alt="" 
              className="w-full h-full object-cover scale-150 transform" 
              referrerPolicy="no-referrer"
            />
          </div>

          {/* Header */}
          <div className="relative z-10 flex items-center justify-between">
            <button 
              onClick={() => setShowMobilePlayer(false)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all active:scale-90"
            >
              <ChevronDown className="w-6 h-6" />
            </button>
            <span className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-300 font-display">
              Lecture en cours
            </span>
            <button 
              onClick={() => {
                setShowQueuePanel(true);
                setShowLyricsPanel(false);
                setShowMobilePlayer(false);
              }}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all relative"
            >
              <ListMusic className="w-5 h-5" />
              {playQueue.length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-sky-500 text-[8px] font-bold text-white">
                  {playQueue.length}
                </span>
              )}
            </button>
          </div>

          {/* Central Section: High-Resolution Album Art */}
          <div className="relative z-10 my-auto flex flex-col items-center justify-center py-4">
            <div className={`w-64 h-64 xs:w-72 xs:h-72 md:w-96 md:h-96 rounded-3xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.5)] border border-white/10 relative transition-transform duration-500 ${isPlaying ? 'scale-100' : 'scale-95'}`}>
              <img 
                src={currentTrack.image} 
                alt={currentTrack.title} 
                className="w-full h-full object-cover" 
                referrerPolicy="no-referrer"
              />
              {isPlaying && (
                <div className="absolute bottom-4 right-4 bg-sky-500/80 backdrop-blur-md px-3 py-1.5 rounded-full flex gap-1 items-end h-7">
                  <div className="w-1 bg-white rounded-full animate-[bounce_1s_infinite_100ms] h-3"></div>
                  <div className="w-1 bg-white rounded-full animate-[bounce_1s_infinite_300ms] h-5"></div>
                  <div className="w-1 bg-white rounded-full animate-[bounce_1s_infinite_200ms] h-4"></div>
                </div>
              )}
            </div>

            {/* Title & Chorale details */}
            <div className="w-full text-center mt-6 px-4">
              <h3 className="text-xl xs:text-2xl md:text-3xl font-extrabold text-white tracking-tight leading-snug truncate">
                {currentTrack.title}
              </h3>
              <p 
                onClick={() => {
                  setShowMobilePlayer(false);
                  handleChoraleClick(currentTrack.chorale);
                }}
                className="text-xs xs:text-sm text-sky-400 hover:text-sky-300 font-bold uppercase tracking-wider mt-1.5 cursor-pointer hover:underline inline-block"
              >
                {currentTrack.chorale}
              </p>
            </div>
          </div>

          {/* Bottom Controls Area */}
          <div className="relative z-10 w-full max-w-2xl mx-auto space-y-6 pb-4">
            {/* Timeline Slider */}
            <div className="space-y-2">
              <input 
                type="range" 
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={(e) => handleSeek(parseFloat(e.target.value))}
                style={{ 
                  background: `linear-gradient(to right, #0EA5E9 0%, #0EA5E9 ${(currentTime / (duration || 100)) * 100}%, rgba(255, 255, 255, 0.2) ${(currentTime / (duration || 100)) * 100}%, rgba(255, 255, 255, 0.2) 100%)` 
                }}
                className="w-full h-[6px] rounded-full appearance-none cursor-pointer focus:outline-none transition-all accent-[#0EA5E9]"
              />
              <div className="flex justify-between text-xs text-slate-300 font-mono">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Playback Action Buttons */}
            <div className="flex items-center justify-between px-2">
              {/* Shuffle */}
              <button 
                onClick={() => setIsShuffling(!isShuffling)}
                className={`p-3 rounded-full transition-all ${isShuffling ? 'bg-sky-500/10 text-sky-400' : 'text-slate-400'}`}
                title="Aléatoire"
              >
                <Radio className="w-5 h-5" />
              </button>

              {/* Prev */}
              <button 
                onClick={handlePrevTrack}
                className="p-3 text-white active:scale-90 transition-transform"
                title="Précédent"
              >
                <SkipBack className="w-6 h-6 fill-current" />
              </button>

              {/* Huge Play/Pause Button */}
              <button 
                onClick={handlePlayPause}
                className="w-16 h-16 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-xl active:scale-95 hover:scale-105 transition-all shrink-0"
                title={isPlaying ? "Pause" : "Lecture"}
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 text-slate-900 fill-current" />
                ) : (
                  <Play className="w-6 h-6 text-slate-900 fill-current translate-x-0.5" />
                )}
              </button>

              {/* Next */}
              <button 
                onClick={handleNextTrack}
                className="p-3 text-white active:scale-90 transition-transform"
                title="Suivant"
              >
                <SkipForward className="w-6 h-6 fill-current" />
              </button>

              {/* Repeat */}
              <button 
                onClick={() => setIsLooping(!isLooping)}
                className={`p-3 rounded-full transition-all ${isLooping ? 'bg-sky-500/10 text-sky-400' : 'text-slate-400'}`}
                title="Répéter"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </div>

            {/* Additional Utilities Row */}
            <div className="flex items-center justify-between bg-white/5 border border-white/10 backdrop-blur-md rounded-2xl p-3 px-5">
              {/* Heart */}
              <button 
                onClick={() => toggleLikeTrack(currentTrack.id)}
                className={`flex flex-col items-center gap-1 text-xs transition-colors ${likedTracks.includes(currentTrack.id) ? 'text-rose-500' : 'text-slate-400'}`}
              >
                <Heart className={`w-5 h-5 ${likedTracks.includes(currentTrack.id) ? 'fill-current' : ''}`} />
                <span className="text-[10px]">Aimer</span>
              </button>

              {/* Paroles */}
              <button 
                onClick={() => {
                  setShowLyricsPanel(true);
                  setShowQueuePanel(false);
                  setShowMobilePlayer(false);
                }}
                className="flex flex-col items-center gap-1 text-xs text-slate-400 hover:text-white"
              >
                <BookOpen className="w-5 h-5" />
                <span className="text-[10px]">Paroles</span>
              </button>

              {/* Donation */}
              <button 
                onClick={() => {
                  handleOpenDonation(currentTrack.chorale);
                  setShowMobilePlayer(false);
                }}
                className="flex flex-col items-center gap-1 text-xs text-rose-400 hover:text-rose-300 transition-all active:scale-95"
              >
                <Heart className="w-5 h-5 fill-rose-500/20" />
                <span className="text-[10px]">Donation</span>
              </button>

              {/* Download */}
              <button 
                onClick={() => handleDownloadTrack(currentTrack)}
                className="flex flex-col items-center gap-1 text-xs text-slate-400 hover:text-white"
              >
                <Download className="w-5 h-5" />
                <span className="text-[10px]">Télécharger</span>
              </button>
            </div>
          </div>
        </div>

      {/* Dynamic Toast Notification */}
      {toast && (
        <div 
          className="fixed bottom-24 left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-50 w-[calc(100%-2rem)] sm:w-full sm:max-w-sm transition-all duration-300"
          id="toast-notification"
        >
          <div className="bg-slate-900/95 dark:bg-slate-800/95 backdrop-blur-md text-white px-4 py-3.5 rounded-2xl shadow-xl border border-slate-700/50 dark:border-slate-600/50 flex items-start gap-3">
            <div className="mt-0.5">
              {toast.type === 'success' ? (
                <div className="text-emerald-400 bg-emerald-500/10 p-1 rounded-lg">
                  <CheckCircle className="w-4 h-4" />
                </div>
              ) : toast.type === 'error' ? (
                <div className="text-rose-400 bg-rose-500/10 p-1 rounded-lg">
                  <X className="w-4 h-4" />
                </div>
              ) : (
                <div className="text-sky-400 bg-sky-500/10 p-1 rounded-lg">
                  <Info className="w-4 h-4" />
                </div>
              )}
            </div>
            <div className="flex-1">
              <p className="text-xs font-semibold leading-relaxed">{toast.message}</p>
            </div>
            <button 
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
