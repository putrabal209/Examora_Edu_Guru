import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY belum dikonfigurasi pada server. Silakan periksa panel Settings > Secrets.") as Error & { status?: number };
    err.status = 500;
    throw err;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return aiClient;
}

function stripAsterisks(obj: unknown): unknown {
  if (typeof obj === "string") {
    return obj.replace(/\*/g, "");
  }
  if (Array.isArray(obj)) {
    return obj.map(stripAsterisks);
  }
  if (typeof obj === "object" && obj !== null) {
    const newObj: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      newObj[key] = stripAsterisks(value);
    }
    return newObj;
  }
  return obj;
}

interface GenerateQuestionsPayload {
  subject?: unknown;
  topic?: unknown;
  difficultyCounts?: unknown;
  grade?: unknown;
  schoolName?: unknown;
  authorName?: unknown;
  phase?: unknown;
  curriculum?: unknown;
  schoolType?: unknown;
  academicYear?: unknown;
  semester?: unknown;
  optionsCount?: unknown;
  source?: unknown;
  sourceDetail?: unknown;
  stimulusType?: unknown;
  withImages?: unknown;
  questionType?: unknown;
}

const ALLOWED_BLOOM_LEVELS = ["C1", "C2", "C3", "C4", "C5", "C6"];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database("examora.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS history (
    id TEXT PRIMARY KEY,
    subject TEXT,
    topic TEXT,
    grade TEXT,
    difficultyCounts TEXT,
    questions TEXT,
    schoolName TEXT,
    authorName TEXT,
    phase TEXT,
    curriculum TEXT,
    schoolType TEXT,
    optionsCount INTEGER,
    source TEXT,
    sourceDetail TEXT,
    withImages INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Migration: Add columns if they don't exist
const tableInfo = db.prepare("PRAGMA table_info(history)").all() as any[];
const columns = tableInfo.map(c => c.name);
if (!columns.includes("optionsCount")) {
  db.exec("ALTER TABLE history ADD COLUMN optionsCount INTEGER");
  db.exec("ALTER TABLE history ADD COLUMN source TEXT");
  db.exec("ALTER TABLE history ADD COLUMN withImages INTEGER");
  db.exec("ALTER TABLE history ADD COLUMN difficultyCounts TEXT");
}
if (!columns.includes("sourceDetail")) {
  db.exec("ALTER TABLE history ADD COLUMN sourceDetail TEXT");
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.post("/api/gemini/generate-questions", async (req, res) => {
    try {
      const body = (req.body || {}) as GenerateQuestionsPayload;
      const subject = typeof body.subject === "string" ? body.subject.trim() : "";
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";
      const questionType = typeof body.questionType === "string" && body.questionType.trim() ? body.questionType.trim() : "Pilihan Ganda";
      const grade = typeof body.grade === "string" ? body.grade.trim() : "";
      const phase = typeof body.phase === "string" ? body.phase.trim() : "";
      const curriculum = typeof body.curriculum === "string" ? body.curriculum.trim() : "";
      const schoolName = typeof body.schoolName === "string" ? body.schoolName.trim() : "";
      const academicYear = typeof body.academicYear === "string" ? body.academicYear.trim() : "";
      const semester = typeof body.semester === "string" ? body.semester.trim() : "";
      const source = typeof body.source === "string" ? body.source.trim() : "AI";
      const sourceDetail = typeof body.sourceDetail === "string" ? body.sourceDetail.trim() : "";
      const stimulusType = typeof body.stimulusType === "string" ? body.stimulusType.trim() : "";
      const withImages = Boolean(body.withImages);
      const parsedOptionsCount = Number(body.optionsCount);
      const optionsCount = Number.isInteger(parsedOptionsCount) && parsedOptionsCount >= 2 && parsedOptionsCount <= 5
        ? parsedOptionsCount
        : 4;

      if (!subject || !topic) {
        res.status(400).json({ error: "Silakan isi mata pelajaran dan topik terlebih dahulu." });
        return;
      }

      if (!body.difficultyCounts || typeof body.difficultyCounts !== "object" || Array.isArray(body.difficultyCounts)) {
        res.status(400).json({ error: "Konfigurasi tingkat kesulitan tidak valid." });
        return;
      }

      const rawCounts = body.difficultyCounts as Record<string, unknown>;
      const validEntries = ALLOWED_BLOOM_LEVELS.map((level) => {
        const count = Number(rawCounts[level] ?? 0);
        return [level, Number.isInteger(count) && count >= 0 && count <= 50 ? count : 0] as const;
      }).filter(([_, count]) => count > 0);

      const totalQuestions = validEntries.reduce((sum, [_, count]) => sum + count, 0);
      if (totalQuestions <= 0) {
        res.status(400).json({ error: "Silakan tentukan jumlah soal minimal untuk satu tingkat kesulitan." });
        return;
      }

      const distribution = validEntries
        .map(([level, count]) => `${level}: ${count} soal`)
        .join(", ");

      const isMultipleChoice = questionType === "Pilihan Ganda" || questionType === "Pilihan Ganda Kompleks";
      const isTrueFalse = questionType === "Benar/Salah";
      const isEssay = questionType === "Uraian" || questionType === "Isian Singkat";
      const isMatching = questionType === "Menjodohkan";
      const isCrossword = questionType === "Teka Teki Silang";

      const prompt = `Buatlah total ${totalQuestions} soal dengan jenis ${questionType} untuk mata pelajaran ${subject} dengan topik ${topic}.
  Distribusi tingkat kognitif (Bloom's Taxonomy): ${distribution}.
  Jenjang pendidikan: ${grade} (${phase}).
  Kurikulum: ${curriculum}.
  Sekolah: ${schoolName}.
  Tahun Pelajaran: ${academicYear}.
  Semester: ${semester}.
  Sumber materi: ${source}${sourceDetail ? ` (${sourceDetail})` : ""}.
  Gunakan Stimulus: ${stimulusType || "Tanpa Stimulus"}.
  
  ATURAN STIMULUS (WAJIB DIPATUHI):
  - Jika 'Gunakan Stimulus' diisi dengan tipe tertentu (Sastra, Berita, dll), maka SETIAP soal WAJIB memiliki stimulus dengan format tersebut.
  - Jika 'Gunakan Stimulus' adalah 'Tanpa Stimulus':
    - Level C1 (Mengingat) & C2 (Memahami): HARUS langsung ke pertanyaan tanpa stimulus. Properti 'stimulus' WAJIB kosong "". Gunakan kalimat tanya langsung yang singkat dan padat (Contoh: "Berapakah berat...", "Apa istilah untuk...", "Di manakah posisi...").
    - Level C3-C6: AI tetap disarankan menggunakan stimulus (kasus/skenario) untuk mendukung tingkat kognitif yang lebih tinggi, kecuali jika materi benar-benar tidak memungkinkan.

  ATURAN TINGKAT KOGNITIF (WAJIB DIPATUHI):
  1. JIKA level [C1 - Mengingat (Remembering)] atau [C2 - Memahami (Understanding)] (LOTS):
     - Fokus pada identifikasi fakta, definisi, atau penjelasan konsep dasar materi.
     - Pertanyaan harus to-the-point, tidak bertele-tele, dan tidak menggunakan pengantar skenario.
     - Hindari kompleksitas berlebih.
  2. JIKA level [C3 - Menerapkan (Applying)] (MOTS):
     - Meminta siswa menggunakan rumus, aturan, atau metode dalam situasi rutin/umum yang sudah dikenal.
     - Fokus pada prosedur penggunaan materi.
  3. JIKA level [C4 - Menganalisis (Analyzing)], [C5 - Mengevaluasi (Evaluating)], atau [C6 - Mencipta (Creating)] (HOTS):
     - WAJIB menyertakan stimulus (teks berita, data tabel, atau kasus dilematis) dalam properti 'stimulus'.
     - Ciptakan skenario dunia nyata (studi kasus) yang relevan dengan materi tersebut agar siswa harus melakukan analisis atau perancangan solusi.
     - C4: Fokus pada membedakan bagian-bagian atau mencari kaitan antar unsur.
     - C5: Fokus pada menimbang, mengkritik, atau memberikan justifikasi.
     - C6: Fokus pada merancang, membangun, atau menghasilkan solusi/produk baru.
     - KHUSUS C6 PILIHAN GANDA: DILARANG menggunakan kata tanya 'Apa' atau 'Sebutkan'. Gunakan struktur: [Skenario Masalah] + [Tugas Merancang Solusi]. Pilihan jawaban WAJIB berbentuk kombinasi tindakan atau strategi kompleks (minimal 2-3 langkah/komponen), bukan hanya satu tindakan tunggal. Contoh: "Melakukan X, kemudian Y, untuk mencapai Z" bukan hanya "Melakukan X".

  ATURAN UMUM:
  - Dilarang membuat soal yang ambigu atau memiliki lebih dari satu jawaban benar kecuali diminta format "Pilihan Ganda Kompleks".
  - Identifikasi konsep kunci dari materi sebelum membuat soal.
  - Sesuaikan kedalaman soal dengan level kognitif yang dipilih.
  - DILARANG menggunakan karakter bintang (*) untuk penebalan (bold), miring (italic), atau daftar poin. Gunakan teks biasa atau penomoran (1, 2, 3) jika diperlukan.
  - PENTING: Jangan gunakan karakter bintang (*) sama sekali dalam output teks.

  ATURAN PENYAJIAN STIMULUS:
  - Setiap kali membuat soal yang melibatkan urutan, prosedur, atau daftar komponen, sajikan stimulus dalam bentuk daftar penomoran (1, 2, 3) atau tabel Markdown agar mudah dibaca oleh siswa.
  - Untuk Percakapan / Dialog: Gunakan format "Nama Tokoh: Kalimat yang diucapkan" dengan baris baru untuk setiap tokoh. Contoh:
    Andi: Bagaimana kabarmu?
    Budi: Kabarku baik.
  - Jangan menggunakan daftar poin dengan simbol bintang (*).
  - Pastikan tabel Markdown memiliki struktur yang sempurna dengan baris pemisah (|---|) dan setiap baris WAJIB diawali serta diakhiri dengan karakter pipe (|).
  - Jangan menggabungkan urutan langkah-langkah dalam satu paragraf panjang.

  ${withImages ? `Sertakan deskripsi visual atau ilustrasi jika soal membutuhkan gambar.
  INSTRUKSI VISUAL PROMPT:
  - Deskripsi harus sangat detail secara teknis (misal: jika Matematika, sebutkan angka pada diagram; jika PJOK, sebutkan posisi anatomi yang benar).
  - Gunakan gaya 'Clean Instructional Illustration' atau 'Educational Vector'.
  - Tambahkan instruksi untuk menghindari elemen dekoratif yang mengganggu, wajah yang tidak proporsional, atau konten yang tidak edukatif.` : ""}
  
  INSTRUKSI KHUSUS JENIS SOAL:
  ${isMultipleChoice ? `- Setiap soal harus memiliki ${optionsCount} pilihan jawaban (A-${String.fromCharCode(64 + optionsCount)}).
  - PENTING: Distribusikan kunci jawaban (A, B, C, D, E) secara merata di seluruh soal.` : ""}
  ${isTrueFalse ? `- Setiap soal harus memiliki tepat 2 pilihan: "Benar" dan "Salah".
  - Jawaban harus berupa salah satu dari "Benar" atau "Salah".` : ""}
  ${isEssay ? `- Properti 'options' harus berupa array KOSONG [].
  - Properti 'answer' berisi kunci jawaban atau poin-poin jawaban yang diharapkan.` : ""}
  ${isMatching ? `- Buatlah soal menjodohkan yang pedagogis (Premis vs Respon).
  - Kolom A (Premis) berisi minimal 5 pertanyaan/pernyataan.
  - Kolom B (Respon) berisi minimal 7 pilihan jawaban (harus lebih banyak dari Kolom A untuk menghindari guessing).
  - PENTING: Acak urutan pilihan jawaban di Kolom B (Respon) agar tidak berurutan sesuai dengan Kolom A.
  - Properti 'options' berisi daftar item di Kolom B yang SUDAH DIACAK.
  - Properti 'question' berisi daftar item di Kolom A yang dipisahkan oleh karakter newline (\\n). JANGAN sertakan instruksi "Jodohkanlah..." atau nomor urut (1, 2, 3) di dalam properti ini.
  - Properti 'answer' berisi kunci jawaban pasangan yang benar (misal: 1-c, 2-e, 3-a...).
  - Properti 'explanation' berisi instruksi pengerjaan soal.` : ""}
  ${isCrossword ? `- Buatlah Teka Teki Silang (TTS) yang valid dan menantang.
  - Properti 'question' berisi judul TTS.
  - Properti 'crosswordData' harus diisi dengan grid (minimal 10x10), cluesAcross, dan cluesDown.
  - Grid harus konsisten dengan clues. Gunakan '#' untuk blok hitam.
  - Pastikan setiap kata dalam clues ada di grid.` : ""}
  ${questionType === "Pilihan Ganda Kompleks" ? `- Jawaban (answer) bisa lebih dari satu pilihan. Sebutkan semua pilihan yang benar dalam properti 'answer'.` : ""}
  
  Berikan output dalam format JSON array yang berisi objek dengan properti:
  - stimulus: Teks stimulus (teks berita, data tabel, atau kasus dilematis). WAJIB untuk C4-C6. Gunakan bullet points/tabel untuk urutan/prosedur.
  - question: Teks pertanyaan (atau daftar premis untuk Menjodohkan)
  - options: Array string berisi pilihan jawaban (Kolom B untuk Menjodohkan)
  - answer: Jawaban yang benar.
  - explanation: Penjelasan singkat mengapa jawaban tersebut benar.
  - difficulty: Tingkat kognitif (C1, C2, C3, C4, C5, atau C6) sesuai dengan soal tersebut.
  - indicator: Indikator soal (tujuan pembelajaran yang diukur).
  - visualPrompt: (Hanya jika diminta soal bergambar) Deskripsi visual dalam Bahasa Inggris yang sangat detail. Harus mencakup: 1) Detail teknis kontekstual (angka, posisi, dsb), 2) Gaya 'Clean Instructional Illustration' atau 'Educational Vector', 3) Negative prompt (hindari elemen dekoratif, wajah tidak proporsional, dsb).
  - crosswordData: (Hanya untuk TTS) Objek berisi { cluesAcross: [{number, clue, answer, row, col}], cluesDown: [{number, clue, answer, row, col}], grid: string[][] }
  
  Gunakan Bahasa Indonesia yang baku dan edukatif.`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                stimulus: { type: Type.STRING },
                question: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                answer: { type: Type.STRING },
                explanation: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                indicator: { type: Type.STRING },
                visualPrompt: { type: Type.STRING },
                crosswordData: {
                  type: Type.OBJECT,
                  properties: {
                    cluesAcross: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          number: { type: Type.INTEGER },
                          clue: { type: Type.STRING },
                          answer: { type: Type.STRING },
                          row: { type: Type.INTEGER },
                          col: { type: Type.INTEGER },
                        },
                      },
                    },
                    cluesDown: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          number: { type: Type.INTEGER },
                          clue: { type: Type.STRING },
                          answer: { type: Type.STRING },
                          row: { type: Type.INTEGER },
                          col: { type: Type.INTEGER },
                        },
                      },
                    },
                    grid: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
              required: ["question", "options", "answer", "explanation", "difficulty", "indicator"],
            },
          },
        },
      });

      let data: any[];
      try {
        const parsed = JSON.parse(response.text || "[]");
        if (!Array.isArray(parsed)) {
          throw new Error("Format respons AI tidak berupa array soal.");
        }
        data = parsed;
      } catch (parseError) {
        console.error("Failed to parse AI response:", parseError);
        res.status(502).json({ error: "Gagal memproses respons dari AI. Silakan coba lagi." });
        return;
      }

      const timestamp = Date.now();
      const processedQuestions = await Promise.all(
        data.map(async (q: any, index: number) => {
          const cleanedQ = stripAsterisks(q) as Record<string, any>;
          const question: Record<string, any> = {
            ...cleanedQ,
            id: `q-${timestamp}-${index}`,
          };

          if (withImages && q.visualPrompt) {
            try {
              const imageResponse = await ai.models.generateContent({
                model: "gemini-2.5-flash-image",
                contents: {
                  parts: [{ text: q.visualPrompt }],
                },
                config: {
                  imageConfig: {
                    aspectRatio: "1:1",
                  },
                },
              });

              for (const part of imageResponse.candidates?.[0]?.content?.parts || []) {
                if (part.inlineData) {
                  question.image = `data:image/png;base64,${part.inlineData.data}`;
                  break;
                }
              }
            } catch (imgErr) {
              console.error("Failed to generate image for question:", imgErr);
              question.image = `https://picsum.photos/seed/${encodeURIComponent(q.visualPrompt)}/600/400`;
            }
          }

          return question;
        })
      );

      res.json({ questions: processedQuestions });
    } catch (err: any) {
      console.error("Gemini API error:", err);
      const rawStatus = Number(err?.status ?? err?.statusCode);
      const status = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      const message = err?.message || "Terjadi kesalahan saat membuat soal.";
      res.status(status).json({ error: message });
    }
  });

  app.get("/api/history", (req, res) => {
    const rows = db.prepare("SELECT * FROM history ORDER BY created_at DESC").all();
    res.json(rows.map(row => ({
      ...row,
      questions: JSON.parse(row.questions as string),
      difficultyCounts: JSON.parse(row.difficultyCounts as string || '{}')
    })));
  });

  app.post("/api/history", (req, res) => {
    const { id, subject, topic, grade, difficultyCounts, questions, schoolName, authorName, phase, curriculum, schoolType, optionsCount, source, sourceDetail, withImages } = req.body;
    const stmt = db.prepare(`
      INSERT INTO history (id, subject, topic, grade, difficultyCounts, questions, schoolName, authorName, phase, curriculum, schoolType, optionsCount, source, sourceDetail, withImages)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, subject, topic, grade, JSON.stringify(difficultyCounts), JSON.stringify(questions), schoolName, authorName, phase, curriculum, schoolType, optionsCount, source, sourceDetail, withImages ? 1 : 0);
    res.json({ success: true });
  });

  app.delete("/api/history/:id", (req, res) => {
    db.prepare("DELETE FROM history WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
