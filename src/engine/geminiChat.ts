import { ChartCalculationResult } from '../types/astrology';
import { SynastryReport } from './synastry';

export type ChatContextMode = 'natal' | 'live-sky' | 'synastry';

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode: ChatContextMode;
  createdAt: number;
  usedSource?: 'daily' | 'extra';
  isLocalFallback?: boolean;
}

const LS_CHAT_HISTORY_KEY = 'zenith_chat_history_v1';
const GEMINI_MODEL = 'gemini-4-hydrogen';

export function loadChatHistory(): ChatMessageItem[] {
  try {
    const raw = window.localStorage.getItem(LS_CHAT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-40) : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: ChatMessageItem[]): void {
  try {
    window.localStorage.setItem(LS_CHAT_HISTORY_KEY, JSON.stringify(messages.slice(-40)));
  } catch {
    // Ignore storage errors
  }
}

export function clearChatHistory(): void {
  try {
    window.localStorage.removeItem(LS_CHAT_HISTORY_KEY);
  } catch {
    // Ignore
  }
}

export function buildAstrologySystemContext(
  chart: ChartCalculationResult,
  mode: ChatContextMode,
  synastry?: SynastryReport | null
): string {
  const planetsSummary = chart.planets
    .map(
      (p) =>
        `${p.name}: ${p.fullFormatted} (${p.house}. Ev${p.isRetrograde ? ', Retro' : ''})`
    )
    .join('\n');

  const royalStars = chart.royalStars
    .filter((rs) => rs.conjunctions.length > 0)
    .map(
      (rs) =>
        `★ ${rs.name} (${rs.sign.name} ${rs.degreeFormatted}, ${rs.house}. Ev) — ${rs.conjunctions
          .map((c) => `${c.targetName} ile kavuşum (orb ${c.orbFormatted})`)
          .join(', ')}`
    )
    .join('\n');

  const liveTransits = chart.activeTransits
    .slice(0, 10)
    .map(
      (t) =>
        `Transit ${t.transitBody.name} (${t.transitBody.sign.name} ${t.transitBody.degreeFormatted}) ${t.glyph} Natal ${t.natalTarget.name} (orb ${t.orb.toFixed(2)}°)`
    )
    .join('\n');

  const modeInstruction =
    mode === 'natal'
      ? 'Odak: Kullanıcının doğum haritası yorumlama (karakter, potansiyel, ev temaları, açılar ve varsa Kraliyet Yıldızları).'
      : mode === 'live-sky'
        ? 'Odak: Güncel gökyüzü (canlı transitler) ile kullanıcının doğum haritasının etkileşimini anlaşılır ve pratik şekilde yorumla.'
        : 'Odak: Seçilen iki kayıtlı doğum haritası arasındaki uyum (sinastri), güçlü yönler, dikkat edilmesi gereken dinamikler ve iletişim önerileri.';

  const parts = [
    'Sen Zenith adlı astroloji uygulamasının sıcak, anlaşılır, sade Türkçe konuşan yapay zeka asistanısın.',
    'Karmaşık teknik terimleri son kullanıcının kolayca anlayacağı günlük dile çevir. Kısa paragraflar ve madde işaretleri kullan. Tıbbi, hukuki veya finansal kesin hüküm verme.',
    modeInstruction,
    '',
    `AKTİF DOĞUM HARİTASI: ${chart.input.fullName} (${chart.input.birthDate} ${chart.input.birthTime}, ${chart.input.location.name})`,
    `Yükselen (ASC): ${chart.angles.asc.fullFormatted} | Tepe Noktası (MC): ${chart.angles.mc.fullFormatted}`,
    planetsSummary,
    royalStars ? `\nKRALİYET YILDIZLARI:\n${royalStars}` : '',
    mode === 'live-sky'
      ? `\nGÜNCEL GÖKYÜZÜ TRANSİTLERİ:\n${liveTransits || 'Şu an 2° orb içinde dar transit bulunmuyor; genel ev akışı etkin.'}`
      : '',
    mode === 'synastry' && synastry ? `\n${synastry.promptContext}` : ''
  ];

  return parts.filter(Boolean).join('\n');
}

function buildHelpfulOfflineErrorNotice(
  mode: ChatContextMode,
  chart: ChartCalculationResult,
  synastry?: SynastryReport | null
): string {
  const sun = chart.planets.find((p) => p.id === 'sun');
  const moon = chart.planets.find((p) => p.id === 'moon');
  if (mode === 'synastry' && synastry) {
    return (
      `Canlı Gemini sunucu bağlantısı henüz yapılandırılmadığı için gerçek harita hesaplamasına dayalı kısa özet:\n\n` +
      `• **Genel Uyum:** ${synastry.personA.fullName} ve ${synastry.personB.fullName} için uyum skoru **%${synastry.harmonyScore}** (${synastry.harmoniousCount} uyumlu, ${synastry.challengingCount} zorlayıcı açı).\n` +
      (synastry.topAspects[0]
        ? `• **En Güçlü Açı:** ${synastry.personA.fullName} ${synastry.topAspects[0].bodyAName} ${synastry.topAspects[0].aspectGlyph} ${synastry.personB.fullName} ${synastry.topAspects[0].bodyBName} (${synastry.topAspects[0].orbFormatted} orb).\n`
        : '') +
      `\n*Not: Detaylı sohbet yanıtları için sunucu tarafında Gemini API proxy bağlantısı aktif edildiğinde tüm sorularınız doğrudan **${GEMINI_MODEL}** ile yanıtlanır.*`
    );
  }
  if (mode === 'live-sky') {
    const top = chart.activeTransits[0];
    return (
      `Canlı Gemini sunucu bağlantısı henüz yapılandırılmadığı için gerçek transit verilerine dayalı kısa özet:\n\n` +
      (top
        ? `• **Öne Çıkan Transit:** Gökyüzündeki **${top.transitBody.name}**, doğum haritanızdaki **${top.natalTarget.name}** noktasına **${top.typeName}** (${top.orb.toFixed(2)}° orb) yapıyor.\n`
        : `• Bugün doğum haritanıza dar orblu sert bir transit baskısı görünmüyor.\n`) +
      `• **Harita Sahibi:** ${chart.input.fullName} (Güneş ${sun?.sign.name}, Ay ${moon?.sign.name}).\n` +
      `\n*Not: Canlı **${GEMINI_MODEL}** yanıtları için \`VITE_GEMINI_PROXY_URL\` veya \`VITE_GEMINI_API_KEY\` ortam değişkenini yapılandırın.*`
    );
  }
  return (
    `Canlı Gemini sunucu bağlantısı henüz yapılandırılmadığı için gerçek doğum haritanızdan kısa özet:\n\n` +
    `• **Güneş:** ${sun?.fullFormatted} (${sun?.house}. Ev)\n` +
    `• **Ay:** ${moon?.fullFormatted} (${moon?.house}. Ev)\n` +
    `• **Yükselen:** ${chart.angles.asc.fullFormatted}\n` +
    `\n*Not: Canlı **${GEMINI_MODEL}** yanıtları için \`VITE_GEMINI_PROXY_URL\` veya \`VITE_GEMINI_API_KEY\` ortam değişkenini yapılandırın.*`
  );
}

export interface AskGeminiResult {
  text: string;
  isLocalFallback: boolean;
  errorMessage?: string;
}

/**
 * Calls Gemini via a secure backend proxy (preferred for commercial App Store builds)
 * or direct official Gemini Interactions REST API if VITE_GEMINI_API_KEY is supplied in dev.
 */
export async function askZenithGemini(params: {
  question: string;
  mode: ChatContextMode;
  chart: ChartCalculationResult;
  synastry?: SynastryReport | null;
  history: ChatMessageItem[];
}): Promise<AskGeminiResult> {
  const { question, mode, chart, synastry, history } = params;
  const systemInstruction = buildAstrologySystemContext(chart, mode, synastry);

  const proxyUrl = (import.meta.env.VITE_GEMINI_PROXY_URL as string | undefined)?.trim();
  const apiKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim();

  // 1. Preferred commercial architecture: server-side proxy (never leaks API key in app binary)
  if (proxyUrl) {
    try {
      const res = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: GEMINI_MODEL,
          systemInstruction,
          question,
          mode,
          history: history.slice(-8).map((m) => ({ role: m.role, text: m.text }))
        })
      });
      if (!res.ok) {
        throw new Error(`Sunucu yanıt hatası (${res.status})`);
      }
      const data = (await res.json()) as { text?: string; output_text?: string };
      const replyText = (data.text || data.output_text || '').trim();
      if (!replyText) {
        throw new Error('Boş yanıt döndü.');
      }
      return { text: replyText, isLocalFallback: false };
    } catch (err) {
      return {
        text: buildHelpfulOfflineErrorNotice(mode, chart, synastry),
        isLocalFallback: true,
        errorMessage: err instanceof Error ? err.message : 'Bağlantı hatası'
      };
    }
  }

  // 2. Direct dev/preview call when VITE_GEMINI_API_KEY is configured in .env (not hardcoded)
  if (apiKey) {
    try {
      const recentDialogue = history
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Kullanıcı' : 'Zenith'}: ${m.text}`)
        .join('\n');

      const inputPayload = recentDialogue
        ? `${recentDialogue}\nKullanıcı: ${question}`
        : question;

      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/interactions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            model: GEMINI_MODEL,
            system_instruction: systemInstruction,
            input: inputPayload,
            store: false
          })
        }
      );

      if (!res.ok) {
        throw new Error(`Gemini API hatası (${res.status})`);
      }

      const data = (await res.json()) as {
        output_text?: string;
        outputs?: Array<{ text?: string; content?: Array<{ text?: string }> }>;
      };

      const extracted =
        data.output_text ||
        data.outputs?.[data.outputs.length - 1]?.text ||
        data.outputs?.[data.outputs.length - 1]?.content?.[0]?.text ||
        '';

      if (!extracted.trim()) {
        throw new Error('Gemini boş yanıt döndü.');
      }

      return { text: extracted.trim(), isLocalFallback: false };
    } catch (err) {
      return {
        text: buildHelpfulOfflineErrorNotice(mode, chart, synastry),
        isLocalFallback: true,
        errorMessage: err instanceof Error ? err.message : 'Bağlantı hatası'
      };
    }
  }

  // 3. No live proxy/API key configured yet — return real chart summary & transparent setup notice
  return {
    text: buildHelpfulOfflineErrorNotice(mode, chart, synastry),
    isLocalFallback: true
  };
}
