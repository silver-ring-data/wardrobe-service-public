import 'server-only';

// Gemini REST 호출. 키는 서버 환경 변수에만 두고 브라우저로 보내지 않는다.
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };
/** Gemini responseSchema (OpenAPI 부분집합) */
export type Schema = {
  type: 'OBJECT' | 'ARRAY' | 'STRING' | 'INTEGER' | 'NUMBER' | 'BOOLEAN';
  description?: string;
  enum?: string[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
};

export class AiError extends Error {}

export const aiEnabled = () => !!process.env.GEMINI_API_KEY;

/** 정해진 JSON 형식으로 답을 받는다. 키가 없거나 응답이 형식에 맞지 않으면 AiError를 던진다 */
export async function generateJson<T>(parts: Part[], schema: Schema, opts: { system?: string; temperature?: number } = {}): Promise<T> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError('AI 키(GEMINI_API_KEY)가 설정되지 않았어요.');
  // 앞 모델이 붐비거나(503) 응답이 없거나 한도를 넘으면 다음 모델로 넘어간다
  const models = (process.env.GEMINI_MODEL || 'gemini-3.8-flash,gemini-3.5-flash-lite').split(',').map(m => m.trim()).filter(Boolean);
  const body = JSON.stringify({
    ...(opts.system && { systemInstruction: { parts: [{ text: opts.system }] } }),
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: opts.temperature ?? 0.2 },
  });
  let res: Response | null = null, last = 0;
  for (const [i, model] of models.entries()) {
    try {
      res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body,
        // 뒤에 예비 모델이 있으면 빨리 넘기고, 마지막 모델은 오래 기다린다
        signal: AbortSignal.timeout(i < models.length - 1 ? 20_000 : 50_000),
      });
    } catch { res = null; last = 504; continue; }
    if (res.ok) break;
    last = res.status;
    if (![404, 429, 500, 503].includes(res.status)) break;
    res = null;
  }
  if (!res?.ok) {
    if (last === 429) throw new AiError('AI 무료 사용량을 다 썼어요. 잠시 후 다시 시도해 주세요.');
    if (last === 503 || last === 504 || last === 500) throw new AiError('AI 서버가 지금 붐벼요. 잠시 후 다시 시도해 주세요.');
    if (last === 404) throw new AiError('설정된 AI 모델을 쓸 수 없어요. GEMINI_MODEL을 확인해 주세요.');
    throw new AiError(`AI를 부르지 못했어요 (${last}).`);
  }
  const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AiError('AI 응답을 읽지 못했어요.');
  }
}

/** 업로드 파일 → inlineData. 화면에서 미리 줄여 보내므로 4MB를 넘으면 거절한다 */
export async function imagePart(file: File): Promise<Part> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new AiError('PNG·JPG·WebP 사진만 분석할 수 있어요.');
  if (file.size > 4 * 1024 * 1024) throw new AiError('사진이 너무 커요.');
  return { inlineData: { mimeType: file.type, data: Buffer.from(await file.arrayBuffer()).toString('base64') } };
}
