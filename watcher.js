import fs from "fs";
import path from "path";
import XLSX from "xlsx";

const UPLOADS_DIR = "Borivali_uploads";
const ALL_DATA_DIR = path.join(UPLOADS_DIR, "Borivali_All_Data");

// Ensure base folder exists
fs.mkdirSync(ALL_DATA_DIR, { recursive: true });

// ------------------- Helper: flatten subfolders (skip ALL_DATA_DIR) -------------------
function flattenSubfolders() {
  const items = fs.readdirSync(UPLOADS_DIR);
  for (const item of items) {
    const itemPath = path.join(UPLOADS_DIR, item);

    // Skip Borivali_All_Data
    if (itemPath === ALL_DATA_DIR) continue;

    if (fs.statSync(itemPath).isDirectory()) {
      const files = fs.readdirSync(itemPath);
      for (const file of files) {
        const src = path.join(itemPath, file);
        const dest = path.join(UPLOADS_DIR, file);

        // Skip if file already exists
        if (!fs.existsSync(dest)) {
          fs.renameSync(src, dest); // move file up
        } else {
          console.log(`⚠ File already exists, skipping: ${file}`);
        }
      }

      fs.rmdirSync(itemPath); // remove empty folder
      console.log(`📂 Flattened folder: ${item}`);
    }
  }
}

// ------------------- Main processing -------------------
function processFiles() {
  console.log("\n🔍 Checking Borivali_uploads/...");

  // Step 1: Flatten subfolders
  flattenSubfolders();

  const files = fs.readdirSync(UPLOADS_DIR);
  let excelFile = null;
  const pdfFiles = [];

  for (const file of files) {
    if (file.endsWith(".xlsx") || file.endsWith(".xls")) {
      excelFile = file;
    }
    if (file.endsWith(".pdf")) {
      pdfFiles.push(file);
    }
  }

  if (!excelFile) {
    console.log("❌ No Excel found. Waiting...");
    return;
  }

  if (pdfFiles.length === 0) {
    console.log("❌ No PDFs found. Waiting...");
    return;
  }

  const excelPath = path.join(UPLOADS_DIR, excelFile);

  // ------------------------------- Create today folders -------------------------------
  const today = new Date().toISOString().split("T")[0];
  const todayFolder = path.join(ALL_DATA_DIR, `Borivali_${today}`);
  const deliveryFolder = path.join(todayFolder, "Borivali_delivery");
  const nonDeliveryFolder = path.join(todayFolder, "Borivali_non_delivery");

  fs.mkdirSync(deliveryFolder, { recursive: true });
  fs.mkdirSync(nonDeliveryFolder, { recursive: true });

  console.log(`[INFO] Today folder: ${todayFolder}`);

  // ------------------------------- Read Excel -------------------------------
  const workbook = XLSX.readFile(excelPath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet);

  if (!rows[0] || !("Application ID" in rows[0])) {
    throw new Error("❌ Excel missing column: Application ID");
  }

  const validIds = rows.map(r => String(r["Application ID"]));
  console.log(`[INFO] Loaded ${validIds.length} Application IDs`);

  // ------------------------------- Process PDFs -------------------------------
  for (const pdf of pdfFiles) {
    const pdfId = pdf.replace(".pdf", "");
    const sourcePath = path.join(UPLOADS_DIR, pdf);

    if (validIds.includes(pdfId)) {
      console.log(`✔ MATCH → ${pdf} → delivery`);
      fs.renameSync(sourcePath, path.join(deliveryFolder, pdf));
    } else {
      console.log(`✘ NO MATCH → ${pdf} → non_delivery`);
      fs.renameSync(sourcePath, path.join(nonDeliveryFolder, pdf));
    }
  }

  // ------------------------------- Move Excel last -------------------------------
  fs.renameSync(excelPath, path.join(deliveryFolder, excelFile));

  console.log("🎉 ALL DONE SUCCESSFULLY!");
}

console.log("🚀 Auto Listener Started (every 5 seconds)...");

setInterval(() => {
  try {
    processFiles();
    // sendMessagesFromDelivery();  // keep this commented for now
  } catch (err) {
    console.error("❌ Error:", err.message);
  }
}, 5000);
