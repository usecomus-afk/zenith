export type SubscriptionTierId = 'standard' | 'plus' | 'pro' | 'boss';
export type ExtraQuestionPackId = 'pack_5' | 'pack_10';

export interface SubscriptionTierMeta {
  id: SubscriptionTierId;
  name: string;
  tagline: string;
  dailyLimit: number;
  priceLabel: string;
  features: string[];
  highlighted?: boolean;
}

export interface ExtraQuestionPackMeta {
  id: ExtraQuestionPackId;
  questions: number;
  name: string;
  priceLabel: string;
  description: string;
}

export interface ChatQuotaState {
  tierId: SubscriptionTierId;
  isBoss?: boolean;
  dailyUsed: number;
  dailyResetDate: string; // YYYY-MM-DD local
  extraCredits: number; // Persistent across days during subscription
  totalPurchasedCredits: number;
  updatedAt: number;
}

export const BOSS_TIER_META: SubscriptionTierMeta = {
  id: 'boss',
  name: 'BOSS',
  tagline: 'Tekil ayrıcalıklı yönetici profili',
  dailyLimit: Number.POSITIVE_INFINITY,
  priceLabel: 'Sınırsız',
  features: [
    'Sınırsız günlük ve aylık soru hakkı',
    'Tüm doğum haritası, canlı gökyüzü ve sinastri analizleri',
    'Paket ve kota sınırı yok'
  ]
};

export const SUBSCRIPTION_TIERS: SubscriptionTierMeta[] = [
  {
    id: 'standard',
    name: 'Standart',
    tagline: 'Günlük temel rehberlik',
    dailyLimit: 3,
    priceLabel: 'Ücretsiz / Standart',
    features: [
      'Günde 3 soru sorma hakkı',
      'Doğum haritası yorumlama',
      'Canlı gökyüzü yorumları',
      'İki kayıtlı harita uyumu'
    ]
  },
  {
    id: 'plus',
    name: 'Kozmik Plus',
    tagline: 'Daha derin günlük analiz',
    dailyLimit: 10,
    priceLabel: '₺149 / ay',
    highlighted: true,
    features: [
      'Günde 10 soru sorma hakkı',
      'Tüm transit & harita soruları',
      'Detaylı ilişki / uyum yorumu',
      'Ekstra soru paketleriyle uyumlu'
    ]
  },
  {
    id: 'pro',
    name: 'Zenith Pro',
    tagline: 'Yoğun kullanım için en üst paket',
    dailyLimit: 25,
    priceLabel: '₺299 / ay',
    features: [
      'Günde 25 soru sorma hakkı',
      'Öncelikli Gemini yanıtları',
      'Sınırsız sinastri kombinasyonu',
      'Ekstra soru paketleriyle uyumlu'
    ]
  }
];

export const EXTRA_QUESTION_PACKS: ExtraQuestionPackMeta[] = [
  {
    id: 'pack_5',
    questions: 5,
    name: '+5 Ekstra Soru',
    priceLabel: '₺49',
    description:
      'Günlük limitiniz dolduğunda devreye girer. Aktif aboneliğiniz boyunca sıfırlanmadan saklanır.'
  },
  {
    id: 'pack_10',
    questions: 10,
    name: '+10 Ekstra Soru',
    priceLabel: '₺89',
    description:
      'Daha avantajlı ek soru paketi. Aktif aboneliğiniz boyunca günlük haktan bağımsız olarak geçerlidir.'
  }
];

const LS_QUOTA_KEY = 'zenith_chat_quota_v1';
const LS_BOSS_KEY = 'zenith_boss_device_v1';

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isBossModeActive(state: ChatQuotaState): boolean {
  return Boolean(state.isBoss || state.tierId === 'boss');
}

export function getTierMeta(tierId: SubscriptionTierId): SubscriptionTierMeta {
  if (tierId === 'boss') return BOSS_TIER_META;
  return SUBSCRIPTION_TIERS.find((t) => t.id === tierId) || SUBSCRIPTION_TIERS[0];
}

export function loadChatQuotaState(): ChatQuotaState {
  const today = getTodayDateKey();
  let persistedBoss = false;
  try {
    persistedBoss = window.localStorage.getItem(LS_BOSS_KEY) === '1';
  } catch {
    persistedBoss = false;
  }

  const fallback: ChatQuotaState = {
    tierId: persistedBoss ? 'boss' : 'standard',
    isBoss: persistedBoss,
    dailyUsed: 0,
    dailyResetDate: today,
    extraCredits: 0,
    totalPurchasedCredits: 0,
    updatedAt: Date.now()
  };

  try {
    const raw = window.localStorage.getItem(LS_QUOTA_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ChatQuotaState>;
    const isBoss = persistedBoss || Boolean(parsed.isBoss) || parsed.tierId === 'boss';
    const tierId: SubscriptionTierId = isBoss
      ? 'boss'
      : parsed.tierId === 'plus' || parsed.tierId === 'pro'
        ? parsed.tierId
        : 'standard';
    const isNewDay = parsed.dailyResetDate !== today;
    return {
      tierId,
      isBoss,
      dailyUsed: isNewDay ? 0 : Math.max(0, Number(parsed.dailyUsed || 0)),
      dailyResetDate: today,
      // Extra question credits persist across days during the subscription!
      extraCredits: Math.max(0, Number(parsed.extraCredits || 0)),
      totalPurchasedCredits: Math.max(0, Number(parsed.totalPurchasedCredits || 0)),
      updatedAt: Number(parsed.updatedAt || Date.now())
    };
  } catch {
    return fallback;
  }
}

export function saveChatQuotaState(state: ChatQuotaState): ChatQuotaState {
  const next: ChatQuotaState = {
    ...state,
    dailyResetDate: getTodayDateKey(),
    updatedAt: Date.now()
  };
  try {
    window.localStorage.setItem(LS_QUOTA_KEY, JSON.stringify(next));
    if (isBossModeActive(next)) {
      window.localStorage.setItem(LS_BOSS_KEY, '1');
    } else {
      window.localStorage.removeItem(LS_BOSS_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function activateBossMode(state: ChatQuotaState): ChatQuotaState {
  return saveChatQuotaState({
    ...state,
    tierId: 'boss',
    isBoss: true
  });
}

export function deactivateBossMode(state: ChatQuotaState): ChatQuotaState {
  return saveChatQuotaState({
    ...state,
    tierId: 'standard',
    isBoss: false
  });
}

export function getQuotaSummary(state: ChatQuotaState): {
  tier: SubscriptionTierMeta;
  isBoss: boolean;
  dailyLimit: number;
  dailyUsed: number;
  dailyRemaining: number;
  extraCredits: number;
  totalAvailable: number;
  canAsk: boolean;
} {
  if (isBossModeActive(state)) {
    return {
      tier: BOSS_TIER_META,
      isBoss: true,
      dailyLimit: Number.POSITIVE_INFINITY,
      dailyUsed: state.dailyUsed,
      dailyRemaining: Number.POSITIVE_INFINITY,
      extraCredits: state.extraCredits,
      totalAvailable: Number.POSITIVE_INFINITY,
      canAsk: true
    };
  }

  const normalized =
    state.dailyResetDate !== getTodayDateKey()
      ? { ...state, dailyUsed: 0, dailyResetDate: getTodayDateKey() }
      : state;
  const tier = getTierMeta(normalized.tierId);
  const dailyRemaining = Math.max(0, tier.dailyLimit - normalized.dailyUsed);
  const totalAvailable = dailyRemaining + normalized.extraCredits;
  return {
    tier,
    isBoss: false,
    dailyLimit: tier.dailyLimit,
    dailyUsed: normalized.dailyUsed,
    dailyRemaining,
    extraCredits: normalized.extraCredits,
    totalAvailable,
    canAsk: totalAvailable > 0
  };
}

/**
 * Consumes 1 question credit:
 * 0. If Boss privileged profile is active, never consumes credits or hits limits.
 * 1. First uses daily quota (dailyUsed + 1).
 * 2. Only when daily quota is exhausted, consumes 1 from persistent extraCredits.
 */
export function consumeOneQuestionCredit(state: ChatQuotaState): {
  ok: boolean;
  usedSource: 'boss' | 'daily' | 'extra' | 'none';
  nextState: ChatQuotaState;
} {
  if (isBossModeActive(state)) {
    return {
      ok: true,
      usedSource: 'boss',
      nextState: state
    };
  }

  const today = getTodayDateKey();
  const base: ChatQuotaState =
    state.dailyResetDate !== today
      ? { ...state, dailyUsed: 0, dailyResetDate: today }
      : { ...state };
  const tier = getTierMeta(base.tierId);

  if (base.dailyUsed < tier.dailyLimit) {
    return {
      ok: true,
      usedSource: 'daily',
      nextState: saveChatQuotaState({
        ...base,
        dailyUsed: base.dailyUsed + 1
      })
    };
  }

  if (base.extraCredits > 0) {
    return {
      ok: true,
      usedSource: 'extra',
      nextState: saveChatQuotaState({
        ...base,
        extraCredits: base.extraCredits - 1
      })
    };
  }

  return {
    ok: false,
    usedSource: 'none',
    nextState: base
  };
}

export function changeSubscriptionTier(
  state: ChatQuotaState,
  newTierId: SubscriptionTierId
): ChatQuotaState {
  // Keeps extraCredits intact across tier changes within active subscription.
  return saveChatQuotaState({
    ...state,
    tierId: newTierId
  });
}

export function addExtraQuestionPack(
  state: ChatQuotaState,
  packId: ExtraQuestionPackId
): ChatQuotaState {
  const pack = EXTRA_QUESTION_PACKS.find((p) => p.id === packId);
  if (!pack) return state;
  return saveChatQuotaState({
    ...state,
    extraCredits: state.extraCredits + pack.questions,
    totalPurchasedCredits: state.totalPurchasedCredits + pack.questions
  });
}
