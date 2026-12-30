export interface Question {
  id: string;
  stimulus?: string;
  question: string;
  options: string[];
  answer: string;
  explanation: string;
  difficulty: Difficulty;
  indicator: string;
  image?: string;
  crosswordData?: {
    cluesAcross: { number: number; clue: string; answer: string; row: number; col: number }[];
    cluesDown: { number: number; clue: string; answer: string; row: number; col: number }[];
    grid: string[][];
  };
}

export type Difficulty = 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6';

export interface GenerationConfig {
  subject: string;
  topic: string;
  difficultyCounts: Record<Difficulty, number>;
  grade: string;
  schoolName: string;
  authorName: string;
  phase: string;
  curriculum: string;
  schoolType: string;
  academicYear: string;
  semester: string;
  optionsCount: number;
  source: 'AI' | 'File' | 'Link';
  sourceDetail?: string;
  stimulusType?: string;
  withImages: boolean;
  questionType: string;
}
