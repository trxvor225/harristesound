<?php
// inscription_chorale.php - HarristeSound
require_once 'config/db.php';

$step = 'form'; // 'form' | 'success_transmitted' | 'pay_activation' | 'activated'
$error = '';
$chorale_id = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (isset($_POST['action']) && $_POST['action'] === 'register') {
        $nom_chorale = trim($_POST['nom_chorale'] ?? '');
        $nom_eglise = trim($_POST['nom_eglise'] ?? '');
        $region = trim($_POST['region'] ?? '');
        $departement = trim($_POST['departement'] ?? '');
        $ville = trim($_POST['ville'] ?? '');
        $date_creation = trim($_POST['date_creation'] ?? '');
        $description = trim($_POST['description'] ?? '');
        $nom_president = trim($_POST['nom_president'] ?? '');
        $telephone = trim($_POST['telephone'] ?? '');
        $email = trim($_POST['email'] ?? '');

        if (empty($nom_chorale) || empty($nom_eglise) || empty($nom_president) || empty($telephone)) {
            $error = "Veuillez remplir tous les champs obligatoires (*).";
        } else {
            try {
                // Création de la table chorales
                $db->exec("CREATE TABLE IF NOT EXISTS chorales (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    nom_chorale VARCHAR(150) NOT NULL,
                    nom_eglise VARCHAR(150) NOT NULL,
                    region VARCHAR(100),
                    departement VARCHAR(100),
                    ville VARCHAR(100) NOT NULL,
                    date_creation DATE,
                    description TEXT,
                    nom_president VARCHAR(150) NOT NULL,
                    telephone VARCHAR(50) NOT NULL,
                    email VARCHAR(100),
                    validated TINYINT DEFAULT 0,
                    paid TINYINT DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )");

                $stmt = $db->prepare("INSERT INTO chorales (nom_chorale, nom_eglise, region, departement, ville, date_creation, description, nom_president, telephone, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                $stmt->execute([$nom_chorale, $nom_eglise, $region, $departement, $ville, $date_creation ?: null, $description, $nom_president, $telephone, $email]);
                
                $chorale_id = $db->lastInsertId();
                $step = 'success_transmitted';
            } catch (PDOException $e) {
                $error = "Erreur de base de données : " . $e->getMessage();
            }
        }
    } else if (isset($_POST['action']) && $_POST['action'] === 'pay') {
        $chorale_id = $_POST['chorale_id'] ?? null;
        $pay_num = trim($_POST['pay_number'] ?? '');
        $pay_provider = $_POST['pay_provider'] ?? '';

        if (empty($pay_num)) {
            $error = "Le numéro de paiement est obligatoire.";
            $step = 'pay_activation';
        } else {
            try {
                // Simulation du règlement unique de 800 FCFA
                if ($chorale_id) {
                    $stmt = $db->prepare("UPDATE chorales SET validated = 1, paid = 1 WHERE id = ?");
                    $stmt->execute([$chorale_id]);
                }
                $step = 'activated';
            } catch (Exception $e) {
                $error = "Erreur de mise à jour du paiement.";
                $step = 'pay_activation';
            }
        }
    }
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Inscription Chorale - HarristeSound</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
        body { font-family: 'Inter', sans-serif; background-color: #F8FAFC; }
    </style>
</head>
<body class="min-h-screen flex flex-col justify-between text-slate-800">

    <header class="bg-white border-b border-slate-100 px-8 py-4 flex justify-between items-center">
        <a href="index.php" class="flex items-center gap-2">
            <div class="w-8 h-8 bg-[#0EA5E9] rounded-full flex items-center justify-center text-white font-extrabold text-sm">H</div>
            <span class="text-md font-bold text-slate-900 tracking-tight">HarristeSound</span>
        </a>
        <a href="index.php" class="text-xs text-slate-500 hover:text-slate-900 font-semibold">Retour à l'accueil</a>
    </header>

    <main class="flex-1 flex items-center justify-center p-6">
        <div class="w-full max-w-2xl bg-white border border-slate-100 rounded-3xl p-8 shadow-xl shadow-slate-100">

            <?php if (!empty($error)): ?>
                <div class="p-3 mb-4 bg-red-50 text-red-600 border border-red-100 rounded-xl text-xs font-semibold text-center">
                    <?php echo htmlspecialchars($error); ?>
                </div>
            <?php endif; ?>

            <!-- ÉTAPE 1 : FORMULAIRE D'INSCRIPTION -->
            <?php if ($step === 'form'): ?>
                <div class="space-y-6">
                    <div class="text-center">
                        <div class="w-12 h-12 bg-sky-50 text-sky-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
                            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        </div>
                        <h3 class="text-2xl font-extrabold text-slate-950">Inscription de votre Chorale</h3>
                        <p class="text-xs text-slate-400 mt-1">Diffusez vos cantiques à vie et faites briller la liturgie Harriste.</p>
                    </div>

                    <form action="inscription_chorale.php" method="POST" class="space-y-6">
                        <input type="hidden" name="action" value="register">

                        <!-- Informations générales -->
                        <div class="space-y-4">
                            <h4 class="text-xs font-extrabold uppercase tracking-widest text-[#0EA5E9] border-b border-slate-100 pb-1.5">1. Informations générales</h4>
                            
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Nom de la chorale <span class="text-red-500">*</span></label>
                                    <input type="text" name="nom_chorale" required placeholder="Ex: Chorale Sinaï de Bingerville" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-all">
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Nom de l'église <span class="text-red-500">*</span></label>
                                    <input type="text" name="nom_eglise" required placeholder="Ex: Paroisse Harris de Bingerville" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-all">
                                </div>
                            </div>

                            <div class="grid grid-cols-3 gap-3">
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Région</label>
                                    <input type="text" name="region" placeholder="Ex: Lagunes" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500">
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Département</label>
                                    <input type="text" name="departement" placeholder="Ex: Abidjan" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500">
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Ville <span class="text-red-500">*</span></label>
                                    <input type="text" name="ville" required placeholder="Ex: Bingerville" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-sky-500">
                                </div>
                            </div>

                            <div class="grid grid-cols-2 gap-4">
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Date de création de la chorale</label>
                                    <input type="date" name="date_creation" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500">
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Activation à vie</label>
                                    <span class="block px-4 py-2 bg-slate-100 text-slate-500 border border-slate-200 rounded-xl text-sm font-semibold select-none">
                                        💵 Unique : 800 FCFA
                                    </span>
                                </div>
                            </div>

                            <div>
                                <label class="block text-xs font-bold text-slate-600 mb-1">Description / Biographie</label>
                                <textarea name="description" rows="3" placeholder="Présentation succincte de la chorale..." class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 resize-none"></textarea>
                            </div>
                        </div>

                        <!-- Responsable de la chorale -->
                        <div class="space-y-4">
                            <h4 class="text-xs font-extrabold uppercase tracking-widest text-[#0EA5E9] border-b border-slate-100 pb-1.5">2. Responsable de la Chorale</h4>
                            
                            <div>
                                <label class="block text-xs font-bold text-slate-600 mb-1">Nom complet du Président <span class="text-red-500">*</span></label>
                                <input type="text" name="nom_president" required placeholder="Ex: M. Jean Gbagbo" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500">
                            </div>

                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Numéro de téléphone <span class="text-red-500">*</span></label>
                                    <input type="tel" name="telephone" required placeholder="Ex: 0505050505" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500">
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Adresse E-mail</label>
                                    <input type="email" name="email" placeholder="Ex: chorale@gmail.com" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500">
                                </div>
                            </div>
                        </div>

                        <button type="submit" class="w-full py-3 bg-[#0EA5E9] hover:bg-sky-600 text-white font-bold rounded-xl text-sm transition-all shadow-md shadow-sky-100">
                            Soumettre la candidature de la chorale
                        </button>
                    </form>
                </div>
            <?php endif; ?>

            <!-- ÉTAPE 2 : SUCCESS TRANSMITTED ET NOTIFICATION MANDATAIRE -->
            <?php if ($step === 'success_transmitted'): ?>
                <div class="text-center space-y-6">
                    <div class="w-16 h-16 bg-sky-50 text-[#0EA5E9] rounded-full flex items-center justify-center mx-auto shadow-sm">
                        <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    </div>
                    <div class="space-y-2">
                        <h3 class="text-2xl font-extrabold text-slate-900 font-display">Inscription Transmise !</h3>
                        
                        <!-- TEXTE DE CONFIRMATION EXIGÉ PAR LE CAHIER DES CHARGES -->
                        <div class="p-4 bg-sky-50 border border-sky-100 text-[#0EA5E9] text-sm font-semibold rounded-2xl max-w-lg mx-auto leading-relaxed">
                            "Votre inscription a été transmise. HarristeSound contacte le président de votre église pour confirmation."
                        </div>
                    </div>

                    <div class="p-6 bg-slate-50 rounded-2xl max-w-md mx-auto border border-slate-100 space-y-4">
                        <p class="text-xs text-slate-500">Une fois que l'administration HarristeSound a reçu l'approbation de votre président d'église, l'espace est validé. Simulez l'approbation ci-dessous pour l'activation finale :</p>
                        
                        <!-- Simulation du passage de validation -->
                        <form action="inscription_chorale.php" method="POST">
                            <input type="hidden" name="chorale_id" value="<?php echo htmlspecialchars($chorale_id); ?>">
                            <input type="hidden" name="action" value="pay">
                            
                            <div class="space-y-3 text-left">
                                <label class="block text-xs font-bold text-slate-600">Simuler le Paiement de validation (800 FCFA) :</label>
                                <div class="grid grid-cols-4 gap-1.5">
                                    <label class="border border-slate-200 bg-white p-2 rounded-xl text-[10px] font-bold text-center block cursor-pointer"><input type="radio" name="pay_provider" value="Orange" checked> Orange</label>
                                    <label class="border border-slate-200 bg-white p-2 rounded-xl text-[10px] font-bold text-center block cursor-pointer"><input type="radio" name="pay_provider" value="MTN"> MTN</label>
                                    <label class="border border-slate-200 bg-white p-2 rounded-xl text-[10px] font-bold text-center block cursor-pointer"><input type="radio" name="pay_provider" value="Moov"> Moov</label>
                                    <label class="border border-slate-200 bg-white p-2 rounded-xl text-[10px] font-bold text-center block cursor-pointer"><input type="radio" name="pay_provider" value="Wave"> Wave</label>
                                </div>
                                <input type="tel" name="pay_number" required placeholder="Saisissez votre numéro Mobile Money" class="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500">
                            </div>

                            <button type="submit" class="w-full mt-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-md transition-all">
                                Activer mon espace chorale (Simuler 800 FCFA)
                            </button>
                        </form>
                    </div>
                </div>
            <?php endif; ?>

            <!-- ÉTAPE 3 : ESPACE CHORALE ACTIVÉ AVEC SUCCÈS -->
            <?php if ($step === 'activated'): ?>
                <div class="text-center space-y-6">
                    <div class="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                        <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    </div>
                    <div>
                        <h3 class="text-2xl font-extrabold text-slate-900">Espace Chorale Activé !</h3>
                        <p class="text-xs text-slate-500 mt-2 max-w-md mx-auto">
                            Le paiement des <strong>800 FCFA</strong> a été traité avec succès. Votre espace est maintenant activé à vie. Vous pouvez dès à présent mettre en ligne vos fichiers musicaux depuis votre interface.
                        </p>
                    </div>
                    <div class="p-4 bg-slate-50 rounded-2xl max-w-sm mx-auto">
                        <p class="text-xs font-semibold text-slate-500">Statut : <span class="text-emerald-600 font-bold">Actif à Vie</span></p>
                    </div>
                    <a href="index.php" class="inline-block px-6 py-2.5 bg-[#0EA5E9] hover:bg-sky-600 text-white rounded-full font-bold text-xs shadow-md transition-all">
                        Retourner à l'accueil
                    </a>
                </div>
            <?php endif; ?>

        </div>
    </main>

    <footer class="bg-white border-t border-slate-100 p-4 text-center text-xs text-slate-400">
        © 2026 HarristeSound. Valorisons la culture liturgique de l'Église Harriste.
    </footer>

</body>
</html>
