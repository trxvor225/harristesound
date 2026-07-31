<?php
/**
 * api.php - HarristeSound Local backend API for XAMPP / MySQL.
 * Handles fetching/saving cantiques, chorale profiles, and uploading audio files.
 */

// Enable CORS so the React frontend can communicate with it
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

header("Content-Type: application/json; charset=UTF-8");

require_once 'config/db.php';

// Auto-create necessary tables in MySQL/XAMPP if they do not exist
try {
    // 1. Table cantiques
    $db->exec("CREATE TABLE IF NOT EXISTS cantiques (
        id VARCHAR(100) PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        chorale VARCHAR(255) NOT NULL,
        album VARCHAR(255) DEFAULT '',
        duration VARCHAR(50) DEFAULT '3:15',
        audioUrl TEXT,
        category VARCHAR(100) DEFAULT 'Louange',
        image TEXT,
        year INT DEFAULT 2026,
        lyrics TEXT,
        meaning TEXT,
        language VARCHAR(100) DEFAULT 'Adjoukrou',
        cliquettes TINYINT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )");

    // 2. Table chorale_profiles
    $db->exec("CREATE TABLE IF NOT EXISTS chorale_profiles (
        name VARCHAR(150) PRIMARY KEY,
        paroisse VARCHAR(150) DEFAULT '',
        region VARCHAR(100) DEFAULT '',
        departement VARCHAR(100) DEFAULT '',
        ville VARCHAR(100) DEFAULT '',
        president VARCHAR(150) DEFAULT '',
        maitreChoeur VARCHAR(150) DEFAULT '',
        telephone VARCHAR(50) DEFAULT '',
        email VARCHAR(100) DEFAULT '',
        description TEXT,
        creationYear INT DEFAULT 2026,
        membersCount INT DEFAULT 30,
        bio TEXT,
        logo TEXT,
        validated TINYINT DEFAULT 0,
        paid TINYINT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )");

    // Safe migration to add column in case the table was created before
    try {
        $db->exec("ALTER TABLE chorale_profiles ADD COLUMN IF NOT EXISTS maitreChoeur VARCHAR(150) DEFAULT ''");
    } catch (Exception $ex) {
        try {
            $db->exec("ALTER TABLE chorale_profiles ADD COLUMN maitreChoeur VARCHAR(150) DEFAULT ''");
        } catch (Exception $ex2) {
            // Ignore if column already exists
        }
    }
} catch (PDOException $e) {
    echo json_encode(["success" => false, "error" => "Table initialization failed: " . $e->getMessage()]);
    exit;
}

$action = $_GET['action'] ?? '';

switch ($action) {
    case 'get_cantiques':
        try {
            $stmt = $db->query("SELECT * FROM cantiques ORDER BY created_at DESC");
            $songs = $stmt->fetchAll();
            
            // Map types safely for JSON
            foreach ($songs as &$song) {
                $song['year'] = (int)$song['year'];
                $song['cliquettes'] = (int)$song['cliquettes'];
            }
            
            echo json_encode(["success" => true, "data" => $songs]);
        } catch (PDOException $e) {
            echo json_encode(["success" => false, "error" => $e->getMessage()]);
        }
        break;

    case 'save_cantique':
        try {
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['id']) || empty($input['title']) || empty($input['chorale'])) {
                echo json_encode(["success" => false, "error" => "Champs requis manquants."]);
                exit;
            }

            $cliquettes = (isset($input['category']) && $input['category'] === 'Louange') ? 1 : 0;

            $stmt = $db->prepare("INSERT INTO cantiques (id, title, chorale, album, duration, audioUrl, category, image, year, lyrics, meaning, language, cliquettes) 
                VALUES (:id, :title, :chorale, :album, :duration, :audioUrl, :category, :image, :year, :lyrics, :meaning, :language, :cliquettes)
                ON DUPLICATE KEY UPDATE 
                title = :title, chorale = :chorale, album = :album, duration = :duration, audioUrl = :audioUrl, category = :category, image = :image, year = :year, lyrics = :lyrics, meaning = :meaning, language = :language, cliquettes = :cliquettes");

            $stmt->execute([
                ':id' => $input['id'],
                ':title' => $input['title'],
                ':chorale' => $input['chorale'],
                ':album' => $input['album'] ?? '',
                ':duration' => $input['duration'] ?? '3:15',
                ':audioUrl' => $input['audioUrl'] ?? '',
                ':category' => $input['category'] ?? 'Louange',
                ':image' => $input['image'] ?? '',
                ':year' => (int)($input['year'] ?? 2026),
                ':lyrics' => $input['lyrics'] ?? '',
                ':meaning' => $input['meaning'] ?? '',
                ':language' => $input['language'] ?? 'Adjoukrou',
                ':cliquettes' => $cliquettes
            ]);

            echo json_encode(["success" => true, "message" => "Cantique enregistré avec succès dans la base MySQL XAMPP !"]);
        } catch (PDOException $e) {
            echo json_encode(["success" => false, "error" => $e->getMessage()]);
        }
        break;

    case 'delete_cantique':
        try {
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['id'])) {
                echo json_encode(["success" => false, "error" => "ID du cantique manquant."]);
                exit;
            }

            $stmt = $db->prepare("DELETE FROM cantiques WHERE id = :id");
            $stmt->execute([':id' => $input['id']]);

            echo json_encode(["success" => true, "message" => "Cantique supprimé de la base MySQL avec succès !"]);
        } catch (PDOException $e) {
            echo json_encode(["success" => false, "error" => $e->getMessage()]);
        }
        break;

    case 'get_chorale_profiles':
        try {
            $stmt = $db->query("SELECT * FROM chorale_profiles");
            $profiles = $stmt->fetchAll();
            
            $formatted = [];
            foreach ($profiles as $prof) {
                $formatted[$prof['name']] = [
                    'paroisse' => $prof['paroisse'],
                    'region' => $prof['region'],
                    'departement' => $prof['departement'],
                    'ville' => $prof['ville'],
                    'president' => $prof['president'],
                    'maitreChoeur' => $prof['maitreChoeur'] ?? '',
                    'telephone' => $prof['telephone'],
                    'email' => $prof['email'],
                    'description' => $prof['description'],
                    'creationYear' => (int)$prof['creationYear'],
                    'membersCount' => (int)$prof['membersCount'],
                    'bio' => $prof['bio'] ?? '',
                    'logo' => $prof['logo'] ?? '',
                    'validated' => (int)$prof['validated'],
                    'paid' => (int)$prof['paid']
                ];
            }
            
            echo json_encode(["success" => true, "data" => $formatted]);
        } catch (PDOException $e) {
            echo json_encode(["success" => false, "error" => $e->getMessage()]);
        }
        break;

    case 'save_chorale_profile':
        try {
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['name'])) {
                echo json_encode(["success" => false, "error" => "Nom de la chorale manquant."]);
                exit;
            }

            $stmt = $db->prepare("INSERT INTO chorale_profiles (name, paroisse, region, departement, ville, president, maitreChoeur, telephone, email, description, creationYear, membersCount, bio, logo, validated, paid) 
                VALUES (:name, :paroisse, :region, :departement, :ville, :president, :maitreChoeur, :telephone, :email, :description, :creationYear, :membersCount, :bio, :logo, :validated, :paid)
                ON DUPLICATE KEY UPDATE 
                paroisse = :paroisse, region = :region, departement = :departement, ville = :ville, president = :president, maitreChoeur = :maitreChoeur, telephone = :telephone, email = :email, description = :description, creationYear = :creationYear, membersCount = :membersCount, bio = :bio, logo = :logo, validated = :validated, paid = :paid");

            $stmt->execute([
                ':name' => $input['name'],
                ':paroisse' => $input['paroisse'] ?? '',
                ':region' => $input['region'] ?? '',
                ':departement' => $input['departement'] ?? '',
                ':ville' => $input['ville'] ?? '',
                ':president' => $input['president'] ?? '',
                ':maitreChoeur' => $input['maitreChoeur'] ?? '',
                ':telephone' => $input['telephone'] ?? '',
                ':email' => $input['email'] ?? '',
                ':description' => $input['description'] ?? '',
                ':creationYear' => (int)($input['creationYear'] ?? 2026),
                ':membersCount' => (int)($input['membersCount'] ?? 30),
                ':bio' => $input['bio'] ?? '',
                ':logo' => $input['logo'] ?? '',
                ':validated' => (int)($input['validated'] ?? 1),
                ':paid' => (int)($input['paid'] ?? 1)
            ]);

            echo json_encode(["success" => true, "message" => "Profil chorale enregistré dans la base MySQL XAMPP !"]);
        } catch (PDOException $e) {
            echo json_encode(["success" => false, "error" => $e->getMessage()]);
        }
        break;

    case 'upload_audio':
        if (!isset($_FILES['audio'])) {
            echo json_encode(["success" => false, "error" => "Aucun fichier audio reçu."]);
            exit;
        }

        $id = $_POST['id'] ?? uniqid('audio_');
        
        // Ensure uploads directory exists
        $uploadDir = 'uploads/';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0777, true);
        }

        $fileName = $id . '.mp3';
        $targetFile = $uploadDir . $fileName;

        if (move_uploaded_file($_FILES['audio']['tmp_name'], $targetFile)) {
            // Return URL relative to the API location (suitable for playing back)
            echo json_encode(["success" => true, "url" => $targetFile]);
        } else {
            echo json_encode(["success" => false, "error" => "Erreur lors du déplacement du fichier audio sur le serveur."]);
        }
        break;

    case 'clear_database':
        try {
            // Truncate tables if they exist
            $db->exec("DELETE FROM cantiques");
            $db->exec("DELETE FROM chorale_profiles");
            
            try {
                $db->exec("DELETE FROM chorales");
            } catch (Exception $ex) {
                // Table might not exist yet
            }

            try {
                $db->exec("DELETE FROM utilisateurs");
            } catch (Exception $ex) {
                // Table might not exist yet
            }

            // Clean uploads/ directory files
            $uploadDir = 'uploads/';
            if (is_dir($uploadDir)) {
                $files = glob($uploadDir . '*');
                foreach ($files as $file) {
                    if (is_file($file)) {
                        unlink($file);
                    }
                }
            }

            echo json_encode(["success" => true, "message" => "Toutes les données (cantiques, chorales, utilisateurs et fichiers audio) ont été effacées de XAMPP avec succès !"]);
        } catch (PDOException $e) {
            echo json_encode(["success" => false, "error" => $e->getMessage()]);
        }
        break;

    default:
        echo json_encode(["success" => false, "error" => "Action non reconnue."]);
        break;
}
