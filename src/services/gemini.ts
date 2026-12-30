import { GenerationConfig, Question } from "../types";

export async function generateQuestions(config: GenerationConfig): Promise<Question[]> {
  const response = await fetch("/api/gemini/generate-questions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(config),
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      payload?.error || "Terjadi kesalahan saat membuat soal. Silakan coba lagi."
    );
  }

  if (!Array.isArray(payload?.questions)) {
    throw new Error("Gagal memproses respons dari server. Silakan coba lagi.");
  }

  return payload.questions as Question[];
}
