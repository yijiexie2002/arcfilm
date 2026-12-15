'use strict'

// A topic is a display label, never a user-supplied path or a shell command.
function cleanLabel(value) {
  if (typeof value !== 'string') throw new TypeError('请提供宣传片主题。')
  const label = value
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}<>:"/\\|?*]+|\.{2,}/gu, ' ')
    .replace(/\s+/gu, ' ')
    .replace(/^[\s.《「『【“‘"'，,。!！]+|[\s.》」』】”’"'，,。!！]+$/gu, '')
  if (!/[\p{L}\p{N}]/u.test(label)) throw new TypeError('请提供宣传片主题，例如「泉州」。')
  return label
}

// Only peel off request syntax at the edges. A place or product name may
// itself contain words like “城市”, “品牌” or “的”.
function extractTopic(request) {
  const text = cleanLabel(request)
  const film = /(?:宣传片|推广片|形象片|广告片|宣传视频|宣传短片|宣传影片)/u.exec(text)
  if (!film) return text

  const phrase = text
    .slice(0, film.index)
    .trim()
    .replace(/^(?:麻烦你?|请你?)?\s*(?:帮我|给我|替我)?\s*/u, '')
    // Require a counter after 来 or 一 to preserve names like 来宾 and 一汽.
    .replace(
      /^(?:(?:制作|生成|拍摄|做|拍|来|出)\s*一?[部支条个段]|一[部支条个段]|制作|生成|拍摄|拍|做)\s*/u,
      '',
    )
    .replace(/^(?:关于|介绍|有关|给|为)\s*/u, '')
    // Leave the suffix of three-character place names like 晋城市 intact.
    .replace(
      /(?:城市旅游|城市文旅|城市形象|城市品牌|文化旅游|文旅|旅游|品牌|企业|产品|形象|(?<=.{2})城市|^城市)\s*的?$/u,
      '',
    )
    .trim()
    .replace(/(?:(?:制作|生成|拍摄|做|拍|来|出)\s*一?[部支条个段]|制作|生成|拍摄|做|拍)$/u, '')
    .trim()
  const subject = phrase.replace(/^以(.+?)为(?:主题|主角)的?$/u, '$1')
  return cleanLabel(subject === '美的' ? subject : subject.replace(/的$/u, ''))
}

// Sources establish subjects. Framing, light and movement are art direction.
const port = 'https://www.quanzhou.gov.cn/lyb/lyxw/202107/t20210712_2586392.htm'
const harbor = 'https://hyj.quanzhou.gov.cn/xwdt/tpxw/202608/t20260819_3320677.htm'
const towers = 'https://www.quanzhou.gov.cn/lyb/qzzz/200407/t20040726_3125.htm'
const music = 'https://www.quanzhou.gov.cn/lyb/mfms/mjqy/201510/t20151029_181676.htm'
const lantern = 'https://cbtb.quanzhou.gov.cn/lyfw/mjms/201607/t20160711_1906165.htm'
const streets = 'https://www.quanzhou.gov.cn/gastronomy/ch/qzgk/yhzc/202412/t20241226_3122619.htm'
const food = 'https://quanzhou.gov.cn/lyb/lyxw/202601/t20260119_3258243.htm'
const craft = 'https://scjgj.quanzhou.gov.cn/xxgk/gsyw/202404/t20240408_3024662.htm'
const prayer =
  'https://www.quanzhou.gov.cn/zfb/xxgk/ztxxgk/ggwhty/whssml/202305/t20230516_2880615.htm'
const bridge = 'https://www.quanzhou.gov.cn/lyb/lswh/zdww/201609/t20160913_372301.htm'
const puppets = 'https://www.quanzhou.gov.cn/lyb/lswh/dfxj/201510/t20151029_181668.htm'
const carving = 'https://cbtb.quanzhou.gov.cn/lyfw/mjms/201607/t20160711_1906163.htm'
const quanzhou = [
  [
    '泉州湾破晓',
    port,
    '远景',
    '近浪浪脊',
    '从石湖向湾内看，海天接壤处有薄雾，渔船靠右',
    '晨光擦过浪背',
    'mist',
  ],
  [
    '石湖码头',
    port,
    '中景',
    '潮间带礁石上缘',
    '潮痕与磨圆的岸石，古码头从左下延伸',
    '退潮露出石面',
  ],
  [
    '蟳埔蚵壳厝',
    streets,
    '特写',
    '大蚵壳外沿',
    '灰浆中嵌着层叠蚵壳，远处墙角和木窗虚化',
    '侧光穿过巷口',
  ],
  [
    '西街早市',
    streets,
    '中景',
    '前景竹篮口',
    '西街旧屋檐下的摊主和竹编提篮，人物靠左',
    '摊主从右边递出纸包',
  ],
  [
    '面线糊',
    food,
    '近景',
    '瓷碗后沿',
    '中山路早餐摊，葱末下是浓汤中细密的面线，汤勺在右缘',
    '热雾随起勺加速散开',
    'steam',
  ],
  [
    '开元双塔',
    towers,
    '远景',
    '近处圆瓦瓦背',
    '东西两座八角石塔位于画面左右，保持塔身直立',
    '晨云越过塔檐',
  ],
  [
    '蟳埔簪花围',
    streets,
    '背面近景',
    '花环外缘',
    '鲜花层层围住黑色发髻，横插骨笄一端',
    '人物向侧面略转',
  ],
  [
    '泉州润饼',
    food,
    '微距',
    '饼皮卷口',
    '西街薄饼卷剖面，豆芽与萝卜丝长短交错',
    '一双筷子从右边挑起馅料',
  ],
  [
    '洛阳桥',
    bridge,
    '远景',
    '前景浅浪脊线',
    '低机位拍石梁桥横过江面，船形桥墩入水，桥面保持水平',
    '水流绕过桥脚',
    'water',
  ],
  [
    '提线木偶',
    puppets,
    '中景',
    '戏台侧鼓鼓沿',
    '幕后艺人站在左边，细线下垂，台侧露出小偶',
    '手指牵线提起木偶',
  ],
  [
    '提线木偶',
    puppets,
    '特写',
    '偶冠顶缘',
    '同场灯色，彩绘偶脸和丝线拉近，红色戏衣带刺绣',
    '木偶向左转脸',
  ],
  [
    '安溪茶山',
    craft,
    '远景',
    '茶垄上缘',
    '茶树依坡错落，小径旁露出采摘者的竹篓',
    '镜头拉开，露出山脚茶园',
  ],
  ['德化白瓷', craft, '特写', '茶盏口沿', '侧卧的白瓷盏，象牙色釉里一小块窗棂倒影', '光沿杯壁移动'],
  [
    '南音琵琶',
    music,
    '近景',
    '梨形琴肩',
    '演奏者横抱琵琶，斜光切过四弦和侧面木纹',
    '右手在画幅边缘拨弦',
  ],
  [
    '祈风石刻',
    prayer,
    '中景',
    '近处风化岩背',
    '九日山摩崖刻痕沉入阴影，浅景深不出现可读字',
    '枝叶投影扫过石面',
  ],
  [
    '烧肉粽',
    food,
    '特写',
    '剥开的粽叶卷边',
    '东街铺子，油润糯米贴着粽叶，粗麻线垂向右下',
    '蒸汽向上消散',
    'steam',
  ],
  [
    '铁观音',
    craft,
    '俯视近景',
    '竹筛上沿',
    '安溪茶青堆在磨损的篾条上，筛边露出指节',
    '摇青时茶叶微微翻起',
  ],
  [
    '府文庙',
    food,
    '中景',
    '近处屋瓦的瓦背',
    '府文庙门廊偏左，保留廊柱竖直，中心留暗部',
    '斜阳从门洞中照进来',
  ],
  [
    '木偶雕刻',
    carving,
    '微距',
    '木偶额头',
    '雕刻师指尖夹持未上色的木偶头，细木屑卷在案上',
    '刀尖顺木纹向外削',
  ],
  [
    '姜母鸭',
    food,
    '近景',
    '砂锅口沿',
    '姜片贴在深褐色鸭肉旁，粗陶锅口有火痕',
    '揭盖后蒸汽上腾',
    'steam',
  ],
  [
    '刻纸花灯',
    lantern,
    '中景',
    '灯身上缘',
    '红色镂空纸纹透光，手艺人从边缘托住灯身',
    '暗室里灯芯渐亮',
  ],
  [
    '南音拍板',
    music,
    '近景',
    '木板圆头',
    '持拍板者两手靠近，一侧虚化的洞箫和弦乐器',
    '两扇木板即将合拢',
  ],
  [
    '针刺无骨灯',
    lantern,
    '特写',
    '纸灯弧面',
    '纸面针孔由疏到密，纹样在暗蓝暮色里透光',
    '灯面随风轻晃',
  ],
  [
    '祥芝渔港',
    harbor,
    '近景',
    '船边旧轮胎外圈',
    '渔船靠岸，旧缆绳上挂着海水，码头琥珀灯虚化',
    '轮胎触岸压出白沫',
  ],
  [
    '祥芝渔港',
    harbor,
    '远景',
    '前景渔船船舷',
    '从同一船位望向港内，停泊的渔船疏密不一，留出航道',
    '港灯倒影在水面散开',
    'water',
  ],
]
// A research brief remains visibly provisional until the editor supplies facts.
const briefs =
  `开场全貌 场地入口 标志实物 人物出场 操作起手 环境全貌 代表器具 关键材料 现场空间 人物手艺 人物手艺 场地纵深 产品成形 使用时刻 传承场所 工作午餐 材料加工 建筑细部 另一工种 日常餐桌 夜间场景 文化活动 点灯时刻 收尾全景 收尾全景`.split(
    ' ',
  )
function offlinePlan(topic) {
  const name = cleanLabel(topic)
  const isQ = /^(?:(?:福建省?|fujian)\s*·?\s*)?(?:泉州市?|quanzhou)$/iu.test(name)
  if (isQ) {
    const shots = quanzhou.map(([caption, source, view, edge, identity, motion, effect]) => ({
      caption,
      source,
      view,
      edge,
      identity,
      motion,
      effect: effect || 'none',
      prompt:
        '福建泉州，' +
        caption +
        '。' +
        view +
        '，' +
        identity +
        '。' +
        edge +
        '自然向上隆起。' +
        motion +
        '。',
    }))
    return {
      title: '福建·泉州',
      brand: 'Quanzhou',
      shots,
      sources: [...new Set(shots.map((s) => s.source))],
    }
  }
  return {
    title: name,
    brand: name,
    shots: briefs.map((caption, i) => {
      const view =
        i === 10 || i === 23 ? '特写' : i === 24 ? '远景' : ['远景', '中景', '特写', '近景'][i % 4]
      const motion =
        i === 4
          ? '加速'
          : i === 11
            ? '拉开'
            : i === 10
              ? '切到手部'
              : i === 24
                ? '切回环境'
                : '待定动作'
      return {
        caption,
        view,
        motion,
        edge: '待选实物上沿',
        identity: '待核实' + caption,
        prompt:
          '「' +
          name +
          '」选题任务 ' +
          (i + 1) +
          '。请为' +
          caption +
          '核实具体对象、出处和可见特征，用' +
          view +
          '交代空间与动作。未核实前仅作节奏预演。',
      }
    }),
  }
}
module.exports = { extractTopic, offlinePlan }
