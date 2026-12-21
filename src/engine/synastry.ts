import { BirthInput, ChartCalculationResult } from '../types/astrology';
import { calculateFullChart, MAJOR_ASPECT_DEFS, shortestAngularDistance } from './ephemeris';

export interface SynastryAspectItem {
  bodyAName: string;
  bodyAGlyph: string;
  bodyBName: string;
  bodyBGlyph: string;
  aspectName: string;
  aspectGlyph: string;
  nature: 'harmonious' | 'challenging' | 'neutral';
  orb: number;
  orbFormatted: string;
  explanation: string;
}

export interface SynastryCategoryScore {
  label: string;
  score: number;
  summary: string;
}

export interface SynastryReport {
  personA: BirthInput;
  personB: BirthInput;
  chartA: ChartCalculationResult;
  chartB: ChartCalculationResult;
  harmonyScore: number; // 0..100
  harmoniousCount: number;
  challengingCount: number;
  neutralCount: number;
  topAspects: SynastryAspectItem[];
  elementSummary: string;
  categoryScores: SynastryCategoryScore[];
  strengths: string[];
  challenges: string[];
  overviewNarrative: string;
  promptContext: string;
}

function describeSynastryAspect(
  nameA: string,
  nameB: string,
  aspectType: string,
  personAName: string,
  personBName: string
): string {
  const pair = `${nameA}–${nameB}`;
  const isHarm = aspectType === 'trine' || aspectType === 'sextile';
  const isConj = aspectType === 'conjunction';
  if (pair.includes('Güneş') && pair.includes('Ay')) {
    return isHarm || isConj
      ? 'Bilinçli kimlik ile duygusal ihtiyaçlar arasında güçlü bir doğal çekim ve anlaşılma hissi yaratır.'
      : 'Duygusal ritimler ve ifade biçimleri zaman zaman farklılaşabilir; karşılıklı alan tanımak bağı güçlendirir.';
  }
  if (pair.includes('Venüs') && pair.includes('Mars')) {
    return isHarm || isConj
      ? 'İlişkiye yüksek romantik çekim, sıcaklık ve canlı bir fiziksel/duygusal dinamizm katar.'
      : 'Tutku ve çekim güçlüdür; sabırsızlık veya farklı tempo beklentileri konuşularak dengelenmelidir.';
  }
  if (pair.includes('Merkür')) {
    return isHarm || isConj
      ? 'Zihinsel uyum, sohbet akışı ve fikir alışverişi kolay ve besleyicidir.'
      : 'İletişimde yanlış anlaşılmalara açık noktalar olabilir; net ve sakin ifade önemlidir.';
  }
  if (pair.includes('Satürn')) {
    return isHarm || isConj
      ? 'İlişkiye ciddiyet, güven duygusu ve uzun vadeli istikrar kazandırır.'
      : 'Sorumluluk ve beklentiler konusunda zaman zaman mesafe veya test hissi verebilir.';
  }
  if (pair.includes('Jüpiter')) {
    return isHarm || isConj
      ? 'Birlikte büyüme, iyimserlik, destek ve ortak vizyon enerjisi taşır.'
      : 'Abartılı beklentiler veya aşırı iyimserlik yerine gerçekçi sınırlar belirlemek faydalıdır.';
  }
  if (pair.includes('Ay') && pair.includes('Venüs')) {
    return isHarm || isConj
      ? 'Şefkat, zarafet ve duygusal huzur veren çok destekleyici bir bağ kurar.'
      : 'Duygusal beklenti ile sevgi dili arasında küçük uyumlanmalar gerekebilir.';
  }
  if (isConj) {
    return `${personAName} ve ${personBName} arasında bu iki tema yoğun biçimde birleşerek dikkat çekici bir etki oluşturur.`;
  }
  return isHarm
    ? 'İki harita arasında doğal bir destek, kolaylık ve akıcı enerji alışverişi sağlar.'
    : 'İlişkide büyüme ve farkındalık getiren, karşılıklı esneklik isteyen dinamik bir açıdır.';
}

const SYNASTRY_ORB_MAX = 6.0;

/**
 * Calculates real inter-chart synastry (compatibility) aspects between two birth charts.
 */
export function computeSynastryReport(
  personA: BirthInput,
  personB: BirthInput,
  transitDate: Date = new Date()
): SynastryReport {
  const chartA = calculateFullChart(personA, transitDate);
  const chartB = calculateFullChart(personB, transitDate);

  const keyBodiesA = [
    ...chartA.planets.filter((p) =>
      ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(p.id)
    ).map((p) => ({ id: p.id, name: p.name, glyph: p.glyph, longitude: p.longitude })),
    { id: 'asc', name: 'Yükselen', glyph: 'ASC', longitude: chartA.angles.asc.longitude }
  ];

  const keyBodiesB = [
    ...chartB.planets.filter((p) =>
      ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(p.id)
    ).map((p) => ({ id: p.id, name: p.name, glyph: p.glyph, longitude: p.longitude })),
    { id: 'asc', name: 'Yükselen', glyph: 'ASC', longitude: chartB.angles.asc.longitude }
  ];

  const aspects: SynastryAspectItem[] = [];
  let harmoniousCount = 0;
  let challengingCount = 0;
  let neutralCount = 0;

  for (const a of keyBodiesA) {
    for (const b of keyBodiesB) {
      const dist = shortestAngularDistance(a.longitude, b.longitude);
      for (const def of MAJOR_ASPECT_DEFS) {
        const orb = Math.abs(dist - def.exactAngle);
        if (orb <= SYNASTRY_ORB_MAX) {
          const nature: SynastryAspectItem['nature'] =
            def.type === 'trine' || def.type === 'sextile'
              ? 'harmonious'
              : def.type === 'square' || def.type === 'opposition'
                ? 'challenging'
                : 'neutral';

          if (nature === 'harmonious') harmoniousCount++;
          else if (nature === 'challenging') challengingCount++;
          else neutralCount++;

          aspects.push({
            bodyAName: a.name,
            bodyAGlyph: a.glyph,
            bodyBName: b.name,
            bodyBGlyph: b.glyph,
            aspectName: def.typeName,
            aspectGlyph: def.glyph,
            nature,
            orb,
            orbFormatted: `${orb.toFixed(1)}°`,
            explanation: describeSynastryAspect(
              a.name,
              b.name,
              def.type,
              personA.fullName,
              personB.fullName
            )
          });
          break;
        }
      }
    }
  }

  aspects.sort((x, y) => x.orb - y.orb);
  const total = Math.max(1, harmoniousCount + challengingCount + neutralCount);
  const rawScore =
    58 +
    ((harmoniousCount * 2.2 + neutralCount * 1.1 - challengingCount * 1.35) / total) * 28;
  const harmonyScore = Math.max(25, Math.min(98, Math.round(rawScore)));

  const sunA = chartA.planets.find((p) => p.id === 'sun')!;
  const moonA = chartA.planets.find((p) => p.id === 'moon')!;
  const venusA = chartA.planets.find((p) => p.id === 'venus')!;
  const marsA = chartA.planets.find((p) => p.id === 'mars')!;

  const sunB = chartB.planets.find((p) => p.id === 'sun')!;
  const moonB = chartB.planets.find((p) => p.id === 'moon')!;
  const venusB = chartB.planets.find((p) => p.id === 'venus')!;
  const marsB = chartB.planets.find((p) => p.id === 'mars')!;

  const elementSummary = `${personA.fullName}: Ateş %${chartA.elementCounts.fire.percentage}, Toprak %${chartA.elementCounts.earth.percentage}, Hava %${chartA.elementCounts.air.percentage}, Su %${chartA.elementCounts.water.percentage} | ${personB.fullName}: Ateş %${chartB.elementCounts.fire.percentage}, Toprak %${chartB.elementCounts.earth.percentage}, Hava %${chartB.elementCounts.air.percentage}, Su %${chartB.elementCounts.water.percentage}`;

  const topAspects = aspects.slice(0, 12);

  const computeCategoryScore = (filterNames: string[], base: number): number => {
    const matched = aspects.filter(
      (x) => filterNames.includes(x.bodyAName) || filterNames.includes(x.bodyBName)
    );
    if (matched.length === 0) return base;
    let delta = 0;
    for (const m of matched) {
      if (m.nature === 'harmonious') delta += 7;
      else if (m.nature === 'neutral') delta += 4;
      else delta -= 4.5;
    }
    return Math.max(30, Math.min(98, Math.round(base + delta)));
  };

  const emotionScore = computeCategoryScore(['Ay', 'Venüs', 'Güneş'], 66);
  const communicationScore = computeCategoryScore(['Merkür'], 64);
  const attractionScore = computeCategoryScore(['Venüs', 'Mars'], 65);
  const stabilityScore = computeCategoryScore(['Satürn', 'Jüpiter'], 63);

  const categoryScores: SynastryCategoryScore[] = [
    {
      label: 'Duygusal Bağ',
      score: emotionScore,
      summary:
        emotionScore >= 75
          ? 'Birbirinizin duygusal ritmine uyum sağlamakta oldukça güçlü bir akış var.'
          : emotionScore >= 60
            ? 'Duygusal bağ canlı; açık iletişim karşılıklı anlayışı daha da derinleştirir.'
            : 'Farklı duygusal ihtiyaçlar karşılıklı sabır ve alan tanıma gerektiriyor.'
    },
    {
      label: 'İletişim & Zihin',
      score: communicationScore,
      summary:
        communicationScore >= 75
          ? 'Fikir alışverişi, sohbet ve birbirini anlama hızı oldukça akıcı.'
          : communicationScore >= 60
            ? 'Günlük iletişim dengeli; önemli kararlarda netlik fayda sağlar.'
            : 'İletişimde farklı bakış açıları olduğu için sakin dinleme ön planda olmalı.'
    },
    {
      label: 'Çekim & Enerji',
      score: attractionScore,
      summary:
        attractionScore >= 75
          ? 'İlişkide güçlü bir çekim, canlılık ve ortak motivasyon öne çıkıyor.'
          : attractionScore >= 60
            ? 'Sıcak ve dengeli bir enerji paylaşımı mevcut.'
            : 'Enerji tempoları farklılaşabildiğinden ortak ritim bulmak önemli.'
    },
    {
      label: 'Uzun Vadeli İstikrar',
      score: stabilityScore,
      summary:
        stabilityScore >= 75
          ? 'Güven, destek ve birlikte büyüme potansiyeli oldukça yüksek.'
          : stabilityScore >= 60
            ? 'Ortak hedefler netleştirildikçe istikrar daha da güçlenir.'
            : 'Sorumluluk paylaşımı ve esneklik uzun vadeli dengeyi korur.'
    }
  ];

  const strengths = topAspects
    .filter((x) => x.nature === 'harmonious' || x.nature === 'neutral')
    .slice(0, 4)
    .map(
      (x) =>
        `${personA.fullName} ${x.bodyAName} ${x.aspectGlyph} ${personB.fullName} ${x.bodyBName} (${x.orbFormatted}): ${x.explanation}`
    );

  const challenges = topAspects
    .filter((x) => x.nature === 'challenging')
    .slice(0, 3)
    .map(
      (x) =>
        `${personA.fullName} ${x.bodyAName} ${x.aspectGlyph} ${personB.fullName} ${x.bodyBName} (${x.orbFormatted}): ${x.explanation}`
    );

  const overviewNarrative =
    `${personA.fullName} (Güneş ${sunA.sign.name}, Ay ${moonA.sign.name}, Yükselen ${chartA.angles.asc.sign.name}) ile ` +
    `${personB.fullName} (Güneş ${sunB.sign.name}, Ay ${moonB.sign.name}, Yükselen ${chartB.angles.asc.sign.name}) arasındaki sinastri analizinde ` +
    `genel uyum **%${harmonyScore}** olarak hesaplandı (${harmoniousCount} uyumlu, ${neutralCount} kavuşum, ${challengingCount} dinamik açı).`;

  const aspectsLines = topAspects
    .map(
      (item) =>
        `- ${personA.fullName} ${item.bodyAName} ${item.aspectGlyph} ${item.aspectName} ${personB.fullName} ${item.bodyBName} (orb ${item.orbFormatted})`
    )
    .join('\n');

  const promptContext = [
    `SİNASTRİ (İKİ HARİTA UYUMU) VERİSİ:`,
    `1. Kişi: ${personA.fullName} (${personA.birthDate} ${personA.birthTime}, ${personA.location.name})`,
    `   Güneş: ${sunA.fullFormatted} (${sunA.house}. Ev) | Ay: ${moonA.fullFormatted} (${moonA.house}. Ev) | Yükselen: ${chartA.angles.asc.fullFormatted} | Venüs: ${venusA.fullFormatted} | Mars: ${marsA.fullFormatted}`,
    `2. Kişi: ${personB.fullName} (${personB.birthDate} ${personB.birthTime}, ${personB.location.name})`,
    `   Güneş: ${sunB.fullFormatted} (${sunB.house}. Ev) | Ay: ${moonB.fullFormatted} (${moonB.house}. Ev) | Yükselen: ${chartB.angles.asc.fullFormatted} | Venüs: ${venusB.fullFormatted} | Mars: ${marsB.fullFormatted}`,
    `Genel Uyum Skoru: %${harmonyScore} (Uyumlu açı: ${harmoniousCount}, Zorlayıcı açı: ${challengingCount}, Kavuşum: ${neutralCount})`,
    `Element Dağılımı: ${elementSummary}`,
    `Öne Çıkan Sinastri Açıları:`,
    aspectsLines || '- 6° orb içinde majör açı tespit edilmedi.'
  ].join('\n');

  return {
    personA,
    personB,
    chartA,
    chartB,
    harmonyScore,
    harmoniousCount,
    challengingCount,
    neutralCount,
    topAspects,
    elementSummary,
    categoryScores,
    strengths,
    challenges,
    overviewNarrative,
    promptContext
  };
}
