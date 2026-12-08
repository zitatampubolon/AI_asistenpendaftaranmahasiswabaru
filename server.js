require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const OLLAMA_URL = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2";
const ADMIN_KEY = process.env.ADMIN_KEY || "ganti-password-admin";
const DATA_DIR = path.join(__dirname, "data");
const INFO_FILE = path.join(DATA_DIR, "pmb-info.json");

const EMPTY_INFO = {
  kampus: "Universitas Prima Indonesia (UNPRI)",
  catatan: "Lengkapi berkas ini dengan informasi resmi PMB UNPRI sebelum digunakan.",
  program_studi: [], biaya: null, jadwal_pendaftaran: null,
  persyaratan: [], kontak_resmi: null, tautan_resmi: null
};
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(INFO_FILE)) fs.writeFileSync(INFO_FILE, JSON.stringify(EMPTY_INFO, null, 2), "utf8");

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function readInfo() {
  try {
    const parsed = JSON.parse(fs.readFileSync(INFO_FILE, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : EMPTY_INFO;
  } catch (error) {
    throw new Error("File data/pmb-info.json tidak dapat dibaca. Periksa format JSON: " + error.message);
  }
}
function hasRealData(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number" || typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.some(hasRealData);
  if (typeof value === "object") return Object.entries(value).some(([key, val]) => key !== "catatan" && key !== "kampus" && hasRealData(val));
  return false;
}
function normalize(value) {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
const TOPIC_KEYWORDS = {
  program_studi: ["program studi", "prodi", "jurusan", "fakultas", "jurusan apa", "kuliah apa", "tersedia"],
  biaya: ["biaya", "uang kuliah", "ukt", "spp", "harga", "pembayaran", "registrasi", "uang pangkal"],
  jadwal_pendaftaran: ["jadwal", "gelombang", "tanggal", "periode", "kapan", "pendaftaran dibuka", "batas pendaftaran"],
  persyaratan: ["syarat", "persyaratan", "dokumen", "berkas", "ijazah", "rapor", "ktp", "pas foto"],
  kontak_resmi: ["kontak", "telepon", "nomor", "whatsapp", "wa", "email", "alamat", "hubungi"],
  tautan_resmi: ["link", "tautan", "website", "situs", "url", "portal", "daftar online"]
};
function findTopic(message) {
  const q = normalize(message);
  for (const [key, words] of Object.entries(TOPIC_KEYWORDS)) {
    if (words.some(word => q.includes(normalize(word)))) return key;
  }
  return null;
}
function adminOnly(req, res, next) {
  const key = req.get("x-admin-key") || req.query.key;
  if (!key || key !== ADMIN_KEY) return res.status(401).json({ error: "Kunci admin tidak valid." });
  next();
}

app.get("/api/health", async (_req, res) => {
  let ollama = false;
  let models = [];
  try {
    const r = await fetch(`${OLLAMA_URL}/api/tags`);
    if (r.ok) {
      const data = await r.json();
      ollama = true;
      models = (data.models || []).map(m => m.name);
    }
  } catch {}
  let dataReady = false;
  try { dataReady = hasRealData(readInfo()); } catch {}
  res.json({ ok: true, ollama, model: OLLAMA_MODEL, availableModels: models, dataReady });
});

app.post("/api/chat", async (req, res) => {
  const message = String(req.body.message || "").trim();
  if (!message) return res.status(400).json({ error: "Pesan tidak boleh kosong." });
  if (message.length > 2000) return res.status(400).json({ error: "Pesan maksimal 2.000 karakter." });

  let info;
  try { info = readInfo(); }
  catch (error) { return res.status(500).json({ error: error.message }); }

  // Jangan biarkan model mengarang ketika berkas sumber belum diisi.
  if (!hasRealData(info)) {
    return res.json({ answer: "Maaf, informasi resmi PMB UNPRI belum dimasukkan ke dalam sistem. Silakan minta administrator melengkapi data pada file data/pmb-info.json terlebih dahulu.", source: "data-kosong" });
  }

  const topic = findTopic(message);
  if (topic && !hasRealData(info[topic])) {
    return res.json({ answer: `Maaf, informasi ${topic.replaceAll("_", " ")} belum tersedia atau belum diverifikasi dalam data PMB UNPRI. Silakan hubungi kanal resmi kampus untuk memastikan informasi tersebut.`, source: "data-belum-tersedia" });
  }

  const relevantInfo = topic ? { kampus: info.kampus, [topic]: info[topic], catatan: info.catatan } : info;
  const history = Array.isArray(req.body.history) ? req.body.history
    .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .slice(-8).map(item => ({ role: item.role, content: item.content.slice(0, 2000) })) : [];

  const system = `Kamu adalah AI SMART PMB, asisten informasi Penerimaan Mahasiswa Baru Universitas Prima Indonesia (UNPRI).\n\nATURAN WAJIB:\n1. Jawab hanya berdasarkan fakta yang tertulis di DATA PMB yang diberikan.\n2. Dilarang memakai pengetahuan umum untuk menambah persyaratan, biaya, jadwal, program studi, alamat, nomor, tautan, atau prosedur yang tidak tercantum dalam data.\n3. Jika data tidak memuat jawaban, katakan secara jelas bahwa informasi tersebut belum tersedia/terverifikasi. Jangan menebak atau membuat contoh seolah-olah fakta.\n4. Jika pengguna bertanya lanjutan seperti 'berapa biayanya?' gunakan riwayat percakapan hanya untuk memahami maksud, tetapi fakta tetap harus berasal dari DATA PMB.\n5. Jika pertanyaan di luar PMB UNPRI, jelaskan bahwa kamu hanya membantu informasi PMB UNPRI.\n6. Gunakan Bahasa Indonesia yang ramah, ringkas, dan mudah dipahami. Gunakan teks biasa tanpa Markdown seperti **tebal** atau heading.\n7. Jangan mengaku sebagai petugas resmi dan jangan menjamin kelulusan.\n\nDATA PMB (satu-satunya sumber fakta):\n${JSON.stringify(relevantInfo, null, 2)}`;

  try {
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL, stream: false,
        messages: [{ role: "system", content: system }, ...history, { role: "user", content: message }],
        options: { temperature: 0.1, top_p: 0.7, num_ctx: 8192 }
      })
    });
    if (!response.ok) {
      const detail = await response.text();
      return res.status(502).json({ error: `Ollama gagal memproses permintaan (${response.status}). Pastikan Ollama aktif dan model ${OLLAMA_MODEL} tersedia.`, detail });
    }
    const data = await response.json();
    const answer = data.message?.content?.trim();
    if (!answer) return res.status(502).json({ error: "Ollama tidak mengembalikan jawaban. Coba kirim ulang pertanyaan." });
    res.json({ answer, source: "ollama-dengan-data-pmb" });
  } catch (err) {
    res.status(503).json({ error: "Tidak dapat terhubung ke Ollama. Jalankan Ollama dan pastikan alamat lokalnya benar.", detail: err.message });
  }
});

app.get("/api/admin/info", adminOnly, (_req, res) => res.json(readInfo()));
app.put("/api/admin/info", adminOnly, (req, res) => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) return res.status(400).json({ error: "Format data tidak valid." });
  try {
    JSON.stringify(req.body); // Pastikan data dapat diserialisasi sebelum menimpa file.
    fs.writeFileSync(INFO_FILE, JSON.stringify(req.body, null, 2), "utf8");
    res.json({ message: "Data informasi PMB berhasil diperbarui." });
  } catch (error) { res.status(400).json({ error: "Data gagal disimpan: " + error.message }); }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.use((err, _req, res, _next) => res.status(400).json({ error: err.message || "Terjadi kesalahan pada permintaan." }));
app.listen(PORT, () => {
  console.log(`AI SMART PMB UNPRI berjalan di http://localhost:${PORT}`);
  console.log(`Model Ollama: ${OLLAMA_MODEL} (${OLLAMA_URL})`);
});
