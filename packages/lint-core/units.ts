export interface UnitDef {
  id: string;
  name: string;
  nameZh: string;
  shortName: string;
  color: string;
  accentColor: string;
  order: number;
  logoFile: string;
}

export interface CharacterDef {
  id: string;
  /** Numeric character code used in ShinyColors story IDs (e.g. '01' for Mano) */
  gameCode: string;
  unitId: string;
  nameJp: string;
  nameZh: string;
  /** Aliases seen in legacy upstream folders or manifests */
  aliases: readonly string[];
  color: string;
  order: number;
  portraitFile: string;
}

export const OFFICIAL_UNITS: readonly UnitDef[] = [
  {
    id: 'illumination_stars',
    name: 'illumination STARS',
    nameZh: 'illumination STARS',
    shortName: '光星',
    color: '#F5B82E',
    accentColor: '#FFF3C4',
    order: 1,
    logoFile: 'unit_illumination_stars.webp',
  },
  {
    id: 'lantica',
    name: "L'Antica",
    nameZh: "L'Antica",
    shortName: '恋钟组',
    color: '#7B3FA0',
    accentColor: '#EFE4F8',
    order: 2,
    logoFile: 'unit_lantica.webp',
  },
  {
    id: 'houkago_climax_girls',
    name: '放課後クライマックスガールズ',
    nameZh: '放课后Climax Girls',
    shortName: '放课后',
    color: '#F26B21',
    accentColor: '#FFE8D8',
    order: 3,
    logoFile: 'unit_houkago_climax_girls.webp',
  },
  {
    id: 'alstroemeria',
    name: 'ALSTROEMERIA',
    nameZh: 'ALSTROEMERIA',
    shortName: '甜花组',
    color: '#E73C7E',
    accentColor: '#FCE1EC',
    order: 4,
    logoFile: 'unit_alstroemeria.webp',
  },
  {
    id: 'straylight',
    name: 'Straylight',
    nameZh: 'Straylight',
    shortName: '迷光',
    color: '#D62839',
    accentColor: '#FDE2E4',
    order: 5,
    logoFile: 'unit_straylight.webp',
  },
  {
    id: 'noctchill',
    name: 'noctchill',
    nameZh: 'noctchill',
    shortName: '夜光',
    color: '#2B8CBE',
    accentColor: '#DCF1FB',
    order: 6,
    logoFile: 'unit_noctchill.webp',
  },
  {
    id: 'shhis',
    name: 'SHHis',
    nameZh: 'SHHis',
    shortName: 'SHHis',
    color: '#2E9E72',
    accentColor: '#DCF5EB',
    order: 7,
    logoFile: 'unit_shhis.webp',
  },
  {
    id: 'cometik',
    name: 'CoMETIK',
    nameZh: 'CoMETIK',
    shortName: '彗星',
    color: '#4B4453',
    accentColor: '#E9E6EE',
    order: 8,
    logoFile: 'unit_cometik.webp',
  },
  {
    id: 'other',
    name: '283 Production / Other',
    nameZh: '283事务所 / 联动与其他',
    shortName: '283/其他',
    color: '#0EA5E9',
    accentColor: '#E0F2FE',
    order: 9,
    logoFile: 'unit_283.webp',
  },
];

export const OFFICIAL_CHARACTERS: readonly CharacterDef[] = [
  // illumination STARS
  { id: 'mano', gameCode: '01', unitId: 'illumination_stars', nameJp: '櫻木真乃', nameZh: '樱木真乃', aliases: ['桜木真乃', '真乃'], color: '#FFBAD6', order: 1, portraitFile: 'idol_01_mano.webp' },
  { id: 'hiori', gameCode: '02', unitId: 'illumination_stars', nameJp: '風野灯織', nameZh: '风野灯织', aliases: ['风野灯织', '灯織', '灯织'], color: '#144384', order: 2, portraitFile: 'idol_02_hiori.webp' },
  { id: 'meguru', gameCode: '03', unitId: 'illumination_stars', nameJp: '八宮めぐる', nameZh: '八宫巡', aliases: ['八宫めぐる', 'めぐる', '巡'], color: '#FFE012', order: 3, portraitFile: 'idol_03_meguru.webp' },
  // L'Antica
  { id: 'kogane', gameCode: '04', unitId: 'lantica', nameJp: '月岡恋鐘', nameZh: '月冈恋钟', aliases: ['恋鐘', '恋钟'], color: '#F84CAD', order: 4, portraitFile: 'idol_04_kogane.webp' },
  { id: 'mamimi', gameCode: '05', unitId: 'lantica', nameJp: '田中摩美々', nameZh: '田中摩美美', aliases: ['田中摩美美', '摩美々', '摩美美'], color: '#A846FB', order: 5, portraitFile: 'idol_05_mamimi.webp' },
  { id: 'sakuya', gameCode: '06', unitId: 'lantica', nameJp: '白瀬咲耶', nameZh: '白濑咲耶', aliases: ['白濑咲耶', '咲耶'], color: '#006047', order: 6, portraitFile: 'idol_06_sakuya.webp' },
  { id: 'yuika', gameCode: '07', unitId: 'lantica', nameJp: '三峰結華', nameZh: '三峰结华', aliases: ['三峰结华', '結華', '结华'], color: '#3B91C4', order: 7, portraitFile: 'idol_07_yuika.webp' },
  { id: 'kiriko', gameCode: '08', unitId: 'lantica', nameJp: '幽谷霧子', nameZh: '幽谷雾子', aliases: ['幽谷雾子', '霧子', '雾子'], color: '#D9F2FF', order: 8, portraitFile: 'idol_08_kiriko.webp' },
  // 放課後クライマックスガールズ
  { id: 'kaho', gameCode: '09', unitId: 'houkago_climax_girls', nameJp: '小宮果穂', nameZh: '小宫果穗', aliases: ['小宫果穗', '果穂', '果穗'], color: '#E5461C', order: 9, portraitFile: 'idol_09_kaho.webp' },
  { id: 'chiyoko', gameCode: '10', unitId: 'houkago_climax_girls', nameJp: '園田智代子', nameZh: '园田智代子', aliases: ['园田智代子', '智代子'], color: '#F93B90', order: 10, portraitFile: 'idol_10_chiyoko.webp' },
  { id: 'juri', gameCode: '11', unitId: 'houkago_climax_girls', nameJp: '西城樹里', nameZh: '西城树里', aliases: ['西城树里', '樹里', '树里'], color: '#FFC602', order: 11, portraitFile: 'idol_11_juri.webp' },
  { id: 'rinze', gameCode: '12', unitId: 'houkago_climax_girls', nameJp: '杜野凛世', nameZh: '杜野凛世', aliases: ['凛世'], color: '#89C3EB', order: 12, portraitFile: 'idol_12_rinze.webp' },
  { id: 'natsuha', gameCode: '13', unitId: 'houkago_climax_girls', nameJp: '有栖川夏葉', nameZh: '有栖川夏叶', aliases: ['有栖川夏叶', '夏葉', '夏叶'], color: '#90E667', order: 13, portraitFile: 'idol_13_natsuha.webp' },
  // ALSTROEMERIA
  { id: 'amana', gameCode: '14', unitId: 'alstroemeria', nameJp: '大崎甘奈', nameZh: '大崎甘奈', aliases: ['甘奈'], color: '#F54275', order: 14, portraitFile: 'idol_14_amana.webp' },
  { id: 'tenka', gameCode: '15', unitId: 'alstroemeria', nameJp: '大崎甜花', nameZh: '大崎甜花', aliases: ['甜花'], color: '#E75BEC', order: 15, portraitFile: 'idol_15_tenka.webp' },
  { id: 'chiyuki', gameCode: '16', unitId: 'alstroemeria', nameJp: '桑山千雪', nameZh: '桑山千雪', aliases: ['千雪'], color: '#FBF0E6', order: 16, portraitFile: 'idol_16_chiyuki.webp' },
  // Straylight
  { id: 'asahi', gameCode: '17', unitId: 'straylight', nameJp: '芹沢あさひ', nameZh: '芹泽朝日', aliases: ['芹泽朝日', 'あさひ', '朝日'], color: '#F30100', order: 17, portraitFile: 'idol_17_asahi.webp' },
  { id: 'fuyuko', gameCode: '18', unitId: 'straylight', nameJp: '黛冬優子', nameZh: '黛冬优子', aliases: ['黛冬优子', '冬優子', '冬优子'], color: '#5CE626', order: 18, portraitFile: 'idol_18_fuyuko.webp' },
  { id: 'mei', gameCode: '19', unitId: 'straylight', nameJp: '和泉愛依', nameZh: '和泉爱依', aliases: ['和泉爱依', '愛依', '爱依'], color: '#FF00FF', order: 19, portraitFile: 'idol_19_mei.webp' },
  // noctchill
  { id: 'toru', gameCode: '20', unitId: 'noctchill', nameJp: '浅倉透', nameZh: '浅仓透', aliases: ['浅仓透', '透'], color: '#50D0D0', order: 20, portraitFile: 'idol_20_toru.webp' },
  { id: 'madoka', gameCode: '21', unitId: 'noctchill', nameJp: '樋口円香', nameZh: '樋口圆香', aliases: ['樋口圆香', '円香', '圆香'], color: '#BE1E3E', order: 21, portraitFile: 'idol_21_madoka.webp' },
  { id: 'koito', gameCode: '22', unitId: 'noctchill', nameJp: '福丸小糸', nameZh: '福丸小糸', aliases: ['小糸'], color: '#7967C3', order: 22, portraitFile: 'idol_22_koito.webp' },
  { id: 'hinana', gameCode: '23', unitId: 'noctchill', nameJp: '市川雛菜', nameZh: '市川雏菜', aliases: ['市川雏菜', '雛菜', '雏菜'], color: '#FFC639', order: 23, portraitFile: 'idol_23_hinana.webp' },
  // SHHis
  { id: 'nichika', gameCode: '24', unitId: 'shhis', nameJp: '七草にちか', nameZh: '七草日花', aliases: ['七草日花', 'にちか', '日花'], color: '#A5CFB6', order: 24, portraitFile: 'idol_24_nichika.webp' },
  { id: 'mikoto', gameCode: '25', unitId: 'shhis', nameJp: '緋田美琴', nameZh: '绯田美琴', aliases: ['绯田美琴', '美琴'], color: '#760E10', order: 25, portraitFile: 'idol_25_mikoto.webp' },
  // CoMETIK
  { id: 'luca', gameCode: '26', unitId: 'cometik', nameJp: '斑鳩ルカ', nameZh: '斑鸠路加', aliases: ['斑鸠路加', '斑鸠卢卡', 'ルカ', '路加'], color: '#24130D', order: 26, portraitFile: 'idol_26_luca.webp' },
  { id: 'hana', gameCode: '27', unitId: 'cometik', nameJp: '鈴木羽那', nameZh: '铃木羽那', aliases: ['铃木羽那', '羽那'], color: '#E0B5D3', order: 27, portraitFile: 'idol_27_hana.webp' },
  { id: 'haruki', gameCode: '28', unitId: 'cometik', nameJp: '郁田はるき', nameZh: '郁田春希', aliases: ['郁田春希', 'はるき', '春希'], color: '#EAD7A4', order: 28, portraitFile: 'idol_28_haruki.webp' },
  // 283 Staff & Collab
  { id: 'hazuki', gameCode: '91', unitId: 'other', nameJp: '七草はづき', nameZh: '七草叶月', aliases: ['七草叶月', 'はづき', '叶月'], color: '#4ADE80', order: 29, portraitFile: 'idol_91_hazuki.webp' },
  { id: 'shacho', gameCode: '92', unitId: 'other', nameJp: '天井努', nameZh: '天井努（社长）', aliases: ['社長', '社长', '天井社長', '天井社长', '天井'], color: '#64748B', order: 30, portraitFile: 'idol_92_shacho.webp' },
  { id: 'ruby', gameCode: '801', unitId: 'other', nameJp: 'ルビー', nameZh: '露比', aliases: ['露比'], color: '#F472B6', order: 31, portraitFile: 'idol_801_ruby.webp' },
  { id: 'kana', gameCode: '802', unitId: 'other', nameJp: '有馬かな', nameZh: '有马加奈', aliases: ['有马加奈'], color: '#EF4444', order: 32, portraitFile: 'idol_802_kana.webp' },
  { id: 'memcho', gameCode: '803', unitId: 'other', nameJp: 'MEMちょ', nameZh: 'MEM啾', aliases: ['MEM啾'], color: '#FACC15', order: 33, portraitFile: 'idol_803_memcho.webp' },
  { id: 'akane', gameCode: '804', unitId: 'other', nameJp: '黒川あかね', nameZh: '黑川茜', aliases: ['黑川茜'], color: '#6366F1', order: 34, portraitFile: 'idol_804_akane.webp' },
];

export function findCharacterByAnyName(raw: string | null | undefined): CharacterDef | null {
  if (!raw) return null;
  const clean = raw.trim().replace(/\s+/g, '');
  if (!clean) return null;
  for (const ch of OFFICIAL_CHARACTERS) {
    if (
      ch.nameJp === clean ||
      ch.nameZh === clean ||
      ch.id === clean.toLowerCase() ||
      ch.aliases.some((a) => a === clean)
    ) {
      return ch;
    }
  }
  return null;
}

export function findCharacterByGameCode(code: string | null | undefined): CharacterDef | null {
  if (!code) return null;
  const norm = code.trim().replace(/^0+(?=\d{2}$)/, '');
  return OFFICIAL_CHARACTERS.find((c) => c.gameCode === norm || c.gameCode === code.trim()) ?? null;
}

export function normalizeUnitId(rawUnit: string | null | undefined): string {
  if (!rawUnit) return 'other';
  const s = rawUnit.trim().toLowerCase().replace(/[′’'`\s_-]/g, '');
  if (s.includes('illumination')) return 'illumination_stars';
  if (s.includes('lantica')) return 'lantica';
  if (s.includes('climax') || s.includes('放課後') || s.includes('放课后')) return 'houkago_climax_girls';
  if (s.includes('alstroemeria')) return 'alstroemeria';
  if (s.includes('straylight')) return 'straylight';
  if (s.includes('noctchill')) return 'noctchill';
  if (s.includes('shhis')) return 'shhis';
  if (s.includes('cometik')) return 'cometik';
  return 'other';
}
