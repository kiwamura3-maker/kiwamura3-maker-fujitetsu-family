const source = 'https://www.sotetsu.co.jp/train/stations/'
const futamatagawa = ['二俣川', 'ふたまたがわ', 'SO10'] as const
const nishiya = ['西谷', 'にしや', 'SO08'] as const

function section(stations: ReadonlyArray<readonly [string, string, string]>) {
  return [{ stops: stations.map(([name, kana, code]) => ({ name, kana, code })) }]
}

export const sotetsuRoutes = [
  {
    id: 'sotetsu-main', name: '相鉄本線', color: '#174979', source,
    sections: section([
      ['横浜','よこはま','SO01'], ['平沼橋','ひらぬまばし','SO02'], ['西横浜','にしよこはま','SO03'],
      ['天王町','てんのうちょう','SO04'], ['星川','ほしかわ','SO05'], ['和田町','わだまち','SO06'],
      ['上星川','かみほしかわ','SO07'], nishiya, ['鶴ケ峰','つるがみね','SO09'], futamatagawa,
      ['希望ケ丘','きぼうがおか','SO11'], ['三ツ境','みつきょう','SO12'], ['瀬谷','せや','SO13'],
      ['大和','やまと','SO14'], ['相模大塚','さがみおおつか','SO15'], ['さがみ野','さがみの','SO16'],
      ['かしわ台','かしわだい','SO17'], ['海老名','えびな','SO18'],
    ]),
  },
  {
    id: 'sotetsu-izumino', name: '相鉄いずみ野線', color: '#348675', source,
    sections: section([
      ['湘南台','しょうなんだい','SO37'], ['ゆめが丘','ゆめがおか','SO36'],
      ['いずみ中央','いずみちゅうおう','SO35'], ['いずみ野','いずみの','SO34'], ['弥生台','やよいだい','SO33'],
      ['緑園都市','りょくえんとし','SO32'], ['南万騎が原','みなみまきがはら','SO31'], futamatagawa,
    ]),
  },
  {
    id: 'sotetsu-shinyokohama', name: '相鉄新横浜線', color: '#6662a8', source,
    sections: section([nishiya, ['羽沢横浜国大','はざわよこはまこくだい','SO51'], ['新横浜','しんよこはま','SO52']]),
  },
]
