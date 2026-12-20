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
  promptContext: string;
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
            orbFormatted: `${orb.toFixed(1)}°`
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
    promptContext
  };
}
