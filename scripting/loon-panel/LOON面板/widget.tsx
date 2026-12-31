// Loon 流量统计小组件（交互版）
 // 交互范围（仅此三处，别的板块无交互）：分流瓷砖点击切模式（AppIntent→loon_mode_switch，需 Loon AI 设置开配置管理）；
 // 左上角点击刷新；右上角开关走 loon://on|off（会跳 Loon；MCP 130 工具无 VPN 启停、script_run 在隧道内且 $config 无启停、Scripting 不能静默调用其他 App 的 AppIntent/快捷指令动作，不跳转只能用系统快捷指令「设定 VPN 连接」或 Loon 自带控件）；
 // 主色调随模式：全局直连蓝 / 自动分流橙 / 全局代理红；流量行代理蓝、直连绿
// 深色适配：DynamicShapeStyle {light,dark} 动态色，浅色外观不变；背景/文字/卡片/色块/瓷砖随系统深浅自动切换，橙蓝品牌色保持
// v15 字号修复：font 必须传数字（font={10}），{size,weight} 对象不生效回退默认17pt；weight 用 fontWeight。明细标签10/数值12、色块高120
// v10 小号四边等宽 padding；大号明细字缩小、短标签；底部瓷砖放大
// v9 大号删连接/内存标题行，明细图标+文字；小号上下内收
// v7 大号连接/内存改带标签明细不截断；中/小号字体改小；小号副标题独占一行完整显示
// v6（小 2x2 / 中 2x4 / 大 4x4）
// v6 图标旁加两三字标签（代理/直连/时长/连接/内存/总流量），11pt 灰字，宽度预算内不截断
// Toggle 内层 HStack 的 padding 叠在 frame 外面把开关撑宽、挤压左侧文字区。
// 改为无 padding、Spacer 固定宽度算死；小号开关 46→40、标题 20→19，
// 文字区 127-40-8=79pt，「自动分流」完整避让。
// 1. 标签文字全部改 SF Symbol 图标（代理=纸飞机、直连=右箭头、时长=时钟、
//    连接=链接、内存=芯片、总流量=上下箭头），只留数值，图标靠颜色区分。
// 2. 数值紧凑化：去掉单位前空格（150MB 而非 150 MB），时长改 3h12m，
//    字号按字符串长度自适应，完整显示不截断。
// 3. 截断根源：v3 胶囊 padding 叠在 frame 外面，4 卡总宽超出内区被 HStack 压缩。
//    v4 胶囊改 ZStack（RoundedRectangle 底 + 内容），固定宽高，padding 只在内容层。
import { Button, Capsule, Circle, HStack, Image, Link, Rectangle, RoundedRectangle, Script, Spacer, Text, VStack, Widget, ZStack } from "scripting"
import { RefreshIntent, SwitchModeIntent } from "./app_intents"
import { DEFAULT_ENDPOINT, KEY_CACHE, KEY_ENDPOINT, KEY_PENDING_MODE, KEY_REFRESH_REQ, KEY_SPEEDTEST, LoonData, SpeedResult, loadAirportCached, loadNodeLatencyMap, loadSvcCache, METRICS, WidgetSettings, fetchLoon, fmtBytes, mergeLoonData, SVC_AI, SVC_MEDIA, loadKey, loadSettings, modeLabel, bgGradient, tintColor, DEFAULT_THEME_COLORS, DEFAULT_CONTROL_COLORS } from "./loon"

// 设置页（index）写入共享域，这里读：主题/刷新间隔/板块显隐
const SETTINGS = loadSettings()

// 动态色（官方 DynamicShapeStyle）：跟随系统时传 {light,dark}，
// 设置页选定浅色/深色时直接传对应单色，强制生效
const dyn = (light: string, dark: string): any =>
  SETTINGS.theme === "light" ? light : SETTINGS.theme === "dark" ? dark : { light, dark }
const INK = dyn("#1A1A1C", "#F5F5F7")
const GRAY = dyn("#9A9AA0", "#A1A1AA")
const FAINT = dyn("#C7C7CC", "#636366")
const ORANGE = "#FF7A00"
const BLUE = "#2E7CF6"
const PINK = "#F43F6E"
const GREEN = "#34C759"
const PURPLE = "#8E6CF0"
const AMBER = "#F5A623"
const RED = "#FF375F"
const TC = { ...DEFAULT_THEME_COLORS, ...Object.fromEntries(Object.entries(SETTINGS.themeColors || {}).filter(([, v]) => v)) }
const CC = { ...DEFAULT_CONTROL_COLORS, ...Object.fromEntries(Object.entries(SETTINGS.controlColors || {}).filter(([, v]) => v)) }
const UP_GREEN = CC.upload
const DOWN_PURPLE = CC.download
// 主色调随当前模式（设置可自定义三色）
function accentOf(mode?: string): string {
  return mode === "direct" ? TC.direct : mode === "proxy" ? TC.proxy : TC.rule
}

// 图标语义（全尺寸统一）：靠图标+颜色认，不再靠文字标签
const ICON = {
  total: { label: "总流量", name: "arrow.up.arrow.down.circle.fill", fg: CC.total },
  proxy: { label: "代理", name: "paperplane.fill", fg: CC.proxy },
  direct: { label: "直连", name: "arrow.right.circle.fill", fg: CC.direct },
  uptime: { label: "时长", name: "clock.fill", fg: CC.uptime },
  conn: { label: "连接", name: "link.circle.fill", fg: CC.conn },
  memory: { label: "内存", name: "memorychip.fill", fg: CC.memory },
  pct: { label: "占比", name: "chart.pie.fill", fg: ORANGE },
}

const GLASS_BG = bgGradient(SETTINGS.bgColor, SETTINGS.bgColor2)

const GLASS = SETTINGS.theme === "light" ? GLASS_BG.light
  : SETTINGS.theme === "dark" ? GLASS_BG.dark : GLASS_BG

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v))
}

// 紧凑流量：150MB / 1.2GB / 99.9MB（无空格，最长 6 字符）
function fmtCompact(n?: number): string {
  return fmtBytes(n).replace(" ", "")
}

// 紧凑时长：3h12m / 2d5h / 45m（最长 5 字符）
function fmtRate(n?: number): string {
  return n === undefined || n === null || isNaN(n) ? "--" : `${fmtCompact(n)}/s`
}

function fmtUptimeCompact(sec?: number): string {
  if (sec === undefined || sec === null) return "--"
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60)
  if (d > 0) return `${d}d${h}h`
  if (h > 0) return `${h}h${m}m`
  return `${m}m`
}

// 数值字号按长度自适应：保证完整显示，不靠截断
function fitSize(value: string, base: number): number {
  const len = value.length
  if (len >= 8) return base - 5
  if (len >= 7) return base - 4
  if (len >= 6) return base - 2.5
  if (len >= 5) return base - 1.5
  return base
}

// 实际画布尺寸（pt）；拿不到时按 family 给保守值（小号按 155 算，不按 170 乐观估）
function canvas(family: string) {
  const s: any = (Widget as any).displaySize
  if (s && s.width > 80 && s.height > 80) return { w: s.width, h: s.height }
  if (family === "systemMedium") return { w: 329, h: 155 }
  if (family === "systemLarge") return { w: 329, h: 345 }
  return { w: 155, h: 155 }
}

// 橙色开关：Capsule 底 + Circle 圆钮，固定尺寸，绝不溢出
function Toggle({ on, w, accent, mode }: { on: boolean; w: number; accent?: string; mode?: string }) {
  if (SETTINGS.switchStyle === "balloon") {
    // 气球样式：直连蓝/分流黄/代理橙红/未连接灰，素材 assets/balloon-*.png，点击行为与开关一致
    const name = !on ? "balloon-gray" : mode === "direct" ? "balloon-blue" : mode === "proxy" ? "balloon-red" : "balloon-yellow"
    const dir = (Script as any).directory ?? (Script as any).directoryPath
    const size = Math.round(w * 0.72)
    return (
      <Link url={on ? "loon://off" : "loon://on"}>
        {dir
          ? <Image filePath={`${dir}/assets/${name}.png`} resizable={true} scaleToFit={true}
              renderingMode="original" interpolation="high"
              frame={{ width: size, height: size }} />
          : <Image systemName="balloon.fill" foregroundStyle={!on ? FAINT : accent || ORANGE} font={size} />}
      </Link>
    )
  }
  const h = Math.round(w * 0.58)
  const knob = h - 6
  return (
    <Link url={on ? "loon://off" : "loon://on"}>
    <ZStack frame={{ width: w, height: h }}>
      <Capsule fill={on ? (accent || ORANGE) : dyn("#E3E3E8", "#3A3A3C")} frame={{ width: w, height: h }} />
      <HStack spacing={0} frame={{ width: w - 6, height: h }} padding={{ horizontal: 3 }}>
        {on ? <Spacer /> : null}
        <Circle fill="#FFFFFF" frame={{ width: knob, height: knob }} />
        {on ? null : <Spacer />}
      </HStack>
    </ZStack>
    </Link>
  )
}

// 底部三瓷砖：左全局直连蓝色粗右箭头、中自动分流橙色双分叉箭头、
// 右全局代理红色箭头进括号（与流量行代理蓝/直连绿是两套配色）
const MODES = [
  { key: "direct", fg: TC.direct, bg: dyn(tintColor(TC.direct, 0.88), tintColor(TC.direct, 0.82, 0)) },
  { key: "rule", fg: TC.rule, bg: dyn(tintColor(TC.rule, 0.88), tintColor(TC.rule, 0.82, 0)) },
  { key: "proxy", fg: TC.proxy, bg: dyn(tintColor(TC.proxy, 0.88), tintColor(TC.proxy, 0.82, 0)) },
]

// 模式图标：assets/icon-*.png 透明底图片；
// 拿不到脚本目录时回退自绘形状拼装
function ModeIcon({ modeKey, fg, size }: { modeKey: string; fg: string; size: number }) {
  const dir = (Script as any).directory ?? (Script as any).directoryPath
  if (dir) {
    return (
      <Image filePath={`${dir}/assets/icon-${modeKey}.png`} resizable={true} scaleToFit={true}
        renderingMode="original" interpolation="high"
        frame={{ width: size, height: size }} />
    )
  }
  const u = size / 38
  if (modeKey === "direct") {
    // 图二左：左凹右尖的流线箭头，arrowshape.right.fill 本身就是这个形状
    return (
      <Image systemName="arrowshape.right.fill" foregroundStyle={fg}
        font={Math.round(size * 0.58)} />
    )
  }
  if (modeKey === "proxy") {
    // 右图标：左凹流线箭头 + 右侧圆角括号 ]，自绘拼装
    return (
      <ZStack frame={{ width: size, height: size }}>
        <Image systemName="arrowshape.right.fill" foregroundStyle={fg}
          font={Math.round(size * 0.42)} offset={{ x: -6 * u, y: 0 }} />
        <RoundedRectangle fill={fg} cornerRadius={2.2 * u}
          frame={{ width: 4.5 * u, height: 24 * u }} offset={{ x: 12 * u, y: 0 }} />
        <RoundedRectangle fill={fg} cornerRadius={2.2 * u}
          frame={{ width: 9 * u, height: 4.5 * u }} offset={{ x: 9.5 * u, y: -9.75 * u }} />
        <RoundedRectangle fill={fg} cornerRadius={2.2 * u}
          frame={{ width: 9 * u, height: 4.5 * u }} offset={{ x: 9.5 * u, y: 9.75 * u }} />
      </ZStack>
    )
  }
  // 中图标：左上横线、斜线上升到右上箭头、右下横箭头，自绘拼装（不用 shuffle）
  const bar = 4.2 * u
  return (
    <ZStack frame={{ width: size, height: size }}>
      {/* 左上横线 */}
      <Capsule fill={fg} frame={{ width: 11 * u, height: bar }}
        offset={{ x: -8 * u, y: -8 * u }} />
      {/* 斜线上升 */}
      <Capsule fill={fg} frame={{ width: 17 * u, height: bar }}
        rotationEffect={-40} offset={{ x: 0.5 * u, y: -2.5 * u }} />
      {/* 右上箭头头（> 形两臂） */}
      <Capsule fill={fg} frame={{ width: 7.5 * u, height: bar }}
        rotationEffect={45} offset={{ x: 8 * u, y: -11 * u }} />
      <Capsule fill={fg} frame={{ width: 7.5 * u, height: bar }}
        rotationEffect={-45} offset={{ x: 8 * u, y: -5 * u }} />
      {/* 右下横箭杆 */}
      <Capsule fill={fg} frame={{ width: 13 * u, height: bar }}
        offset={{ x: 0 * u, y: 8 * u }} />
      {/* 右下箭头头 */}
      <Capsule fill={fg} frame={{ width: 6.5 * u, height: bar }}
        rotationEffect={45} offset={{ x: 7.5 * u, y: 5.5 * u }} />
      <Capsule fill={fg} frame={{ width: 6.5 * u, height: bar }}
        rotationEffect={-45} offset={{ x: 7.5 * u, y: 10.5 * u }} />
    </ZStack>
  )
}

// 底部三瓷砖：RoundedRectangle 形状，当前模式用同色外框（大一号同色底衬出描边）
function ModeTiles({ mode, size }: { mode?: string; size: number }) {
  const r = Math.round(size * 0.32)
  return (
    <HStack spacing={8}>
      {MODES.map(it => {
        const active = mode === it.key
        return (
          <Button key={it.key} intent={SwitchModeIntent(it.key)} buttonStyle="plain">
          <ZStack frame={{ width: size, height: size }}
            opacity={active || !mode ? 1 : 0.55}>
            {active
              ? <RoundedRectangle fill={it.fg} cornerRadius={r} frame={{ width: size, height: size }} />
              : null}
            <RoundedRectangle fill={it.bg} cornerRadius={active ? r - 2 : r}
              frame={{ width: active ? size - 5 : size, height: active ? size - 5 : size }} />
            <ModeIcon modeKey={it.key} fg={it.fg} size={Math.round(size * 0.72)} />
          </ZStack>
          </Button>
        )
      })}
    </HStack>
  )
}

// 形状兜底 logo：紫大气球 + 红小气球 + 吊篮，常驻垫底，图片层盖在上面，永不空白
function LogoFallback({ size }: { size: number }) {
  return (
    <ZStack frame={{ width: size, height: size }}>
      <Circle fill="#6C4CF1" frame={{ width: size * 0.72, height: size * 0.72 }}
        offset={{ x: -size * 0.12, y: -size * 0.14 }} />
      <RoundedRectangle fill="#6C4CF1" cornerRadius={size * 0.06}
        frame={{ width: size * 0.2, height: size * 0.14 }}
        offset={{ x: -size * 0.12, y: size * 0.38 }} />
      <Circle fill="#F43F6E" frame={{ width: size * 0.5, height: size * 0.5 }}
        offset={{ x: size * 0.22, y: size * 0.02 }} />
      <RoundedRectangle fill="#F43F6E" cornerRadius={size * 0.05}
        frame={{ width: size * 0.15, height: size * 0.11 }}
        offset={{ x: size * 0.22, y: size * 0.36 }} />
    </ZStack>
  )
}
function LoonLogo({ size }: { size: number }) {
  // logo：Script.directory + "/assets/logo.png"
  // 不垫形状兜底，避免透明区透出底下形状；
  // 仅当拿不到脚本目录时才显示形状兜底。assets 文件夹须与 widget.tsx 同级。
  const dir = (Script as any).directory ?? (Script as any).directoryPath
  const logoPath = dir ? `${dir}/assets/logo.png` : null
  return (
    <Button intent={RefreshIntent(undefined)} buttonStyle="plain">
      {logoPath
        ? <Image filePath={logoPath} resizable={true} scaleToFit={true}
            renderingMode="original" interpolation="high"
            frame={{ width: Math.round(size * 0.84), height: size }}
            offset={{ x: 0, y: 3 }} />
        : <ZStack frame={{ width: size, height: size }} offset={{ x: 0, y: 3 }}>
            <LogoFallback size={size} />
          </ZStack>}
    </Button>
  )
}

function Header({ d, innerW, titleSize, toggleW, subtitleSize }: {
  d: LoonData; innerW: number; titleSize: number; toggleW: number; subtitleSize?: number
}) {
  const accent = accentOf(d.flowMode)
  return (
    <HStack alignment="top" spacing={8}>
      {SETTINGS.showLogo ? <LoonLogo size={titleSize + 9} /> : null}
      <Button intent={RefreshIntent(undefined)} buttonStyle="plain">
      <VStack alignment="leading" spacing={2}>
        <Text font={titleSize} fontWeight="bold" fontDesign="rounded"
          foregroundStyle={INK} lineLimit={1}>
          {d.ok ? (SETTINGS.showLoonText ? "LOON 运行中" : "运行中") : (d.error || "未连接")}
        </Text>
        <HStack spacing={5} alignment="center">
          <Circle fill={d.ok ? GREEN : FAINT} frame={{ width: 7, height: 7 }} />
          <Text font={subtitleSize || Math.round(titleSize * 0.55)} foregroundStyle={d.ok ? accent : GRAY} fontWeight="semibold" lineLimit={1}>
            {d.ok ? modeLabel(d.flowMode) : "打开脚本配置"}
          </Text>
        </HStack>
      </VStack>
      </Button>
      <Spacer />
      <Toggle on={d.ok} w={toggleW} accent={accent} mode={d.flowMode} />
    </HStack>
  )
}

// 图标胶囊卡：ZStack 底卡固定宽高，内容层 padding，图标代替文字标签
// 中号预算：chipW=(301-18)/4=70，内容内宽 70-16=54，
// 数值最长 6 字符（如 99.9MB / 8175 / 3h12m）15pt 自适应到 13.5，完整放下
function IconChip({ icon, value, tint, w, h, valueSize, labelSize }: {
  icon: { name: string; fg: string }; value: string; tint: any
  w: number; h: number; valueSize?: number; labelSize?: number
}) {
  const base = valueSize || 15
  return (
    <ZStack frame={{ width: w, height: h }}>
      <RoundedRectangle fill={tint} cornerRadius={14} frame={{ width: w, height: h }} />
      <VStack alignment="leading" spacing={2} padding={{ horizontal: 8 }}
        frame={{ width: w, height: h, alignment: "leading" }}>
        <HStack spacing={4} alignment="center">
          <Image systemName={icon.name} foregroundStyle={icon.fg} font={labelSize || 12} />
          <Text font={labelSize || 11} fontWeight="semibold" foregroundStyle={GRAY} lineLimit={1}>{(icon as any).label}</Text>
        </HStack>
        <Text font={fitSize(value, base)} fontWeight="semibold" fontDesign="rounded"
          monospacedDigit foregroundStyle={INK} lineLimit={1} minScaleFactor={0.6}>{value}</Text>
      </VStack>
    </ZStack>
  )
}

// 图标 + 数值（无底卡，用于小号统计行、大号图例、内存行）
function IconValue({ icon, value, size, color, trailing, labelSize, width }: {
  icon: { name: string; fg: string }; value: string; size: number
  color?: any; trailing?: boolean; labelSize?: number; width?: number
}) {
  return (
    <VStack alignment={trailing ? "trailing" : "leading"} spacing={2}
      frame={width ? { width, alignment: trailing ? "trailing" : "leading" } : undefined}>
      <HStack spacing={3} alignment="center">
        <Image systemName={icon.name} foregroundStyle={icon.fg} font={labelSize || 12} />
        <Text font={labelSize || 11} fontWeight="semibold" foregroundStyle={GRAY} lineLimit={1}>{(icon as any).label}</Text>
      </HStack>
      <Text font={fitSize(value, size)} fontWeight="bold" fontDesign="rounded"
        monospacedDigit foregroundStyle={color || INK} lineLimit={1} minScaleFactor={0.6}>{value}</Text>
    </VStack>
  )
}

function StatPair({ d, innerW, valueSize, upSize, labelSize }: {
  d: LoonData; innerW: number; valueSize: number; upSize: number; labelSize?: number
}) {
  return (
    <HStack alignment="bottom" spacing={6} frame={{ width: innerW }}>
      <IconValue icon={{ ...ICON.total, fg: accentOf(d.flowMode) }} value={fmtCompact(d.totalBytes)} size={valueSize} labelSize={labelSize} width={Math.floor((innerW - 6) * 0.58)} />
      <IconValue icon={ICON.uptime} value={fmtUptimeCompact(d.uptimeSeconds)}
        size={upSize} color={accentOf(d.flowMode)} trailing labelSize={labelSize} width={Math.floor((innerW - 6) * 0.42)} />
    </HStack>
  )
}

// 大号明细卡：每项带标签，2x2 排布，数值不再用斜杠串联、不截断
function DetailCard({ icon, tint, w, h, items }: {
  icon: { name: string; fg: string; label: string }; tint: any
  w: number; h: number; items: { label: string; value: string; icon: string; fg: string }[]
}) {
  const colW = Math.floor((w - 28) / 2)
  const rows = [items.slice(0, 2), items.slice(2, 4), items.slice(4, 6)]
  return (
    <ZStack frame={{ width: w, height: h }}>
      <RoundedRectangle fill={tint} cornerRadius={16} frame={{ width: w, height: h }} />
      <VStack alignment="leading" spacing={8} padding={{ horizontal: 12, vertical: 10 }}
        frame={{ width: w, height: h, alignment: "leading" }}>
        {rows.map((row, ri) => (
          <HStack key={ri} spacing={4} frame={{ width: w - 24 }}>
            {row.map(it => (
              <VStack key={it.label} alignment="leading" spacing={1} frame={{ width: colW, alignment: "leading" }}>
                <HStack spacing={3} alignment="center">
                  <Image systemName={it.icon} foregroundStyle={it.fg} font={9} />
                  <Text font={10} fontWeight="semibold" foregroundStyle={GRAY} lineLimit={1} minScaleFactor={0.8}>{it.label}</Text>
                </HStack>
                <Text font={fitSize(it.value, 12)} fontWeight="semibold" fontDesign="rounded"
                  monospacedDigit foregroundStyle={INK} lineLimit={1} minScaleFactor={0.6}>{it.value}</Text>
              </VStack>
            ))}
          </HStack>
        ))}
      </VStack>
    </ZStack>
  )
}

// 小号预算（155×155，左右 padding 18、上下 padding 24 向中心收 → 内区 119×107）：
// 头部约33 + 统计约33 + 瓷砖30 + 间距8 = 104，余量由 Spacer 分配，上下不贴边
function Small({ d, w }: { d: LoonData; w: number }) {
  const pad = 14
  const innerW = w - pad * 2
  const tile = 30
  return (
    <VStack alignment="leading" spacing={5} padding={{ horizontal: pad, vertical: 16 }}
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      widgetBackground={GLASS as any}>
      <VStack alignment="leading" spacing={2} frame={{ width: innerW, alignment: "leading" }}>
        <HStack alignment="center" spacing={6} frame={{ width: innerW }}>
          <Button intent={RefreshIntent(undefined)} buttonStyle="plain">
          <Text font={d.ok ? 17 : 15} fontWeight="bold" fontDesign="rounded"
            foregroundStyle={INK} lineLimit={1}>{d.ok ? "运行中" : (d.error || "未连接")}</Text>
          </Button>
          <Spacer />
          <Toggle on={d.ok} w={38} accent={accentOf(d.flowMode)} mode={d.flowMode} />
        </HStack>
        <HStack spacing={5} alignment="center" frame={{ width: innerW, alignment: "leading" }}>
          <Circle fill={d.ok ? GREEN : FAINT} frame={{ width: 7, height: 7 }} />
          <Text font={12} foregroundStyle={d.ok ? accentOf(d.flowMode) : GRAY} fontWeight="semibold" lineLimit={1}>
            {d.ok ? modeLabel(d.flowMode) : "打开脚本配置"}
          </Text>
        </HStack>
      </VStack>
      <Spacer />
      <StatPair d={d} innerW={innerW} valueSize={19} upSize={14} labelSize={11} />
      <ModeTiles mode={d.flowMode} size={tile} />
    </VStack>
  )
}

// 中号预算（329×155，padding 14 → 内区 301×127）：
// 头部 39 + 间距 5 + 胶囊 42 + 间距 5 + 瓷砖 34 = 125
function Medium({ d, w }: { d: LoonData; w: number }) {
  const pad = 12
  const innerW = w - pad * 2
  const chipW = Math.floor((innerW - 18) / 4)
  return (
    <VStack alignment="leading" spacing={5} padding={{ horizontal: pad, vertical: 12 }}
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      widgetBackground={GLASS as any}>
      <Header d={d} innerW={innerW} titleSize={18} toggleW={46} subtitleSize={11} />
      <HStack spacing={6} frame={{ width: innerW }}>
        <IconChip icon={ICON.proxy} value={fmtCompact(d.proxyBytes)} tint={dyn(tintColor(CC.proxy, 0.9), tintColor(CC.proxy, 0.82, 0))} w={chipW} h={44} valueSize={14} labelSize={10} />
        <IconChip icon={ICON.direct} value={fmtCompact(d.directBytes)} tint={dyn(tintColor(CC.direct, 0.9), tintColor(CC.direct, 0.82, 0))} w={chipW} h={44} valueSize={14} labelSize={10} />
        <IconChip icon={ICON.uptime} value={fmtUptimeCompact(d.uptimeSeconds)} tint={dyn(tintColor(CC.uptime, 0.9), tintColor(CC.uptime, 0.85, 0))} w={chipW} h={44} valueSize={14} labelSize={10} />
        <IconChip icon={ICON.conn} value={d.connTotal !== undefined ? String(d.connTotal) : "--"}
          tint={dyn(tintColor(CC.conn, 0.92), tintColor(CC.conn, 0.85, 0))} w={chipW} h={44} valueSize={14} labelSize={10} />
      </HStack>
      <Spacer />
      <HStack alignment="center" frame={{ width: innerW }}>
        <ModeTiles mode={d.flowMode} size={32} />
        <Spacer />
        <HStack spacing={5} alignment="center">
          <Image systemName={ICON.memory.name} foregroundStyle={ICON.memory.fg} font={14} />
          <Text font={11} fontWeight="semibold" foregroundStyle={GRAY} lineLimit={1}>内存</Text>
          <Text font={fitSize(fmtCompact(d.memUsed), 14)} fontWeight="semibold"
            fontDesign="rounded" monospacedDigit foregroundStyle={INK} lineLimit={1}>
            {fmtCompact(d.memUsed)}
          </Text>
        </HStack>
      </HStack>
    </VStack>
  )
}

// 详细面板指标取值：id -> 显示值（目录在 loon.ts METRICS，设置页可选）
function metricValue(id: string, d: LoonData): string {
  const num = (v?: number) => v !== undefined ? String(v) : "--"
  const onOff = (v?: boolean) => v === undefined ? "--" : v ? "已开启" : "已关闭"
  switch (id) {
    case "connTotal": return num(d.connTotal)
    case "connProxy": return num(d.connProxy)
    case "connDirect": return num(d.connDirect)
    case "connReject": return num(d.connReject)
    case "activeConn": return num(d.activeConn)
    case "ruleCount": return num(d.ruleCount)
    case "pluginCount": return num(d.pluginCount)
    case "policyCount": return num(d.policyCount)
    case "filterCount": return num(d.filterCount)
    case "reqCount": return num(d.reqCount)
    case "reqFailed": return num(d.reqFailed)
    case "avgDuration": return d.avgDurationMs !== undefined ? `${(d.avgDurationMs / 1000).toFixed(1)}s` : "--"
    case "mitmCount": return num(d.mitmCount)
    case "rewriteCount": return num(d.rewriteCount)
    case "scriptCount": return num(d.scriptCount)
    case "scriptOn": return onOff(d.scriptOn)
    case "rewriteOn": return onOff(d.rewriteOn)
    case "mitmOn": return onOff(d.mitmOn)
    case "captureOn": return onOff(d.captureOn)
    case "dnsMode": return d.dnsMode || "--"
    case "uptime": return fmtUptimeCompact(d.uptimeSeconds)
    case "proxyMode": return d.proxyMode || "--"
    case "memUsed": return fmtCompact(d.memUsed)
    case "memPeak": return fmtCompact(d.memPeak)
    case "memPct": return d.memUsed !== undefined && d.memPeak ? `${Math.round(d.memUsed / d.memPeak * 100)}%` : "--"
    case "memGap": return d.memUsed !== undefined && d.memPeak !== undefined ? fmtCompact(Math.max(0, d.memPeak - d.memUsed)) : "--"
    case "memAvailable": return fmtCompact(d.memAvailable)
    case "memLimit": return d.memUsed !== undefined && d.memAvailable !== undefined ? fmtCompact(d.memUsed + d.memAvailable) : "--"
    case "uploadBytes": return fmtCompact(d.uploadBytes)
    case "downloadBytes": return fmtCompact(d.downloadBytes)
    case "airportRemaining": return d.airportTotal ? fmtCompact(d.airportRemaining) : "未配置"
    case "nodeName": return d.nodeName || "--"
    case "downloadSpeed": return d.speedMbps !== undefined ? `${d.speedMbps >= 100 ? d.speedMbps.toFixed(0) : d.speedMbps.toFixed(1)}M` : "--"
    case "nodeLatency": return d.nodeLatencyMs !== undefined ? `${Math.round(d.nodeLatencyMs)}ms` : (d.nodeLatencyErr || "--")
    case "policyGroupName": return d.policyGroupName || "--"
    case "upRate": return fmtRate(d.upRate)
    case "downRate": return fmtRate(d.downRate)
    case "totalTraffic": return fmtCompact(d.totalBytes)
    case "proxyShare": { const t = (d.proxyBytes || 0) + (d.directBytes || 0); return t ? `${Math.round((d.proxyBytes || 0) / t * 100)}%` : "--" }
    case "directShare": { const t = (d.proxyBytes || 0) + (d.directBytes || 0); return t ? `${Math.round((d.directBytes || 0) / t * 100)}%` : "--" }
    case "reqRejected": return num(d.reqRejected)
    case "reqCompleted": return num(d.reqCompleted)
    case "maxDuration": return d.maxDurationMs !== undefined ? `${(d.maxDurationMs / 1000).toFixed(1)}s` : "--"
    case "topPolicy": return d.topPolicy || "--"
    case "topPolicyShare": return d.topPolicyShare !== undefined ? `${d.topPolicyShare}%` : "--"
    case "topHost": return d.topHost || "--"
    case "topHostBytes": return fmtCompact(d.topHostBytes)
    case "topRule": return d.topRule || "--"
    case "topRuleCount": return num(d.topRuleCount)
    case "dnsCache": return num(d.dnsCacheCount)
    case "dnsFallback": return onOff(d.dnsFallback)
    case "airportUsed": return d.airportTotal ? fmtCompact(Math.max(0, d.airportTotal - (d.airportRemaining || 0))) : "未配置"
    case "airportPct": return d.airportTotal ? `${Math.round((d.airportRemaining || 0) / d.airportTotal * 100)}%` : "未配置"
    case "memShare": { const t = (d.memUsed || 0) + (d.memAvailable || 0); return d.memUsed !== undefined && t ? `${Math.round(d.memUsed / t * 100)}%` : "--" }
    case "memAvailShare": { const t = (d.memUsed || 0) + (d.memAvailable || 0); return d.memAvailable !== undefined && t ? `${Math.round(d.memAvailable / t * 100)}%` : "--" }
    case "activeShare": return d.activeConn !== undefined && d.connTotal ? `${Math.round(d.activeConn / d.connTotal * 100)}%` : "--"
    case "connProxyShare": return d.connProxy !== undefined && d.connTotal ? `${Math.round(d.connProxy / d.connTotal * 100)}%` : "--"
    case "connDirectShare": return d.connDirect !== undefined && d.connTotal ? `${Math.round(d.connDirect / d.connTotal * 100)}%` : "--"
    case "rejectShare": return d.connReject !== undefined && d.connTotal ? `${Math.round(d.connReject / d.connTotal * 100)}%` : "--"
    case "reqFailShare": return d.reqFailed !== undefined && d.reqCount ? `${Math.round(d.reqFailed / d.reqCount * 100)}%` : "--"
    case "uploadShare": { const t = (d.uploadBytes || 0) + (d.downloadBytes || 0); return t ? `${Math.round((d.uploadBytes || 0) / t * 100)}%` : "--" }
    case "rateTotal": return d.upRate !== undefined || d.downRate !== undefined ? fmtRate((d.upRate || 0) + (d.downRate || 0)) : "--"
    case "mediaOk": case "aiOk": {
      const ids = id === "mediaOk" ? SVC_MEDIA : SVC_AI
      if (!d.svc) return "待检测"
      const ok = ids.filter(x => d.svc![x] === "可用").length
      const pending = ids.filter(x => !d.svc![x] || d.svc![x] === "待检测").length
      return pending === ids.length ? "待检测" : `${ok}/${ids.length}`
    }
    default: return id.startsWith("svc") ? (d.svc?.[id] || "待检测") : "--"
  }
}
function detailItems(ids: string[], d: LoonData) {
  return ids.map(id => {
    const m = METRICS.find(x => x.id === id) || METRICS[0]
    return { label: m.label, icon: m.icon, fg: m.fg, value: metricValue(id, d) }
  })
}

function Large({ d, w }: { d: LoonData; w: number }) {
  const pad = 16
  const innerW = w - pad * 2
  const total = (d.proxyBytes || 0) + (d.directBytes || 0)
  const proxyPct = total > 0 ? Math.round(((d.proxyBytes || 0) / total) * 100) : 0
  const barW = clamp(Math.round(innerW * proxyPct / 100), 0, innerW)
  const chipW = Math.floor((innerW - 10) / 2)
  const udTotal = (d.uploadBytes || 0) + (d.downloadBytes || 0)
  const upPct = udTotal > 0 ? (d.uploadBytes || 0) / udTotal : 0.5
  const airportPct = d.airportTotal ? clamp((d.airportRemaining || 0) / d.airportTotal, 0, 1) : 0
  const accent = CC.airport || accentOf(d.flowMode)
  const refreshReq = Storage.get<number>(KEY_REFRESH_REQ, { shared: true }) || 0
  const refreshing = refreshReq > d.fetchedAt && Date.now() - refreshReq < 30000
  const updated = new Date(refreshing ? refreshReq : d.fetchedAt)
  const hh = String(updated.getHours()).padStart(2, "0")
  const mm = String(updated.getMinutes()).padStart(2, "0")
  const ss = String(updated.getSeconds()).padStart(2, "0")
  const connItems = detailItems(SETTINGS.detailLeft, d)
  const memItems = detailItems(SETTINGS.detailRight, d)
  const blockW = SETTINGS.showAirport && SETTINGS.showUpDown ? chipW : innerW
  const airportBarW = Math.round(blockW * airportPct)
  const upBarW = clamp(Math.round(blockW * upPct), 0, blockW)
  const airportBlock = (
        <VStack alignment="leading" spacing={5} frame={{ width: blockW, alignment: "leading" }}>
          <HStack spacing={5} alignment="center">
            <Image systemName="airplane" foregroundStyle={accent} font={12} />
            <Text font={11} fontWeight="semibold" foregroundStyle={GRAY} lineLimit={1}>剩余流量</Text>
            <Text font={13} fontWeight="semibold" fontDesign="rounded"
              monospacedDigit foregroundStyle={accent} lineLimit={1}>
              {d.airportTotal ? fmtCompact(d.airportRemaining) : "未配置"}
            </Text>
          </HStack>
          <HStack spacing={0} frame={{ width: blockW }}>
            {airportBarW > 0
              ? <ZStack frame={{ width: airportBarW, height: 8 }}>
                  <RoundedRectangle fill={accent} cornerRadius={4} frame={{ width: airportBarW, height: 8 }} />
                  {airportBarW < blockW
                    ? <Rectangle fill={accent} frame={{ width: 4, height: 8 }}
                        offset={{ x: airportBarW / 2 - 2, y: 0 }} />
                    : null}
                </ZStack>
              : null}
            {blockW - airportBarW > 0
              ? <ZStack frame={{ width: blockW - airportBarW, height: 8 }}>
                  <RoundedRectangle fill={dyn("#D8E4F8", "#2A3448")} cornerRadius={4}
                    frame={{ width: blockW - airportBarW, height: 8 }} />
                  {airportBarW > 0
                    ? <Rectangle fill={dyn("#D8E4F8", "#2A3448")} frame={{ width: 4, height: 8 }}
                        offset={{ x: -(blockW - airportBarW) / 2 + 2, y: 0 }} />
                    : null}
                </ZStack>
              : null}
          </HStack>
        </VStack>
  )
  const upDownBlock = (
        <VStack alignment="leading" spacing={5} frame={{ width: blockW, alignment: "leading" }}>
          <HStack frame={{ width: blockW }}>
            <HStack spacing={3} alignment="center">
              <Image systemName="arrowshape.up.fill" foregroundStyle={UP_GREEN} font={12} />
              <Text font={12} fontWeight="semibold" fontDesign="rounded"
                monospacedDigit foregroundStyle={UP_GREEN} lineLimit={1}>{fmtCompact(d.uploadBytes)}</Text>
            </HStack>
            <Spacer />
            <HStack spacing={3} alignment="center">
              <Text font={12} fontWeight="semibold" fontDesign="rounded"
                monospacedDigit foregroundStyle={DOWN_PURPLE} lineLimit={1}>{fmtCompact(d.downloadBytes)}</Text>
              <Image systemName="arrowshape.down.fill" foregroundStyle={DOWN_PURPLE} font={12} />
            </HStack>
          </HStack>
          <HStack spacing={0} frame={{ width: blockW }}>
            {upBarW > 0
              ? <ZStack frame={{ width: upBarW, height: 8 }}>
                  <RoundedRectangle fill={UP_GREEN} cornerRadius={4} frame={{ width: upBarW, height: 8 }} />
                  {upBarW < blockW
                    ? <Rectangle fill={UP_GREEN} frame={{ width: 4, height: 8 }}
                        offset={{ x: upBarW / 2 - 2, y: 0 }} />
                    : null}
                </ZStack>
              : null}
            {blockW - upBarW > 0
              ? <ZStack frame={{ width: blockW - upBarW, height: 8 }}>
                  <RoundedRectangle fill={DOWN_PURPLE} cornerRadius={4}
                    frame={{ width: blockW - upBarW, height: 8 }} />
                  {upBarW > 0
                    ? <Rectangle fill={DOWN_PURPLE} frame={{ width: 4, height: 8 }}
                        offset={{ x: -(blockW - upBarW) / 2 + 2, y: 0 }} />
                    : null}
                </ZStack>
              : null}
          </HStack>
        </VStack>
  )
  const blocks: { id: string; visible: boolean; el: any }[] = [
    { id: "mode", visible: true, el: (
      <HStack alignment="center" frame={{ width: innerW }}>
        <ModeTiles mode={d.flowMode} size={32} />
        <Spacer />
        <VStack alignment="trailing" spacing={2}>
          <Text font={10.5} foregroundStyle={GRAY} lineLimit={1}>{d.activeProfile || ""}</Text>
          <HStack spacing={4} alignment="center">
            <Text font={10} foregroundStyle={FAINT} lineLimit={1}>
              {refreshing ? `刷新中 ${hh}:${mm}:${ss}` : d.ok ? `更新 ${hh}:${mm}:${ss}` : "未连接 · 显示缓存"}
            </Text>
          </HStack>
        </VStack>
      </HStack>
    ) },
    { id: "total", visible: true, el: (
      <StatPair d={d} innerW={innerW} valueSize={20} upSize={14} labelSize={10} />
    ) },
    { id: "airportUpDown", visible: SETTINGS.showAirport || SETTINGS.showUpDown, el: (
      <HStack spacing={10} alignment="bottom" frame={{ width: innerW }}>
        {SETTINGS.showAirport ? airportBlock : null}
        {SETTINGS.showUpDown ? upDownBlock : null}
      </HStack>
    ) },
    { id: "proxyDirect", visible: true, el: (
      <VStack alignment="leading" spacing={5} frame={{ width: innerW }}>
        <HStack frame={{ width: innerW }}>
          <HStack spacing={5} alignment="center">
            <Image systemName={ICON.proxy.name} foregroundStyle={ICON.proxy.fg} font={13} />
            <Text font={12} fontWeight="semibold" foregroundStyle={GRAY} lineLimit={1}>代理</Text>
            <Text font={13} fontWeight="semibold" fontDesign="rounded"
              monospacedDigit foregroundStyle={INK} lineLimit={1}>
              {fmtCompact(d.proxyBytes)}
            </Text>
          </HStack>
          <Spacer />
          <HStack spacing={5} alignment="center">
            <Text font={13} fontWeight="semibold" fontDesign="rounded"
              monospacedDigit foregroundStyle={INK} lineLimit={1}>
              {fmtCompact(d.directBytes)}
            </Text>
            <Text font={12} fontWeight="semibold" foregroundStyle={GRAY} lineLimit={1}>直连</Text>
            <Image systemName={ICON.direct.name} foregroundStyle={ICON.direct.fg} font={13} />
          </HStack>
        </HStack>
        <HStack spacing={0} frame={{ width: innerW }}>
          {barW > 0
            ? <ZStack frame={{ width: barW, height: 10 }}>
                <RoundedRectangle fill={ICON.proxy.fg} cornerRadius={5} frame={{ width: barW, height: 10 }} />
                {barW < innerW
                  ? <Rectangle fill={ICON.proxy.fg} frame={{ width: 5, height: 10 }}
                      offset={{ x: barW / 2 - 2.5, y: 0 }} />
                  : null}
              </ZStack>
            : null}
          {innerW - barW > 0
            ? <ZStack frame={{ width: innerW - barW, height: 10 }}>
                <RoundedRectangle fill={ICON.direct.fg} cornerRadius={5}
                  frame={{ width: innerW - barW, height: 10 }} />
                {barW > 0
                  ? <Rectangle fill={ICON.direct.fg} frame={{ width: 5, height: 10 }}
                      offset={{ x: -(innerW - barW) / 2 + 2.5, y: 0 }} />
                  : null}
              </ZStack>
            : null}
        </HStack>
      </VStack>
    ) },
    { id: "details", visible: SETTINGS.showDetails, el: (
      <HStack spacing={10} frame={{ width: innerW }}>
        <DetailCard icon={ICON.conn} tint={dyn(tintColor(CC.detailLeft, 0.88), tintColor(CC.detailLeft, 0.82, 0))} w={chipW} h={112} items={connItems} />
        <DetailCard icon={ICON.memory} tint={dyn(tintColor(CC.detailRight, 0.88), tintColor(CC.detailRight, 0.82, 0))} w={chipW} h={112} items={memItems} />
      </HStack>
    ) },
  ]
  const ordered = SETTINGS.blockOrder
    .map(id => blocks.find(b => b.id === id))
    .filter((b): b is { id: string; visible: boolean; el: any } => !!b && b.visible)
  return (
    <VStack alignment="leading" spacing={0} padding={{ horizontal: pad, vertical: 18 }}
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      widgetBackground={dyn("#F5F1E8","#241A12") as any}>
      <Header d={d} innerW={innerW} titleSize={19} toggleW={44} subtitleSize={11} />
      {ordered.map((b, i) => (
        <VStack key={b.id} alignment="leading" spacing={0} frame={{ width: innerW, alignment: "leading" }}>
          <Spacer />
          {b.el}
        </VStack>
      ))}
    </VStack>
  )
}

async function main() {
  const endpoint = Storage.get<string>(KEY_ENDPOINT, { shared: true }) || Storage.get<string>(KEY_ENDPOINT) || DEFAULT_ENDPOINT
  const key = loadKey()
  const family0 = Widget.family
  const prev0 = Storage.get<LoonData>(KEY_CACHE, { shared: true })
  const refreshReq = Storage.get<number>(KEY_REFRESH_REQ, { shared: true }) || 0
  const now = Date.now()
  // 点击刷新链路只取一次数：意图先 reload 显示「刷新中」（这里直接用缓存 present，
  // 不取数），意图取完面板数据写缓存再 reload（缓存新鲜，这里直接用，不再重复取数）。
  // 旧版意图取一遍、widget 生成取一遍、测速后又取一遍，叠起来接近一分钟。
  const refreshing = refreshReq > (prev0?.fetchedAt || 0) && now - refreshReq < 20000
  const fresh = prev0 && prev0.ok && now - prev0.fetchedAt < 60000 && refreshReq <= prev0.fetchedAt
  let data: LoonData
  if (prev0 && (refreshing || fresh)) {
    data = prev0
    // 缓存路径也补最新测速/延迟/服务检测/机场缓存（后台测完 reload 时能立刻显示）
    try {
      const sp = Storage.get<SpeedResult>(KEY_SPEEDTEST, { shared: true })
      if (sp && sp.mbps) data = { ...data, speedMbps: sp.mbps }
      if (data.nodeName) {
        const lc = loadNodeLatencyMap()[data.nodeName]
        if (lc) data = { ...data, nodeLatencyMs: lc.ms, nodeLatencyErr: undefined }
      }
      const svc = loadSvcCache()
      if (Object.keys(svc).length) data = { ...data, svc }
      const ap = loadAirportCached()
      if (ap.total) data = { ...data, airportTotal: ap.total, airportRemaining: ap.remaining }
    } catch {}
  } else {
    // 定时生成与点击刷新同等优化：按需并行取数（fetchLoon 内），上限 6 秒；
    // 超时/失败不写缓存、不冲旧数据，面板保留上次值（从未取到才显示 --）
    data = await Promise.race([
      fetchLoon(endpoint, key, { family: family0 }),
      new Promise<LoonData>(resolve => setTimeout(() => {
        resolve({ ok: false, fetchedAt: prev0?.fetchedAt || Date.now(), error: "连接超时" })
      }, 6000)),
    ])
    if (data.ok) {
      data = mergeLoonData(prev0, data)
      Storage.set(KEY_CACHE, data, { shared: true })
    } else if (prev0 && (prev0.ok || prev0.totalBytes !== undefined)) {
      data = mergeLoonData(prev0, data)
    }
  }
  // 乐观更新：刚点瓷砖切换时先按目标模式显示选中态，60秒内有效，之后以实测为准
  const pending = Storage.get<{ mode: string; at: number }>(KEY_PENDING_MODE, { shared: true })
  if (pending && pending.mode && Date.now() - pending.at < 60000) {
    data = { ...data, flowMode: pending.mode }
  }
  const family = Widget.family
  const { w } = canvas(family)
  const view = family === "systemMedium" ? <Medium d={data} w={w} />
    : family === "systemLarge" ? <Large d={data} w={w} />
    : <Small d={data} w={w} />
  Widget.present(view, {
    reloadPolicy: { policy: "after", date: new Date(Date.now() + (data.ok ? SETTINGS.refreshMinutes : Math.min(SETTINGS.refreshMinutes, 5)) * 60 * 1000) },
  } as any)
}

void main()
