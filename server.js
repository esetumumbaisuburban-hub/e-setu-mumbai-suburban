import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import unzipper from "unzipper";
import cors from "cors";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(cors());

app.get("/", (req, res) => {
  res.send("Backend is running! You can upload files to /upload");
});

const UPLOAD_FOLDER = path.join(__dirname, "Borivali_uploads");
if (!fs.existsSync(UPLOAD_FOLDER)) fs.mkdirSync(UPLOAD_FOLDER);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_FOLDER),
  filename: (req, file, cb) => cb(null, file.originalname),
});
const upload = multer({ storage });

// Helper function to move all files from folder recursively
function moveFilesToUpload(srcFolder) {
  const items = fs.readdirSync(srcFolder);
  for (const item of items) {
    const fullPath = path.join(srcFolder, item);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      // Recursively move files from subfolder
      moveFilesToUpload(fullPath);
      // Delete empty folder
      fs.rmdirSync(fullPath);
    } else {
      // Move file to UPLOAD_FOLDER
      const destPath = path.join(UPLOAD_FOLDER, item);
      fs.renameSync(fullPath, destPath);
    }
  }
}

app.post("/upload", upload.single("zipFile"), async (req, res) => {
  try {
    const zipPath = path.join(UPLOAD_FOLDER, req.file.originalname);

    // Open the ZIP
    const directory = await unzipper.Open.file(zipPath);

    // Extract all files/folders into a temporary folder
    const tempExtractPath = path.join(UPLOAD_FOLDER, "__temp_unzip__");
    if (!fs.existsSync(tempExtractPath)) fs.mkdirSync(tempExtractPath);

    await Promise.all(directory.files.map(file =>
      file.stream().pipe(fs.createWriteStream(path.join(tempExtractPath, file.path)))
    ));

    // Move all files from temp folder (including subfolders) to UPLOAD_FOLDER
    moveFilesToUpload(tempExtractPath);

    // Delete temp folder and original ZIP
    fs.rmdirSync(tempExtractPath, { recursive: true });
    fs.unlinkSync(zipPath);

    res.json({ message: "ZIP extracted and all files moved to Borivali_uploads!" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to process ZIP." });
  }
});

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});