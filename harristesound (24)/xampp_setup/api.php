<?php
// api.php - Full Backend REST API for HarristeSound (XAMPP / PHP)
require_once 'db.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';
$inputData = json_decode(file_get_contents('php://input'), true);

switch ($action) {

    // ----------------------------------------------------
    // 1. REGISTER A CHORALE (Demande de création)
    // ----------------------------------------------------
    case 'register_chorale':
        $nomChorale = $inputData['nomChorale'] ?? '';
        $nomEglise = $inputData['nomEglise'] ?? '';
        $ville = $inputData['ville'] ?? 'Abidjan';
        $maitreChoeur = $inputData['nomMaitreChoeur'] ?? '';
        $presidentEglise = $inputData['nomPresidentEglise'] ?? '';
        $telephone = $inputData['telephone'] ?? '';
        $email = $inputData['email'] ?? '';
        $description = $inputData['description'] ?? '';

        if (empty($nomChorale) || empty($nomEglise) || empty($telephone)) {
            echo json_encode(["success" => false, "message" => "Champs obligatoires manquants."]);
            exit();
        }

        try {
            $stmt = $pdo->prepare("INSERT INTO chorales (nomChorale, nomEglise, ville, maitreChoeur, presidentEglise, telephone, email, description, status, paid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0)");
            $stmt->execute([$nomChorale, $nomEglise, $ville, $maitreChoeur, $presidentEglise, $telephone, $email, $description]);
            echo json_encode(["success" => true, "message" => "Demande de chorale envoyée avec succès ! En attente de validation administrateur."]);
        } catch (PDOException $e) {
            echo json_encode(["success" => false, "message" => "Cette chorale existe déjà ou erreur SQL: " . $e->getMessage()]);
        }
        break;

    // ----------------------------------------------------
    // 2. GET ALL PENDING CHORALES (Pour le Dashboard Admin)
    // ----------------------------------------------------
    case 'get_pending_chorales':
        $stmt = $pdo->query("SELECT * FROM chorales WHERE status = 'pending' ORDER BY created_at DESC");
        $pending = $stmt->fetchAll();
        echo json_encode(["success" => true, "data" => $pending]);
        break;

    // ----------------------------------------------------
    // 3. ADMIN APPROVE CHORALE (Valider la chorale)
    // ----------------------------------------------------
    case 'approve_chorale':
        $id = $inputData['id'] ?? 0;
        $nomChorale = $inputData['nomChorale'] ?? '';
        if (!empty($id) && is_numeric($id)) {
            $stmt = $pdo->prepare("UPDATE chorales SET status = 'active', paid = 1 WHERE id = ?");
            $stmt->execute([$id]);
        } else if (!empty($nomChorale)) {
            $stmt = $pdo->prepare("UPDATE chorales SET status = 'active', paid = 1 WHERE nomChorale = ?");
            $stmt->execute([$nomChorale]);
        } else {
            $stmt = $pdo->prepare("UPDATE chorales SET status = 'active', paid = 1 WHERE status = 'pending'");
            $stmt->execute();
        }
        echo json_encode(["success" => true, "message" => "Chorale approuvée et activée avec succès !"]);
        break;

    // ----------------------------------------------------
    // 4. ADMIN REJECT CHORALE (Refuser la chorale)
    // ----------------------------------------------------
    case 'reject_chorale':
        $id = $inputData['id'] ?? 0;
        $nomChorale = $inputData['nomChorale'] ?? '';
        if (!empty($id) && is_numeric($id)) {
            $stmt = $pdo->prepare("UPDATE chorales SET status = 'rejected' WHERE id = ?");
            $stmt->execute([$id]);
        } else if (!empty($nomChorale)) {
            $stmt = $pdo->prepare("UPDATE chorales SET status = 'rejected' WHERE nomChorale = ?");
            $stmt->execute([$nomChorale]);
        }
        echo json_encode(["success" => true, "message" => "Demande rejetée."]);
        break;

    // ----------------------------------------------------
    // 5. GET ALL CANTIQUES
    // ----------------------------------------------------
    case 'get_cantiques':
        $stmt = $pdo->query("SELECT * FROM cantiques ORDER BY created_at DESC");
        $cantiques = $stmt->fetchAll();
        echo json_encode(["success" => true, "data" => $cantiques]);
        break;

    // ----------------------------------------------------
    // 6. SAVE / UPLOAD CANTIQUE
    // ----------------------------------------------------
    case 'save_cantique':
        $id = $inputData['id'] ?? ('cantique_' . time());
        $title = $inputData['title'] ?? 'Nouveau Cantique';
        $artist = $inputData['artist'] ?? 'Chorale';
        $album = $inputData['album'] ?? 'Cantiques Harristes';
        $category = $inputData['category'] ?? 'Cantique';
        $audioUrl = $inputData['audioUrl'] ?? '';
        $coverUrl = $inputData['coverUrl'] ?? '';
        $duration = $inputData['duration'] ?? 180;
        $lyrics = $inputData['lyrics'] ?? '';
        $choraleName = $inputData['choraleName'] ?? ($inputData['chorale'] ?? '');

        $stmt = $pdo->prepare("REPLACE INTO cantiques (id, title, artist, album, category, audioUrl, coverUrl, duration, lyrics, choraleName) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([$id, $title, $artist, $album, $category, $audioUrl, $coverUrl, $duration, $lyrics, $choraleName]);

        echo json_encode(["success" => true, "message" => "Cantique enregistré dans la base MySQL !"]);
        break;

    // ----------------------------------------------------
    // 7. DELETE CANTIQUE
    // ----------------------------------------------------
    case 'delete_cantique':
        $id = $inputData['id'] ?? ($_GET['id'] ?? '');
        if ($id) {
            $stmt = $pdo->prepare("DELETE FROM cantiques WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode(["success" => true, "message" => "Cantique supprimé de la base de données."]);
        } else {
            echo json_encode(["success" => false, "message" => "ID manquant."]);
        }
        break;

    // ----------------------------------------------------
    // 8. GET ALL CHORALES (Prequel/Active)
    // ----------------------------------------------------
    case 'get_all_chorales':
        $stmt = $pdo->query("SELECT * FROM chorales ORDER BY created_at DESC");
        $chorales = $stmt->fetchAll();
        echo json_encode(["success" => true, "data" => $chorales]);
        break;

    default:
        echo json_encode(["success" => true, "message" => "API Backend HarristeSound opérationnelle sur XAMPP."]);
        break;
}
?>
