// 作者：KEMO
// 零配置：默认自动连本机 127.0.0.1:9270，先无 Key 试连；Loon 要求授权时才需粘贴本机 Key 一次。
// Loon 本机 MCP 客户端：读 loon_status / loon_memory；交互版另调 loon_mode_switch 切出站模式（需 Loon AI 设置开配置管理权限）。
import { fetch } from "scripting"

export const DEFAULT_ENDPOINT = "http://127.0.0.1:9270/mcp"
export const KEY_ENDPOINT = "loon.widget.endpoint"
export const KEY_APIKEY = "loon.widget.apikey"
export const KEY_CACHE = "loon.widget.cache"
export const KEY_AIRPORT_URL = "loon.widget.airport.url"
export const KEY_AIRPORT_MANUAL = "loon.widget.airport.manual"
export const KEY_AIRPORT_CACHE = "loon.widget.airport.cache"
export const KEY_SETTINGS = "loon.widget.settings"
export const KEY_PENDING_MODE = "loon.widget.pendingMode"
export const KEY_NODE_LATENCY = "loon.widget.nodeLatency"
export const KEY_SVC_CACHE = "loon.widget.svcCache"
export const KEY_SPEEDTEST = "loon.widget.speedtest"
export const KEY_SPEED_REFRESH_AT = "loon.widget.speedRefreshAt"
export const KEY_NODE_LATENCY_MAP = "loon.widget.nodeLatencyMap"
export const KEY_LATENCY_REFRESH_AT = "loon.widget.latencyRefreshAt"
export const KEY_REFRESH_REQ = "loon.widget.refreshReqAt"
export const KEY_REFRESH_LOCK = "loon.widget.refreshLockAt"

// 基础设置（设置页 index 写、widget 读，存共享域；Key 不在这里，仍走钥匙串）
export interface WidgetSettings {
  theme: "system" | "light" | "dark"
  refreshMinutes: number
  showAirport: boolean
  showUpDown: boolean
  showDetails: boolean
  detailLeft: string[]   // 连接卡 6 个位置的指标 id
  detailRight: string[]  // 内存卡 6 个位置的指标 id
  showLogo: boolean      // 中/大号是否显示 logo（小号本无）
  showLoonText: boolean  // 标题是否带 LOON 字样
  blockOrder: string[]   // 大号板块顺序（mode/total/airportUpDown/proxyDirect/details）
  switchStyle: "default" | "balloon" // 右上角开关样式：默认开关 / 气球
  policyGroup: string    // 详细面板节点指标看哪个策略组（空=自动选第一个手动组）
  bgColor: string        // 小组件背景色（空=默认暖粉渐变，original=最初原版渐变）
  bgColor2: string       // 小组件渐变第二色（空=单色生成渐变）
  pageBgColor: string    // 设置页背景色（inherit=跟随小组件；空=默认；original=原版；与小组件分开搭配）
  pageBgColor2: string   // 设置页渐变第二色（空=单色生成渐变）
  themeColors: Record<string, string>   // 主题色：direct/rule/proxy（空=默认蓝/橙/红）
  controlColors: Record<string, string> // 控件色：proxy/direct/airport/upload/download/detailLeft/detailRight/total/uptime/memory/conn
  speedOnRefresh: boolean // 点 logo/标题刷新面板时顺带轻测下载速度（4MiB，60秒冷却）
  latencyOnRefresh: boolean // 点 logo/标题刷新面板时顺带测节点延迟（60秒冷却）
  speedGroup: string     // 测速策略组（空=自动；仅用于测速/地区显示，不切换策略）
  speedBudgetMiB: number // 深测流量预算 32/64/128 MiB
}
export const DEFAULT_THEME_COLORS: Record<string, string> = { direct: "#2E7CF6", rule: "#FF7A00", proxy: "#FF375F" }
export const DEFAULT_CONTROL_COLORS: Record<string, string> = {
  proxy: "#2E7CF6", direct: "#34C759", airport: "", upload: "#2FBF71", download: "#6C6CF5",
  detailLeft: "#2E7CF6", detailRight: "#34C759", total: "#FF7A00", uptime: "#F5A623", memory: "#5AC8B8", conn: "#8E6CF0",
}
function validColors(v: any, defaults: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of Object.keys(defaults)) out[k] = v && typeof v[k] === "string" ? v[k] : ""
  return out
}
export const BLOCKS = [
  { id: "mode", label: "模式按钮与配置信息" },
  { id: "total", label: "总流量与时长" },
  { id: "airportUpDown", label: "机场信息与累计上下行" },
  { id: "proxyDirect", label: "代理与直连" },
  { id: "details", label: "详细信息" },
]
export const DEFAULT_BLOCK_ORDER = BLOCKS.map(b => b.id)
function validBlockOrder(v: any): string[] {
  const ids = new Set(DEFAULT_BLOCK_ORDER)
  const arr = Array.isArray(v) ? v.filter((x: any) => ids.has(x)) : []
  const uniq = [...new Set(arr)]
  return [...uniq, ...DEFAULT_BLOCK_ORDER.filter(id => !uniq.includes(id))]
}
// 详细面板可选指标目录（设置页与 widget 共用）：字段均经 MCP 只读工具实测可得
// loon_status / loon_memory / loon_rule_stats / loon_request_stats /
// loon_script_status / loon_rewrite_status / loon_mitm_status / loon_dns_status / loon_policy_list
export interface MetricDef { id: string; label: string; icon: string; fg: string }
export const METRICS: MetricDef[] = [
  { id: "connTotal", label: "连接总计", icon: "link.circle.fill", fg: "#8E6CF0" },
  { id: "connProxy", label: "代理连接", icon: "paperplane.fill", fg: "#2E7CF6" },
  { id: "connDirect", label: "直连连接", icon: "arrow.right.circle.fill", fg: "#34C759" },
  { id: "connReject", label: "拒绝连接", icon: "xmark.circle.fill", fg: "#F43F6E" },
  { id: "activeConn", label: "活跃连接", icon: "bolt.circle.fill", fg: "#F5A623" },
  { id: "ruleCount", label: "规则总数", icon: "list.bullet.circle.fill", fg: "#5AC8B8" },
  { id: "pluginCount", label: "启用插件", icon: "puzzlepiece.extension.fill", fg: "#F5A623" },
  { id: "policyCount", label: "策略组数", icon: "square.grid.2x2.fill", fg: "#8E6CF0" },
  { id: "filterCount", label: "节点筛选", icon: "line.3.horizontal.decrease.circle.fill", fg: "#2E7CF6" },
  { id: "reqCount", label: "请求总数", icon: "tray.full.fill", fg: "#5AC8B8" },
  { id: "reqFailed", label: "失败请求", icon: "exclamationmark.circle.fill", fg: "#FF375F" },
  { id: "avgDuration", label: "平均耗时", icon: "timer", fg: "#F5A623" },
  { id: "mitmCount", label: "MITM请求", icon: "lock.shield.fill", fg: "#8E6CF0" },
  { id: "rewriteCount", label: "复写命中", icon: "pencil.circle.fill", fg: "#2E7CF6" },
  { id: "scriptCount", label: "脚本命中", icon: "chevron.left.forwardslash.chevron.right", fg: "#34C759" },
  { id: "scriptOn", label: "脚本状态", icon: "play.circle.fill", fg: "#34C759" },
  { id: "rewriteOn", label: "复写状态", icon: "pencil.and.outline", fg: "#2E7CF6" },
  { id: "mitmOn", label: "MITM状态", icon: "lock.circle.fill", fg: "#8E6CF0" },
  { id: "captureOn", label: "抓包状态", icon: "record.circle.fill", fg: "#FF375F" },
  { id: "dnsMode", label: "DNS模式", icon: "network", fg: "#5AC8B8" },
  { id: "uptime", label: "运行时长", icon: "clock.fill", fg: "#F5A623" },
  { id: "proxyMode", label: "代理模式", icon: "arrow.triangle.branch", fg: "#FF7A00" },
  { id: "memUsed", label: "内存占用", icon: "memorychip.fill", fg: "#5AC8B8" },
  { id: "memPeak", label: "内存峰值", icon: "arrow.up.circle.fill", fg: "#FF7A00" },
  { id: "memPct", label: "占峰比例", icon: "chart.pie.fill", fg: "#F5A623" },
  { id: "memGap", label: "距峰差值", icon: "arrow.down.circle.fill", fg: "#2E7CF6" },
  { id: "memAvailable", label: "可用内存", icon: "checkmark.circle.fill", fg: "#34C759" },
  { id: "memLimit", label: "内存上限", icon: "gauge.with.dots.needle.67percent", fg: "#8E6CF0" },
  { id: "uploadBytes", label: "累计上传", icon: "arrowshape.up.fill", fg: "#2FBF71" },
  { id: "downloadBytes", label: "累计下载", icon: "arrowshape.down.fill", fg: "#6C6CF5" },
  { id: "airportRemaining", label: "机场剩余", icon: "airplane", fg: "#FF7A00" },
  { id: "nodeName", label: "选中节点", icon: "server.rack", fg: "#2E7CF6" },
  { id: "nodeLatency", label: "节点延迟", icon: "gauge.with.dots.needle.33percent", fg: "#34C759" },
  { id: "policyGroupName", label: "策略组", icon: "square.stack.3d.up.fill", fg: "#8E6CF0" },
  { id: "upRate", label: "上传速率", icon: "arrow.up.circle.fill", fg: "#2FBF71" },
  { id: "downRate", label: "下载速率", icon: "arrow.down.circle.fill", fg: "#6C6CF5" },
  { id: "totalTraffic", label: "总流量", icon: "arrow.up.arrow.down.circle.fill", fg: "#FF7A00" },
  { id: "proxyShare", label: "代理占比", icon: "chart.pie.fill", fg: "#2E7CF6" },
  { id: "directShare", label: "直连占比", icon: "chart.pie.fill", fg: "#34C759" },
  { id: "reqRejected", label: "拒绝请求", icon: "hand.raised.circle.fill", fg: "#F43F6E" },
  { id: "reqCompleted", label: "完成请求", icon: "checkmark.circle.fill", fg: "#34C759" },
  { id: "maxDuration", label: "最长耗时", icon: "hourglass.circle.fill", fg: "#F5A623" },
  { id: "topPolicy", label: "流量策略", icon: "arrow.triangle.branch", fg: "#8E6CF0" },
  { id: "topPolicyShare", label: "策略占比", icon: "percent", fg: "#8E6CF0" },
  { id: "topHost", label: "主机排行", icon: "globe", fg: "#2E7CF6" },
  { id: "topHostBytes", label: "主机流量", icon: "chart.bar.fill", fg: "#5AC8B8" },
  { id: "topRule", label: "命中规则", icon: "list.bullet.rectangle.fill", fg: "#F5A623" },
  { id: "topRuleCount", label: "规则命中", icon: "target", fg: "#FF7A00" },
  { id: "dnsCache", label: "DNS缓存", icon: "internaldrive.fill", fg: "#5AC8B8" },
  { id: "dnsFallback", label: "DNS回退", icon: "arrow.uturn.backward.circle.fill", fg: "#2E7CF6" },
  { id: "airportUsed", label: "机场已用", icon: "airplane.departure", fg: "#F43F6E" },
  { id: "airportPct", label: "剩余占比", icon: "battery.75percent", fg: "#34C759" },
  { id: "mediaOk", label: "流媒体可用", icon: "play.tv.fill", fg: "#F43F6E" },
  { id: "aiOk", label: "AI服务可用", icon: "sparkles", fg: "#8E6CF0" },
  { id: "svcNetflix", label: "Netflix", icon: "n.circle.fill", fg: "#E50914" },
  { id: "svcDisney", label: "Disney+", icon: "d.circle.fill", fg: "#2E7CF6" },
  { id: "svcSpotify", label: "Spotify", icon: "music.note.circle.fill", fg: "#1DB954" },
  { id: "svcTikTok", label: "TikTok", icon: "music.note", fg: "#25F4EE" },
  { id: "svcYouTube", label: "YouTube", icon: "play.rectangle.fill", fg: "#FF0000" },
  { id: "svcPrime", label: "Prime", icon: "play.circle.fill", fg: "#00A8E1" },
  { id: "svcChatGPT", label: "ChatGPT", icon: "bubble.left.and.bubble.right.fill", fg: "#10A37F" },
  { id: "svcClaude", label: "Claude", icon: "c.circle.fill", fg: "#D97757" },
  { id: "svcGemini", label: "Gemini", icon: "sparkle", fg: "#4285F4" },
  { id: "svcDeepSeek", label: "DeepSeek", icon: "magnifyingglass.circle.fill", fg: "#4D6BFE" },
  { id: "svcGrok", label: "Grok", icon: "x.circle.fill", fg: "#9A9AA0" },
  { id: "svcPerplexity", label: "Perplexity", icon: "questionmark.circle.fill", fg: "#20808D" },
  { id: "downloadSpeed", label: "下载速度", icon: "gauge.with.dots.needle.100percent", fg: "#FF7A00" },
  { id: "memShare", label: "内存占比", icon: "memorychip.fill", fg: "#F43F6E" },
  { id: "memAvailShare", label: "可用占比", icon: "chart.pie.fill", fg: "#34C759" },
  { id: "activeShare", label: "活跃占比", icon: "bolt.circle.fill", fg: "#F5A623" },
  { id: "connProxyShare", label: "代理连接占比", icon: "paperplane.fill", fg: "#2E7CF6" },
  { id: "connDirectShare", label: "直连连接占比", icon: "arrow.right.circle.fill", fg: "#34C759" },
  { id: "rejectShare", label: "拒绝占比", icon: "xmark.circle.fill", fg: "#F43F6E" },
  { id: "reqFailShare", label: "失败占比", icon: "exclamationmark.circle.fill", fg: "#FF375F" },
  { id: "uploadShare", label: "上传占比", icon: "arrowshape.up.fill", fg: "#2FBF71" },
  { id: "rateTotal", label: "速率合计", icon: "arrow.up.arrow.down.circle.fill", fg: "#8E6CF0" },
]
export const DEFAULT_DETAIL_LEFT = ["connTotal", "connProxy", "connDirect", "connReject", "ruleCount", "pluginCount"]
export const DEFAULT_DETAIL_RIGHT = ["memUsed", "memPeak", "memPct", "memGap", "memAvailable", "memLimit"]
function validDetail(v: any, fallback: string[]): string[] {
  const ids = new Set(METRICS.map(m => m.id))
  const arr = Array.isArray(v) ? v.filter((x: any) => ids.has(x)) : []
  return fallback.map((f, i) => arr[i] || f)
}
export const DEFAULT_SETTINGS: WidgetSettings = {
  theme: "system", refreshMinutes: 15,
  showAirport: true, showUpDown: true, showDetails: true,
  detailLeft: DEFAULT_DETAIL_LEFT, detailRight: DEFAULT_DETAIL_RIGHT,
  showLogo: true, showLoonText: true, blockOrder: DEFAULT_BLOCK_ORDER, switchStyle: "default", policyGroup: "", bgColor: "", bgColor2: "",
  themeColors: {}, controlColors: {}, speedGroup: "", speedBudgetMiB: 32, pageBgColor: "inherit", pageBgColor2: "", speedOnRefresh: false, latencyOnRefresh: false,
}
export function loadSettings(): WidgetSettings {
  const s = Storage.get<Partial<WidgetSettings>>(KEY_SETTINGS, { shared: true }) || {}
  return {
    theme: s.theme === "light" || s.theme === "dark" ? s.theme : "system",
    refreshMinutes: [5, 15, 30, 60].includes(s.refreshMinutes as number)
      ? (s.refreshMinutes as number) : DEFAULT_SETTINGS.refreshMinutes,
    showAirport: s.showAirport !== false,
    showUpDown: s.showUpDown !== false,
    showDetails: s.showDetails !== false,
    detailLeft: validDetail(s.detailLeft, DEFAULT_DETAIL_LEFT),
    detailRight: validDetail(s.detailRight, DEFAULT_DETAIL_RIGHT),
    showLogo: s.showLogo !== false,
    showLoonText: s.showLoonText !== false,
    blockOrder: validBlockOrder(s.blockOrder),
    switchStyle: s.switchStyle === "balloon" ? "balloon" : "default",
    policyGroup: typeof s.policyGroup === "string" ? s.policyGroup : "",
    bgColor: typeof s.bgColor === "string" ? s.bgColor : "",
    bgColor2: typeof s.bgColor2 === "string" ? s.bgColor2 : "",
    pageBgColor: typeof s.pageBgColor === "string" ? s.pageBgColor : "inherit",
    pageBgColor2: typeof s.pageBgColor2 === "string" ? s.pageBgColor2 : "",
    speedOnRefresh: s.speedOnRefresh === true,
    latencyOnRefresh: s.latencyOnRefresh === true,
    themeColors: validColors(s.themeColors, DEFAULT_THEME_COLORS),
    controlColors: validColors(s.controlColors, DEFAULT_CONTROL_COLORS),
    speedGroup: typeof s.speedGroup === "string" ? s.speedGroup : "",
    speedBudgetMiB: [32, 64, 128].includes(s.speedBudgetMiB as number) ? (s.speedBudgetMiB as number) : 32,
  }
}

// 背景渐变：默认暖粉（中间深度）；选了自定义色则按该色生成深浅两套渐变
export const BG_PRESETS = [
  { label: "默认", color: "" },
  { label: "原版", color: "original" },
  { label: "暖橙", color: "#FF7A00" },
  { label: "天空蓝", color: "#2E7CF6" },
  { label: "薄荷绿", color: "#34C759" },
  { label: "葡萄紫", color: "#8E6CF0" },
  { label: "樱花粉", color: "#F43F6E" },
  { label: "石墨灰", color: "#8E8E93" },
]
function parseColor(c: string): number[] | null {
  const h = c.trim().match(/^#([0-9a-fA-F]{6})$/)
  if (h) return [0, 2, 4].map(i => parseInt(h[1].slice(i, i + 2), 16))
  const h3 = c.trim().match(/^#([0-9a-fA-F]{3})$/)
  if (h3) return h3[1].split("").map(x => parseInt(x + x, 16))
  const r = c.trim().match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)
  if (r) return [Number(r[1]), Number(r[2]), Number(r[3])]
  return null
}
function mix(rgb: number[], target: number, amt: number): string {
  const v = rgb.map(x => Math.round(x + (target - x) * amt))
  return "#" + v.map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase()
}
export function tintColor(color: string, amt: number, target = 255): string {
  const rgb = parseColor(color)
  return rgb ? mix(rgb, target, amt) : color
}
export function bgGradient(bgColor: string, bgColor2 = ""): any {
  const grad = (colors: string[]) => ({
    gradient: colors.map((color, i) => ({ color, location: [0, 0.55, 1][i] })),
    startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 },
  })
  if (bgColor === "original") return {
    light: grad(["#FFFFFF", "#FFF8F0", "#FFE9E4"]),
    dark: grad(["#242426", "#1E1B18", "#211A1D"]),
  }
  const rgb = bgColor ? parseColor(bgColor) : null
  if (!rgb) return {
    light: grad(["#FFFBF5", "#FFF1E4", "#FFE7DE"]),
    dark: grad(["#1E1E20", "#1A1713", "#1C1518"]),
  }
  const rgb2 = bgColor2 ? parseColor(bgColor2) : null
  if (rgb2) return {
    light: grad([mix(rgb, 255, 0.88), mix(rgb.map((x, i) => (x + rgb2[i]) / 2), 255, 0.82), mix(rgb2, 255, 0.76)]),
    dark: grad([mix(rgb, 0, 0.88), mix(rgb.map((x, i) => (x + rgb2[i]) / 2), 0, 0.90), mix(rgb2, 0, 0.86)]),
  }
  return {
    light: grad([mix(rgb, 255, 0.93), mix(rgb, 255, 0.84), mix(rgb, 255, 0.74)]),
    dark: grad([mix(rgb, 0, 0.86), mix(rgb, 0, 0.91), mix(rgb, 0, 0.88)]),
  }
}
export function saveSettings(s: WidgetSettings) {
  Storage.set(KEY_SETTINGS, s, { shared: true })
}
// 节点延迟按节点名缓存（设置页策略组列表只读缓存显示，不批量测速）；
// 兼容旧版单节点缓存 KEY_NODE_LATENCY，写入时两份同步。
export function loadNodeLatencyMap(): Record<string, { at: number; ms: number }> {
  const map = Storage.get<Record<string, { at: number; ms: number }>>(KEY_NODE_LATENCY_MAP, { shared: true }) || {}
  const legacy = Storage.get<{ at: number; node: string; ms?: number }>(KEY_NODE_LATENCY, { shared: true })
  if (legacy && legacy.node && legacy.ms !== undefined && !map[legacy.node])
    map[legacy.node] = { at: legacy.at, ms: legacy.ms }
  return map
}
export function cachedNodeLatency(node?: string): number | undefined {
  if (!node || /^(DIRECT|REJECT.*)$/i.test(node)) return undefined
  const e = loadNodeLatencyMap()[node]
  // 缓存不过期清空：显示上次实测值，直到下次测速更新（过期只触发后台重测）
  return e ? e.ms : undefined
}
export function saveNodeLatency(node: string, ms: number) {
  const at = Date.now()
  Storage.set(KEY_NODE_LATENCY, { at, node, ms }, { shared: true })
  const map = loadNodeLatencyMap()
  map[node] = { at, ms }
  Storage.set(KEY_NODE_LATENCY_MAP, map, { shared: true })
}
// Key 只存本机系统钥匙串，不写进脚本、不进共享域。
export function loadKey(): string {
  return Keychain.get(KEY_APIKEY) || ""
}
export function saveKey(k: string) {
  Keychain.set(KEY_APIKEY, k)
}

export interface LoonData {
  ok: boolean
  error?: string
  fetchedAt: number
  uptimeSeconds?: number
  flowMode?: string // direct | rule | proxy
  proxyMode?: string
  activeProfile?: string
  totalBytes?: number
  directBytes?: number
  proxyBytes?: number
  connTotal?: number
  connDirect?: number
  connProxy?: number
  connReject?: number
  memUsed?: number
  memPeak?: number
  memAvailable?: number
  ruleCount?: number
  pluginCount?: number
  airportTotal?: number
  airportRemaining?: number
  uploadBytes?: number
  downloadBytes?: number
  activeConn?: number
  reqCount?: number
  reqFailed?: number
  avgDurationMs?: number
  mitmCount?: number
  rewriteCount?: number
  scriptCount?: number
  scriptOn?: boolean
  rewriteOn?: boolean
  mitmOn?: boolean
  captureOn?: boolean
  dnsMode?: string
  policyCount?: number
  filterCount?: number
  upRate?: number // B/s，两次刷新累计差/时间差
  downRate?: number
  nodeName?: string       // 所选策略组当前选中节点
  nodeLatencyMs?: number  // 节点延迟（benchmark 实测，成功缓存10分钟）
  nodeLatencyErr?: string // 延迟失败简码：无权限/超时/无节点/测速失败
  policyGroupName?: string
  reqRejected?: number
  reqCompleted?: number
  maxDurationMs?: number
  topPolicy?: string
  topPolicyShare?: number
  topHost?: string
  topHostBytes?: number
  topRule?: string
  topRuleCount?: number
  dnsCacheCount?: number
  dnsFallback?: boolean
  svc?: Record<string, string> // 流媒体/AI 检测：id -> 可用|受限|待检测
  speedMbps?: number      // 设置页测速缓存的下载速度（上次实测，不过期清空）
}

// 合并上次缓存与本次取数：本次没取到/取失败的字段（undefined）绝不覆盖旧值。
// 根源修复：旧版 widget 生成直接 Storage.set(本次数据)，小号只取 status、
// 或定时生成时内存/规则/请求等单项超时，就会把缓存里已有字段整批冲成空，
// 面板随即一片 --；意图里 {...prev, ...data} 同理，undefined 也会覆盖。
export function mergeLoonData(prev: LoonData | null | undefined, next: LoonData): LoonData {
  if (!prev) return next
  if (!next.ok) return { ...prev, ok: false, error: next.error || "未连接" }
  const out: any = { ...prev }
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined || v === null || v === "") continue
    if (k === "svc" && typeof v === "object") {
      const svc: Record<string, string> = { ...(prev.svc || {}) }
      for (const [id, val] of Object.entries(v as Record<string, string>))
        if (val && (val !== "待检测" || !svc[id])) svc[id] = val
      out.svc = svc
    } else out[k] = v
  }
  out.ok = true
  delete out.error
  out.fetchedAt = next.fetchedAt
  // 节点变了且本次没新延迟：旧节点的延迟不能冒充新节点
  if (next.nodeName && prev.nodeName && next.nodeName !== prev.nodeName
      && next.nodeLatencyMs === undefined) {
    delete out.nodeLatencyMs
    out.nodeLatencyErr = next.nodeLatencyErr || "待测"
  }
  if (out.nodeLatencyMs !== undefined) delete out.nodeLatencyErr
  if (next.airportTotal !== undefined && next.airportRemaining === undefined)
    delete out.airportRemaining
  return out as LoonData
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ])
}

async function rpc(endpoint: string, key: string, session: string | null,
  id: number | null, method: string, params: any, timeoutMs = 6000): Promise<{ result?: any; session: string | null }> {
  const body: any = { jsonrpc: "2.0", method, params }
  if (id !== null) body.id = id
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
    "MCP-Protocol-Version": "2025-06-18",
  }
  if (key) headers["Authorization"] = `Bearer ${key}`
  if (session) headers["Mcp-Session-Id"] = session
  const res = await withTimeout(fetch(endpoint, {
    method: "POST", headers, body: JSON.stringify(body),
  }), timeoutMs)
  const newSession = (res.headers && (res.headers.get ? res.headers.get("mcp-session-id") : null)) || session
  if (id === null) return { session: newSession }
  const text = await res.text()
  // 兼容普通 JSON 与 SSE(data: ...) 两种返回
  const payloads = text.split("\n").filter(l => l.startsWith("data:")).map(l => l.slice(5).trim())
  const candidates = payloads.length ? payloads : [text]
  for (const c of candidates) {
    try {
      const msg = JSON.parse(c)
      if (msg.id === id) {
        if (msg.error) throw new Error(msg.error.message || "mcp error")
        return { result: msg.result, session: newSession }
      }
    } catch (e: any) {
      if (e && e.message && e.message !== "mcp error" && !String(e.message).includes("JSON")) throw e
    }
  }
  throw new Error(`HTTP ${res.status}`)
}

function parseToolText(result: any): any {
  if (result && result.structuredContent) return result.structuredContent
  const item = result && Array.isArray(result.content)
    ? (result.content.find((c: any) => c && typeof c.text === "string") || result.content[0])
    : null
  if (!item || typeof item.text !== "string") return null
  try { return JSON.parse(item.text) } catch { return { _text: item.text } }
}

// benchmark 返回字段各版本不一：深搜 latency/delay/ping/rtt/duration/elapsed 类键，
// 值可能是数字、"123"、"123ms"；纯文本返回则正则抓 "123 ms"。
function extractLatencyMs(v: any, depth = 0): number | undefined {
  if (v === null || v === undefined || depth > 4) return undefined
  if (typeof v === "string") {
    const m = v.match(/(\d+(?:\.\d+)?)\s*ms\b/i)
    return m ? Number(m[1]) : undefined
  }
  if (typeof v !== "object") return undefined
  for (const [k, val] of Object.entries(v)) {
    if (/latency|delay|ping|rtt|duration|elapsed|response_?time/i.test(k)) {
      const n = typeof val === "number" ? val
        : typeof val === "string" ? Number(val.replace(/ms$/i, "").trim()) : NaN
      if (isFinite(n) && n >= 0) return n
      const inner = extractLatencyMs(val, depth + 1)
      if (inner !== undefined) return inner
    }
  }
  for (const val of Object.values(v)) {
    const inner = extractLatencyMs(val, depth + 1)
    if (inner !== undefined) return inner
  }
  return undefined
}

// 面板按需取数：只调当前面板真正显示的数据。
// 旧版不管选没选，串行调 status/memory/rule_stats/request_stats + 6 个状态工具
// + 排行 + 服务检测，点击刷新还要在意图和 widget 生成里各跑一遍、测速后再跑一遍，
// 叠起来接近一分钟。现在：按尺寸/板块/已选指标决定调用清单，全部并行 RPC；
// 机场/服务检测只读缓存（网络拉取不进面板刷新链路），排行短超时、超时用上次缓存补。
export interface FetchOpts { family?: string } // systemSmall/systemMedium/systemLarge；不传=按大号并集（意图里不知道尺寸）
export async function fetchLoon(endpoint: string, key: string, opts: FetchOpts = {}): Promise<LoonData> {
  const base: LoonData = { ok: false, fetchedAt: Date.now() }
  endpoint = endpoint || DEFAULT_ENDPOINT
  const settings0 = loadSettings()
  const family = opts.family || "systemLarge"
  const selected = family === "systemLarge" && settings0.showDetails
    ? [...settings0.detailLeft, ...settings0.detailRight] : []
  const has = (...ids: string[]) => ids.some(id => selected.includes(id))
  const needMemory = family === "systemMedium"
    || has("memUsed", "memPeak", "memPct", "memGap", "memAvailable", "memLimit", "memShare", "memAvailShare")
  const needRuleStats = has("ruleCount", "pluginCount")
  const needReqStats = (family === "systemLarge" && settings0.showUpDown)
    || has("activeConn", "activeShare", "reqCount", "reqFailed", "reqFailShare", "avgDuration",
      "mitmCount", "rewriteCount", "scriptCount", "uploadBytes", "downloadBytes", "upRate",
      "downRate", "rateTotal", "uploadShare", "reqRejected", "reqCompleted", "maxDuration", "topPolicyShare")
  const extraTools: [string, string][] = []
  if (has("scriptOn")) extraTools.push(["script", "loon_script_status"])
  if (has("rewriteOn")) extraTools.push(["rewrite", "loon_rewrite_status"])
  if (has("mitmOn", "captureOn")) extraTools.push(["mitm", "loon_mitm_status"])
  if (has("dnsMode", "dnsFallback")) extraTools.push(["dns", "loon_dns_status"])
  if (has("policyCount", "nodeName", "nodeLatency", "policyGroupName")) extraTools.push(["policy", "loon_policy_list"])
  if (has("filterCount")) extraTools.push(["filter", "loon_node_filter_list"])
  const topJobs: [string, string, string][] = []
  if (has("topPolicy", "topPolicyShare")) topJobs.push(["topPolicy", "policy", "downloadBytes"])
  if (has("topHost", "topHostBytes")) topJobs.push(["topHost", "domain", "downloadBytes"])
  if (has("topRule", "topRuleCount")) topJobs.push(["topRule", "rule", "count"])
  try {
    let r = await rpc(endpoint, key, null, 1, "initialize", {
      protocolVersion: "2025-06-18", capabilities: {},
      clientInfo: { name: "loon-traffic-widget", version: "1.0.0" },
    }, 2000)
    let session = r.session
    r = await rpc(endpoint, key, session, null, "notifications/initialized", {}, 800)
    session = r.session
    // 全部并行：同一会话不同 id，本地回环并发无压力；单项失败只让该项显示 --/缓存
    let eid = 2
    const call = async (name: string, args: any = {}, timeoutMs = 2000) => {
      try {
        const rr = await rpc(endpoint, key, session, eid++, "tools/call", { name, arguments: args }, timeoutMs)
        if (rr.result && rr.result.isError) return null
        return parseToolText(rr.result) || {}
      } catch { return null }
    }
    const jobs: Record<string, Promise<any>> = { status: call("loon_status", {}, 2500) }
    if (needMemory) jobs.mem = call("loon_memory")
    if (needRuleStats) jobs.stats = call("loon_rule_stats")
    if (needReqStats) jobs.reqStats = call("loon_request_stats")
    for (const [k, name] of extraTools) jobs[k] = call(name, {}, 1500)
    for (const [k, groupBy, orderBy] of topJobs)
      jobs[k] = call("loon_request_top", { groupBy, orderBy, limit: 1 }, 1500)
    if (has("dnsCache")) jobs.dnsCache = call("loon_dns_cache_list", { limit: 0 }, 1500)
    const keys = Object.keys(jobs)
    const vals = await Promise.all(keys.map(k => jobs[k]))
    const got: any = {}
    keys.forEach((k, i) => { got[k] = vals[i] || {} })
    if (!keys.includes("status") || !vals[0]) return { ...base, error: "未连接" }
    const s = got.status, mem = got.mem || {}, stats = got.stats || {}, reqStats = got.reqStats || {}
    const extra = got, topExtra = got
    const numOrUndef = (v: any) => {
      const n = typeof v === "number" ? v : (typeof v === "string" ? Number(v) : NaN)
      return isFinite(n) ? n : undefined
    }
    const nodeInfo = (items: any) => {
      if (!Array.isArray(items) || !items.length) return {}
      const grp = items.find((g: any) => g.name === settings0.policyGroup)
        || items.find((g: any) => g.type === "select" && g.selected && g.count > 1)
        || items.find((g: any) => g.selected)
      if (!grp) return {}
      let node = grp.selected
      const sub = items.find((g: any) => g.name === node && g.selected)
      if (sub) node = sub.selected
      return { nodeName: node, policyGroupName: grp.name }
    }
    const out: LoonData = {
      ok: true, fetchedAt: Date.now(),
      uptimeSeconds: s.uptimeSeconds,
      flowMode: s.flowMode, proxyMode: s.proxyMode, activeProfile: s.activeProfile,
      totalBytes: s.traffic?.totalBytes,
      directBytes: s.traffic?.directBytes,
      proxyBytes: s.traffic?.proxyBytes,
      connTotal: s.connections?.total,
      connDirect: s.connections?.direct,
      connProxy: s.connections?.proxy,
      connReject: s.connections?.reject,
      memUsed: mem.usedBytes, memPeak: mem.peakBytes, memAvailable: mem.availableBytes,
      ruleCount: stats.count,
      pluginCount: Array.isArray(stats.sources) ? stats.sources.filter((x: any) => x.kind === "plugin").length : undefined,
      uploadBytes: numOrUndef(reqStats.uploadBytes),
      downloadBytes: numOrUndef(reqStats.downloadBytes),
      activeConn: numOrUndef(reqStats.statuses?.active),
      reqCount: numOrUndef(reqStats.count),
      reqFailed: numOrUndef(reqStats.failed),
      avgDurationMs: numOrUndef(reqStats.avgDurationMs),
      mitmCount: numOrUndef(reqStats.mitm),
      rewriteCount: numOrUndef(reqStats.rewrite),
      scriptCount: numOrUndef(reqStats.script),
      scriptOn: typeof extra.script?.enabled === "boolean" ? extra.script.enabled : undefined,
      rewriteOn: typeof extra.rewrite?.enabled === "boolean" ? extra.rewrite.enabled : undefined,
      mitmOn: typeof extra.mitm?.enabled === "boolean" ? extra.mitm.enabled : undefined,
      captureOn: typeof extra.mitm?.captureEnabled === "boolean" ? extra.mitm.captureEnabled : undefined,
      dnsMode: extra.dns?.ipMode ? `${extra.dns.ipMode}${Array.isArray(extra.dns.doh) && extra.dns.doh.length ? "+DoH" : ""}` : undefined,
      policyCount: numOrUndef(extra.policy?.total),
      ...nodeInfo(extra.policy?.items),
      filterCount: numOrUndef(extra.filter?.total),
      reqRejected: numOrUndef(reqStats.statuses?.rejected ?? reqStats.rejected),
      reqCompleted: numOrUndef(reqStats.statuses?.completed),
      maxDurationMs: numOrUndef(reqStats.maxDurationMs),
      topPolicy: topExtra.topPolicy?.items?.[0]?.key,
      topPolicyShare: (() => { const it = topExtra.topPolicy?.items?.[0]
        const tot = numOrUndef(reqStats.downloadBytes)
        return it && tot ? Math.round((numOrUndef(it.downloadBytes) || 0) / tot * 100) : undefined })(),
      topHost: topExtra.topHost?.items?.[0]?.key,
      topHostBytes: numOrUndef(topExtra.topHost?.items?.[0]?.downloadBytes),
      topRule: topExtra.topRule?.items?.[0]?.key,
      topRuleCount: numOrUndef(topExtra.topRule?.items?.[0]?.count),
      dnsCacheCount: numOrUndef(topExtra.dnsCache?.total),
      dnsFallback: typeof extra.dns?.fallback === "boolean" ? extra.dns.fallback : undefined,
    }
    if (has("nodeLatency")) {
      if (!out.nodeName || /^(DIRECT|REJECT.*)$/i.test(out.nodeName)) out.nodeLatencyErr = "无节点"
      else {
        const lc = loadNodeLatencyMap()[out.nodeName]
        if (lc) out.nodeLatencyMs = lc.ms
        else out.nodeLatencyErr = "待测" // benchmark 不进面板刷新，靠点击后台测/测速卡更新
      }
    }
    // 服务检测只读缓存，不在面板刷新里发 12 个探针（缓存由设置页/后台更新）
    if (selected.some(id => id === "mediaOk" || id === "aiOk" || id.startsWith("svc")))
      out.svc = loadSvcCache()
    // 机场只读缓存/手动值，订阅链接网络拉取不阻塞面板
    const ap = loadAirportCached()
    if (ap.total) { out.airportTotal = ap.total; out.airportRemaining = ap.remaining }
    // 上传/下载速率：与上次缓存累计差/时间差（间隔 20 秒~2 小时才算）
    try {
      const prev = Storage.get<LoonData>(KEY_CACHE, { shared: true })
      const dt = prev ? (out.fetchedAt - prev.fetchedAt) / 1000 : 0
      if (prev && dt >= 20 && dt <= 7200) {
        if (out.uploadBytes !== undefined && prev.uploadBytes !== undefined && out.uploadBytes >= prev.uploadBytes)
          out.upRate = (out.uploadBytes - prev.uploadBytes) / dt
        if (out.downloadBytes !== undefined && prev.downloadBytes !== undefined && out.downloadBytes >= prev.downloadBytes)
          out.downRate = (out.downloadBytes - prev.downloadBytes) / dt
      }
    } catch { /* 速率算不出保留上次速率 */ }
    try {
      const sp = Storage.get<SpeedResult>(KEY_SPEEDTEST, { shared: true })
      if (sp && sp.mbps) out.speedMbps = sp.mbps
    } catch { /* 无测速缓存保留上次 */ }
    // 全字段合并：本次按尺寸/指标没取的、单项超时失败的，都保留上次值不显示 --
    try { return mergeLoonData(Storage.get<LoonData>(KEY_CACHE, { shared: true }), out) }
    catch { return out }
  } catch (e: any) {
    const m = String(e && e.message || "")
    return { ...base, error: /401|403|unauthorized|forbidden/i.test(m) ? "需粘贴本机Key一次" : m === "timeout" ? "先打开Loon开启本机MCP" : "先打开Loon开启本机MCP" }
  }
}

// 机场缓存只读（面板刷新用）：手动值或上次订阅头结果，不发网络请求
export function loadAirportCached(): { total?: number; remaining?: number } {
  const cache = Storage.get<{ at: number; total?: number; remaining?: number }>(KEY_AIRPORT_CACHE, { shared: true })
  if (cache && cache.total) return cache
  const manual = Storage.get<{ totalGB?: number; remainingGB?: number }>(KEY_AIRPORT_MANUAL, { shared: true })
  if (manual && manual.totalGB)
    return { total: manual.totalGB * 1024 ** 3, remaining: (manual.remainingGB || 0) * 1024 ** 3 }
  return {}
}

// 流媒体/AI 服务检测：
// MCP 无此工具，主动请求各服务公开页（经当前 Loon 分流），按状态码+页面地区限制文案判定。
// 受限文案/451=受限；200/跳转且无受限文案=可用；403/429/5xx/超时/验证=待检测，不编造。
// 仅详细面板选中相关指标时才测，缓存3小时，模式/节点变了重测。
const SVC: [string, string, RegExp][] = [
  ["svcNetflix", "https://www.netflix.com/title/81215567", /netflix is not available|unblocker or proxy/i],
  ["svcDisney", "https://www.disneyplus.com/", /disney\+ is (currently )?unavailable in your/i],
  ["svcSpotify", "https://open.spotify.com/", /spotify (?:isn't|is not) available in your/i],
  ["svcTikTok", "https://www.tiktok.com/", /tiktok is not available in your/i],
  ["svcYouTube", "https://www.youtube.com/watch?v=aqz-KE-bpKQ", /uploader has not made this video available in your country/i],
  ["svcPrime", "https://www.primevideo.com/", /video is currently unavailable to watch in your location/i],
  ["svcChatGPT", "https://chatgpt.com/", /unsupported_country_region_territory|openai.s services are not available in your country/i],
  ["svcClaude", "https://claude.ai/", /claude (?:isn't|is not) available in your (country|region)/i],
  ["svcGemini", "https://gemini.google.com/", /gemini (?:isn't|is not) (?:yet )?available in your/i],
  ["svcDeepSeek", "https://chat.deepseek.com/", /deepseek is unavailable in your/i],
  ["svcGrok", "https://grok.com/", /grok is not available in your/i],
  ["svcPerplexity", "https://www.perplexity.ai/", /perplexity is unavailable in your/i],
]
async function probeSvc(url: string, restricted: RegExp): Promise<string> {
  try {
    const res: any = await withTimeout(fetch(url, {
      method: "GET", headers: { "Cache-Control": "no-cache" },
    } as any), 4500)
    const status = res.status || 0
    if (status === 451) return "受限"
    if (status === 403 || status === 429 || status >= 500 || !status) return "待检测"
    let body = ""
    try { body = (await res.text()).slice(0, 300000) } catch {}
    const visible = body.replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    if (restricted.test(visible) || /not available in your (country|region)|当前地区不可用/i.test(visible)) return "受限"
    if (/just a moment|verify you are human|请完成人机验证/i.test(visible)) return "待检测"
    if (status >= 200 && status < 400) return "可用"
    return "待检测"
  } catch { return "待检测" }
}
export function loadSvcCache(): Record<string, string> {
  try { return Storage.get<{ svc: Record<string, string> }>(KEY_SVC_CACHE, { shared: true })?.svc || {} }
  catch { return {} }
}
export async function fetchSvc(scope: string): Promise<Record<string, string>> {
  const cache = Storage.get<{ at: number; scope: string; svc: Record<string, string> }>(KEY_SVC_CACHE, { shared: true })
  if (cache && cache.scope === scope && Date.now() - cache.at < 3 * 3600 * 1000) return cache.svc
  const svc: Record<string, string> = {}
  for (let i = 0; i < SVC.length; i += 4) {
    const batch = SVC.slice(i, i + 4)
    const results = await Promise.all(batch.map(([, url, re]) => probeSvc(url, re)))
    batch.forEach(([id], j) => { svc[id] = results[j] })
  }
  // 全部待检测多半是网络/超时：保留上次结果不显示待检测，下次刷新重试
  if (!Object.values(svc).some(v => v !== "待检测"))
    return cache && cache.svc ? cache.svc : svc
  if (cache && cache.svc)
    for (const id of Object.keys(svc))
      if (svc[id] === "待检测" && cache.svc[id] && cache.svc[id] !== "待检测") svc[id] = cache.svc[id]
  Storage.set(KEY_SVC_CACHE, { at: Date.now(), scope, svc }, { shared: true })
  return svc
}
export const SVC_MEDIA = ["svcNetflix", "svcDisney", "svcSpotify", "svcTikTok", "svcYouTube", "svcPrime"]
export const SVC_AI = ["svcChatGPT", "svcClaude", "svcGemini", "svcDeepSeek", "svcGrok", "svcPerplexity"]

export function fmtBytes(n?: number): string {
  if (n === undefined || n === null || isNaN(n)) return "--"
  const units = ["B", "KB", "MB", "GB", "TB"]
  let v = n, i = 0
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return `${v >= 100 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`
}

export function fmtUptime(sec?: number): string {
  if (sec === undefined || sec === null) return "--"
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60)
  if (d > 0) return `${d}天 ${h}时`
  if (h > 0) return `${h}时 ${m}分`
  return `${m}分`
}

export function modeLabel(mode?: string): string {
  return mode === "rule" ? "自动分流" : mode === "proxy" ? "全局代理" : mode === "direct" ? "全部直连" : "未知模式"
}

// 切换出站模式：direct 全局直连 / rule 自动分流 / proxy 全局代理
// 工具 loon_mode_switch 需 Loon AI 设置里开启「配置管理」权限，否则返回错误
export async function switchMode(endpoint: string, key: string, mode: string): Promise<boolean> {
  if (!key) return false
  try {
    let r = await rpc(endpoint, key, null, 1, "initialize", {
      protocolVersion: "2025-06-18", capabilities: {},
      clientInfo: { name: "loon-traffic-widget", version: "1.0.0" },
    })
    let session = r.session
    r = await rpc(endpoint, key, session, null, "notifications/initialized", {})
    session = r.session
    const res = await rpc(endpoint, key, session, 2, "tools/call",
      { name: "loon_mode_switch", arguments: { mode } })
    if (res.result && res.result.isError) return false
    // 回读确认：loon_mode_status 实测返回 {mode, accessAllowed}
    try {
      const chk = await rpc(endpoint, key, res.session, 3, "tools/call",
        { name: "loon_mode_status", arguments: {} })
      const st = parseToolText(chk.result) || {}
      return st.mode === mode
    } catch { return true }
  } catch { return false }
}

// 机场流量：Loon MCP 130 个工具里没有订阅额度工具（只有节点订阅增删/刷新，无总流量/剩余读数），
// 改走机场订阅链接的 subscription-userinfo 响应头（upload/download/total/expire），
// 链接在设置页填、只存钥匙串；机场不返回该头时用设置页手动填的总量/剩余（GB）。
export async function fetchAirport(): Promise<{ total?: number; remaining?: number }> {
  const manual = Storage.get<{ totalGB?: number; remainingGB?: number }>(KEY_AIRPORT_MANUAL, { shared: true })
  const manualResult = manual && manual.totalGB
    ? { total: manual.totalGB * 1024 ** 3, remaining: (manual.remainingGB || 0) * 1024 ** 3 }
    : {}
  const url = Keychain.get(KEY_AIRPORT_URL) || ""
  if (!url) return manualResult
  const cache = Storage.get<{ at: number; total?: number; remaining?: number }>(KEY_AIRPORT_CACHE, { shared: true })
  if (cache && Date.now() - cache.at < 60 * 60 * 1000 && cache.total) return cache
  try {
    const res = await withTimeout(fetch(url, { method: "GET", headers: { "User-Agent": "clash.meta" } }), 6000)
    const info = res.headers && res.headers.get ? (res.headers.get("subscription-userinfo") || "") : ""
    const kv: Record<string, number> = {}
    for (const part of info.split(";")) {
      const [k, v] = part.split("=").map(x => x && x.trim())
      if (k && v) kv[k] = Number(v)
    }
    if (kv.total) {
      const out = { at: Date.now(), total: kv.total, remaining: Math.max(0, kv.total - (kv.upload || 0) - (kv.download || 0)) }
      Storage.set(KEY_AIRPORT_CACHE, out, { shared: true })
      return out
    }
  } catch { /* 机场链接拉不到走手动值/缓存 */ }
  return cache && cache.total ? cache : manualResult
}

// 机场流量自动获取：MCP 无订阅额度工具，但小组件在本机读用户自己的配置，
// 从 [Remote Proxy] 段提取订阅链接（只在本机内存里用、不保存不外发），
// 请求其 subscription-userinfo 头拿 total/剩余。需 Loon AI 设置允许读配置。
export async function fetchAirportFromProfile(endpoint: string, key: string): Promise<{ total?: number; remaining?: number }> {
  const cache = Storage.get<{ at: number; total?: number; remaining?: number }>(KEY_AIRPORT_CACHE, { shared: true })
  if (cache && Date.now() - cache.at < 60 * 60 * 1000 && cache.total) return cache
  if (!key) return {}
  try {
    let r = await rpc(endpoint, key, null, 1, "initialize", {
      protocolVersion: "2025-06-18", capabilities: {},
      clientInfo: { name: "loon-traffic-widget", version: "1.0.0" },
    })
    let session = r.session
    r = await rpc(endpoint, key, session, null, "notifications/initialized", {})
    session = r.session
    const res = await rpc(endpoint, key, session, 2, "tools/call",
      { name: "loon_profile_get", arguments: {} })
    const raw = JSON.stringify(res.result || {})
    let text = raw
    try { const t = parseToolText(res.result); if (t) text = typeof t === "string" ? t : (t.content || t.profile || JSON.stringify(t)) } catch {}
    const section = text.split(/\[Remote Proxy\]/i)[1]?.split(/\n\[/)[0] || text
    const urls = Array.from(new Set(section.match(/https?:\/\/[^\s"',\\]+/g) || []))
    for (const url of urls.slice(0, 5)) {
      try {
        const resp = await withTimeout(fetch(url, { method: "GET", headers: { "User-Agent": "clash.meta" } }), 6000)
        const info = resp.headers && resp.headers.get ? (resp.headers.get("subscription-userinfo") || "") : ""
        const kv: Record<string, number> = {}
        for (const part of info.split(";")) {
          const [k, v] = part.split("=").map(x => x && x.trim())
          if (k && v) kv[k] = Number(v)
        }
        if (kv.total) {
          const out = { at: Date.now(), total: kv.total, remaining: Math.max(0, kv.total - (kv.upload || 0) - (kv.download || 0)) }
          Storage.set(KEY_AIRPORT_CACHE, out, { shared: true })
          return out
        }
      } catch { /* 下一条链接 */ }
    }
  } catch { /* 读配置被拒等，走设置页链接/手动 */ }
  return cache && cache.total ? cache : {}
}

// 设置页选策略组：只取组名/类型/选中节点，不取凭据
export async function fetchPolicyGroups(endpoint: string, key: string):
  Promise<{ name: string; type?: string; selected?: string }[]> {
  if (!key) return []
  try {
    let r = await rpc(endpoint, key, null, 1, "initialize", {
      protocolVersion: "2025-06-18", capabilities: {},
      clientInfo: { name: "loon-traffic-widget", version: "1.0.0" },
    })
    let session = r.session
    r = await rpc(endpoint, key, session, null, "notifications/initialized", {})
    session = r.session
    const res = await rpc(endpoint, key, session, 2, "tools/call",
      { name: "loon_policy_list", arguments: { limit: 100 } })
    const data = parseToolText(res.result) || {}
    return (Array.isArray(data.items) ? data.items : [])
      .map((g: any) => ({ name: g.name, type: g.type, selected: g.selected }))
      .filter((g: any) => g.name)
  } catch { return [] }
}


// 测速：Cloudflare 下载经当前 Loon 分流，
// 轻测 4MiB、深测 10 秒内最多跑满预算（32/64/128MiB），会真实消耗蜂窝/代理流量。
// 测速策略组仅用于选节点测延迟/显示，不切换 Loon 策略；下载走当前分流结果。
export interface SpeedResult {
  at: number
  mbps: number
  bytes: number
  seconds: number
  kind: "light" | "deep"
  budgetMiB?: number
  group?: string
  node?: string
}
export function loadSpeedResult(): SpeedResult | null {
  return Storage.get<SpeedResult>(KEY_SPEEDTEST, { shared: true }) || null
}
// 刷新面板时顺带轻测：60 秒冷却防连点刷流量（每次约 4MiB），失败保留历史不覆盖。
// 返回是否真的测了（测完调用方再 reload 一次显示新速度）。
export async function maybeSpeedOnRefresh(): Promise<boolean> {
  const settings = loadSettings()
  if (!settings.speedOnRefresh) return false
  const last = Storage.get<number>(KEY_SPEED_REFRESH_AT, { shared: true }) || 0
  if (Date.now() - last < 60 * 1000) return false
  Storage.set(KEY_SPEED_REFRESH_AT, Date.now(), { shared: true })
  try {
    await runDownloadSpeed("light", settings.speedBudgetMiB, settings.speedGroup || undefined)
    return true
  } catch { return false }
}
// 刷新面板时顺带测节点延迟：60 秒冷却防连点；刚测过（缓存 60 秒内）也跳过，
// 避免与详细面板指标的自动测延迟重复。测速组优先，其次详细面板策略组，都没选则自动组。
export async function maybeLatencyOnRefresh(endpoint: string, key: string): Promise<boolean> {
  try {
  const settings = loadSettings()
  if (!settings.latencyOnRefresh || !key) return false
  const last = Storage.get<number>(KEY_LATENCY_REFRESH_AT, { shared: true }) || 0
  if (Date.now() - last < 60 * 1000) return false
  const legacy = Storage.get<{ at: number }>(KEY_NODE_LATENCY, { shared: true })
  if (legacy && Date.now() - legacy.at < 60 * 1000) return false
  Storage.set(KEY_LATENCY_REFRESH_AT, Date.now(), { shared: true })
  const r = await runNodeLatency(endpoint, key, settings.speedGroup || settings.policyGroup)
  return r.ms !== undefined
  } catch { return false }
}
async function downloadChunk(bytes: number): Promise<number> {
  const res: any = await withTimeout(fetch(
    `https://speed.cloudflare.com/__down?bytes=${bytes}&r=${Date.now()}${Math.random()}`,
    { method: "GET", headers: { "Cache-Control": "no-cache" } } as any), 20000)
  if (!res || (res.status && res.status >= 400)) throw new Error(`HTTP ${res && res.status}`)
  if (typeof res.arrayBuffer === "function") {
    const buf = await res.arrayBuffer()
    return buf ? buf.byteLength : 0
  }
  const t = await res.text()
  return t ? t.length : 0
}
export async function runDownloadSpeed(kind: "light" | "deep", budgetMiB: number,
  group?: string, node?: string): Promise<SpeedResult> {
  const MiB = 1024 * 1024
  const budget = kind === "light" ? 4 * MiB : budgetMiB * MiB
  const deadline = kind === "light" ? Date.now() + 20000 : Date.now() + 10000
  const chunk = 4 * MiB
  let done = 0
  const start = Date.now()
  if (kind === "light") {
    done = await downloadChunk(budget)
  } else {
    // 4 路并行分块下载，跑满预算或到 10 秒为止；最后一块可能略超
    let issued = 0
    const worker = async () => {
      while (issued < budget && Date.now() < deadline) {
        const n = Math.min(chunk, budget - issued)
        issued += n
        try { done += await downloadChunk(n) } catch { break }
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
  }
  const seconds = Math.max(0.1, (Date.now() - start) / 1000)
  if (!done) throw new Error("测速失败：没下载到数据")
  const result: SpeedResult = {
    at: Date.now(), mbps: done * 8 / seconds / 1e6, bytes: done, seconds,
    kind, budgetMiB: kind === "deep" ? budgetMiB : undefined, group, node,
  }
  Storage.set(KEY_SPEEDTEST, result, { shared: true })
  return result
}
// 测节点延迟：读测速组（或自动组）当前选中节点，benchmark 实测；不切换策略
export async function runNodeLatency(endpoint: string, key: string, groupName: string):
  Promise<{ group?: string; node?: string; ms?: number; err?: string }> {
  if (!key) return { err: "待配置 Key" }
  try {
    const groups = await fetchPolicyGroups(endpoint, key)
    const grp = groups.find(g => g.name === groupName)
      || groups.find(g => g.type === "select" && g.selected)
      || groups.find(g => g.selected)
    if (!grp || !grp.selected) return { err: "无节点" }
    let node = grp.selected
    const sub = groups.find(g => g.name === node && g.selected)
    if (sub && sub.selected) node = sub.selected
    if (/^(DIRECT|REJECT.*)$/i.test(node)) return { group: grp.name, node, err: "无节点" }
    let r = await rpc(endpoint, key, null, 1, "initialize", {
      protocolVersion: "2025-06-18", capabilities: {},
      clientInfo: { name: "loon-traffic-widget", version: "1.0.0" },
    })
    let session = r.session
    r = await rpc(endpoint, key, session, null, "notifications/initialized", {})
    session = r.session
    const br = await rpc(endpoint, key, session, 2, "tools/call",
      { name: "loon_benchmark_node", arguments: { node } }, 15000)
    if (br.result && br.result.isError) {
      const t = JSON.stringify(br.result.content || "")
      return { group: grp.name, node, err: /permission|not allowed|unauthor|forbidden/i.test(t) ? "无权限" : "测速失败" }
    }
    const ms = extractLatencyMs(br.result)
    if (ms !== undefined) {
      saveNodeLatency(node, ms)
      return { group: grp.name, node, ms }
    }
    return { group: grp.name, node, err: "测速失败" }
  } catch (e: any) {
    return { err: e && e.message === "timeout" ? "超时" : "测速失败" }
  }
}
export function fmtSpeed(mbps?: number): string {
  if (mbps === undefined || !isFinite(mbps)) return "--"
  return mbps >= 100 ? `${mbps.toFixed(0)} Mbps` : `${mbps.toFixed(1)} Mbps`
}

// 清除全部数据：钥匙串 Key/订阅链接 + 共享/私有存储的全部设置与缓存，恢复首次使用状态
export function clearAllData() {
  for (const k of [KEY_APIKEY, KEY_AIRPORT_URL]) {
    try { (Keychain as any).remove?.(k) } catch {}
    try { Keychain.set(k, "") } catch {}
  }
  const keys = [KEY_ENDPOINT, KEY_APIKEY, KEY_CACHE, KEY_AIRPORT_URL, KEY_AIRPORT_MANUAL,
    KEY_AIRPORT_CACHE, KEY_SETTINGS, KEY_PENDING_MODE, KEY_NODE_LATENCY, KEY_SVC_CACHE,
    KEY_SPEEDTEST, KEY_SPEED_REFRESH_AT, KEY_NODE_LATENCY_MAP, KEY_LATENCY_REFRESH_AT, KEY_REFRESH_REQ, KEY_REFRESH_LOCK]
  for (const k of keys) {
    try { (Storage as any).remove?.(k, { shared: true }) } catch {}
    try { (Storage as any).remove?.(k) } catch {}
    try { Storage.set(k, null, { shared: true }) } catch {}
    try { Storage.set(k, null) } catch {}
  }
}
