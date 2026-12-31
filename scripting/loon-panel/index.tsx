// 作者：KEMO
// LOON面板简洁版：只保留核心六项，一屏自适应，全部按钮用 Button/Link 真可点。
import { Button, Circle, HStack, Image, Link, Navigation, NavigationStack, RoundedRectangle, ScrollView, SecureField, Spacer, Text, VStack, Widget, ZStack, useState } from "scripting"
import { DEFAULT_ENDPOINT, KEY_CACHE, KEY_ENDPOINT, LoonData, fetchLoon, fmtBytes, loadKey, modeLabel, saveKey, switchMode } from "./loon"

const CREAM = "#F5F1E8", BROWN = "#6B5D4F", DARK = "#241A12", CARD = "#FFFFFF", GREEN = "#2FA84F"

function fmtBps(n?: number) {
  if (n === undefined || n === null || isNaN(n)) return "-"
  const b = n * 8
  return b >= 1e6 ? `${(b / 1e6).toFixed(1)} Mbps` : b >= 1e3 ? `${(b / 1e3).toFixed(1)} Kbps` : `${Math.round(b)} bps`
}

function Panel() {
  const [d, setD] = useState<LoonData | null>(Storage.get<LoonData>(KEY_CACHE, { shared: true }) || null)
  const [busy, setBusy] = useState("")
  const [showKey, setShowKey] = useState(false)
  const [keyInput, setKeyInput] = useState("")
  const ep = Storage.get<string>(KEY_ENDPOINT, { shared: true }) || Storage.get<string>(KEY_ENDPOINT) || DEFAULT_ENDPOINT

  async function refresh() {
    setBusy("刷新中…")
    const n = await fetchLoon(ep, loadKey())
    if (n.ok) { setD(n); Storage.set(KEY_CACHE, n, { shared: true }); void Widget.reloadAll() }
    setBusy(n.ok ? "已更新 " + new Date().toLocaleTimeString() : (n.error || "未连接，点电源打开 Loon 后再刷新"))
  }
  async function setMode(m: string) {
    setBusy("切换中…")
    const ok = await switchMode(ep, loadKey(), m)
    if (ok) { setD(prev => prev ? { ...prev, flowMode: m } : prev); await refresh() }
    else setBusy("切换失败：Loon AI 设置里开「配置管理」权限")
  }
  async function saveAndTest() {
    if (keyInput.trim()) saveKey(keyInput.trim())
    setKeyInput(""); setShowKey(false); await refresh()
  }
  const [booted] = useState(() => { setTimeout(() => { void refresh() }, 300); return true })

  const mode = d?.flowMode || "rule", on = !!d?.ok
  const score = d?.nodeLatencyMs !== undefined ? Math.max(0, Math.min(100, Math.round(100 - d.nodeLatencyMs / 3))) : undefined
  const modes: [string, string][] = [["direct", "直连"], ["rule", "规则"], ["proxy", "全局"]]
  const quality: [string, string][] = [
    ["延迟", d?.nodeLatencyMs !== undefined ? `${Math.round(d.nodeLatencyMs)}ms` : "-"],
    ["抖动", "-"], ["丢包", "-"],
    ["可用", on ? "已连接" : "-"],
  ]

  return (
    <NavigationStack background={CREAM}>
      <ScrollView background={CREAM}>
        <VStack alignment="leading" spacing={12}
          padding={{ horizontal: 16, top: 8, bottom: 24 }}
          frame={{ maxWidth: "infinity", alignment: "leading" }}
          background={CREAM} navigationTitle="" navigationBarTitleDisplayMode="inline">

          <HStack frame={{ maxWidth: "infinity" }}>
            <Text font={24} fontWeight="bold" foregroundStyle={DARK}>LOON 面板</Text>
            <Spacer />
            <Button buttonStyle="plain" action={() => { void refresh() }}>
              <HStack spacing={4} padding={{ horizontal: 12, vertical: 8 }}
                background={CARD} clipShape={{ type: "rect", cornerRadius: 14 } as any}>
                <Image systemName="arrow.clockwise" foregroundStyle={BROWN} font={14} />
                <Text font={14} fontWeight="semibold" foregroundStyle={BROWN}>刷新</Text>
              </HStack>
            </Button>
          </HStack>

          <ZStack frame={{ maxWidth: "infinity", height: 190 }}>
            <Circle stroke={{ shapeStyle: "rgba(107,93,79,0.35)", strokeStyle: { lineWidth: 1, dash: [5, 6] } } as any}
              frame={{ width: 180, height: 180 }} />
            <Circle fill="#EFE8DA" frame={{ width: 148, height: 148 }} />
            <Circle fill="#FBF7EE" frame={{ width: 132, height: 132 }} />
            <Link url={on ? "loon://off" : "loon://on"}>
              <VStack spacing={6} padding={18} contentShape="rect">
                <Image systemName="power" foregroundStyle={on ? GREEN : BROWN} font={38} />
                <Text font={15} fontWeight="semibold" foregroundStyle={BROWN}>{on ? "运行中 · 点击断开" : "点击连接"}</Text>
                <Text font={12} foregroundStyle={BROWN}>{on ? modeLabel(mode) : "未连接"}</Text>
              </VStack>
            </Link>
          </ZStack>

          <HStack spacing={6} padding={6} frame={{ maxWidth: "infinity" }}
            background={<RoundedRectangle fill={CARD} cornerRadius={18} />}>
            {modes.map(([k, label]) => (
              <Button key={k} buttonStyle="plain" frame={{ maxWidth: "infinity" }} action={() => { void setMode(k) }}>
                <Text font={16} fontWeight="semibold" foregroundStyle={mode === k ? "#FFFFFF" : BROWN}
                  padding={{ vertical: 12 }} frame={{ maxWidth: "infinity", alignment: "center" }}
                  background={mode === k ? DARK : "rgba(0,0,0,0)"}
                  clipShape={{ type: "rect", cornerRadius: 14 } as any}>{label}</Text>
              </Button>
            ))}
          </HStack>

          <VStack alignment="leading" spacing={10} padding={16}
            frame={{ maxWidth: "infinity", alignment: "leading" }}
            background={<RoundedRectangle fill={CARD} cornerRadius={22} />}>
            <HStack frame={{ maxWidth: "infinity" }}>
              <Text font={18} fontWeight="bold" foregroundStyle={DARK}>实时流量</Text>
              <Spacer /><Text font={12} foregroundStyle={BROWN}>TRAFFIC</Text>
            </HStack>
            <HStack spacing={12} frame={{ maxWidth: "infinity" }}>
              <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text font={13} foregroundStyle={BROWN}>下载</Text>
                <Text font={19} fontWeight="bold" foregroundStyle="#E8930C" lineLimit={1}>{fmtBps(d?.downRate)}</Text>
              </VStack>
              <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text font={13} foregroundStyle={BROWN}>上传</Text>
                <Text font={19} fontWeight="bold" foregroundStyle={GREEN} lineLimit={1}>{fmtBps(d?.upRate)}</Text>
              </VStack>
              <VStack alignment="trailing" spacing={3} frame={{ maxWidth: "infinity", alignment: "trailing" }}>
                <Text font={13} foregroundStyle={BROWN}>今日</Text>
                <Text font={19} fontWeight="bold" foregroundStyle={DARK} lineLimit={1}>
                  {d?.totalBytes !== undefined ? fmtBytes(d.totalBytes) : "-"}</Text>
              </VStack>
            </HStack>
            <RoundedRectangle fill="#2ED3A3" cornerRadius={2} frame={{ maxWidth: "infinity", height: 3 }} />
            {busy ? <Text font={12} foregroundStyle={BROWN}>{busy}</Text> : null}
          </VStack>

          <HStack spacing={10} padding={16} frame={{ maxWidth: "infinity" }}
            background={<RoundedRectangle fill={CARD} cornerRadius={22} />}>
            <Text font={17} fontWeight="bold" foregroundStyle={DARK} lineLimit={1}>当前出口</Text>
            <Text font={13} fontWeight="semibold" foregroundStyle="#6C4CF1" lineLimit={1}
              padding={{ horizontal: 10, vertical: 5 }} background="#E7E2FF"
              clipShape={{ type: "rect", cornerRadius: 12 } as any}>
              {d?.policyCount !== undefined ? `${d.policyCount} 条线路在用` : "- 条线路在用"}</Text>
            <Spacer />
            <Text font={13} foregroundStyle={BROWN} lineLimit={1}>{d?.policyGroupName || d?.nodeName || "AI 服务"}</Text>
          </HStack>

          <HStack spacing={12} frame={{ maxWidth: "infinity" }}>
            <VStack spacing={8} padding={16} frame={{ maxWidth: "infinity" }}
              background={<RoundedRectangle fill={CARD} cornerRadius={22} />}>
              <Text font={16} fontWeight="bold" foregroundStyle={DARK}>出口健康</Text>
              <ZStack frame={{ width: 96, height: 96 }}>
                <Circle stroke={{ shapeStyle: "#E5DED2", strokeStyle: { lineWidth: 9 } } as any}
                  frame={{ width: 88, height: 88 }} />
                <VStack spacing={2}>
                  <Text font={30} fontWeight="bold" foregroundStyle={DARK}>{score !== undefined ? String(score) : "-"}</Text>
                  <Text font={11} foregroundStyle={BROWN}>综合评分</Text>
                </VStack>
              </ZStack>
            </VStack>
            <VStack alignment="leading" spacing={10} padding={16}
              frame={{ maxWidth: "infinity", alignment: "leading" }}
              background={<RoundedRectangle fill={CARD} cornerRadius={22} />}>
              <Text font={16} fontWeight="bold" foregroundStyle={DARK}>网络质量</Text>
              {quality.map(([k, v]) => (
                <HStack key={k} spacing={8} frame={{ maxWidth: "infinity" }}>
                  <Text font={13} foregroundStyle={BROWN}>{k}</Text>
                  <RoundedRectangle fill="#E8E2D6" cornerRadius={3} frame={{ maxWidth: "infinity", height: 6 }} />
                  <Text font={13} foregroundStyle={BROWN} lineLimit={1}>{v}</Text>
                </HStack>
              ))}
            </VStack>
          </HStack>

          <Button buttonStyle="plain" frame={{ maxWidth: "infinity" }} action={() => setShowKey(!showKey)}>
            <HStack spacing={6} padding={{ vertical: 10 }} frame={{ maxWidth: "infinity", alignment: "center" }}>
              <Text font={14} fontWeight="semibold" foregroundStyle={BROWN}>
                {showKey ? "收起连接设置" : "连接不上？点这里填 Key"}</Text>
              <Image systemName={showKey ? "chevron.up" : "chevron.down"} foregroundStyle={BROWN} font={12} />
            </HStack>
          </Button>
          {showKey ? (
            <VStack alignment="leading" spacing={10} padding={16}
              frame={{ maxWidth: "infinity", alignment: "leading" }}
              background={<RoundedRectangle fill={CARD} cornerRadius={22} />}>
              <Text font={13} foregroundStyle={BROWN}>
                安装后自动连本机 127.0.0.1:9270，不用填地址。只有连不上时，才在 Loon 复制本机 Key 粘贴到下面保存一次，每台手机 Key 不同。</Text>
              <SecureField title="MCP Key" value={keyInput} onChanged={setKeyInput}
                prompt="粘贴 Loon MCP Key" foregroundStyle={DARK} />
              <Button title="保存并测试连接" frame={{ maxWidth: "infinity" }} action={() => { void saveAndTest() }} />
            </VStack>
          ) : null}

          <Text font={12} foregroundStyle={BROWN}>
            电源开关：iOS 限制只能跳到 Loon 完成开关（原版也一样），其余按钮都在本页直接生效。</Text>
        </VStack>
      </ScrollView>
    </NavigationStack>
  )
}

async function run() {
  await Navigation.present({ element: <Panel /> })
  Script.exit()
}
void run()
