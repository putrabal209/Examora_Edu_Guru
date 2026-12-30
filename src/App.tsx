import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  BookOpen, 
  FileText, 
  Download, 
  Plus, 
  Trash2, 
  ChevronRight, 
  Loader2, 
  CheckCircle2,
  BrainCircuit,
  GraduationCap,
  Settings2,
  LayoutDashboard,
  History,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Link as LinkIcon,
  Upload,
  Square,
  Info,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Question, GenerationConfig, Difficulty } from './types';
import { generateQuestions } from './services/gemini';
import { exportToDocx } from './services/export';
import { getDb } from './services/firebase';
// @ts-ignore
import { 
  collection, 
  addDoc, 
  getDocs, 
  deleteDoc, 
  doc, 
  query, 
  orderBy, 
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';

interface HistoryItem extends GenerationConfig {
  id: string;
  questions: Question[];
  created_at: any;
}

const BLOOM_LEVELS: { id: Difficulty; label: string; desc: string }[] = [
  { id: 'C1', label: 'C1', desc: 'Mengingat (Remembering)' },
  { id: 'C2', label: 'C2', desc: 'Memahami (Understanding)' },
  { id: 'C3', label: 'C3', desc: 'Menerapkan (Applying)' },
  { id: 'C4', label: 'C4', desc: 'Menganalisis (Analyzing)' },
  { id: 'C5', label: 'C5', desc: 'Mengevaluasi (Evaluating)' },
  { id: 'C6', label: 'C6', desc: 'Mencipta (Creating)' },
];

const SUBJECTS = [
  "Pendidikan Agama Islam", "Pendidikan Pancasila", "Bahasa Indonesia", "Matematika", 
  "Ilmu Pengetahuan Alam (IPA)", "Ilmu Pengetahuan Sosial (IPS)", "Bahasa Inggris", 
  "Seni Budaya", "PJOK", "Informatika", "Bimbingan Konseling", "Mata pelajaran di SMK sederajat",
  "Fisika", "Kimia", "Biologi", "Ekonomi", "Geografi", "Sosiologi", "Sejarah", "Antropologi",
  "Bahasa Arab", "Fiqih", "Aqidah Akhlak", "Al-Qur'an Hadits", "Sejarah Kebudayaan Islam (SKI)"
];

export default function App() {
  const [config, setConfig] = useState<GenerationConfig>({
    subject: '',
    topic: '',
    difficultyCounts: { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0 },
    grade: 'Kelas 7',
    schoolName: '',
    authorName: '',
    phase: 'Fase D (SMP/MTs)',
    curriculum: 'Kurikulum Merdeka (CP 046)',
    schoolType: 'SMP',
    academicYear: '2025/2026',
    semester: 'Ganjil',
    optionsCount: 4,
    source: 'AI',
    stimulusType: '',
    withImages: false,
    questionType: 'Pilihan Ganda'
  });

  const [questions, setQuestions] = useState<Question[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorTarget, setErrorTarget] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'create' | 'preview' | 'history'>('create');

  const scrollToSection = (id: string) => {
    setActiveTab('create');
    setTimeout(() => {
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        element.classList.add('ring-2', 'ring-cyan-500', 'ring-offset-4', 'ring-offset-slate-950');
        setTimeout(() => {
          element.classList.remove('ring-2', 'ring-cyan-500', 'ring-offset-4', 'ring-offset-slate-950');
        }, 3000);
      }
    }, 100);
  };

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceLink, setSourceLink] = useState<string>('');
  const [showTerms, setShowTerms] = useState(false);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    const db = getDb();
    if (!db) {
      console.warn('Firebase not initialized. History unavailable.');
      return;
    }
    try {
      const historyQuery = query(collection(db, 'history'), orderBy('created_at', 'desc'));
      const querySnapshot = await getDocs(historyQuery);
      const data = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        created_at: (doc.data().created_at as Timestamp)?.toDate().toISOString() || new Date().toISOString()
      })) as HistoryItem[];
      setHistory(data);
    } catch (err) {
      console.error('Failed to fetch history from Firebase:', err);
    }
  };

  const handleGenerate = async () => {
    const totalQuestions = (Object.values(config.difficultyCounts) as number[]).reduce((a, b) => a + b, 0);
    setErrorTarget(null);
    if (!config.subject || !config.topic) {
      setError('Silakan isi mata pelajaran dan topik terlebih dahulu.');
      setErrorTarget('section-config');
      return;
    }
    if (totalQuestions === 0) {
      setError('Silakan tentukan jumlah soal minimal untuk satu tingkat kesulitan.');
      setErrorTarget('section-bloom');
      return;
    }

    if (config.source === 'File' && !sourceFile) {
      setError('Silakan unggah file terlebih dahulu.');
      setErrorTarget('section-source');
      return;
    }

    if (config.source === 'Link' && !sourceLink) {
      setError('Silakan masukkan link terlebih dahulu.');
      setErrorTarget('section-source');
      return;
    }

    setIsGenerating(true);
    setError(null);
    try {
      const currentConfig = {
        ...config,
        sourceDetail: config.source === 'File' ? sourceFile?.name : (config.source === 'Link' ? sourceLink : undefined)
      };
      const result = await generateQuestions(currentConfig);
      setQuestions(result);
      
      // Save to history in Firebase
      try {
        const db = getDb();
        if (db) {
          await addDoc(collection(db, 'history'), {
            ...currentConfig,
            questions: result,
            created_at: serverTimestamp()
          });
          fetchHistory();
        }
      } catch (saveErr) {
        console.error('Failed to save to Firebase:', saveErr);
      }
      
      setActiveTab('preview');
      
      // Auto print
      setTimeout(() => {
        window.print();
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan saat membuat soal.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteHistory = async (id: string) => {
    const db = getDb();
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'history', id));
      fetchHistory();
    } catch (err) {
      console.error('Failed to delete history from Firebase:', err);
    }
  };

  const handleLoadHistory = (item: HistoryItem) => {
    setConfig({
      subject: item.subject,
      topic: item.topic,
      difficultyCounts: item.difficultyCounts || { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0 },
      grade: item.grade,
      schoolName: item.schoolName || '',
      authorName: item.authorName || '',
      phase: item.phase || '',
      curriculum: item.curriculum || '',
      schoolType: item.schoolType || '',
      academicYear: item.academicYear || '2025/2026',
      semester: item.semester || 'Ganjil',
      optionsCount: item.optionsCount || 4,
      source: item.source || 'AI',
      stimulusType: item.stimulusType || '',
      withImages: !!item.withImages,
      questionType: item.questionType || 'Pilihan Ganda'
    });
    setQuestions(item.questions);
    setActiveTab('preview');
  };

  const handleExport = async () => {
    if (questions.length === 0) return;
    try {
      await exportToDocx(questions, config);
    } catch (err) {
      setError('Gagal mengekspor dokumen.');
    }
  };

  return (
    <div className="min-h-screen font-sans text-slate-100 selection:bg-cyan-500/30">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b border-white/5 bg-slate-950/80 backdrop-blur-md no-print">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-cyan-500 rounded-xl flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <BrainCircuit className="text-cyan-950" size={24} />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-white">
              Examora<span className="text-cyan-400">.Edu</span>
            </span>
          </div>
          
          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg">
            <button 
              onClick={() => setActiveTab('create')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'create' ? 'bg-cyan-500 text-cyan-950 shadow-sm' : 'hover:bg-white/5'}`}
            >
              Buat Soal
            </button>
            <button 
              onClick={() => setActiveTab('preview')}
              disabled={questions.length === 0}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'preview' ? 'bg-cyan-500 text-cyan-950 shadow-sm' : 'hover:bg-white/5 disabled:opacity-50'}`}
            >
              Preview ({questions.length})
            </button>
            <button 
              onClick={() => setActiveTab('history')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'history' ? 'bg-cyan-500 text-cyan-950 shadow-sm' : 'hover:bg-white/5'}`}
            >
              Riwayat
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8 md:py-12">
        <AnimatePresence mode="wait">
          {activeTab === 'create' ? (
            <motion.div 
              key="create"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-7xl mx-auto"
            >
              {/* Form Section */}
              <div className="space-y-8">
                <div className="space-y-4">
                  <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-tight w-full">
                    Rancang Bank Soal <br />
                    <span className="text-cyan-400">Lebih Cerdas & Cepat.</span>
                  </h1>
                  <p className="text-slate-400 text-lg md:text-xl w-full">
                    Examora menggunakan AI tercanggih untuk membantu guru menciptakan materi ujian berkualitas tinggi dalam hitungan detik.
                  </p>
                </div>

                <div className="space-y-6">
                  {/* Identitas Soal Section */}
                  <div id="section-identity" className="card-glass p-8 rounded-3xl space-y-6 transition-all duration-500">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 bg-cyan-500/10 rounded-lg flex items-center justify-center">
                        <FileText className="text-cyan-400" size={18} />
                      </div>
                      <h2 className="font-bold text-lg">Identitas Soal</h2>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Jenis Sekolah</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.schoolType}
                          onChange={(e) => setConfig({...config, schoolType: e.target.value})}
                        >
                          <option value="SD">SD</option>
                          <option value="SMP">SMP</option>
                          <option value="MTs">MTs</option>
                          <option value="SMA">SMA</option>
                          <option value="MA">MA</option>
                          <option value="SMK">SMK</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Kurikulum</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.curriculum}
                          onChange={(e) => setConfig({...config, curriculum: e.target.value})}
                        >
                          <option value="Kurikulum Merdeka (CP 046)">Kurikulum Merdeka (CP 046)</option>
                          <option value="KBC (Madrasah)">KBC (Madrasah)</option>
                          <option value="Kurikulum 2013">Kurikulum 2013</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Nama</label>
                        <input 
                          type="text" 
                          placeholder="Contoh: Budi Santoso, S.Pd."
                          className="input-field w-full text-sm"
                          value={config.authorName}
                          onChange={(e) => setConfig({...config, authorName: e.target.value})}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Nama Sekolah</label>
                        <input 
                          type="text" 
                          placeholder="Contoh: SMP Negeri 1 Jakarta"
                          className="input-field w-full text-sm"
                          value={config.schoolName}
                          onChange={(e) => setConfig({...config, schoolName: e.target.value})}
                        />
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Kelas</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.grade}
                          onChange={(e) => setConfig({...config, grade: e.target.value})}
                        >
                          <option value="Pilih Kelas" disabled>Pilih Kelas</option>
                          {Array.from({ length: 12 }, (_, i) => `Kelas ${i + 1}`).map(g => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Fase</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.phase}
                          onChange={(e) => setConfig({...config, phase: e.target.value})}
                        >
                          <option value="Fase A (SD Kelas 1-2)">Fase A (SD Kelas 1-2)</option>
                          <option value="Fase B (SD Kelas 3-4)">Fase B (SD Kelas 3-4)</option>
                          <option value="Fase C (SD Kelas 5-6)">Fase C (SD Kelas 5-6)</option>
                          <option value="Fase D (SMP/MTs)">Fase D (SMP/MTs)</option>
                          <option value="Fase E (SMA/MA Kelas 10)">Fase E (SMA/MA Kelas 10)</option>
                          <option value="Fase F (SMA/MA Kelas 11-12)">Fase F (SMA/MA Kelas 11-12)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Tahun Pelajaran</label>
                        <input 
                          type="text" 
                          placeholder="Contoh: 2024/2025"
                          className="input-field w-full text-sm"
                          value={config.academicYear}
                          onChange={(e) => setConfig({...config, academicYear: e.target.value})}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Semester</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.semester}
                          onChange={(e) => setConfig({...config, semester: e.target.value})}
                        >
                          <option value="Ganjil">Ganjil</option>
                          <option value="Genap">Genap</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Konfigurasi Soal Section */}
                  <div id="section-config" className="card-glass p-8 rounded-3xl space-y-6 transition-all duration-500">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 bg-cyan-500/10 rounded-lg flex items-center justify-center">
                        <Settings2 className="text-cyan-400" size={18} />
                      </div>
                      <h2 className="font-bold text-lg">Konfigurasi Soal</h2>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Mata Pelajaran</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.subject}
                          onChange={(e) => setConfig({...config, subject: e.target.value})}
                        >
                          <option value="" disabled>Pilih Mata Pelajaran</option>
                          {SUBJECTS.map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Topik / Materi Spesifik</label>
                          <div className="relative group/tips">
                            <button 
                              type="button"
                              className="flex items-center gap-1 text-[10px] font-bold text-cyan-400 hover:text-cyan-300 transition-colors"
                            >
                              Bantuan Otomatis
                              <Info size={12} className="ml-1" />
                            </button>
                            <div className="absolute right-0 top-full mt-2 w-80 p-5 bg-slate-900 border border-white/10 rounded-2xl shadow-2xl opacity-0 invisible group-hover/tips:opacity-100 group-hover/tips:visible transition-all z-50 text-[11px] leading-relaxed text-slate-300 backdrop-blur-xl">
                              <p className="font-bold text-cyan-400 mb-2 flex items-center gap-2">
                                <Sparkles size={14} />
                                Contoh Materi Cepat
                              </p>
                              <p className="mb-3 text-[10px] text-slate-400">Klik salah satu contoh di bawah untuk mengisi kolom secara otomatis:</p>
                              
                              <div className="space-y-2">
                                {[
                                  "Teknik Dasar Menendang Bola (Passing & Shooting)",
                                  "Variasi dan Kombinasi Gerak Spesifik Sepak Bola",
                                  "Strategi Pertahanan (Zonal Marking vs Man-to-Man)",
                                  "Analisis Peraturan Pertandingan & Pelanggaran",
                                  "Sejarah dan Perkembangan Sepak Bola Modern"
                                ].map((ex) => (
                                  <button 
                                    key={ex}
                                    type="button"
                                    onClick={() => setConfig({...config, topic: ex})}
                                    className="w-full text-left p-2 bg-white/5 hover:bg-cyan-500/20 border border-white/5 rounded-lg transition-all text-[10px] hover:border-cyan-500/30 group/item flex items-center justify-between"
                                  >
                                    <span>{ex}</span>
                                    <Plus size={12} className="opacity-0 group-hover/item:opacity-100 text-cyan-400" />
                                  </button>
                                ))}
                              </div>

                              <p className="mt-4 text-[9px] text-slate-500 italic border-t border-white/5 pt-2">
                                *Tips: Masukkan materi yang lebih spesifik agar AI dapat menghasilkan soal HOTS yang lebih akurat.
                              </p>
                            </div>
                          </div>
                        </div>
                        <input 
                          type="text" 
                          placeholder="Contoh: Teknik Dasar Menendang Bola (Passing), Formasi 4-4-2, Peraturan Offside"
                          className="input-field w-full text-sm"
                          value={config.topic}
                          onChange={(e) => setConfig({...config, topic: e.target.value})}
                        />
                      </div>
                    </div>

                    <div id="section-bloom" className="space-y-4 transition-all duration-500">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Tingkat Kognitif & Jumlah Soal</label>
                        <div className="relative group/bloom">
                          <button className="flex items-center gap-1 text-[10px] font-bold text-cyan-400 hover:text-cyan-300 transition-colors">
                            Taksonomi Bloom (Revisi)
                            <Info size={12} className="ml-1" />
                          </button>
                          <div className="absolute right-0 top-full mt-2 w-80 p-5 bg-slate-900 border border-white/10 rounded-2xl shadow-2xl opacity-0 invisible group-hover/bloom:opacity-100 group-hover/bloom:visible transition-all z-50 text-[11px] leading-relaxed text-slate-300 space-y-4 backdrop-blur-xl">
                            <div className="space-y-1">
                              <p className="font-bold text-cyan-400 uppercase tracking-widest text-[9px]">LOTS (C1 & C2)</p>
                              <p>Fokus pada menerima dan memahami informasi (Mengingat, Memahami).</p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold text-cyan-400 uppercase tracking-widest text-[9px]">MOTS (C3)</p>
                              <p>Fokus pada penerapan (Applying). Di tingkat ini, siswa tidak sekadar tahu, tapi bisa menggunakan rumus atau teori dalam situasi yang sudah dikenal (rutin).</p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold text-cyan-400 uppercase tracking-widest text-[9px]">HOTS (C4, C5, C6)</p>
                              <p>Fokus pada transfer pengetahuan ke situasi baru, analisis kritis, dan kreasi.</p>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                        {BLOOM_LEVELS.map((level) => (
                          <div key={level.id} className="p-3 bg-white/5 rounded-xl border border-white/5 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-cyan-400">{level.id}</span>
                              <span className="text-[10px] text-slate-500">{level.desc}</span>
                            </div>
                            <select 
                              className="w-full bg-slate-900/50 border border-white/10 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                              value={config.difficultyCounts[level.id]}
                              onChange={(e) => setConfig({
                                ...config, 
                                difficultyCounts: {
                                  ...config.difficultyCounts,
                                  [level.id]: parseInt(e.target.value)
                                }
                              })}
                            >
                              <option value={0}>0 Soal</option>
                              {Array.from({ length: 50 }, (_, i) => i + 1).map(n => (
                                <option key={n} value={n}>{n} Soal</option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Jenis Soal</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.questionType}
                          onChange={(e) => setConfig({...config, questionType: e.target.value})}
                        >
                          <option value="Pilihan Ganda">Pilihan Ganda</option>
                          <option value="Pilihan Ganda Kompleks">Pilihan Ganda Kompleks</option>
                          <option value="Benar/Salah">Benar/Salah</option>
                          <option value="Menjodohkan">Menjodohkan</option>
                          <option value="Teka Teki Silang">Teka Teki Silang</option>
                          <option value="Isian Singkat">Isian Singkat</option>
                          <option value="Uraian">Uraian</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Opsi Jawaban</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                          value={config.optionsCount}
                          onChange={(e) => setConfig({...config, optionsCount: parseInt(e.target.value)})}
                          disabled={!['Pilihan Ganda', 'Pilihan Ganda Kompleks'].includes(config.questionType)}
                        >
                          <option value={2}>2 Opsi (A-B)</option>
                          <option value={3}>3 Opsi (A-C)</option>
                          <option value={4}>4 Opsi (A-D)</option>
                          <option value={5}>5 Opsi (A-E)</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Sumber Soal</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.source}
                          onChange={(e) => setConfig({...config, source: e.target.value as any})}
                        >
                          <option value="AI">AI (Gemini)</option>
                          <option value="File">Upload File (PDF/Word)</option>
                          <option value="Link">Link (Youtube, Drive, Dll)</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-left">Gunakan Stimulus</label>
                        <select 
                          className="input-field w-full appearance-none bg-slate-900/50 text-sm"
                          value={config.stimulusType}
                          onChange={(e) => setConfig({...config, stimulusType: e.target.value})}
                        >
                          <option value="">Tanpa Stimulus</option>
                          <option value="Sastra / Narasi Cerita">Sastra / Narasi Cerita</option>
                          <option value="Teks Informasi / Berita">Teks Informasi / Berita</option>
                          <option value="Data Tabel Statistik">Data Tabel Statistik</option>
                          <option value="Grafik / Diagram">Grafik / Diagram</option>
                          <option value="Infografis">Infografis</option>
                          <option value="Kasus / Skenario Nyata">Kasus / Skenario Nyata</option>
                          <option value="Percakapan / Dialog">Percakapan / Dialog</option>
                        </select>
                      </div>
                    </div>

                    {config.source === 'File' && (
                      <div id="section-source" className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-3 transition-all duration-500">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Unggah File (PDF/Word)</label>
                        <div className="flex items-center gap-4">
                          <label className="flex-1 flex items-center justify-center gap-2 p-4 border-2 border-dashed border-white/10 rounded-xl hover:border-cyan-500/50 transition-all cursor-pointer group">
                            <Upload className="text-slate-500 group-hover:text-cyan-400 transition-colors" size={20} />
                            <span className="text-sm text-slate-400 group-hover:text-slate-200 transition-colors">
                              {sourceFile ? sourceFile.name : 'Pilih file untuk diunggah'}
                            </span>
                            <input 
                              type="file" 
                              className="hidden" 
                              accept=".pdf,.doc,.docx"
                              onChange={(e) => setSourceFile(e.target.files?.[0] || null)}
                            />
                          </label>
                          {sourceFile && (
                            <button 
                              onClick={() => setSourceFile(null)}
                              className="p-2 rounded-lg hover:bg-red-500/10 text-red-400 transition-all"
                            >
                              <Trash2 size={20} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {config.source === 'Link' && (
                      <div id="section-source" className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-3 transition-all duration-500">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Masukkan Link (Youtube/Drive)</label>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                            <input 
                              type="url" 
                              placeholder="https://example.com/..."
                              className="input-field w-full pl-10 text-sm"
                              value={sourceLink}
                              onChange={(e) => setSourceLink(e.target.value)}
                            />
                          </div>
                          {sourceLink && (
                            <button 
                              onClick={() => setSourceLink('')}
                              className="p-2 rounded-lg hover:bg-red-500/10 text-red-400 transition-all"
                            >
                              <Trash2 size={20} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-3 p-4 bg-white/5 rounded-2xl border border-white/5">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${config.withImages ? 'bg-cyan-500 text-cyan-950' : 'bg-white/10 text-slate-500'}`}>
                        <ImageIcon size={20} />
                      </div>
                      <div className="flex-1">
                        <h4 className="text-sm font-bold">Soal Bergambar</h4>
                        <p className="text-[10px] text-slate-500">Sertakan ilustrasi atau deskripsi visual untuk soal.</p>
                      </div>
                      <button 
                        onClick={() => setConfig({...config, withImages: !config.withImages})}
                        className={`w-12 h-6 rounded-full transition-colors relative ${config.withImages ? 'bg-cyan-500' : 'bg-slate-700'}`}
                      >
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${config.withImages ? 'left-7' : 'left-1'}`} />
                      </button>
                    </div>

                    {error && (
                      <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm flex items-center justify-between gap-4">
                        <span>{error}</span>
                        {errorTarget && (
                          <button 
                            onClick={() => scrollToSection(errorTarget)}
                            className="px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1"
                          >
                            Perbaiki Sekarang
                            <ChevronRight size={14} />
                          </button>
                        )}
                      </div>
                    )}

                    <button 
                      onClick={handleGenerate}
                      disabled={isGenerating}
                      className="btn-primary w-full flex items-center justify-center gap-2 group"
                    >
                      {isGenerating ? (
                        <>
                          <Loader2 className="animate-spin" size={20} />
                          Sedang Merancang...
                        </>
                      ) : (
                        <>
                          <Sparkles size={20} className="group-hover:rotate-12 transition-transform" />
                          Generate Soal Sekarang
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : activeTab === 'preview' ? (
            <motion.div 
              key="preview"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-8"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
                <div>
                  <h2 className="text-3xl font-black tracking-tight">Preview Bank Soal</h2>
                  <p className="text-slate-400">Tinjau dan edit soal sebelum diunduh.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 no-print">
                  <button 
                    onClick={handleExport}
                    className="px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-bold transition-all flex items-center gap-2 shadow-lg shadow-cyan-500/20 active:scale-95"
                  >
                    <Download size={20} />
                    Unduh Format Word
                  </button>
                </div>
              </div>

              <div className="space-y-6 bg-transparent p-1">
                {/* Print-only Header (Hidden in UI, shown in PDF/Print) */}
                <div className="hidden print:block print-header mb-8 border-b-2 border-black pb-4 text-black">
                  <div className="text-center space-y-1">
                    <h1 className="text-2xl font-bold uppercase">{config.schoolName || 'NAMA SEKOLAH'}</h1>
                    <p className="text-sm font-bold">SOAL EVALUASI {config.subject.toUpperCase()}</p>
                    <div className="grid grid-cols-2 text-xs mt-4 text-left border-t border-black pt-2">
                      <div>
                        <p>Mata Pelajaran: {config.subject}</p>
                        <p>Topik: {config.topic}</p>
                        <p>Kelas/Fase: {config.grade} / {config.phase}</p>
                      </div>
                      <div className="text-right">
                        <p>Tahun Pelajaran: {config.academicYear}</p>
                        <p>Semester: {config.semester}</p>
                        <p>Penyusun: {config.authorName || '-'}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-6">
                {questions.map((q, idx) => (
                  <motion.div 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.1 }}
                    key={q.id} 
                    className="card-glass preview-card p-8 rounded-3xl relative overflow-hidden group"
                  >
                    <div className="absolute top-0 left-0 w-1 h-full bg-cyan-500 opacity-50" />
                    <div className="flex items-start gap-6">
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/10 flex items-center justify-center text-cyan-400 font-black shrink-0">
                        {idx + 1}
                      </div>
                      <div className="space-y-4 flex-1">
                        {q.stimulus && (
                          <div className="space-y-4">
                            <div className="text-base leading-relaxed text-slate-300 markdown-body">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {q.stimulus}
                              </ReactMarkdown>
                            </div>
                            <div className="text-base font-bold underline decoration-white/30 text-slate-200">Pertanyaan:</div>
                          </div>
                        )}
                        <div className="space-y-4">
                          <div className="text-lg font-bold leading-relaxed text-justify markdown-body">
                          {config.questionType === 'Menjodohkan' ? (
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {q.explanation || 'Jodohkanlah pernyataan di Kolom A dengan pilihan yang tepat di Kolom B:'}
                            </ReactMarkdown>
                          ) : (
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {q.question}
                            </ReactMarkdown>
                          )}
                          </div>
                        </div>
                        
                        {q.image && (
                          <div className="rounded-2xl overflow-hidden border border-white/10 bg-slate-900/50 max-w-md">
                            <img 
                              src={q.image} 
                              alt={`Ilustrasi soal ${idx + 1}`}
                              className="w-full h-auto object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                        )}

                        <div className="grid md:grid-cols-2 gap-3">
                          {config.questionType === 'Menjodohkan' ? (
                            <div className="col-span-2 space-y-4">
                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse border border-white/10 text-sm">
                                  <thead>
                                    <tr className="bg-white/5">
                                      <th className="border border-white/10 p-2 text-left">Kolom A (Premis)</th>
                                      <th className="border border-white/10 p-2 text-left">Kolom B (Respon)</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {q.options.map((opt, optIdx) => {
                                      const rawPremis = q.question.split('\n')[optIdx] || "";
                                      const premis = rawPremis
                                        .replace(/^\d+[\.\)]\s*/, '')
                                        .replace(/^Jodohkanlah.*?\:\s*/i, '')
                                        .trim();
                                      return (
                                        <tr key={optIdx}>
                                          <td className="border border-white/10 p-2">
                                            {premis ? `${optIdx + 1}. ${premis}` : `${optIdx + 1}. ............................`}
                                          </td>
                                          <td className="border border-white/10 p-2">
                                            {String.fromCharCode(97 + optIdx)}. {opt.replace(/^[a-z][\.\)]\s*/i, '').trim()}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                              <div className="p-4 bg-cyan-500/10 border border-cyan-500/50 rounded-2xl flex items-center gap-3 text-cyan-400">
                                <CheckCircle2 size={16} />
                                <span className="text-sm font-bold">Kunci: {q.answer}</span>
                              </div>
                            </div>
                          ) : config.questionType === 'Benar/Salah' ? (
                            <div className="col-span-2 flex items-center gap-12 py-2">
                              <div className="flex items-center gap-3">
                                <span className="text-lg font-medium">Benar</span>
                                <div className="w-8 h-8 border-2 border-white/20 rounded flex items-center justify-center">
                                  {q.answer === 'Benar' && <CheckCircle2 className="text-cyan-400" size={20} />}
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-lg font-medium">Salah</span>
                                <div className="w-8 h-8 border-2 border-white/20 rounded flex items-center justify-center">
                                  {q.answer === 'Salah' && <CheckCircle2 className="text-cyan-400" size={20} />}
                                </div>
                              </div>
                            </div>
                          ) : config.questionType === 'Teka Teki Silang' && q.crosswordData ? (
                            <div className="col-span-2 flex flex-col lg:flex-row gap-8 items-start">
                              <div className="flex-1 space-y-6 order-2 lg:order-1">
                                <div className="space-y-3">
                                  <h4 className="font-bold text-cyan-400 border-b border-cyan-400/20 pb-1 flex items-center gap-2">
                                    <ChevronRight size={16} /> Mendatar (Across)
                                  </h4>
                                  <ul className="space-y-2 text-sm text-slate-300">
                                    {q.crosswordData.cluesAcross.map(c => (
                                      <li key={c.number} className="flex gap-2">
                                        <span className="font-bold text-cyan-500 shrink-0">{c.number}.</span>
                                        <span>{c.clue}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                                <div className="space-y-3">
                                  <h4 className="font-bold text-cyan-400 border-b border-cyan-400/20 pb-1 flex items-center gap-2">
                                    <ChevronRight size={16} /> Menurun (Down)
                                  </h4>
                                  <ul className="space-y-2 text-sm text-slate-300">
                                    {q.crosswordData.cluesDown.map(c => (
                                      <li key={c.number} className="flex gap-2">
                                        <span className="font-bold text-cyan-500 shrink-0">{c.number}.</span>
                                        <span>{c.clue}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                              
                              <div className="order-1 lg:order-2 shrink-0 mx-auto lg:mx-0 bg-white p-4 rounded-xl shadow-2xl border-4 border-cyan-500/30">
                                <div 
                                  className="grid gap-0" 
                                  style={{ 
                                    gridTemplateColumns: `repeat(${q.crosswordData.grid[0].length}, minmax(0, 1fr))`,
                                    width: 'fit-content'
                                  }}
                                >
                                  {q.crosswordData.grid.map((row, rIdx) => (
                                    row.map((cell, cIdx) => {
                                      // Find if this cell is the start of any clue
                                      const clueAcross = q.crosswordData?.cluesAcross.find(c => c.row === rIdx && c.col === cIdx);
                                      const clueDown = q.crosswordData?.cluesDown.find(c => c.row === rIdx && c.col === cIdx);
                                      const clueNumber = clueAcross?.number || clueDown?.number;
                                      
                                      return (
                                        <div 
                                          key={`${rIdx}-${cIdx}`} 
                                          className={`w-7 h-7 md:w-8 md:h-8 flex items-center justify-center relative border ${cell === '#' ? 'bg-slate-900 border-slate-800' : 'bg-white text-slate-900 border-slate-300'}`}
                                        >
                                          {clueNumber && (
                                            <span className="absolute top-0.5 left-0.5 text-[7px] md:text-[8px] font-bold leading-none text-slate-500">
                                              {clueNumber}
                                            </span>
                                          )}
                                          {cell !== '#' && cell !== ' ' && (
                                            <span className="text-[10px] md:text-xs font-bold">{cell}</span>
                                          )}
                                        </div>
                                      );
                                    })
                                  ))}
                                </div>
                                <div className="mt-4 text-[10px] text-slate-400 text-center italic">
                                  www.examora.edu
                                </div>
                              </div>
                            </div>
                          ) : q.options.map((opt, optIdx) => {
                            const isComplex = config.questionType === 'Pilihan Ganda Kompleks';
                            const cleanOpt = opt.replace(/^[A-Z][\.\)]\s+/i, '').trim();
                            const cleanAns = q.answer.replace(/^[A-Z][\.\)]\s+/i, '').trim();
                            
                            const isCorrect = isComplex 
                              ? q.answer.split(/[,;]/).map(s => s.replace(/^[A-Z][\.\)]\s+/i, '').trim()).includes(cleanOpt)
                              : cleanAns === cleanOpt;
                            const isTrueFalse = q.options.includes("Benar") || q.options.includes("Salah");
                            
                            return (
                              <div 
                                key={optIdx}
                                className={`p-4 rounded-2xl border transition-all flex items-center gap-3 relative overflow-hidden ${isCorrect ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400 ring-1 ring-emerald-500/20' : 'bg-white/5 border-white/5'}`}
                              >
                                {isCorrect && <div className="absolute top-0 right-0 w-12 h-12 bg-emerald-500/20 rounded-bl-full flex items-start justify-end p-2"><CheckCircle2 size={14} className="text-emerald-400" /></div>}
                                <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0 ${isCorrect ? 'bg-emerald-500 text-emerald-950' : 'bg-white/10'}`}>
                                  {isTrueFalse ? (opt === "Benar" ? "✓" : "✗") : String.fromCharCode(65 + optIdx)}
                                </span>
                                <span className="text-sm font-medium text-justify">{cleanOpt}</span>
                              </div>
                            );
                          })}
                        </div>

                        {q.options.length === 0 && (
                          <div className="p-4 bg-emerald-500/5 rounded-2xl border border-emerald-500/10">
                            <p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-1">Kunci Jawaban:</p>
                            <p className="text-sm text-slate-200 text-justify">{q.answer}</p>
                          </div>
                        )}

                        <div className="p-4 bg-cyan-500/5 rounded-2xl border border-cyan-500/10">
                          <p className="text-xs font-bold uppercase tracking-widest text-cyan-400 mb-1">Penjelasan AI:</p>
                          <p className="text-sm text-slate-400 italic text-justify">{q.explanation}</p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="history"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <div>
                <h2 className="text-3xl font-black tracking-tight">Riwayat Pembuatan</h2>
                <p className="text-slate-400">Akses kembali soal-soal yang telah Anda buat sebelumnya.</p>
              </div>

              {history.length === 0 ? (
                <div className="card-glass p-12 rounded-3xl text-center space-y-4">
                  <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mx-auto">
                    <Clock className="text-slate-500" size={32} />
                  </div>
                  <p className="text-slate-400 font-medium">Belum ada riwayat pembuatan soal.</p>
                  <button 
                    onClick={() => setActiveTab('create')}
                    className="text-cyan-400 font-bold hover:underline"
                  >
                    Mulai buat soal sekarang
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {history.map((item) => (
                    <motion.div 
                      layout
                      key={item.id}
                      className="card-glass p-6 rounded-3xl space-y-4 group relative"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-bold text-cyan-400 uppercase tracking-widest">
                          <BookOpen size={14} />
                          {item.subject}
                        </div>
                        <button 
                          onClick={() => handleDeleteHistory(item.id)}
                          className="p-2 rounded-lg hover:bg-red-500/10 text-slate-500 hover:text-red-400 transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      
                      <div>
                        <h3 className="font-bold text-lg leading-tight group-hover:text-cyan-400 transition-colors">{item.topic}</h3>
                        <p className="text-xs text-slate-500 mt-1">
                          {new Date(item.created_at).toLocaleDateString('id-ID', { 
                            day: 'numeric', 
                            month: 'long', 
                            year: 'numeric' 
                          })}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="px-2 py-1 rounded-md bg-white/5 text-[10px] font-bold text-slate-400">{item.grade}</span>
                        <span className="px-2 py-1 rounded-md bg-white/5 text-[10px] font-bold text-slate-400">{item.schoolType}</span>
                        <span className="px-2 py-1 rounded-md bg-white/5 text-[10px] font-bold text-slate-400">
                          {(Object.values(item.difficultyCounts || {}) as number[]).reduce((a, b) => a + b, 0)} Soal
                        </span>
                      </div>

                      <button 
                        onClick={() => handleLoadHistory(item)}
                        className="w-full py-3 rounded-xl bg-white/5 hover:bg-cyan-500 hover:text-cyan-950 font-bold text-sm transition-all flex items-center justify-center gap-2"
                      >
                        Buka Preview
                        <ExternalLink size={14} />
                      </button>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="mt-20 border-t border-white/5 py-12 no-print">
        <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="flex items-center gap-2">
            <BrainCircuit className="text-cyan-500" size={24} />
            <span className="font-bold">Examora.Edu</span>
          </div>
          <p className="text-slate-500 text-sm">
            © 2026 Examora AI. Membantu guru menciptakan masa depan pendidikan.
          </p>
          <div className="flex items-center gap-6 text-sm font-medium text-slate-400">
            <button 
              onClick={() => setShowTerms(true)}
              className="hover:text-cyan-400 transition-colors"
            >
              Syarat & Ketentuan
            </button>
          </div>
        </div>
      </footer>

      {/* Terms Modal */}
      <AnimatePresence>
        {showTerms && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowTerms(false)}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-slate-900 border border-white/10 rounded-3xl p-8 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/20 flex items-center justify-center">
                    <FileText className="text-cyan-400" size={20} />
                  </div>
                  <h2 className="text-xl font-bold">Syarat & Ketentuan</h2>
                </div>
                <button 
                  onClick={() => setShowTerms(false)}
                  className="p-2 hover:bg-white/5 rounded-lg transition-colors"
                >
                  <Plus className="rotate-45 text-slate-400" size={24} />
                </button>
              </div>

              <div className="prose prose-invert max-w-none space-y-4 text-slate-300 leading-relaxed">
                <p>Halo Rekan-Rekan Pendidik,</p>
                <p>Kehadiran aplikasi pembuat soal otomatis berbasis AI adalah alat bantu yang luar biasa untuk meningkatkan efisiensi kerja kita. Namun, agar kualitas evaluasi belajar murid tetap terjaga, mari kita gunakan alat ini dengan prinsip <strong>"AI sebagai Asisten, Guru sebagai Pengendali"</strong>:</p>
                
                <div className="space-y-4 mt-6">
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                    <h3 className="font-bold text-white mb-1">Verifikasi dan Validasi</h3>
                    <p className="text-sm">Hasil dari AI tidak selalu sempurna. Pastikan setiap soal yang dihasilkan telah diperiksa kembali kesesuaiannya dengan materi, tingkat kesulitan, dan indikator pencapaian kompetensi.</p>
                  </div>
                  
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                    <h3 className="font-bold text-white mb-1">Sesuaikan dengan Konteks Murid</h3>
                    <p className="text-sm">AI mungkin memberikan pertanyaan umum, namun Anda yang paling memahami karakteristik murid di kelas. Sesuaikan bahasa dan contoh soal agar tetap relevan dengan pengalaman mereka.</p>
                  </div>
                  
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                    <h3 className="font-bold text-white mb-1">Jaga Integritas Akademik</h3>
                    <p className="text-sm">Gunakan alat ini untuk membantu kreativitas, bukan untuk menggantikan peran berpikir kritis kita sebagai guru dalam merancang evaluasi yang bermakna.</p>
                  </div>
                  
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                    <h3 className="font-bold text-white mb-1">Kombinasikan dengan Kearifan Lokal</h3>
                    <p className="text-sm">Pastikan soal-soal tetap selaras dengan nilai-nilai kurikulum yang kita jalankan, seperti prinsip Kurikulum Merdeka dan dimensi lulusan yang kita tuju.</p>
                  </div>
                </div>

                <p className="mt-8 pt-6 border-t border-white/5">Teknologi adalah sarana, tetapi sentuhan dan ketelitian seorang guru adalah kunci utama keberhasilan pendidikan.</p>
                
                <div className="mt-6">
                  <p>Salam hangat,</p>
                  <p className="font-bold text-white">Suriani, S.Pd.</p>
                  <p className="text-cyan-400 text-sm">(SpiritPJOK)</p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
