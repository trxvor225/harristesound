import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, collection, getDocs, deleteDoc, doc } from "firebase/firestore";
import fs from "fs";
import path from "path";

async function main() {
  console.log("Starting full database & accounts purge...");

  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  if (!fs.existsSync(configPath)) {
    console.error("firebase-applet-config.json not found!");
    process.exit(1);
  }

  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || undefined);

  const collections = ["cantiques", "chorales", "pendingChorales", "pending_chorales", "users", "donations", "withdrawals"];

  for (const colName of collections) {
    try {
      const snap = await getDocs(collection(db, colName));
      console.log(`Deleting ${snap.docs.length} docs from '${colName}'...`);
      for (const d of snap.docs) {
        await deleteDoc(doc(db, colName, d.id));
      }
    } catch (err) {
      console.warn(`Notice deleting '${colName}':`, err);
    }
  }

  // Clear db_store.json
  const emptyStore = {
    cantiquesStore: [],
    choraleProfilesStore: {},
    pendingChoralesStore: [],
    donationsStore: [],
    withdrawalsStore: []
  };
  fs.writeFileSync(path.join(process.cwd(), "db_store.json"), JSON.stringify(emptyStore, null, 2), "utf-8");

  // Clear uploads folder
  const uploadsDir = path.join(process.cwd(), "uploads");
  if (fs.existsSync(uploadsDir)) {
    const files = fs.readdirSync(uploadsDir);
    for (const f of files) {
      try {
        fs.unlinkSync(path.join(uploadsDir, f));
      } catch (e) {}
    }
  }

  console.log("Full purge completed successfully!");
}

main().catch(console.error);
