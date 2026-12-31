// 基础设置页（App 内）：连接 Loon / 机场订阅 / 主题 / 刷新间隔 / 显示开关
// 卡片分组、选中态按钮；设置存共享域 widget 能读，Key 仍存钥匙串。
import { Button, Circle, ColorPicker, EditButton, ForEach, HStack, Image, List, Navigation, NavigationStack, RoundedRectangle, ScrollView, Link, SecureField, Spacer, Text, TextField, Toggle, VStack, Widget, ZStack, useState } from "scripting"
import {
  DEFAULT_ENDPOINT, KEY_AIRPORT_CACHE, KEY_AIRPORT_MANUAL, KEY_AIRPORT_URL,
  BLOCKS, KEY_CACHE, KEY_ENDPOINT, LoonData, METRICS, WidgetSettings, fetchAirport, fetchLoon, fmtBytes, fmtUptime,
  BG_PRESETS, bgGradient, cachedNodeLatency, fetchPolicyGroups, fmtSpeed, loadSpeedResult, runDownloadSpeed, runNodeLatency, SpeedResult, DEFAULT_THEME_COLORS, DEFAULT_CONTROL_COLORS, loadKey, clearAllData, loadSettings, modeLabel, saveKey, saveSettings, switchMode,
} from "./loon"

// 设计语言跟随小组件：同款背景渐变、卡片淡色、模式主色调（直连蓝/分流橙/代理红）、大圆角
const ORANGE = "#FF7A00"
const BLUE = "#2E7CF6"
const RED = "#FF375F"
const cachedMode = Storage.get<LoonData>(KEY_CACHE, { shared: true })?.flowMode
const SETTINGS0 = loadSettings()
const ACCENT = (cachedMode && SETTINGS0.themeColors[cachedMode]) || (cachedMode === "direct" ? BLUE : cachedMode === "proxy" ? RED : ORANGE)
const THEME0 = SETTINGS0.theme
const dyn = (light: string, dark: string): any =>
  THEME0 === "light" ? light : THEME0 === "dark" ? dark : { light, dark }
// 卡片半透明：透出背景渐变/自定义背景色（毛玻璃感），内层行同步半透明，文字保持不透明
const CARD = dyn("rgba(255,255,255,0.55)", "rgba(44,44,46,0.55)")
const ROW = dyn("rgba(255,255,255,0.45)", "rgba(30,30,32,0.45)")
const UNSEL = dyn("rgba(240,240,243,0.55)", "rgba(58,58,60,0.55)")
// 浅色背景下半透明卡片边界不清：加一圈描边（浅色暖灰、深色微白）明确边界
const CARD_BORDER = dyn("rgba(150,110,85,0.35)", "rgba(255,255,255,0.10)")
const INK = dyn("#1A1A1C", "#F5F5F7")
const GRAY = dyn("#7E7E86", "#B8B8BE")

function Card({ title, badge, collapsible, defaultOpen, children }: {
  title: string; badge?: string; collapsible?: boolean; defaultOpen?: boolean; children: any
}) {
  const [open, setOpen] = useState(defaultOpen !== false)
  return (
    <VStack alignment="leading" spacing={12} padding={16}
      frame={{ maxWidth: "infinity", alignment: "leading" }}
      background={<RoundedRectangle fill={CARD} cornerRadius={22}
        stroke={{ shapeStyle: CARD_BORDER, strokeStyle: { lineWidth: 1 } } as any} />}
      clipShape={{ type: "rect", cornerRadius: 22 } as any}>
      <HStack frame={{ maxWidth: "infinity" }} contentShape="rect"
        onTapGesture={collapsible ? () => setOpen(!open) : undefined}>
        <Text font={17} fontWeight="bold" foregroundStyle={INK}>{title}</Text>
        <Spacer />
        {badge ? <Text font={13} fontWeight="semibold" foregroundStyle={ACCENT}>{badge}</Text> : null}
        {collapsible
          ? <Image systemName={open ? "chevron.up" : "chevron.down"} foregroundStyle={GRAY} font={13} />
          : null}
      </HStack>
      {!collapsible || open ? children : null}
    </VStack>
  )
}

// 背景颜色选择（预设色板 + 自定义双色渐变）：小组件与设置页各一份、互不影响
function BgPicker({ label, color, color2, inherit, onChange }: {
  label: string; color: string; color2: string; inherit?: boolean
  onChange: (patch: { color?: string; color2?: string }) => void
}) {
  return (
    <VStack alignment="leading" spacing={8} frame={{ maxWidth: "infinity", alignment: "leading" }}>
      <Text font={13} fontWeight="semibold" foregroundStyle={INK}>{label}</Text>
      <HStack spacing={6} frame={{ maxWidth: "infinity", alignment: "leading" }}>
        {inherit ? (
          <VStack spacing={4} contentShape="rect" onTapGesture={() => onChange({ color: "inherit", color2: "" })}>
            <ZStack frame={{ width: 30, height: 30 }}>
              <Circle fill={UNSEL} frame={{ width: 26, height: 26 }} />
              {color === "inherit"
                ? <Image systemName="checkmark" foregroundStyle={ACCENT} font={13} />
                : <Image systemName="link" foregroundStyle={GRAY} font={12} />}
            </ZStack>
            <Text font={10} foregroundStyle={color === "inherit" ? ACCENT : GRAY}>跟随</Text>
          </VStack>
        ) : null}
        {BG_PRESETS.map(pr => {
          const active = color === pr.color
          return (
            <VStack key={pr.label} spacing={4} contentShape="rect"
              onTapGesture={() => onChange({ color: pr.color })}>
              <ZStack frame={{ width: 30, height: 30 }}>
                <Circle fill={pr.color === "original" ? "#FFE9E4" : pr.color || "#FFD9CE"} frame={{ width: 26, height: 26 }} />
                {active ? <Image systemName="checkmark" foregroundStyle="#FFFFFF" font={13} /> : null}
              </ZStack>
              <Text font={10} foregroundStyle={active ? ACCENT : GRAY}>{pr.label}</Text>
            </VStack>
          )
        })}
      </HStack>
      {color !== "inherit" ? (
        <VStack alignment="leading" spacing={8} frame={{ maxWidth: "infinity", alignment: "leading" }}>
          <ColorPicker title="自定义颜色一" supportsOpacity={false}
            value={((color && color !== "original") ? color : "#FF7A00") as any}
            onChanged={(v: any) => onChange({ color: String(v) })} />
          <ColorPicker title="自定义渐变色二（可选）" supportsOpacity={false}
            value={(color2 || "#F43F6E") as any}
            onChanged={(v: any) => onChange({ color2: String(v) })} />
          {color2
            ? <Text font={13} fontWeight="semibold" foregroundStyle={ACCENT}
                contentShape="rect" onTapGesture={() => onChange({ color2: "" })}>清除渐变色二（单色渐变）</Text>
            : null}
        </VStack>
      ) : null}
    </VStack>
  )
}

// 分段选择：选中主色调底白字，未选中半透明底
function Segmented({ options, value, onChange }: {
  options: { value: string; label: string }[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
      {options.map(o => {
        const active = o.value === value
        return (
          <Text key={o.value} font={15} fontWeight="semibold"
            foregroundStyle={active ? "#FFFFFF" : INK}
            padding={{ vertical: 11 }}
            frame={{ maxWidth: "infinity", alignment: "center" }}
            background={active ? ACCENT : UNSEL}
            clipShape={{ type: "rect", cornerRadius: 12 } as any}
            contentShape="rect"
            onTapGesture={() => onChange(o.value)}>
            {active ? `✓ ${o.label}` : o.label}
          </Text>
        )
      })}
    </HStack>
  )
}


// 详细面板指标选择：点位置行展开指标网格（图标+名称），选中即保存
function MetricPicker({ title, tint, ids, onChange }: {
  title: string; tint: any; ids: string[]; onChange: (ids: string[]) => void
}) {
  const [open, setOpen] = useState(-1)
  const rows = [0, 1, 2]
  return (
    <VStack alignment="leading" spacing={8} padding={12}
      frame={{ maxWidth: "infinity", alignment: "leading" }}
      background={tint} clipShape={{ type: "rect", cornerRadius: 16 } as any}>
      <Text font={14} fontWeight="bold" foregroundStyle={INK}>{title}</Text>
      {rows.map(r => (
        <HStack key={r} spacing={8} frame={{ maxWidth: "infinity" }}>
          {[0, 1].map(c => {
            const idx = r * 2 + c
            const m = METRICS.find(x => x.id === ids[idx]) || METRICS[0]
            const active = open === idx
            return (
              <HStack key={c} spacing={5} alignment="center"
                padding={{ horizontal: 10, vertical: 9 }}
                frame={{ maxWidth: "infinity", alignment: "leading" }}
                background={active ? ACCENT : ROW}
                clipShape={{ type: "rect", cornerRadius: 12 } as any}
                contentShape="rect"
                onTapGesture={() => setOpen(active ? -1 : idx)}>
                <Image systemName={m.icon} foregroundStyle={active ? "#FFFFFF" : m.fg} font={12} />
                <Text font={13} fontWeight="semibold" foregroundStyle={active ? "#FFFFFF" : INK} lineLimit={1}>{m.label}</Text>
                <Spacer />
                <Image systemName={active ? "chevron.up" : "chevron.down"} foregroundStyle={active ? "#FFFFFF" : GRAY} font={10} />
              </HStack>
            )
          })}
        </HStack>
      ))}
      {open >= 0 ? (
        <VStack alignment="leading" spacing={6} frame={{ maxWidth: "infinity", alignment: "leading" }}>
          {Array.from({ length: Math.ceil(METRICS.length / 3) }, (_, r) => (
            <HStack key={r} spacing={6} frame={{ maxWidth: "infinity" }}>
              {METRICS.slice(r * 3, r * 3 + 3).map(m => {
                const selected = ids[open] === m.id
                return (
                  <HStack key={m.id} spacing={4} alignment="center"
                    padding={{ horizontal: 8, vertical: 8 }}
                    frame={{ maxWidth: "infinity", alignment: "leading" }}
                    background={selected ? ACCENT : ROW}
                    clipShape={{ type: "rect", cornerRadius: 10 } as any}
                    contentShape="rect"
                    onTapGesture={() => {
                      const next = [...ids]; next[open] = m.id; onChange(next); setOpen(-1)
                    }}>
                    <Image systemName={m.icon} foregroundStyle={selected ? "#FFFFFF" : m.fg} font={11} />
                    <Text font={12} fontWeight="semibold" foregroundStyle={selected ? "#FFFFFF" : INK} lineLimit={1}>{m.label}</Text>
                  </HStack>
                )
              })}
            </HStack>
          ))}
        </VStack>
      ) : null}
    </VStack>
  )
}

function ColorRow({ label, value, fallback, onChange }: {
  label: string; value: string; fallback: string; onChange: (v: string) => void
}) {
  return (
    <HStack spacing={8} padding={{ horizontal: 12, vertical: 8 }}
      frame={{ maxWidth: "infinity" }} background={ROW}
      clipShape={{ type: "rect", cornerRadius: 12 } as any}>
      <Circle fill={value || fallback} frame={{ width: 22, height: 22 }} />
      <Text font={14} fontWeight="semibold" foregroundStyle={INK}>{label}</Text>
      <Spacer />
      <ColorPicker title="" supportsOpacity={false}
        value={(value || fallback) as any}
        onChanged={(v: any) => onChange(String(v))} />
    </HStack>
  )
}

// 策略组行：组名 + 当前节点 + 已测延迟（只读缓存，未测/过期显示 --，不批量测速耗流量）
function GroupRow({ g, groups, active, onTap }: {
  g: { name: string; type?: string; selected?: string }
  groups: { name: string; type?: string; selected?: string }[]
  active: boolean; onTap: () => void
}) {
  // selected 可能是子策略组，沿链找到最终节点再查延迟缓存
  let node = g.selected
  for (let i = 0; i < 5 && node; i++) {
    const sub = groups.find(x => x.name === node && x.selected)
    if (!sub || sub.selected === node) break
    node = sub.selected
  }
  const ms = cachedNodeLatency(node)
  return (
    <HStack spacing={8} padding={{ horizontal: 12, vertical: 9 }}
      frame={{ maxWidth: "infinity" }}
      background={active ? ACCENT : ROW}
      clipShape={{ type: "rect", cornerRadius: 12 } as any}
      contentShape="rect"
      onTapGesture={onTap}>
      <Image systemName="server.rack" foregroundStyle={active ? "#FFFFFF" : ACCENT} font={13} />
      <VStack alignment="leading" spacing={1}>
        <Text font={14} fontWeight="semibold" foregroundStyle={active ? "#FFFFFF" : INK} lineLimit={1}>{g.name}</Text>
        <Text font={11} foregroundStyle={active ? "#FFFFFF" : GRAY} lineLimit={1}>
          {g.selected ? `当前节点 ${g.selected}` : "未选中节点"}
        </Text>
      </VStack>
      <Spacer />
      <Text font={13} fontWeight="semibold"
        foregroundStyle={active ? "#FFFFFF" : ms !== undefined ? ACCENT : GRAY}>
        {ms !== undefined ? `${Math.round(ms)} ms` : "--"}
      </Text>
      {active ? <Image systemName="checkmark" foregroundStyle="#FFFFFF" font={13} /> : null}
    </HStack>
  )
}


// 米白仪表盘（截图版）：大圆电源/虚线环/三段模式/实时流量/当前出口/健康/网络质量/底部导航
// 数据只用缓存与原 fetchLoon/switchMode，没接到的显示 -，不编造
const CREAM="#F5F1E8", BROWN="#6B5D4F", DARK="#241A12", CARDW="#FFFFFF"
function fmtBps(n?:number){ if(n===undefined||n===null||isNaN(n)) return "-"; const b=n*8; return b>=1e6?`${(b/1e6).toFixed(1)} Mbps`:b>=1e3?`${(b/1e3).toFixed(1)} Kbps`:`${Math.round(b)} bps` }
function Dashboard(){
  const [d,setD]=useState<LoonData|null>(Storage.get<LoonData>(KEY_CACHE,{shared:true})||null)
  const [busy,setBusy]=useState("")
  const ep=Storage.get<string>(KEY_ENDPOINT,{shared:true})||Storage.get<string>(KEY_ENDPOINT)||DEFAULT_ENDPOINT
  async function refresh(){ setBusy("刷新中…"); const n=await fetchLoon(ep,loadKey()); if(n.ok){setD(n);Storage.set(KEY_CACHE,n,{shared:true});void Widget.reloadAll()} setBusy(n.ok?"":(n.error||"未连接")) }
  async function setMode(m:string){ setBusy("切换中…"); const ok=await switchMode(ep,loadKey(),m); setBusy(ok?"已切换":"切换失败：Loon里开配置管理权限"); if(ok){ setD(prev=>prev?{...prev,flowMode:m}:prev); await refresh() } }
  // 打开即自动取本机数据（零配置），只跑一次
  const [booted]=useState(()=>{ setTimeout(()=>{ void refresh() },300); return true })
  const mode=d?.flowMode||"rule", on=!!d?.ok
  const score=d?.nodeLatencyMs!==undefined?Math.max(0,Math.min(100,Math.round(100-d.nodeLatencyMs/3))):undefined
  const modes=[["direct","直连"],["rule","规则"],["proxy","全局"]]
  const nav=[["house.fill","首页",true],["globe","代理",false],["arrow.triangle.branch","策略",false],["chart.bar","洞察",false],["wrench.and.screwdriver","工具",false]]
  return (
  <VStack alignment="leading" spacing={14} padding={16} frame={{maxWidth:"infinity",alignment:"leading"}}
    background={<RoundedRectangle fill={CREAM} cornerRadius={28}/>} clipShape={{type:"rect",cornerRadius:28} as any}>
    <ZStack frame={{maxWidth:"infinity",height:280}}>
      <Circle stroke={{shapeStyle:"rgba(107,93,79,0.35)",strokeStyle:{lineWidth:1,dash:[5,6]}} as any} frame={{width:260,height:260}}/>
      <Circle fill="#EFE8DA" frame={{width:205,height:205}}/>
      <Circle fill="#FBF7EE" frame={{width:185,height:185}}/>
      <Link url={on?"loon://off":"loon://on"}>
        <VStack spacing={8}>
          <Image systemName="power" foregroundStyle={on?"#2FA84F":BROWN} font={44}/>
          <Text font={15} fontWeight="semibold" foregroundStyle={BROWN}>{on?"运行中 · 点击断开":"点击连接"}</Text>
          <Text font={12} foregroundStyle={BROWN}>{on?modeLabel(mode):(d?.error||"未连接")}</Text>
        </VStack>
      </Link>
    </ZStack>
    <HStack spacing={6} padding={6} frame={{maxWidth:"infinity"}}
      background={<RoundedRectangle fill={CARDW} cornerRadius={18}/>}>
      {modes.map(([k,label])=>(
        <Button key={k} buttonStyle="plain" action={()=>{void setMode(k)}}>
          <Text font={16} fontWeight="semibold" foregroundStyle={mode===k?"#FFFFFF":BROWN}
            padding={{vertical:12}} frame={{maxWidth:"infinity",alignment:"center"}}
            background={mode===k?DARK:"rgba(0,0,0,0)"} clipShape={{type:"rect",cornerRadius:14} as any}>{label}</Text>
        </Button>
      ))}
    </HStack>
    <VStack alignment="leading" spacing={12} padding={18} frame={{maxWidth:"infinity",alignment:"leading"}}
      background={<RoundedRectangle fill={CARDW} cornerRadius={24}/>}>
      <HStack frame={{maxWidth:"infinity"}}><Text font={19} fontWeight="bold" foregroundStyle={DARK}>实时流量</Text><Spacer/>
        <Button buttonStyle="plain" action={()=>{void refresh()}}><Text font={12} foregroundStyle={BROWN}>TRAFFIC · 点刷新</Text></Button></HStack>
      <HStack spacing={28} frame={{maxWidth:"infinity"}}>
        <VStack alignment="leading" spacing={4}><Text font={13} foregroundStyle={BROWN}>下载</Text>
          <Text font={22} fontWeight="bold" foregroundStyle="#E8930C">{fmtBps(d?.downRate)}</Text></VStack>
        <VStack alignment="leading" spacing={4}><Text font={13} foregroundStyle={BROWN}>上传</Text>
          <Text font={22} fontWeight="bold" foregroundStyle="#2FA84F">{fmtBps(d?.upRate)}</Text></VStack>
        <Spacer/>
        <VStack alignment="trailing" spacing={4}><Text font={13} foregroundStyle={BROWN}>今日</Text>
          <Text font={22} fontWeight="bold" foregroundStyle={DARK}>{d?.totalBytes!==undefined?fmtBytes(d.totalBytes):"-"}</Text></VStack>
      </HStack>
      <RoundedRectangle fill="#2ED3A3" cornerRadius={2} frame={{maxWidth:"infinity",height:3}}/>
      {busy?<Text font={12} foregroundStyle={BROWN}>{busy}</Text>:null}
    </VStack>
    <HStack spacing={10} padding={16} frame={{maxWidth:"infinity"}}
      background={<RoundedRectangle fill={CARDW} cornerRadius={24}/>}>
      <Text font={18} fontWeight="bold" foregroundStyle={DARK}>当前出口</Text>
      <Text font={13} fontWeight="semibold" foregroundStyle="#6C4CF1" padding={{horizontal:10,vertical:5}}
        background="#E7E2FF" clipShape={{type:"rect",cornerRadius:12} as any}>
        {d?.policyCount!==undefined?`${d.policyCount} 条线路在用`:"- 条线路在用"}</Text>
      <Spacer/><Text font={13} foregroundStyle={BROWN}>{d?.policyGroupName||d?.nodeName||"AI 服务"}</Text>
    </HStack>
    <HStack spacing={12} frame={{maxWidth:"infinity"}}>
      <VStack spacing={8} padding={16} frame={{maxWidth:"infinity"}}
        background={<RoundedRectangle fill={CARDW} cornerRadius={24}/>}>
        <Text font={17} fontWeight="bold" foregroundStyle={DARK}>出口健康</Text>
        <ZStack frame={{width:110,height:110}}>
          <Circle stroke={{shapeStyle:"#E5DED2",strokeStyle:{lineWidth:10}} as any} frame={{width:100,height:100}}/>
          <VStack spacing={2}><Text font={34} fontWeight="bold" foregroundStyle={DARK}>{score!==undefined?String(score):"-"}</Text>
          <Text font={11} foregroundStyle={BROWN}>综合评分</Text></VStack>
        </ZStack>
      </VStack>
      <VStack alignment="leading" spacing={12} padding={16} frame={{maxWidth:"infinity",alignment:"leading"}}
        background={<RoundedRectangle fill={CARDW} cornerRadius={24}/>}>
        <Text font={17} fontWeight="bold" foregroundStyle={DARK}>网络质量</Text>
        {[["延迟",d?.nodeLatencyMs!==undefined?`${Math.round(d.nodeLatencyMs)}ms`:"-"],["抖动","-"],["丢包","-"],["可用",d?.svc?"见详细面板":"-"]].map(([k,v])=>(
          <HStack key={k} spacing={8} frame={{maxWidth:"infinity"}}>
            <Text font={13} foregroundStyle={BROWN}>{k}</Text>
            <RoundedRectangle fill="#E8E2D6" cornerRadius={3} frame={{maxWidth:"infinity",height:6}}/>
            <Text font={13} foregroundStyle={BROWN}>{v}</Text>
          </HStack>))}
      </VStack>
    </HStack>
    <HStack spacing={4} padding={8} frame={{maxWidth:"infinity"}}
      background={<RoundedRectangle fill="#EFE9DC" cornerRadius={24}/>}>
      {nav.map(([icon,label,active]:any)=>(
        <Button key={label} buttonStyle="plain" action={()=>{ if(label==="首页"){void refresh()} else setBusy(label+"在下面原设置里，往下滑动") }}>
        <VStack spacing={4} padding={{vertical:8}} frame={{maxWidth:"infinity"}}
          background={active?"#E7E2FF":"rgba(0,0,0,0)"} clipShape={{type:"rect",cornerRadius:16} as any}>
          <Image systemName={icon} foregroundStyle={active?"#6C4CF1":BROWN} font={20}/>
          <Text font={12} fontWeight="semibold" foregroundStyle={DARK}>{label}</Text>
        </VStack></Button>))}
    </HStack>
    <Text font={12} foregroundStyle={BROWN}>电源开关：Loon接口没有直接开关VPN的工具，iOS限制只能跳到Loon完成开关（原版也一样）。下面是原版全部设置，Key只存本机。</Text>
  </VStack>)
}

function Settings() {
  const [endpoint, setEndpoint] = useState(Storage.get<string>(KEY_ENDPOINT) || DEFAULT_ENDPOINT)
  const [keyInput, setKeyInput] = useState("")
  const [hasKey, setHasKey] = useState(!!loadKey())
  const [editingKey, setEditingKey] = useState(!loadKey())
  const manual0 = Storage.get<{ totalGB?: number; remainingGB?: number }>(KEY_AIRPORT_MANUAL, { shared: true }) || {}
  const [airportUrl, setAirportUrl] = useState("")
  const [hasAirportUrl, setHasAirportUrl] = useState(!!Keychain.get(KEY_AIRPORT_URL))
  const [airportTotal, setAirportTotal] = useState(manual0.totalGB ? String(manual0.totalGB) : "")
  const [airportRemaining, setAirportRemaining] = useState(manual0.remainingGB ? String(manual0.remainingGB) : "")
  const cache0 = Storage.get<{ at: number; total?: number; remaining?: number }>(KEY_AIRPORT_CACHE, { shared: true })
  const [airportMsg, setAirportMsg] = useState(
    cache0 && cache0.total
      ? `自动读取：剩余 ${fmtBytes(cache0.remaining)} / 总 ${fmtBytes(cache0.total)}`
      : "自动读取：未填链接时从 Loon 配置的订阅自动读取")
  const [settings, setSettings] = useState<WidgetSettings>(loadSettings())
  const [msg, setMsg] = useState("")
  const [groups, setGroups] = useState<{ name: string; type?: string; selected?: string }[]>([])
  const [groupsMsg, setGroupsMsg] = useState("点「读取策略组」加载可选组")
  const [speedBusy, setSpeedBusy] = useState("")
  const [speedMsg, setSpeedMsg] = useState("")
  const [speedResult, setSpeedResult] = useState<SpeedResult | null>(loadSpeedResult())
  const [latencyMsg, setLatencyMsg] = useState("")
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearMsg, setClearMsg] = useState("")
  const speedGroups = groups
  async function loadGroups() {
    setGroupsMsg("读取中…")
    const g = await fetchPolicyGroups(endpoint.trim() || DEFAULT_ENDPOINT, loadKey())
    setGroups(g)
    setGroupsMsg(g.length ? `共 ${g.length} 个策略组，点选后节点指标看该组；延迟为已测缓存，未测显示 --` : "没读到：确认已连接且 Loon AI 设置允许配置管理")
  }

  // 主题/刷新/显示开关即时保存到共享域并刷新小组件
  function updateSettings(patch: Partial<WidgetSettings>) {
    const next = { ...settings, ...patch }
    setSettings(next)
    saveSettings(next)
    void Widget.reloadAll()
  }

  function moveBlock(idx: number, dir: number) {
    const order = [...settings.blockOrder]
    const j = idx + dir
    if (j < 0 || j >= order.length) return
    const t = order[idx]; order[idx] = order[j]; order[j] = t
    updateSettings({ blockOrder: order })
  }
  function onMoveBlocks(indices: number[], newOffset: number) {
    const order = [...settings.blockOrder]
    const moving = indices.map(i => order[i])
    const rest = order.filter((_, i) => !indices.includes(i))
    rest.splice(newOffset, 0, ...moving)
    updateSettings({ blockOrder: rest })
  }
  function setModeRowPosition(pos: string) {
    const rest = settings.blockOrder.filter(id => id !== "mode")
    updateSettings({ blockOrder: pos === "top" ? ["mode", ...rest] : [...rest, "mode"] })
  }
  const modeRowPos = settings.blockOrder[0] === "mode" ? "top"
    : settings.blockOrder[settings.blockOrder.length - 1] === "mode" ? "bottom" : ""

  function inCooldown(): boolean {
    const left = Math.ceil((cooldownUntil - Date.now()) / 1000)
    if (left > 0) { setSpeedMsg(`冷却中，${left} 秒后再测`); return true }
    return false
  }
  async function testLatency() {
    if (speedBusy || inCooldown()) return
    setSpeedBusy("latency"); setLatencyMsg("测延迟中…")
    const r = await runNodeLatency(endpoint.trim() || DEFAULT_ENDPOINT, loadKey(), settings.speedGroup)
    setLatencyMsg(r.ms !== undefined
      ? `${r.group || ""} · ${r.node} · ${Math.round(r.ms)} ms`
      : `延迟${r.err || "测速失败"}${r.node ? `（${r.node}）` : ""}`)
    setCooldownUntil(Date.now() + 3000)
    setSpeedBusy("")
    await Widget.reloadAll()
  }
  async function testSpeed(kind: "light" | "deep") {
    if (speedBusy || inCooldown()) return
    setSpeedBusy(kind)
    setSpeedMsg(kind === "light" ? "轻测中（下载 4 MiB）…" : `深测中（10 秒 · 最多 ${settings.speedBudgetMiB} MiB）…`)
    try {
      const grp = speedGroups.find(g => g.name === settings.speedGroup)
      const r = await runDownloadSpeed(kind, settings.speedBudgetMiB,
        settings.speedGroup || undefined, grp?.selected)
      setSpeedResult(r)
      setSpeedMsg(`${kind === "light" ? "轻测" : "深测"}完成：${fmtSpeed(r.mbps)} · 下载 ${fmtBytes(r.bytes)} · ${r.seconds.toFixed(1)} 秒`)
      await Widget.reloadAll()
    } catch (e: any) {
      setSpeedMsg(`测速失败：${(e && e.message) || "网络错误"}，已保留上次结果`)
    }
    setCooldownUntil(Date.now() + (kind === "light" ? 3000 : 10000))
    setSpeedBusy("")
  }

  async function doClearAll() {
    clearAllData()
    setConfirmClear(false)
    setEndpoint(DEFAULT_ENDPOINT); setKeyInput(""); setHasKey(false); setEditingKey(true)
    setAirportUrl(""); setHasAirportUrl(false); setAirportTotal(""); setAirportRemaining("")
    setSettings(loadSettings()); setMsg(""); setGroups([]); setSpeedResult(null)
    setLatencyMsg(""); setSpeedMsg(""); setAirportMsg("自动读取：未填链接时从 Loon 配置的订阅自动读取")
    setClearMsg("已清除全部数据，恢复首次使用状态。重新填 Key 即可使用。")
    await Widget.reloadAll()
  }

  async function saveConnection() {
    Storage.set(KEY_ENDPOINT, endpoint.trim() || DEFAULT_ENDPOINT)
    Storage.set(KEY_ENDPOINT, endpoint.trim() || DEFAULT_ENDPOINT, { shared: true })
    if (keyInput.trim()) {
      saveKey(keyInput.trim())
      setHasKey(true)
      setEditingKey(false)
      setKeyInput("")
    }
    setMsg("连接中…")
    const d = await fetchLoon(endpoint.trim() || DEFAULT_ENDPOINT, loadKey())
    if (d.ok) {
      setMsg(`已连接：${modeLabel(d.flowMode)} · 运行 ${fmtUptime(d.uptimeSeconds)} · 总流量 ${fmtBytes(d.totalBytes)}`)
      await Widget.reloadAll()
    } else {
      setMsg(`失败：${d.error}。先打开 Loon 开启本机 MCP；提示需 Key 时复制本机 Key 粘贴保存一次。`)
    }
  }

  async function saveAirport() {
    if (airportUrl.trim()) {
      Keychain.set(KEY_AIRPORT_URL, airportUrl.trim())
      setHasAirportUrl(true)
      setAirportUrl("")
    }
    Storage.set(KEY_AIRPORT_MANUAL, {
      totalGB: parseFloat(airportTotal) || undefined,
      remainingGB: parseFloat(airportRemaining) || undefined,
    }, { shared: true })
    Storage.set(KEY_AIRPORT_CACHE, null, { shared: true })
    setAirportMsg("读取中…")
    const a = await fetchAirport()
    setAirportMsg(a.total
      ? `自动读取：剩余 ${fmtBytes(a.remaining)} / 总 ${fmtBytes(a.total)}`
      : "没读到流量头：检查订阅链接，或用下面手动值兜底")
    await Widget.reloadAll()
  }

  // 设置页背景独立搭配且即时生效（与小组件背景分开；inherit 时跟随小组件）
  const pageBgAll = settings.pageBgColor === "inherit"
    ? bgGradient(settings.bgColor, settings.bgColor2)
    : bgGradient(settings.pageBgColor, settings.pageBgColor2)
  const PAGE_BG = settings.theme === "light" ? pageBgAll.light
    : settings.theme === "dark" ? pageBgAll.dark : pageBgAll
  return (
    <NavigationStack background={PAGE_BG}>
      <ScrollView background={PAGE_BG}>
        <VStack alignment="leading" spacing={16}
          padding={{ horizontal: 16, top: 8, bottom: 40 }}
          frame={{ maxWidth: "infinity", alignment: "leading" }}
          background={PAGE_BG}
          navigationTitle=""
          navigationBarTitleDisplayMode="inline">
          <Text font={26} fontWeight="bold" fontDesign="rounded" foregroundStyle={INK}>LOON面板 3.0</Text>
          <Text font={13} foregroundStyle={GRAY}>
            设置即时生效到桌面小组件。Key 只存本机钥匙串，不写进脚本。
          </Text>
          <Text font={13} fontWeight="semibold" foregroundStyle={ACCENT}>
            提示：点击小组件左上角的 Logo、LOON 字样或「运行中」，可刷新面板数据。
          </Text>

          <Dashboard />
          {!hasKey
            ? <Card title="零配置连接本机 Loon" badge="自动">
                <Text font={14} foregroundStyle={GRAY}>安装后已自动连本机地址 127.0.0.1:9270，不用填地址。</Text>
                <Text font={14} foregroundStyle={GRAY}>1、打开 Loon 并保持运行，开启本机 MCP（AI 设置里）。</Text>
                <Text font={14} foregroundStyle={GRAY}>2、回这里点下面「保存并测试连接」，能连上就不用填 Key。</Text>
                <Text font={14} foregroundStyle={GRAY}>3、只有提示需粘贴 Key 时，才在 Loon 复制本机 Key，粘贴到下面保存一次；每台手机 Key 不同，不能共用别人的。</Text>
              </Card>
            : null}
          <Card title="连接 Loon" badge={hasKey ? "已保存Key" : "自动连接"}>
            <HStack spacing={8} padding={{ horizontal: 12, vertical: 12 }}
              frame={{ maxWidth: "infinity" }} background={ROW}
              clipShape={{ type: "rect", cornerRadius: 12 } as any}>
              <Text font={15} fontWeight="semibold" foregroundStyle={INK}>本机 MCP Key</Text>
              <Spacer />
              <Text font={14} foregroundStyle={GRAY}>{hasKey ? "已保存" : "未保存"}</Text>
              <Button title={editingKey ? "取消" : "更换"} action={() => setEditingKey(!editingKey)} />
            </HStack>
            {editingKey
              ? <SecureField title="MCP Key" value={keyInput} onChanged={setKeyInput}
                  prompt="粘贴 Loon MCP Key" foregroundStyle={INK} />
              : null}
            <TextField title="MCP 地址" value={endpoint} onChanged={setEndpoint}
              prompt={DEFAULT_ENDPOINT} foregroundStyle={INK} />
            <Button title="保存并测试连接" action={saveConnection} />
            {msg ? <Text font={13} foregroundStyle={GRAY}>{msg}</Text> : null}
          </Card>

          <Card title="机场订阅" badge={hasAirportUrl ? "已填链接" : "自动读取"}>
            <Text font={13} foregroundStyle={GRAY}>{airportMsg}</Text>
            <SecureField title="订阅链接" value={airportUrl} onChanged={setAirportUrl}
              prompt={hasAirportUrl ? "已保存，填新链接可更换" : "可选：填了自动读总流量/剩余"}
              foregroundStyle={INK} />
            <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
              <TextField title="总流量(GB)" value={airportTotal} onChanged={setAirportTotal}
                prompt="手动兜底" foregroundStyle={INK} />
              <TextField title="剩余(GB)" value={airportRemaining} onChanged={setAirportRemaining}
                prompt="手动兜底" foregroundStyle={INK} />
            </HStack>
            <Text font={12} foregroundStyle={GRAY}>
              机场不返回流量头时用手动值，剩余需自己更新。链接只存钥匙串。
            </Text>
            <Button title="保存机场设置" action={saveAirport} />
          </Card>

          <Card title="主题">
            <Segmented
              options={[
                { value: "system", label: "跟随系统" },
                { value: "light", label: "浅色" },
                { value: "dark", label: "深色" },
              ]}
              value={settings.theme}
              onChange={v => updateSettings({ theme: v as WidgetSettings["theme"] })} />
            <Text font={12} foregroundStyle={GRAY}>小组件与设置页同款设计，深浅跟随此处选择。</Text>
            <BgPicker label="小组件背景颜色" color={settings.bgColor} color2={settings.bgColor2}
              onChange={p => updateSettings({
                bgColor: p.color !== undefined ? p.color : settings.bgColor,
                bgColor2: p.color2 !== undefined ? p.color2 : settings.bgColor2,
              })} />
            <BgPicker label="设置页背景颜色" inherit color={settings.pageBgColor} color2={settings.pageBgColor2}
              onChange={p => updateSettings({
                pageBgColor: p.color !== undefined ? p.color : settings.pageBgColor,
                pageBgColor2: p.color2 !== undefined ? p.color2 : settings.pageBgColor2,
              })} />
            <Text font={12} foregroundStyle={GRAY}>两处背景分开搭配、互不影响；设置页选「跟随」则与小组件同色。「原版」是最初的白→暖白→浅粉渐变，自定义双色生成渐变，深浅自动适配，改完即时生效。</Text>
          </Card>

          <Card title="主题色与控件颜色" collapsible defaultOpen={false}>
            <Text font={13} fontWeight="semibold" foregroundStyle={INK}>小组件主题色（模式三色）</Text>
            {([["direct", "全局直连"], ["rule", "自动分流"], ["proxy", "全局代理"]] as [string, string][]).map(([k, label]) => (
              <ColorRow key={k} label={label} value={settings.themeColors[k] || ""}
                fallback={DEFAULT_THEME_COLORS[k]}
                onChange={v => updateSettings({ themeColors: { ...settings.themeColors, [k]: v } })} />
            ))}
            <Text font={13} fontWeight="semibold" foregroundStyle={INK}>控件颜色</Text>
            {([["proxy", "代理"], ["direct", "直连"], ["airport", "机场信息"], ["upload", "累计上传"], ["download", "累计下载"],
               ["detailLeft", "详细左卡"], ["detailRight", "详细右卡"], ["total", "总流量"], ["uptime", "时长"],
               ["memory", "内存"], ["conn", "连接"]] as [string, string][]).map(([k, label]) => (
              <ColorRow key={k} label={label} value={settings.controlColors[k] || ""}
                fallback={DEFAULT_CONTROL_COLORS[k] || ACCENT}
                onChange={v => updateSettings({ controlColors: { ...settings.controlColors, [k]: v } })} />
            ))}
            <Text font={13} fontWeight="semibold" foregroundStyle={ACCENT}
              contentShape="rect"
              onTapGesture={() => updateSettings({ themeColors: {}, controlColors: {} })}>恢复默认颜色</Text>
            <Text font={12} foregroundStyle={GRAY}>改完立即刷新小组件；机场信息不单独选色时跟随主题色。模式按钮图标颜色固定，描边和底色跟主题色。</Text>
          </Card>

          <Card title="刷新间隔">
            <Segmented
              options={[
                { value: "5", label: "5 分钟" },
                { value: "15", label: "15 分钟" },
                { value: "30", label: "30 分钟" },
                { value: "60", label: "1 小时" },
              ]}
              value={String(settings.refreshMinutes)}
              onChange={v => updateSettings({ refreshMinutes: Number(v) })} />
            <Text font={12} foregroundStyle={GRAY}>
              系统实际刷新节奏可能更慢；未连接时最多 5 分钟重试。点小组件左上角可手动刷新。
            </Text>
          </Card>

          <Card title="显示板块">
            <Toggle title="机场信息" value={settings.showAirport}
              onChanged={v => updateSettings({ showAirport: v })} foregroundStyle={INK} />
            <Toggle title="累计上下行" value={settings.showUpDown}
              onChanged={v => updateSettings({ showUpDown: v })} foregroundStyle={INK} />
            <Toggle title="详细信息" value={settings.showDetails}
              onChanged={v => updateSettings({ showDetails: v })} foregroundStyle={INK} />
            <Toggle title="显示 Logo" value={settings.showLogo}
              onChanged={v => updateSettings({ showLogo: v })} foregroundStyle={INK} />
            <Toggle title="显示 LOON 字样" value={settings.showLoonText}
              onChanged={v => updateSettings({ showLoonText: v })} foregroundStyle={INK} />
            <Text font={14} fontWeight="semibold" foregroundStyle={INK}>右上角开关样式</Text>
            <Segmented
              options={[
                { value: "default", label: "默认开关" },
                { value: "balloon", label: "气球样式" },
              ]}
              value={settings.switchStyle}
              onChange={v => updateSettings({ switchStyle: v as WidgetSettings["switchStyle"] })} />
            <Text font={12} foregroundStyle={GRAY}>气球样式按状态变色：全局直连蓝色、自动分流黄色、全局代理橙红色、未连接灰色；点击行为与开关一致（跳转 Loon 开关）。使用系统气球图标，不需要图片文件。</Text>
            <Text font={12} foregroundStyle={GRAY}>大号组件板块显隐；关掉板块后腾出的空间在各板块间平分，整体不变。Logo 中/大号生效（小号本无），LOON 字样关掉后标题只显示「运行中」。</Text>
          </Card>

          <Card title="板块排序">
            <Text font={13} fontWeight="semibold" foregroundStyle={INK}>模式按钮与配置信息位置</Text>
            <Segmented
              options={[
                { value: "top", label: "上方" },
                { value: "bottom", label: "下方" },
              ]}
              value={modeRowPos}
              onChange={setModeRowPosition} />
            <Text font={12} foregroundStyle={GRAY}>全局直连/自动分流/全局代理三按钮与配置信息、更新时间整行移到最上或最下；也可以在下面逐个排序到中间。</Text>
            <HStack frame={{ maxWidth: "infinity" }}>
              <Text font={13} fontWeight="semibold" foregroundStyle={INK}>板块顺序（长按拖动）</Text>
              <Spacer />
              <EditButton />
            </HStack>
            <List listStyle="plain" frame={{ maxWidth: "infinity", height: 258 }} scrollDisabled={true} scrollContentBackground="hidden" background={"rgba(0,0,0,0)" as any}>
              <ForEach
                count={settings.blockOrder.length}
                itemBuilder={idx => {
                  const id = settings.blockOrder[idx]
                  const b = BLOCKS.find(x => x.id === id) || BLOCKS[0]
                  return (
                    <HStack key={id} spacing={8} alignment="center"
                      padding={{ horizontal: 12, vertical: 10 }}
                      frame={{ maxWidth: "infinity" }}
                      background={ROW}
                      clipShape={{ type: "rect", cornerRadius: 12 } as any}
                      listRowBackground={<RoundedRectangle fill={ROW} cornerRadius={12} />}
                      listRowInsets={{ top: 4, leading: 0, bottom: 4, trailing: 0 }}
                      listRowSeparator="hidden">
                      <Text font={13} fontWeight="bold" foregroundStyle={ACCENT}>{String(idx + 1)}</Text>
                      <Text font={14} fontWeight="semibold" foregroundStyle={INK} lineLimit={1}>{b.label}</Text>
                      <Spacer />
                      <Image systemName="line.3.horizontal" foregroundStyle={GRAY} font={13} />
                      <Image systemName="chevron.up" foregroundStyle={idx === 0 ? GRAY : ACCENT} font={13}
                        contentShape="rect" onTapGesture={() => moveBlock(idx, -1)} />
                      <Image systemName="chevron.down" foregroundStyle={idx === settings.blockOrder.length - 1 ? GRAY : ACCENT} font={13}
                        contentShape="rect" onTapGesture={() => moveBlock(idx, 1)} />
                    </HStack>
                  )
                }}
                onMove={onMoveBlocks}
              />
            </List>
            <Text font={12} foregroundStyle={GRAY}>长按板块行拖动排序（或点右上角编辑后拖动），也可以点上下箭头调整，即时生效；关掉的板块不占位，腾出的空间平分间距。</Text>
          </Card>

          <Card title="详细面板内容">
            <MetricPicker title="左卡（连接）" tint={dyn("rgba(228,237,255,0.55)", "rgba(30,42,68,0.55)")}
              ids={settings.detailLeft}
              onChange={ids => updateSettings({ detailLeft: ids })} />
            <MetricPicker title="右卡（内存）" tint={dyn("rgba(227,247,232,0.55)", "rgba(23,48,31,0.55)")}
              ids={settings.detailRight}
              onChange={ids => updateSettings({ detailRight: ids })} />
            <Text font={12} foregroundStyle={GRAY}>点位置选指标，六个位置都可替换；默认保持原六项。节点类指标（选中节点/节点延迟/策略组）看下面选的策略组，延迟实测缓存10分钟。流媒体/AI 指标主动请求各服务公开页判定，缓存3小时，失败显示待检测。</Text>
            <HStack frame={{ maxWidth: "infinity" }}>
              <Text font={14} fontWeight="semibold" foregroundStyle={INK}>
                {settings.policyGroup ? `节点策略组：${settings.policyGroup}` : "节点策略组：自动"}
              </Text>
              <Spacer />
              <Text font={13} fontWeight="semibold" foregroundStyle={ACCENT}
                contentShape="rect" onTapGesture={() => { void loadGroups() }}>读取策略组</Text>
            </HStack>
            <Text font={12} foregroundStyle={GRAY}>{groupsMsg}</Text>
            {groups.map(g => (
              <GroupRow key={g.name} g={g} groups={groups}
                active={settings.policyGroup === g.name}
                onTap={() => updateSettings({ policyGroup: settings.policyGroup === g.name ? "" : g.name })} />
            ))}
          </Card>

          <Card title="测速" badge={speedResult ? fmtSpeed(speedResult.mbps) : undefined}>
            <Toggle title="刷新面板时也测速" value={settings.speedOnRefresh}
              onChanged={v => updateSettings({ speedOnRefresh: v })} foregroundStyle={INK} />
            <Text font={12} foregroundStyle={GRAY}>点小组件左上角刷新时顺带轻测下载速度（每次约 4 MiB，60 秒内只测一次，失败保留上次结果）。</Text>
            <Toggle title="刷新面板时测节点延迟" value={settings.latencyOnRefresh}
              onChanged={v => updateSettings({ latencyOnRefresh: v })} foregroundStyle={INK} />
            <Text font={12} foregroundStyle={GRAY}>点小组件左上角刷新时顺带测当前节点延迟（60 秒内只测一次，刚测过也跳过）；结果同步到详细面板和下面策略组列表。</Text>
            <Text font={13} fontWeight="semibold" foregroundStyle={INK}>测速策略组</Text>
            <Text font={14} fontWeight="semibold" foregroundStyle={INK}>
              {settings.speedGroup || "自动（第一个手动组）"}
            </Text>
            <Text font={12} foregroundStyle={GRAY}>仅用于测速和地区显示，不切换 Loon 策略；下载测速经当前分流。</Text>
            <Text font={13} fontWeight="semibold" foregroundStyle={ACCENT}
              contentShape="rect" onTapGesture={() => { void loadGroups() }}>读取并选择测速组 ›</Text>
            <Text font={12} foregroundStyle={GRAY}>列表右侧延迟为已测缓存（24 小时内），未测显示 --，不会批量测速。</Text>
            {speedGroups.map(g => (
              <GroupRow key={g.name} g={g} groups={speedGroups}
                active={settings.speedGroup === g.name}
                onTap={() => updateSettings({ speedGroup: settings.speedGroup === g.name ? "" : g.name })} />
            ))}
            <Text font={15} fontWeight="semibold" foregroundStyle={speedBusy ? GRAY : ACCENT}
              padding={{ vertical: 11 }} frame={{ maxWidth: "infinity", alignment: "center" }}
              background={UNSEL} clipShape={{ type: "rect", cornerRadius: 12 } as any}
              contentShape="rect" onTapGesture={() => { void testLatency() }}>
              {speedBusy === "latency" ? "测延迟中…" : "测节点延迟"}
            </Text>
            {latencyMsg ? <Text font={13} foregroundStyle={GRAY}>{latencyMsg}</Text> : null}
            <Text font={13} fontWeight="semibold" foregroundStyle={INK}>网络测速</Text>
            <Text font={12} foregroundStyle={GRAY}>
              Cloudflare 下载测速，经当前分流下载。会真实消耗蜂窝及代理流量，另有协议开销；深测到达预算或 10 秒即结束，最后一个请求可能略超。
            </Text>
            <Segmented
              options={[
                { value: "32", label: "32 MiB" },
                { value: "64", label: "64 MiB" },
                { value: "128", label: "128 MiB" },
              ]}
              value={String(settings.speedBudgetMiB)}
              onChange={v => updateSettings({ speedBudgetMiB: Number(v) })} />
            <Text font={15} fontWeight="bold" foregroundStyle="#FFFFFF"
              padding={{ vertical: 13 }} frame={{ maxWidth: "infinity", alignment: "center" }}
              background={speedBusy ? GRAY : ACCENT}
              clipShape={{ type: "rect", cornerRadius: 14 } as any}
              contentShape="rect" onTapGesture={() => { void testSpeed("deep") }}>
              {speedBusy === "deep" ? "深测中…" : `开始 10 秒深测 · 最多 ${settings.speedBudgetMiB} MiB`}
            </Text>
            <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
              <Text font={14} fontWeight="semibold" foregroundStyle={speedBusy ? GRAY : ACCENT}
                padding={{ vertical: 11 }} frame={{ maxWidth: "infinity", alignment: "center" }}
                background={UNSEL} clipShape={{ type: "rect", cornerRadius: 12 } as any}
                contentShape="rect" onTapGesture={() => { void testSpeed("light") }}>
                {speedBusy === "light" ? "轻测中…" : "轻测 · 4 MiB"}
              </Text>
              <Text font={14} fontWeight="semibold" foregroundStyle={INK}
                padding={{ vertical: 11 }} frame={{ maxWidth: "infinity", alignment: "center" }}
                background={ROW} clipShape={{ type: "rect", cornerRadius: 12 } as any}>
                {speedResult ? `上次 ${fmtSpeed(speedResult.mbps)}` : "暂无结果"}
              </Text>
            </HStack>
            {speedResult ? (
              <Text font={12} foregroundStyle={GRAY}>
                {`上次${speedResult.kind === "light" ? "轻测" : "深测"} ${fmtSpeed(speedResult.mbps)} · 下载 ${fmtBytes(speedResult.bytes)} · ${speedResult.seconds.toFixed(1)} 秒 · ${new Date(speedResult.at).toLocaleString()}${speedResult.group ? ` · ${speedResult.group}` : ""}。失败保留历史，24 小时后详细面板不再显示。`}
              </Text>
            ) : null}
            {speedMsg ? <Text font={13} foregroundStyle={GRAY}>{speedMsg}</Text> : null}
            <Text font={12} foregroundStyle={GRAY}>轻测后冷却 3 秒、深测后冷却 10 秒，防连点。详细面板可把任意位置换成「下载速度」指标。</Text>
          </Card>


          <Card title="数据">
            <Text font={12} foregroundStyle={GRAY}>清除钥匙串里的 Key 与订阅链接、全部设置和缓存，恢复首次使用状态。此操作不可恢复。</Text>
            {confirmClear ? (
              <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
                <Text font={15} fontWeight="bold" foregroundStyle="#FFFFFF"
                  padding={{ vertical: 13 }} frame={{ maxWidth: "infinity", alignment: "center" }}
                  background="#FF3B30" clipShape={{ type: "rect", cornerRadius: 14 } as any}
                  contentShape="rect" onTapGesture={() => { void doClearAll() }}>确认清除全部数据</Text>
                <Text font={15} fontWeight="semibold" foregroundStyle={INK}
                  padding={{ vertical: 13 }} frame={{ maxWidth: "infinity", alignment: "center" }}
                  background={ROW} clipShape={{ type: "rect", cornerRadius: 14 } as any}
                  contentShape="rect" onTapGesture={() => setConfirmClear(false)}>取消</Text>
              </HStack>
            ) : (
              <Text font={15} fontWeight="bold" foregroundStyle="#FF3B30"
                padding={{ vertical: 13 }} frame={{ maxWidth: "infinity", alignment: "center" }}
                background={ROW} clipShape={{ type: "rect", cornerRadius: 14 } as any}
                contentShape="rect" onTapGesture={() => setConfirmClear(true)}>清除全部数据</Text>
            )}
            {clearMsg ? <Text font={13} foregroundStyle={GRAY}>{clearMsg}</Text> : null}
          </Card>

          <Card title="预览">
            <Segmented
              options={[
                { value: "systemSmall", label: "小号" },
                { value: "systemMedium", label: "中号" },
                { value: "systemLarge", label: "大号" },
              ]}
              value=""
              onChange={v => { void Widget.preview({ family: v as any }) }} />
          </Card>
        </VStack>
      </ScrollView>
    </NavigationStack>
  )
}

async function run() {
  await Navigation.present({ element: <Settings /> })
  Script.exit()
}
void run()
