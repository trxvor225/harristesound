<?php
// inscription_streamer.php - HarristeSound
require_once 'config/db.php';

$success = false;
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $nom = trim($_POST['nom'] ?? '');
    $prenom = trim($_POST['prenom'] ?? '');
    $email_phone = trim($_POST['email_phone'] ?? '');
    $password = $_POST['password'] ?? '';
    $pays = $_POST['pays'] ?? 'Côte d’Ivoire';
    $ville = trim($_POST['ville'] ?? '');
    $is_premium = isset($_POST['is_premium']) ? 1 : 0;
    $pay_method = $_POST['payment_method'] ?? '';

    if (empty($nom) || empty($prenom) || empty($email_phone) || empty($password)) {
        $error = "Veuillez remplir tous les champs obligatoires.";
    } else {
        try {
            // Création de la table si elle n'existe pas
            $db->exec("CREATE TABLE IF NOT EXISTS utilisateurs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                nom VARCHAR(100) NOT NULL,
                prenom VARCHAR(100) NOT NULL,
                email_phone VARCHAR(150) NOT NULL UNIQUE,
                password VARCHAR(255) NOT NULL,
                pays VARCHAR(100) NOT NULL,
                ville VARCHAR(100),
                is_premium TINYINT DEFAULT 0,
                payment_method VARCHAR(50),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )");

            // Insertion sécurisée en base de données
            $hashed_password = password_hash($password, PASSWORD_DEFAULT);
            $stmt = $db->prepare("INSERT INTO utilisateurs (nom, prenom, email_phone, password, pays, ville, is_premium, payment_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([$nom, $prenom, $email_phone, $hashed_password, $pays, $ville, $is_premium, $pay_method]);
            
            $success = true;
        } catch (PDOException $e) {
            if ($e->getCode() == 23000) { // Duplication unique index
                $error = "Cette adresse email ou numéro de téléphone est déjà enregistré.";
            } else {
                $error = "Une erreur est survenue lors de l'enregistrement : " . $e->getMessage();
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
    <title>S'inscrire comme Auditeur - HarristeSound</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
        body { font-family: 'Inter', sans-serif; background-color: #F8FAFC; }
    </style>
</head>
<body class="min-h-screen flex flex-col justify-between text-slate-800">

    <!-- Header épuré -->
    <header class="bg-white border-b border-slate-100 px-8 py-4 flex justify-between items-center">
        <a href="index.php" class="flex items-center gap-2">
            <div class="w-8 h-8 bg-[#0EA5E9] rounded-full flex items-center justify-center text-white font-extrabold text-sm">H</div>
            <span class="text-md font-bold text-slate-900 tracking-tight">HarristeSound</span>
        </a>
        <a href="index.php" class="text-xs text-slate-500 hover:text-slate-900 font-semibold">Retour à l'accueil</a>
    </header>

    <main class="flex-1 flex items-center justify-center p-6">
        <div class="w-full max-w-xl bg-white border border-slate-100 rounded-3xl p-8 shadow-xl shadow-slate-100">
            
            <?php if ($success): ?>
                <!-- Écran de Succès -->
                <div class="text-center space-y-6">
                    <div class="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                        <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>
                    </div>
                    <div>
                        <h3 class="text-2xl font-extrabold text-slate-900">Bienvenue, <?php echo htmlspecialchars($prenom); ?> !</h3>
                        <p class="text-xs text-slate-500 mt-2">
                            Votre compte auditeur a été créé avec succès. 
                            <?php if ($is_premium): ?>
                                Vous avez activé l'option <strong>Premium (300 FCFA/mois)</strong> via <strong><?php echo htmlspecialchars($pay_method); ?></strong>. Profitez de vos cantiques en HD et hors-ligne !
                            <?php else: ?>
                                Vous êtes actuellement en mode <strong>Écoute Gratuite</strong>. Vous pouvez passer au Premium à tout moment.
                            <?php endif; ?>
                        </p>
                    </div>
                    <a href="index.php" class="inline-block px-6 py-2.5 bg-[#0EA5E9] hover:bg-sky-600 text-white rounded-full font-bold text-xs tracking-wide transition-all shadow-md shadow-sky-100">
                        Accéder à l'auditorium
                    </a>
                </div>
            <?php else: ?>
                <!-- Formulaire d'inscription -->
                <div class="space-y-6">
                    <div class="text-center">
                        <h3 class="text-2xl font-extrabold text-slate-950">Inscription Auditeur</h3>
                        <p class="text-xs text-slate-400 mt-1">Écoutez et téléchargez les meilleurs cantiques Harristes d'Afrique.</p>
                    </div>

                    <?php if (!empty($error)): ?>
                        <div class="p-3 bg-red-50 text-red-600 border border-red-100 rounded-xl text-xs font-semibold text-center">
                            <?php echo htmlspecialchars($error); ?>
                        </div>
                    <?php endif; ?>

                    <form action="inscription_streamer.php" method="POST" class="space-y-4">
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-xs font-bold text-slate-600 mb-1.5">Nom <span class="text-red-500">*</span></label>
                                <input type="text" name="nom" required placeholder="Ex: Kouassi" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-all">
                            </div>
                            <div>
                                <label class="block text-xs font-bold text-slate-600 mb-1.5">Prénom <span class="text-red-500">*</span></label>
                                <input type="text" name="prenom" required placeholder="Ex: Jean" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-all">
                            </div>
                        </div>

                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1.5">Numéro de téléphone ou Adresse e-mail <span class="text-red-500">*</span></label>
                            <input type="text" name="email_phone" required placeholder="Ex: 0707070707 ou jean@gmail.com" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-all">
                        </div>

                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-xs font-bold text-slate-600 mb-1.5">Pays <span class="text-red-500">*</span></label>
                                <select name="pays" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-all">
                                    <option value="Côte d’Ivoire">Côte d’Ivoire</option>
                                    <option value="Ghana">Ghana</option>
                                    <option value="Togo">Togo</option>
                                    <option value="Bénin">Bénin</option>
                                    <option value="France">France</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-xs font-bold text-slate-600 mb-1.5">Ville (Facultatif)</label>
                                <input type="text" name="ville" placeholder="Ex: Abidjan" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-all">
                            </div>
                        </div>

                        <div>
                            <label class="block text-xs font-bold text-slate-600 mb-1.5">Mot de passe <span class="text-red-500">*</span></label>
                            <input type="password" name="password" required placeholder="Saisissez votre mot de passe" class="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-all">
                        </div>

                        <!-- Interface Option Premium 300 FCFA -->
                        <div class="p-4 bg-sky-50 border border-sky-100 rounded-2xl space-y-3">
                            <div class="flex justify-between items-start">
                                <div>
                                    <h4 class="font-bold text-slate-800 text-xs">🚀 Passer au Compte Premium (Optionnel)</h4>
                                    <p class="text-[10px] text-slate-500 mt-1 max-w-xs leading-relaxed">Débloquez le téléchargement hors-ligne et la qualité audio HD pour seulement <strong>300 FCFA / mois</strong> via Mobile Money.</p>
                                </div>
                                <div class="flex items-center">
                                    <input type="checkbox" name="is_premium" id="premium-chk" value="1" class="w-4 h-4 text-[#0EA5E9] border-slate-300 rounded focus:ring-sky-400">
                                </div>
                            </div>

                            <div id="payment-provider-section" class="hidden space-y-2">
                                <label class="block text-[10px] font-bold text-slate-500">Moyen de paiement Mobile Money :</label>
                                <div class="grid grid-cols-4 gap-2">
                                    <label class="border border-slate-200 bg-white p-2 rounded-xl text-center cursor-pointer text-xs font-bold hover:bg-slate-50 block">
                                        <input type="radio" name="payment_method" value="Orange" checked class="mr-1"> Orange
                                    </label>
                                    <label class="border border-slate-200 bg-white p-2 rounded-xl text-center cursor-pointer text-xs font-bold hover:bg-slate-50 block">
                                        <input type="radio" name="payment_method" value="MTN" class="mr-1"> MTN
                                    </label>
                                    <label class="border border-slate-200 bg-white p-2 rounded-xl text-center cursor-pointer text-xs font-bold hover:bg-slate-50 block">
                                        <input type="radio" name="payment_method" value="Moov" class="mr-1"> Moov
                                    </label>
                                    <label class="border border-slate-200 bg-white p-2 rounded-xl text-center cursor-pointer text-xs font-bold hover:bg-slate-50 block">
                                        <input type="radio" name="payment_method" value="Wave" class="mr-1"> Wave
                                    </label>
                                </div>
                            </div>
                        </div>

                        <button type="submit" class="w-full py-3 bg-[#0EA5E9] hover:bg-sky-600 text-white font-bold rounded-xl text-sm transition-all shadow-md shadow-sky-100">
                            Créer mon compte
                        </button>
                    </form>
                </div>
            <?php endif; ?>

        </div>
    </main>

    <footer class="bg-white border-t border-slate-100 p-4 text-center text-xs text-slate-400">
        © 2026 HarristeSound. Plateforme de valorisation des cantiques sacrés de l'Église Harriste.
    </footer>

    <script>
        const premiumChks = document.getElementById('premium-chk');
        const paySection = document.getElementById('payment-provider-section');

        premiumChks.onchange = function() {
            if (this.checked) {
                paySection.classList.remove('hidden');
            } else {
                paySection.classList.add('hidden');
            }
        };
    </script>
</body>
</html>
