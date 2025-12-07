import fs from "fs";
import path from "path";
import axios from "axios";
import XLSX from "xlsx";
import chokidar from "chokidar";

// =================== MSG91 DETAILS ===================
const AUTHKEY = "479071Afz5eOom69212b5fP1";
const API_URL = "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/";
const INTEGRATED_NUMBER = "918983570586";
const TEMPLATE_NAME = "delivery";
const TEMPLATE_NAMESPACE = "1d945e98_9b21_49c8_a3f0_87df74e1bbcb";

// =================== HELPERS ===================
 
function cleanMobile(m) {
  if (!m) return null;
  const digits = String(m).replace(/\D/g, "");

  if (digits.length === 11 && digits.endsWith("0"))
    return "91" + digits.slice(0, 10);

  if (digits.length === 10) return "91" + digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits;

  return null;
}

function cleanApplicationId(val) {
  if (!val) return "";
  return String(val).replace(/,/g, "").trim();
}

// =================== MAIN FUNCTION ===================

async function sendMessagesFromDelivery(baseFolder) {
  console.log(`\n📁 Processing folder: ${baseFolder}`);

  const deliveryFolder = path.join(baseFolder, "Borivali_delivery");
  const nonDeliveryFolder = path.join(baseFolder, "Borivali_non_delivery");

  fs.mkdirSync(nonDeliveryFolder, { recursive: true });

  if (!fs.existsSync(deliveryFolder)) {
    console.log("❌ Borivali_delivery missing");
    return;
  }

  const excelFile = fs.readdirSync(deliveryFolder)
    .find(f => f.endsWith(".xlsx") || f.endsWith(".xls"));

  if (!excelFile) {
    console.log("❌ Excel not found");
    return;
  }

  const excelPath = path.join(deliveryFolder, excelFile);
  const workbook = XLSX.readFile(excelPath);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet);

  if (!rows[0]?.["Application ID"] || !rows[0]?.["Mobile No"]) {
    console.log("❌ Required columns missing");
    return;
  }

  const today = new Date().toISOString().split("T")[0];
  const timeNow = () => new Date().toLocaleTimeString("en-GB");

  const pdfSet = new Set(fs.readdirSync(deliveryFolder));

  for (const row of rows) {
    const appId = cleanApplicationId(row["Application ID"]);
    const mobile = cleanMobile(row["Mobile No"]);

    if (!appId) {
      row.dispatch_status = "invalid_app_id";
      continue;
    }

    const pdfName = `${appId}.pdf`;
    if (!pdfSet.has(pdfName)) {
      row.dispatch_status = "pdf_not_found";
      continue;
    }

    if (!mobile) {
      row.dispatch_status = "invalid_mobile";
      continue;
    }

    const certType =
      row["certifcate Type"] ||
      row["Application Type (certifcate Type)"] ||
      "";

    const pdfUrl = `https://mahainformatics.com/files/kurla/${appId}.pdf`;

    const payload = {
      integrated_number: INTEGRATED_NUMBER,
      content_type: "template",
      payload: {
        messaging_product: "whatsapp",
        type: "template",
        template: {
          name: TEMPLATE_NAME,
          language: { code: "en", policy: "deterministic" },
          namespace: TEMPLATE_NAMESPACE,
          to_and_components: [
            {
              to: [mobile],
              components: {
                header_1: {
                  type: "document",
                  value: pdfUrl,
                  filename: pdfName
                },
                body_1: { type: "text", value: certType }
              }
            }
          ]
        }
      }
    };

    try {
      const res = await axios.post(API_URL, payload, {
        headers: { authkey: AUTHKEY }
      });

      row.dispatch_status = res.status === 200 ? "sent" : "failed";
    } catch {
      row.dispatch_status = "failed";
    }

    row.dispatch_date = today;
    row.dispatch_time = timeNow();

    console.log(`📤 ${mobile} → ${row.dispatch_status}`);
  }

  // =================== SAVE BACKUP ===================
  const backupFolder = path.join(baseFolder, "Borivali_backup_delivery_data");
  fs.mkdirSync(backupFolder, { recursive: true });

  const output = `Borivali_delivered_data_report_${today}.xlsx`;
  const outputPath = path.join(backupFolder, output);

  const newSheet = XLSX.utils.json_to_sheet(rows);
  const newBook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(newBook, newSheet, "Data");
  XLSX.writeFile(newBook, outputPath);

  console.log(`✅ Report saved: ${outputPath}`);
}

// =================== WATCHER ===================

const WATCH_PATH = "Borivali_uploads/Borivali_All_Data";

console.log(`👂 Watching: ${WATCH_PATH}`);

chokidar.watch(WATCH_PATH, { depth: 0, ignoreInitial: true })
  .on("addDir", async folderPath => {
    const folderName = path.basename(folderPath);
    if (folderName.startsWith("Borivali_")) {
      console.log(`📂 New folder detected: ${folderName}`);
      await new Promise(r => setTimeout(r, 3000));
      sendMessagesFromDelivery(folderPath);
    }
  });
