<?php
// index.php - HarristeSound (Page d'accueil Clone Spotify)
require_once 'config/db.php';

// Récupération des cantiques de la base de données (avec secours si la table n'existe pas encore)
$cantiques = [];
try {
    $stmt = $db->query("SELECT * FROM cantiques ORDER BY id DESC");
    $raw_cantiques = $stmt->fetchAll();
    foreach ($raw_cantiques as $c) {
        $cantiques[] = [
            'id' => $c['id'],
            'titre' => $c['title'] ?? $c['titre'] ?? '',
            'chorale' => $c['chorale'] ?? '',
            'album' => $c['album'] ?? '',
            'categorie' => $c['category'] ?? $c['categorie'] ?? 'Louange',
            'image_url' => $c['image'] ?? $c['image_url'] ?? '',
            'cliquettes' => $c['cliquettes'] ?? 0,
            'audio_url' => $c['audioUrl'] ?? $c['audio_url'] ?? ''
        ];
    }
} catch (Exception $e) {
    // Liste de secours fidèle au cahier des charges s'il s'agit d'une première installation
    $cantiques = [
        [
            'id' => 1,
            'titre' => 'Hosanna au plus haut des cieux',
            'chorale' => 'Chorale Harriste de Bregbo',
            'album' => 'Victoire dans les Cieux',
            'categorie' => 'Louange',
            'image_url' => 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?w=400&auto=format&fit=crop&q=60',
            'cliquettes' => 1,
            'audio_url' => 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3'
        ],
        [
            'id' => 2,
            'titre' => 'Harris, l’Envoyé de Dieu',
            'chorale' => 'Chorale d’Anono (Abidjan)',
            'album' => 'Hymnes du Prophète Harris',
            'categorie' => 'Adoration',
            'image_url' => 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=400&auto=format&fit=crop&q=60',
            'cliquettes' => 1,
            'audio_url' => 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3'
        ],
        [
            'id' => 3,
            'titre' => 'Mon âme, bénis l’Éternel',
            'chorale' => 'Chœur Harriste de Grand-Lahou',
            'album' => 'Action de Grâce perpétuelle',
            'categorie' => 'Action de Grâce',
            'image_url' => 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=400&auto=format&fit=crop&q=60',
            'cliquettes' => 0,
            'audio_url' => 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3'
        ]
    ];
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>HarristeSound - Clone Spotify de l'Église Harriste</title>
    <!-- Tailwind CSS pour une mise en page fluide et esthétique -->
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
        body {
            font-family: 'Inter', sans-serif;
            background-color: #F8FAFC;
        }
    </style>
</head>
<body class="flex flex-col h-screen overflow-hidden text-slate-800">

    <!-- Grille Principale (Sidebar + Contenu central) -->
    <div class="flex flex-1 overflow-hidden">
        
        <!-- SIDEBAR (À gauche - Fixe) -->
        <aside class="w-64 bg-white border-r border-slate-200 flex flex-col justify-between p-6">
            <div>
                <!-- Logo -->
                <div class="flex items-center gap-3 mb-8">
                    <div class="w-10 h-10 bg-[#0EA5E9] rounded-full flex items-center justify-center text-white font-extrabold text-xl shadow-md">
                        H
                    </div>
                    <div>
                        <h1 class="text-lg font-extrabold text-slate-900 tracking-tight">HarristeSound</h1>
                        <p class="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">Célestes Accents</p>
                    </div>
                </div>

                <!-- Navigation principale -->
                <nav class="space-y-4">
                    <a href="index.php" class="flex items-center gap-3 text-sm font-bold text-[#0EA5E9] transition-all">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"></path></svg>
                        <span>Accueil</span>
                    </a>
                    <a href="#" class="flex items-center gap-3 text-sm font-semibold text-slate-600 hover:text-slate-900 transition-all">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
                        <span>Rechercher</span>
                    </a>
                    <a href="#" class="flex items-center gap-3 text-sm font-semibold text-slate-600 hover:text-slate-900 transition-all">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-2m-4-1v8m0 0l3-3m-3 3L9 8m-5 5h2.586a1 1 0 01.707.293l2.414 2.414a1 1 0 00.707.293h3.172a1 1 0 00.707-.293l2.414-2.414a1 1 0 01.707-.293H20"></path></svg>
                        <span>Bibliothèque</span>
                    </a>
                </nav>

                <div class="mt-8 border-t border-slate-100 pt-6">
                    <h3 class="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-3">Playlists</h3>
                    <button class="flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900">
                        <span class="w-6 h-6 bg-slate-100 rounded-md flex items-center justify-center text-slate-500 text-lg">+</span>
                        Créer une playlist
                    </button>
                </div>
            </div>

            <!-- Bouton d'aide technique de l'église -->
            <div class="bg-slate-50 rounded-xl p-4 border border-slate-100">
                <p class="text-[11px] text-slate-500 leading-relaxed font-medium">Besoin d'aide pour votre paroisse ? Contactez le bureau national Harriste.</p>
            </div>
        </aside>

        <!-- ZONE DE CONTENU CENTRAL (À droite) -->
        <main class="flex-1 flex flex-col overflow-y-auto pb-24">
            
            <!-- Navbar Supérieure -->
            <header class="bg-white border-b border-slate-100 px-8 py-4 flex justify-between items-center sticky top-0 z-10">
                <div class="text-sm font-semibold text-slate-400">Bienvenue sur HarristeSound</div>
                <div class="flex items-center gap-3">
                    <a href="inscription_streamer.php" class="px-4 py-2 border border-[#0EA5E9] text-[#0EA5E9] hover:bg-sky-50 rounded-full font-bold text-xs tracking-tight transition-all">
                        S'inscrire comme Auditeur
                    </a>
                    <a href="inscription_chorale.php" class="px-4 py-2 bg-[#0EA5E9] hover:bg-sky-600 text-white rounded-full font-bold text-xs tracking-tight shadow-md shadow-sky-100 transition-all">
                        Inscription Chorale
                    </a>
                    <button class="text-slate-500 hover:text-slate-900 font-bold text-xs transition-colors px-2 py-2">
                        Se connecter
                    </button>
                </div>
            </header>

            <!-- Contenu central -->
            <div class="p-8 space-y-8">
                
                <!-- Bannière d'accueil -->
                <div class="bg-gradient-to-r from-sky-400 to-[#0EA5E9] text-white rounded-3xl p-8 shadow-lg relative overflow-hidden">
                    <div class="relative z-10 max-w-xl">
                        <span class="bg-sky-300/30 text-white text-[10px] font-extrabold uppercase px-3 py-1 rounded-full border border-white/20">
                            OFFRE EXCLUSIVE
                        </span>
                        <h2 class="text-3xl font-extrabold mt-4 tracking-tight leading-tight">
                            L'harmonie céleste des cantiques Harristes en qualité HD.
                        </h2>
                        <p class="mt-2 text-sky-50 text-xs font-medium">
                            Pour seulement 300 FCFA / mois, passez au compte Premium pour télécharger vos cantiques hors-ligne et soutenir votre paroisse.
                        </p>
                        <a href="inscription_streamer.php" class="mt-5 inline-block px-5 py-2.5 bg-white text-[#0EA5E9] rounded-full font-bold text-xs shadow-md hover:bg-sky-50 transition-all">
                            Découvrir l'Option Premium
                        </a>
                    </div>
                </div>

                <!-- Grille de cantiques -->
                <div>
                    <h3 class="text-lg font-bold text-slate-900 tracking-tight mb-4">Découvrir HarristeSound</h3>
                    
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <?php foreach ($cantiques as $cantique): ?>
                            <div class="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all group">
                                <div class="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-100 mb-4">
                                    <img src="<?php echo htmlspecialchars($cantique['image_url']); ?>" alt="Cover" class="w-full h-full object-cover">
                                    <button 
                                        onclick="playTrack('<?php echo htmlspecialchars($cantique['titre']); ?>', '<?php echo htmlspecialchars($cantique['chorale']); ?>', '<?php echo htmlspecialchars($cantique['audio_url']); ?>')"
                                        class="absolute bottom-3 right-3 w-10 h-10 bg-[#0EA5E9] text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 shadow-md hover:scale-105"
                                    >
                                        <svg class="w-5 h-5 fill-current ml-0.5" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg>
                                    </button>
                                    <div class="absolute top-2 left-2 flex gap-1">
                                        <span class="bg-white/90 text-slate-800 text-[9px] font-extrabold px-2 py-0.5 rounded shadow">
                                            <?php echo htmlspecialchars($cantique['categorie']); ?>
                                        </span>
                                        <?php if ($cantique['cliquettes']): ?>
                                            <span class="bg-sky-500 text-white text-[9px] font-extrabold px-2 py-0.5 rounded shadow">
                                                🪘 Cliquettes
                                            </span>
                                        <?php endif; ?>
                                    </div>
                                </div>
                                <h4 class="font-bold text-slate-800 text-sm truncate"><?php echo htmlspecialchars($cantique['titre']); ?></h4>
                                <p class="text-xs text-slate-500 truncate mt-0.5"><?php echo htmlspecialchars($cantique['chorale']); ?></p>
                                <p class="text-[10px] text-slate-400 mt-2">Album : <?php echo htmlspecialchars($cantique['album']); ?></p>
                            </div>
                        <?php endforeach; ?>
                    </div>
                </div>

            </div>
        </main>
    </div>

    <!-- PLAYER AUDIO PERSISTANT (En bas - Fixe) -->
    <footer class="fixed bottom-0 left-0 right-0 h-20 bg-white border-t border-slate-200 px-8 py-4 flex justify-between items-center z-20">
        
        <!-- Gauche : Titre et Chorale en cours d'écoute -->
        <div class="flex items-center gap-3 w-1/4">
            <div class="w-10 h-10 bg-slate-100 rounded-lg overflow-hidden flex items-center justify-center" id="player-cover">
                🎵
            </div>
            <div class="truncate">
                <h4 class="font-semibold text-slate-800 text-xs truncate" id="player-title">Aucun titre sélectionné</h4>
                <p class="text-[10px] text-slate-500 truncate mt-0.5" id="player-artist">-</p>
            </div>
        </div>

        <!-- Centre : Contrôles audio -->
        <div class="flex flex-col items-center gap-2 w-2/4 max-w-md">
            <div class="flex items-center gap-4">
                <button class="text-slate-400 hover:text-slate-600">
                    <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"></path></svg>
                </button>
                <button class="w-8 h-8 bg-[#0EA5E9] hover:bg-sky-600 text-white rounded-full flex items-center justify-center shadow" id="play-btn">
                    <svg class="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg>
                </button>
                <button class="text-slate-400 hover:text-slate-600">
                    <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6zm9-12v12h2V6z"></path></svg>
                </button>
            </div>
            <div class="w-full flex items-center gap-2 text-[10px] text-slate-400 font-semibold">
                <span>0:00</span>
                <div class="flex-1 bg-slate-200 h-1 rounded-full cursor-pointer relative">
                    <div class="bg-[#0EA5E9] h-full w-1/3 rounded-full"></div>
                </div>
                <span>3:45</span>
            </div>
        </div>

        <!-- Droite : Volume et Options -->
        <div class="flex items-center gap-3 w-1/4 justify-end">
            <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path></svg>
            <div class="w-20 bg-slate-200 h-1 rounded-full">
                <div class="bg-[#0EA5E9] h-full w-2/3 rounded-full"></div>
            </div>
        </div>
    </footer>

    <!-- Balise audio HTML5 cachée -->
    <audio id="main-audio"></audio>

    <script>
        const audio = document.getElementById('main-audio');
        const playBtn = document.getElementById('play-btn');
        const pTitle = document.getElementById('player-title');
        const pArtist = document.getElementById('player-artist');

        function playTrack(title, artist, url) {
            pTitle.textContent = title;
            pArtist.textContent = artist;
            audio.src = url;
            audio.play();
            playBtn.innerHTML = '<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"></path></svg>';
        }

        playBtn.onclick = function() {
            if (audio.src) {
                if (audio.paused) {
                    audio.play();
                    playBtn.innerHTML = '<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"></path></svg>';
                } else {
                    audio.pause();
                    playBtn.innerHTML = '<svg class="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg>';
                }
            }
        };
    </script>
</body>
</html>
