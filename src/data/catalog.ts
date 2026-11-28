export const rarityNames = ['ノーマル', 'レア', '激レア', '伝説'] as const
export type Rarity = 0 | 1 | 2 | 3
export const phases = {
  roll: 'サイコロの前', event: '到着イベント中', battle: 'バトル中', anytime: '冒険中',
} as const
export type Effect = 'dice' | 'fixed' | 'boost' | 'guard' | 'double' | 'reroll' | 'mission' |
  'coins' | 'keys' | 'attack' | 'defend' | 'heal' | 'train' | 'chest' | 'gauge' | 'snack' | 'transfer' | 'turnback'
type CardRow = [name: string, effect: Effect, power: number, rarity: Rarity]
const cardRows: CardRow[] = [
  ['特急カード','dice',2,1], ['のんびりカード','fixed',1,0], ['おまもりカード','guard',1,0],
  ['超特急カード','dice',3,2], ['ぴったりカード','fixed',0,2], ['三つ星きっぷ','fixed',3,0],
  ['四つ葉きっぷ','fixed',4,1], ['五色きっぷ','fixed',5,1], ['六つ橋きっぷ','fixed',6,2],
  ['追い風カード','boost',1,0], ['急行カード','boost',2,1], ['星雲ロケット','boost',3,2],
  ['お宝2倍カード','double',2,1], ['金色のふるまい','double',3,3],
  ['乗り換えカード','transfer',2,1], ['折り返しカード','turnback',0,0], ['もう一回カード','reroll',1,1],
  ['お助けカード','guard',2,1], ['やわらかバリア','guard',3,2], ['虹のお守り','guard',4,3],
  ['冒険カード','mission',1,0], ['雨宿り探検','mission',2,1], ['地図のたんけん','mission',3,1],
  ['親子クエスト','mission',4,1], ['おやつカード','snack',50,0], ['くつろぎ切符','snack',100,1],
  ['黄金カード','coins',150,1], ['駅長の貯金箱','coins',300,2], ['小さな金貨','coins',60,0],
  ['虹の金庫','coins',500,3], ['銀のパス','keys',1,0], ['星空のパス','keys',3,2],
  ['てつの槌','attack',5,0], ['車輪アタック','attack',8,1], ['白波スラッシュ','attack',11,1],
  ['雷レールキャノン','attack',15,2], ['富士の流星','attack',22,3],
  ['乗車券シールド','defend',3,0], ['雪のミトン','defend',5,1], ['雲の城壁','defend',8,2],
  ['深呼吸カード','heal',4,0], ['森の休けい','heal',7,1], ['星のリカバリー','heal',12,2],
  ['なかよしリボン','train',10,0], ['りんごのお便り','train',18,1], ['海色のメダル','train',30,2],
  ['家族のエール','gauge',1,0], ['連結チャーム','gauge',2,1], ['虹の汽笛','gauge',3,2],
  ['小箱の地図','chest',0,0], ['銀の鍵','chest',1,1], ['金の鍵','chest',2,2], ['虹の鍵','chest',3,3],
  ['湘南のしおかぜ','train',26,1], ['桜のきっぷ','coins',220,1], ['ごほうび記念券','snack',150,2],
]

export const cards = cardRows.map(([name, effect, power, rarity], i) => {
  const descriptions: Record<Effect, string> = {
    dice: `次のサイコロを ${power} 個振る。`,
    fixed: power ? `次の出目を ${power} にする。` : '次の出目を1〜6から選ぶ。',
    boost: `次の出目に ${power} を足す。`,
    guard: `おじゃまを解除し、ハプニングを ${power} 回防ぐ。`,
    double: `次の対象の円報酬を ${power} 倍。予算内で付与。`,
    reroll: '未解決の到着イベントを再抽選する。',
    mission: ['','短い特別ミッションに切り替える。','屋根のある場所でできるミッションに切り替える。','鉄道ミッションに切り替える。','家族協力ミッションに切り替える。'][power] ?? '',
    coins: `ゲーム用のおこづかいを ${power} 枚もらう。`,
    keys: `無料チケットを ${power} 枚もらう。`,
    attack: `ボスに ${power} ダメージ。`,
    defend: `次の反撃までチームの盾を ${power} 増やす。`,
    heal: `チームの体力を ${power} 回復する。`,
    train: `同行するなかまに ${power} XP。`,
    chest: `${['木','銀','金','虹'][power]}の宝箱を1個開けられる。`,
    gauge: `ファミリー連結ゲージを ${power} ためる。`,
    snack: `保護者の許可で、予算内のご褒美に最大 ${power} 円を追加。`,
    transfer: `次の目に ${power} を足し、乗り換えのある候補を優先表示。`,
    turnback: '前に通った区間を引き返す候補から次の行先を選ぶ。',
  }
  const phase: keyof typeof phases = ['dice','fixed','boost','transfer','turnback'].includes(effect) ? 'roll'
    : ['reroll','mission'].includes(effect) ? 'event'
    : ['attack','defend','heal','gauge'].includes(effect) ? 'battle' : 'anytime'
  return { id: `c${i + 1}`, name, effect, power, rarity, description: descriptions[effect], phase, price: [50,110,240,420][rarity] }
})

export const cardById = Object.fromEntries(cards.map(card => [card.id, card]))
export const START_CARDS = ['c1', 'c2', 'c3']
export const attributes = ['ほのお','みず','しぜん','でんき','おたから','レインボー'] as const
export const attributeColors = ['#e8734e','#499bd3','#46a990','#d7a347','#9a7dcb','#d17eae']

type FriendRow = [name: string, second: string, third: string, attribute: number, rarity: Rarity, art: number]
const friendRows: FriendRow[] = [
  ['てつまる','てつライオン','レールレオ',4,0,0], ['ラッキーにゃん','にゃん福駅長','福招きにゃん王',4,1,1],
  ['たんけんリス','地図リス隊長','森のナビリス',2,0,2], ['てつどう博士','線路はかせ','鉄道マスター',3,1,3],
  ['ドラっち','トレインドラゴン','ゴールドドラゴン',0,2,4], ['ちびジャマ','ジャマモン','キングジャマ',5,2,5],
  ['しらすピッピ','なみのりピッピ','湘南フェニックス',1,0,6], ['みかんタヌ','みかん車掌','太陽タヌ王',0,0,7],
  ['よこはまカモメ','ベイウイング','港のウイングロード',1,1,6], ['ふたばモグ','トンネルモグ','ブルーモグ王',2,0,8],
  ['きっぷフク','改札フク','金切符のフクロウ',4,1,9], ['とけいイヌ','タイムワン','時刻表の守り犬',3,0,7],
  ['あめペン','レインペン','雨雲ペンギン王',1,0,6], ['ふじユキ','スノーふじ','白銀富士の精',1,2,3],
  ['ネイビーポン','ネイビーガード','ネイビーナイト',3,1,5], ['さくらチュン','さくら案内鳥','花道さくら王',2,1,6],
  ['ももラビ','桃色ラビ騎士','連結ラビクイーン',5,1,2], ['からくりキツネ','ギアキツネ','機関キツネ王',3,2,1],
  ['たからタコ','たこレール長','お宝大王タコキング',4,2,8], ['はこねコロ','やまのコロ隊','箱根やまライナー',2,0,8],
  ['ひかりハチ','ルミナハッチ','光駅ハッチ女王',0,1,9], ['ゆめフワ','ゆめ雲の旅人','ゆめが丘の星雲',5,1,3],
  ['しおドラ','潮のドラゴン','マリンドラゴン',1,2,4], ['かえでクー','葉っぱ配達員','紅葉クマ大将',2,0,0],
  ['がたんロボ','ポイントロボ','走るロボトレイン',3,2,3], ['ひるねウリ','森のウリ隊長','休けいの番人',2,0,7],
  ['もちオニ','もちもち大将','火花もちおに',0,2,5], ['ぎんミミ','銀貨ミミズク','月虹ミミズク王',4,2,9],
  ['つばさのコ','星間つばさ','天の川トレイン',5,3,6], ['にじウロコ','星のドラゴン','レインボードラゴン',5,3,4],
]

export const friends = friendRows.map(([name, second, third, attribute, rarity, art], i) => ({
  id: `f${i + 1}`, name, forms: [name, second, third], attribute, rarity, art,
  attack: 2 + (i % 4) + rarity, defense: 1 + (i % 3) + rarity, luck: 1 + ((i + 1) % 5),
  ability: ['ボス攻撃に火力を追加','反撃からチームを守る','ミッションでなかよし度が追加上昇',
    '家族技ゲージをためやすい','宝箱で交換ポイントを追加','ボスの弱点に関係なく追加ダメージ'][attribute],
}))
export const friendById = Object.fromEntries(friends.map(friend => [friend.id, friend]))
export const levelFor = (xp: number) => Math.min(50, 1 + Math.floor(Math.sqrt(xp / 4)))
export const xpFor = (level: number) => 4 * (level - 1) ** 2

const bossRows: [name: string, star: number, weak: number, art: number, station?: string, season?: number, join?: string][] = [
  ['キングジャマ',1,2,5,undefined,undefined,'f6'], ['カミナリ大魔王',2,2,3],
  ['暴走ロボトレイン',3,0,3,undefined,undefined,'f25'], ['お宝大王タコキング',3,3,8,'江ノ島',undefined,'f19'],
  ['ゆきだるま魔人',2,0,0,undefined,3], ['レインボードラゴン',5,4,4,undefined,undefined,'f30'],
  ['西谷の分岐ゴーレム',2,0,8,'西谷'], ['二俣川の双子バッファ',2,1,0,'二俣川'],
  ['ゆめ雲のくいしんぼう',1,3,3,'ゆめが丘',undefined,'f22'], ['湘南台の三色レール',2,4,4,'湘南台'],
  ['横浜ベイの潮騎士',3,3,6,'横浜'], ['かまくら石だたみ王',2,2,8,'鎌倉'],
  ['小田原もち侍',2,1,5,'小田原',undefined,'f27'], ['海風のかいじゅう',2,3,4,'藤沢'],
  ['遠雷の車掌',3,2,9], ['朝もやモグラ',1,5,8], ['まよなか切符鬼',4,4,5],
  ['花時計スプライト',2,1,2,undefined,0,'f16'], ['夏雲スイマー',2,3,6,undefined,1,'f13'],
  ['紅葉のおやつ番',3,0,7,undefined,2,'f24'], ['銀河の乗換番',5,5,9,undefined,undefined,'f29'],
]
export const bosses = bossRows.map(([name, difficulty, weak, art, station, season, joins], i) => ({
  id: `b${i + 1}`, name, difficulty, weak, art, station, season, joins,
  hp: [0, 25, 40, 56, 74, 95][difficulty], power: difficulty + 2,
}))
export const bossById = Object.fromEntries(bosses.map(boss => [boss.id, boss]))

const treasureTiers = [
  ['銀の切符穴','車窓の絵はがき','あおぞらバッジ','車輪の小石','きらきらボタン','切符ホルダー','おやつの包み紙','赤い小旗','旅のピン','時刻表しおり','木の汽笛','発車チャイム','ミニ駅名標'],
  ['銀色コンパス','旅人のスタンプ台','新横浜きっぷ','ゆめが丘の種','春の花びらメダル','白いかもめ羽','森のベル','ネイビー小旗','地下探検ランプ','古い地図の切れ端','連結器キーホルダー','秋の赤葉','青い車窓ガラス'],
  ['黄金連結器','富士の御守り','湘南台の三色原石','江ノ電の潮時計','鎌倉の記憶の鈴','横浜の港金貨','小田原お城印','冬の雪結晶','夏のひかり貝','相鉄の紺玉','箱根やま地図','空色の指輪','トンネル映写機'],
  ['虹の一日きっぷ','家族の冒険旗','晴れの車窓クリスタル','銀河の汽笛','水平線のかがやき','七色の富士','星の到着ベル','天空のトレインキー','時の宝石','思い出のフィルム','ネイビー王冠','連結スペシャル勲章','冒険隊長の宝印'],
]
const treasureConditions: Record<string, { station?: string; line?: string; season?: number }> = {
  '新横浜きっぷ': {station:'新横浜'}, 'ゆめが丘の種': {station:'ゆめが丘'}, '湘南台の三色原石': {station:'湘南台'},
  '江ノ電の潮時計': {line:'enoden'}, '鎌倉の記憶の鈴': {station:'鎌倉'}, '横浜の港金貨': {station:'横浜'},
  '小田原お城印': {station:'小田原'}, '相鉄の紺玉': {line:'sotetsu-main'}, '箱根やま地図': {line:'hakone-tozan'},
  '地下探検ランプ': {line:'blue'}, '秋の赤葉': {season:2}, '冬の雪結晶': {season:3}, '夏のひかり貝': {season:1},
  '春の花びらメダル': {season:0}, '水平線のかがやき': {line:'shonan-monorail'},
}
export const treasures = treasureTiers.flatMap((tier, rarity) => tier.map((name, index) =>
  ({ id: `t${rarity + 1}-${index + 1}`, name, rarity, ...treasureConditions[name] })))
export const treasureById = Object.fromEntries(treasures.map(item => [item.id, item]))
export const chestNames = ['木の宝箱','銀の宝箱','金の宝箱','虹の宝箱']

const trainingRows: [name: string, xp: number, bond: number, attribute?: number][] = [
  ['小さな星の実',10,2], ['おでかけクッキー',14,4], ['なかよしの結び目',6,8], ['金色ポップコーン',22,3],
  ['火花のあめ玉',26,4,0], ['炎のミルク',42,3,0], ['赤のバンダナ',12,12,0],
  ['海色ゼリー',26,4,1], ['水玉のおにぎり',42,3,1], ['しずくリボン',12,12,1],
  ['葉っぱせんべい',26,4,2], ['森のはちみつ',42,3,2], ['芽吹きブローチ',12,12,2],
  ['かみなりグミ',26,4,3], ['光のキャンディ',42,3,3], ['稲妻ポーチ',12,12,3],
  ['金平糖',26,4,4], ['財宝チョコ',42,3,4], ['琥珀の名札',12,12,4],
  ['虹のラムネ',26,4,5], ['オーロラケーキ',42,3,5], ['虹色のスカーフ',12,12,5],
]
export const trainingItems = trainingRows.map(([name, xp, bond, attribute], i) =>
  ({ id: `i${i + 1}`, name, xp, bond, attribute, price: 10 + xp + bond }))

const propertyRows: [station: string, name: string, price: number, payout: number][] = [
  ['藤沢','しらす丼スタンド',110,9], ['藤沢','海風サーフ工房',160,14],
  ['湘南台','星のプラネタリウム',160,14], ['湘南台','星形パン工房',90,8],
  ['ゆめが丘','ゆめの丘農園',90,8], ['ゆめが丘','丘の小さなデパート',140,12],
  ['江ノ島','なみまち海の家',120,10], ['江ノ島','しおかぜ水族館',170,16],
  ['鎌倉','古都のみやげ屋',100,9], ['鎌倉','石畳の展示館',140,13],
  ['小田原','かまぼこ工房',100,9], ['小田原','お城の展望広場',150,13],
  ['横浜','港の観覧車',170,15], ['横浜','ベイ中華食堂',130,12],
]
export const properties = propertyRows.map(([station, name, price, payout], i) =>
  ({ id: `p${i + 1}`, station, name, price, payout }))

const sotetsuVehicleSource = 'https://www.sotetsu.co.jp/life/gallery/train/'
const subwayVehicleSource = 'https://www.city.yokohama.lg.jp/kotsu/tanoshimou/otanoshimi/sharyosyoukai.html'
export const vehicles = [
  ...['12000','20000','21000','11000','9000','8000'].map(series =>
    ({ id: `so-${series}`, name: `相鉄 ${series}系`, lines: ['sotetsu-main','sotetsu-izumino','sotetsu-shinyokohama'], source:sotetsuVehicleSource })),
  { id:'jr-e233', name:'JR東日本 E233系', lines:['jr-tokaido','jr-yokohama','jr-negishi','jr-shonan-shinjuku'], source:'https://www.jreast.co.jp/train/local/e233.html' },
  { id:'jr-e235', name:'JR東日本 E235系', lines:['jr-yokosuka'], source:'https://www.jreast.co.jp/train/local/e235.html' },
  { id:'od-5000', name:'小田急 5000形', lines:['odakyu-enoshima','odakyu-odawara','odakyu-tama'], source:'https://www.odakyu.jp/company/railroad/train/index.html' },
  { id:'en-300', name:'江ノ電 300形', lines:['enoden'], source:'https://www.enoden.co.jp/fan/museum/vehicle/300/' },
  { id:'yb-4000', name:'ブルーライン 4000形', lines:['blue'], source:subwayVehicleSource },
  { id:'yg-10000', name:'グリーンライン 10000形', lines:['green'], source:subwayVehicleSource },
]

export const familyDefaults = [
  { name:'パパ', role:'冒険隊長', skill:'冒険隊長のパワー' },
  { name:'ママ', role:'ナビゲーター', skill:'みんなを守るバリア' },
  { name:'お兄ちゃん', role:'鉄道探検隊員', skill:'超特急アタック' },
  { name:'妹ちゃん', role:'ちびっこ探検隊員', skill:'奇跡のラッキーマジック' },
] as const
