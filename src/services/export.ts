import { 
  Document, 
  Packer, 
  Paragraph, 
  TextRun, 
  AlignmentType, 
  HeadingLevel, 
  Table, 
  TableRow, 
  TableCell, 
  WidthType, 
  BorderStyle, 
  ShadingType, 
  VerticalAlign,
  TableLayoutType,
  ImageRun,
  TabStopType
} from "docx";
import { saveAs } from "file-saver";
import { Question, GenerationConfig } from "../types";

export async function exportToDocx(questions: Question[], config: GenerationConfig) {
  const totalQuestions = (Object.values(config.difficultyCounts) as number[]).reduce((a, b) => a + b, 0);

  // Helper to fetch image data
  const fetchImage = async (url: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      return await blob.arrayBuffer();
    } catch (error) {
      console.error("Failed to fetch image for export:", error);
      return null;
    }
  };

  // Identity Table
  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "SOAL EVALUASI", bold: true, size: 28 }),
                  new TextRun({ 
                    text: `(${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')})`, 
                    italics: true, 
                    size: 24,
                    break: 1
                  })
                ],
                alignment: AlignmentType.CENTER,
                spacing: { line: 276 },
              }),
            ],
            columnSpan: 6,
            shading: { fill: "D9D9D9" },
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: "Nama Sekolah", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: ":", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 28, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: config.schoolName || "-" })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: "Kelas/Fase", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: ":", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 28, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: `${config.grade} / ${config.phase}` })], spacing: { line: 276 } })] }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: "Mata Pelajaran", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: ":", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 28, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: config.subject })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: "Tahun Pelajaran", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: ":", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 28, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: config.academicYear })], spacing: { line: 276 } })] }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: "Semester", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: ":", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 28, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: config.semester })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: "Nama", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: ":", bold: true })], spacing: { line: 276 } })] }),
          new TableCell({ width: { size: 28, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: "" })], spacing: { line: 276 } })] }),
        ],
      }),
    ],
  });

  // Answer Key Table
  const answerKeyTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "No", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "E0E0E0" } }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Kunci Jawaban", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "E0E0E0" } }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Penjelasan", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "E0E0E0" } }),
        ],
      }),
      ...questions.map((q, i) => {
        const isMultipleChoice = q.options.length > 0 && !q.options.includes("Benar") && !q.options.includes("Salah");
        const isTrueFalse = q.options.includes("Benar") || q.options.includes("Salah");
        const isCrossword = config.questionType === 'Teka Teki Silang';
        
        let answerDisplay = q.answer.replace(/^[A-Z][\.\)]\s+/i, '').trim();
        if (isMultipleChoice) {
          const answerIndex = q.options.findIndex(opt => {
            const cleanOpt = opt.replace(/^[A-Z][\.\)]\s+/i, '').trim();
            const cleanAns = q.answer.replace(/^[A-Z][\.\)]\s+/i, '').trim();
            return cleanOpt === cleanAns;
          });
          
          if (answerIndex !== -1) {
            answerDisplay = `${String.fromCharCode(65 + answerIndex)}. ${answerDisplay}`;
          }
        } else if (isTrueFalse) {
          answerDisplay = q.answer;
        } else if (isCrossword && q.crosswordData) {
          const across = q.crosswordData.cluesAcross.map(c => `${c.number}A: ${c.answer}`).join(", ");
          const down = q.crosswordData.cluesDown.map(c => `${c.number}D: ${c.answer}`).join(", ");
          answerDisplay = `Across: ${across} | Down: ${down}`;
        }
        
        return new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ text: `${i + 1}`, alignment: AlignmentType.CENTER })] }),
            new TableCell({ children: [new Paragraph({ text: answerDisplay })] }),
            new TableCell({ children: [new Paragraph({ text: q.explanation })] }),
          ],
        });
      }),
    ],
  });

  // Analysis Table
  const analysisTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "No", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "D1E9F6" } }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Tingkat Kognitif", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "D1E9F6" } }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Indikator Soal", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "D1E9F6" } }),
        ],
      }),
      ...questions.map((q, i) => new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ text: `${i + 1}`, alignment: AlignmentType.CENTER })] }),
          new TableCell({ children: [new Paragraph({ text: q.difficulty, alignment: AlignmentType.CENTER })] }),
          new TableCell({ children: [new Paragraph({ text: q.indicator })] }),
        ],
      })),
    ],
  });

  // Kisi-kisi Table
  const kisiKisiTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "No", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "F9DEDC" } }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Materi", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "F9DEDC" } }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Indikator Pencapaian", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "F9DEDC" } }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Level", bold: true })], alignment: AlignmentType.CENTER })], shading: { fill: "F9DEDC" } }),
        ],
      }),
      ...questions.map((q, i) => new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ text: `${i + 1}`, alignment: AlignmentType.CENTER })] }),
          new TableCell({ children: [new Paragraph({ text: config.topic })] }),
          new TableCell({ children: [new Paragraph({ text: q.indicator })] }),
          new TableCell({ children: [new Paragraph({ text: q.difficulty, alignment: AlignmentType.CENTER })] }),
        ],
      })),
    ],
  });

  const questionElements = [];
  
  // Add "Soal:" header once at the top of questions
  questionElements.push(new Paragraph({
    children: [new TextRun({ text: "Soal:", bold: true, size: 24 })],
    spacing: { before: 100, after: 100 }
  }));

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    
    // Helper to parse markdown content (including tables and lists) and return docx elements
    const parseMarkdownContent = (text: string, index: number | null, isStimulus = false, extraIndent = 0) => {
      // Improved regex to capture tables more reliably: matches blocks of lines starting with |
      const parts = text.split(/((?:^|\n)\|.*\|(?:\n\|.*\|)*)/g);
      const elements = [];
      let isFirstElement = true;

      for (const part of parts) {
        const trimmedPart = part.trim();
        if (!trimmedPart) continue;

        if (trimmedPart.startsWith('|')) {
          // It's a table
          const lines = trimmedPart.split('\n').map(l => l.trim()).filter(l => l.startsWith('|'));
          if (lines.length >= 1) {
            const rows = [];
            // Skip the separator line (usually looks like |---| or |:---|)
            const dataLines = lines.filter(l => !l.match(/^\|[\s\-\:\|]*\|$/));
            
            for (let rIdx = 0; rIdx < dataLines.length; rIdx++) {
              const line = dataLines[rIdx];
              // Split by | and remove empty first/last elements from the split
              const cells = line.split('|').filter((_, i, arr) => i > 0 && i < arr.length - 1);
              
              if (cells.length > 0) {
                rows.push(
                  new TableRow({
                    children: cells.map(cell => new TableCell({
                      children: [new Paragraph({ text: cell.trim(), spacing: { line: 240 } })],
                      verticalAlign: VerticalAlign.CENTER,
                      shading: rIdx === 0 ? { fill: "F0F0F0" } : undefined
                    }))
                  })
                );
              }
            }

            if (rows.length > 0) {
              if (isFirstElement && index !== null) {
                elements.push(new Paragraph({
                  children: [new TextRun({ text: `${index + 1}. `, bold: true })],
                  indent: { left: 360 + extraIndent, hanging: 360 },
                  spacing: { before: 180, after: 0, line: 276 },
                }));
                isFirstElement = false;
              }
              elements.push(new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows: rows,
                indent: { size: 450 + extraIndent, type: WidthType.DXA }
              }));
            }
          }
        } else {
          // It's regular text or list
          const lines = trimmedPart.split('\n');
          
          for (let lIdx = 0; lIdx < lines.length; lIdx++) {
            const line = lines[lIdx].trim();
            if (!line) continue;

            const isListItem = line.startsWith('- ') || line.startsWith('* ') || /^\d+\.\s/.test(line);
            const children = [];
            
            if (isFirstElement && index !== null) {
              children.push(new TextRun({ text: `${index + 1}.\t`, bold: true }));
              isFirstElement = false;
            }

            // Handle list markers
            let textToRender = line;
            let bulletIndent = 0;
            if (isListItem) {
              const match = line.match(/^([-*]|\d+\.)\s+(.*)/);
              if (match) {
                textToRender = match[2];
                bulletIndent = 360;
                children.push(new TextRun({ text: `${match[1]}\t`, bold: true }));
              }
            }

            children.push(new TextRun({ 
              text: textToRender,
              italics: isStimulus,
              color: isStimulus ? "444444" : undefined
            }));

            elements.push(new Paragraph({
              children: children,
              indent: { 
                left: 450 + bulletIndent + extraIndent, 
                hanging: index !== null ? 450 : (isListItem ? bulletIndent : 0) 
              },
              tabStops: [
                ...(index !== null ? [{ type: TabStopType.LEFT, position: 450 + extraIndent }] : []),
                ...(isListItem ? [{ type: TabStopType.LEFT, position: 450 + bulletIndent + extraIndent }] : [])
              ],
              spacing: { before: lIdx === 0 ? 180 : 60, after: 0, line: 276 },
              alignment: AlignmentType.JUSTIFIED,
            }));
          }
        }
      }
      return elements;
    };

    const isHotsPG = (config.questionType === 'Pilihan Ganda' || 
                     config.questionType === 'Pilihan Ganda Kompleks') && 
                    ['C4', 'C5', 'C6'].includes(q.difficulty);

    if (q.stimulus) {
      // Pass the index i to parseMarkdownContent so the stimulus starts with the question number
      const stimulusElements = parseMarkdownContent(q.stimulus, i, true, 0);
      questionElements.push(...stimulusElements);
      
      // Add "Pertanyaan:" label for HOTS questions (C4, C5, C6)
      if (q.question) {
        if (['C4', 'C5', 'C6'].includes(q.difficulty)) {
          questionElements.push(new Paragraph({
            children: [
              new TextRun({ text: "Pertanyaan:", bold: true, underline: {} })
            ],
            indent: { left: 450 },
            spacing: { before: 120, after: 60 }
          }));
        }
        const questionTextElements = parseMarkdownContent(q.question, null, false, 0);
        questionElements.push(...questionTextElements);
      }
    } else {
      if (config.questionType === 'Menjodohkan') {
        questionElements.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${i + 1}.\t`, bold: true }),
              new TextRun({ text: q.explanation || 'Jodohkanlah pernyataan di Kolom A dengan pilihan yang tepat di Kolom B:' }),
            ],
            indent: { left: 450, hanging: 450 },
            tabStops: [
              {
                type: TabStopType.LEFT,
                position: 450,
              },
            ],
            spacing: { before: 180, after: 0, line: 276 },
            alignment: AlignmentType.JUSTIFIED,
          })
        );
      } else {
        const parsedElements = parseMarkdownContent(q.question, i);
        questionElements.push(...parsedElements);
      }
    }

    if (q.image) {
      const imageData = await fetchImage(q.image);
      if (imageData) {
        questionElements.push(
          new Paragraph({
            children: [
              new ImageRun({
                data: new Uint8Array(imageData),
                transformation: {
                  width: 400,
                  height: 266,
                },
              } as any),
            ],
            indent: { left: 360 },
            spacing: { before: 120, after: 120 },
          })
        );
      }
    }

    if (config.questionType === 'Benar/Salah') {
      questionElements.push(
        new Paragraph({
          children: [
            new TextRun({ text: "Benar [   ]       Salah [   ]", size: 24 }),
          ],
          indent: { left: 720 },
          spacing: { before: 120, after: 120 },
        })
      );
    } else if (config.questionType === 'Menjodohkan') {
      const matchingTable = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Kolom A (Premis)", bold: true })] })], shading: { fill: "F0F0F0" } }),
              new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Kolom B (Respon)", bold: true })] })], shading: { fill: "F0F0F0" } }),
            ],
          }),
          ...q.options.map((opt, optIdx) => {
            const rawPremis = q.question.split('\n')[optIdx] || "";
            const premis = rawPremis
              .replace(/^\d+[\.\)]\s*/, '')
              .replace(/^Jodohkanlah.*?\:\s*/i, '')
              .trim();
            const respon = opt.replace(/^[a-z][\.\)]\s*/i, '').trim();
            return new TableRow({
              children: [
                new TableCell({ children: [new Paragraph({ text: premis ? `${optIdx + 1}. ${premis}` : `${optIdx + 1}. ............................` })] }),
                new TableCell({ children: [new Paragraph({ text: `${String.fromCharCode(97 + optIdx)}. ${respon}` })] }),
              ],
            });
          }),
        ],
      });
      questionElements.push(matchingTable);
      questionElements.push(new Paragraph({ text: "", spacing: { after: 200 } }));
    } else if (config.questionType === 'Teka Teki Silang' && q.crosswordData) {
      // Crossword grid as a table
      const crosswordGrid = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: q.crosswordData.grid.map((row, rIdx) => new TableRow({
          children: row.map((cell, cIdx) => {
            const clueAcross = q.crosswordData?.cluesAcross.find(c => c.row === rIdx && c.col === cIdx);
            const clueDown = q.crosswordData?.cluesDown.find(c => c.row === rIdx && c.col === cIdx);
            const clueNumber = clueAcross?.number || clueDown?.number;
            
            return new TableCell({
              children: [
                new Paragraph({ 
                  children: [
                    ...(clueNumber ? [new TextRun({ text: clueNumber.toString(), size: 12, bold: true, superScript: true })] : []),
                    new TextRun({ text: cell !== '#' && cell !== ' ' ? cell : "", size: 20 })
                  ],
                  alignment: AlignmentType.CENTER 
                })
              ],
              shading: { fill: cell === '#' ? "000000" : "FFFFFF" },
              width: { size: 10, type: WidthType.PERCENTAGE }
            });
          })
        }))
      });
      questionElements.push(crosswordGrid);
      questionElements.push(new Paragraph({ 
        children: [new TextRun({ text: "Mendatar:", bold: true })], 
        spacing: { before: 200 } 
      }));
      q.crosswordData.cluesAcross.forEach(c => {
        questionElements.push(new Paragraph({ text: `${c.number}. ${c.clue}` }));
      });
      questionElements.push(new Paragraph({ 
        children: [new TextRun({ text: "Menurun:", bold: true })], 
        spacing: { before: 200 } 
      }));
      q.crosswordData.cluesDown.forEach(c => {
        questionElements.push(new Paragraph({ text: `${c.number}. ${c.clue}` }));
      });
      questionElements.push(new Paragraph({ text: "", spacing: { after: 200 } }));
    } else {
      q.options.forEach((opt, optIdx) => {
        const isTrueFalse = q.options.includes("Benar") || q.options.includes("Salah");
        const isMatching = config.questionType === 'Menjodohkan';
        const cleanOpt = opt.replace(/^[A-Z][\.\)]\s+/i, '').trim();
        const prefix = isTrueFalse ? "" : (isMatching ? `${String.fromCharCode(97 + optIdx)}.` : `${String.fromCharCode(65 + optIdx)}.`);
        
        questionElements.push(
          new Paragraph({
            children: [
              new TextRun({ text: isTrueFalse ? cleanOpt : `${prefix}\t${cleanOpt}` }),
            ],
            indent: { left: 800, hanging: 350 },
            tabStops: [
              {
                type: TabStopType.LEFT,
                position: 800,
              },
            ],
            spacing: { after: 0, line: 276 },
            alignment: AlignmentType.JUSTIFIED,
          })
        );
      });
    }
  }

  const isMultipleChoiceType = config.questionType === 'Pilihan Ganda' || 
                               config.questionType === 'Pilihan Ganda Kompleks';

  const instructionElements = [];
  if (isMultipleChoiceType) {
    instructionElements.push(
      new Paragraph({
        children: [new TextRun({ text: "PETUNJUK PENGERJAAN SOAL:", bold: true })],
        spacing: { before: 200, after: 100 }
      })
    );

    const instructions = [
      "Mulailah dengan berdoa sesuai keyakinan masing-masing sebelum mengerjakan.",
      "Tuliskan Nama pada lembar jawaban yang tersedia.",
      "Baca setiap pertanyaan dengan teliti sebelum menjawab.",
      "Kerjakan soal yang kamu anggap paling mudah terlebih dahulu.",
      "Kerjakan secara mandiri dan dilarang bekerja sama atau menggunakan alat bantu (kecuali diizinkan).",
      `Pilihlah satu jawaban yang paling tepat dengan memberi tanda silang (X) pada huruf A, B, C, atau ${String.fromCharCode(64 + config.optionsCount)}.`,
      "Jika ingin mengganti jawaban, beri tanda dua garis datar pada jawaban lama (=) dan pilih jawaban yang baru.",
      "Periksa kembali jawabanmu sebelum dikumpulkan kepada guru/pengawas."
    ];

    instructions.forEach((text, idx) => {
      instructionElements.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${String.fromCharCode(97 + idx)}.\t`, bold: true }),
            new TextRun({ text: text })
          ],
          indent: { left: 360, hanging: 360 },
          tabStops: [{ type: TabStopType.LEFT, position: 360 }],
          spacing: { line: 276 },
          alignment: AlignmentType.LEFT
        })
      );
    });

    instructionElements.push(
      new Paragraph({
        children: [new TextRun({ text: "Selamat Mengerjakan!", bold: true, italics: true })],
        alignment: AlignmentType.CENTER,
        spacing: { before: 300, after: 100 }
      })
    );
  }

  const isEssayType = config.questionType === 'Uraian';
  const isShortAnswerType = config.questionType === 'Isian Singkat';
  const isTrueFalseType = config.questionType === 'Benar/Salah';
  const isCrosswordType = config.questionType === 'Teka Teki Silang';
  const isMatchingType = config.questionType === 'Menjodohkan';

  if (isEssayType || isShortAnswerType || isTrueFalseType || isCrosswordType || isMatchingType) {
    instructionElements.push(
      new Paragraph({
        children: [new TextRun({ text: "PETUNJUK PENGERJAAN SOAL:", bold: true })],
        spacing: { before: 200, after: 100 }
      })
    );

    let instructionText = "";
    if (isEssayType) {
      instructionText = "Jelaskan jawaban Anda secara mendalam dan terstruktur dengan menyertakan argumen atau langkah pengerjaan yang logis. Pastikan tulisan terbaca jelas dan periksa kembali jawaban sebelum diserahkan.";
    } else if (isShortAnswerType) {
      instructionText = "Berikan jawaban ringkas berupa istilah, angka, atau satuan yang diminta oleh soal. Periksa kembali ketelitian jawaban Anda sebelum lembar soal dikumpulkan kepada pengawas.";
    } else if (isTrueFalseType) {
      instructionText = "Bacalah pernyataan dengan saksama, lalu tentukan apakah pernyataan tersebut Benar (B) atau Salah (S) dengan memberi tanda silang atau melingkari pilihan yang tersedia.";
    } else if (isCrosswordType) {
      instructionText = "Lengkapilah teka-teki silang ini dengan mengisi kotak-kotak kosong dengan huruf yang tepat berdasarkan petunjuk mendatar maupun menurun yang tersedia. Pastikan jumlah huruf sesuai dengan jumlah kotak dan penulisan ejaannya benar.";
    } else if (isMatchingType) {
      instructionText = "Pasangkanlah setiap pertanyaan dengan pilihan jawaban yang tersedia dengan menuliskan huruf kodenya di dalam kurung yang telah disediakan. Pilihlah jawaban yang paling relevan untuk setiap butir soal.";
    }

    instructionElements.push(
      new Paragraph({
        children: [new TextRun({ text: instructionText })],
        spacing: { line: 276 },
        alignment: AlignmentType.LEFT
      })
    );
    instructionElements.push(
      new Paragraph({
        children: [new TextRun({ text: "Selamat Mengerjakan!", bold: true, italics: true })],
        alignment: AlignmentType.CENTER,
        spacing: { before: 300, after: 100 }
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          identityTable,
          new Paragraph({ text: "", spacing: { after: 200 } }),
          ...instructionElements,
          ...questionElements,
          
          new Paragraph({
            text: "LAMPIRAN EVALUASI",
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
            spacing: { before: 800, after: 400 },
            pageBreakBefore: true,
          }),

          new Paragraph({ text: "1. KUNCI JAWABAN", heading: HeadingLevel.HEADING_2, spacing: { after: 200 } }),
          answerKeyTable,

          new Paragraph({ text: "2. ANALISA SOAL", heading: HeadingLevel.HEADING_2, spacing: { before: 400, after: 200 } }),
          analysisTable,

          new Paragraph({ text: "3. KISI-KISI SOAL", heading: HeadingLevel.HEADING_2, spacing: { before: 400, after: 200 } }),
          kisiKisiTable,
        ],
      },
    ],
  });

  try {
    const blob = await Packer.toBlob(doc);
    const fileName = `Soal_${config.subject.replace(/[^a-z0-9]/gi, '_')}_${config.topic.replace(/[^a-z0-9]/gi, '_')}.docx`;
    saveAs(blob, fileName);
  } catch (error) {
    console.error("Export to Word failed:", error);
    throw error;
  }
}
