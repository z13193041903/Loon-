// 小组件交互 AppIntent：必须定义在 app_intents.tsx（Scripting 官方要求）
import { AppIntentManager, AppIntentProtocol, Widget } from "scripting"
import { DEFAULT_ENDPOINT, KEY_AIRPORT_CACHE, KEY_CACHE, KEY_ENDPOINT, KEY_PENDING_MODE, KEY_REFRESH_LOCK, KEY_REFRESH_REQ, KEY_SVC_CACHE, LoonData, fetchAirport, fetchAirportFromProfile, fetchLoon, fetchSvc, loadKey, loadSettings, maybeLatencyOnRefresh, maybeSpeedOnRefresh, mergeLoonData, switchMode } from "./loon"

// 参考 Loon-Console reloadWidgets：user+all 双刷、同步调用不 await；
// Panel Plus 亦同步 Widget.reloadAll()。旧版 await reloadAll 且后台 void 任务
// 与时间线生成抢扩展进程，真机表现为点面板不刷新、设置页(主App)刷新却正常。
function reloadWidgets() {
  try { Widget.reloadUserWidgets() } catch {}
  try { Widget.reloadAll() } catch {}
}

// 点击分流瓷砖：切出站模式（direct/rule/proxy），完成后刷新小组件看新模式与主色调
export const SwitchModeIntent = AppIntentManager.register({
  name: "LOONPanelSwitchModeV22",
  protocol: AppIntentProtocol.AppIntent,
  perform: async (mode: string) => {
    const endpoint = Storage.get<string>(KEY_ENDPOINT) || DEFAULT_ENDPOINT
    const key = loadKey()
    // 乐观更新：先写待确认模式并刷新，选中描边立即跟手；
    // 之前只等切换后 reload，status 读数滞后/缓存旧模式会让描边不动
    Storage.set(KEY_PENDING_MODE, { mode, at: Date.now() }, { shared: true })
    reloadWidgets()
    const ok = await switchMode(endpoint, key, mode) // 内含 mode_status 回读确认
    if (ok) {
      const cache = Storage.get<LoonData>(KEY_CACHE, { shared: true })
      if (cache) Storage.set(KEY_CACHE, { ...cache, flowMode: mode }, { shared: true })
    } else {
      Storage.set(KEY_PENDING_MODE, { mode: "", at: 0 }, { shared: true })
    }
    reloadWidgets()
  },
})

export const RefreshIntent = AppIntentManager.register({
  name: "LOONPanelRefreshV22",
  protocol: AppIntentProtocol.AppIntent,
  perform: async (_params: undefined) => {
    // 对齐参考：Console/Radar 意图内先取数写缓存再 reload，Panel 同步 reload 不 await。
    // 旧版只 reload 靠 widget 生成取数 + 后台 void 测速，扩展进程竞争下快照被丢弃。
    const now = Date.now()
    try { Storage.set(KEY_REFRESH_REQ, now, { shared: true }) } catch {}
    reloadWidgets()
    const endpoint = Storage.get<string>(KEY_ENDPOINT, { shared: true })
      || Storage.get<string>(KEY_ENDPOINT) || DEFAULT_ENDPOINT
    const key = loadKey()
    try {
      const data = await Promise.race([
        fetchLoon(endpoint, key),
        new Promise<undefined>(r => setTimeout(() => r(undefined), 6000)),
      ])
      // 合并保留：undefined 字段不覆盖旧缓存；失败/超时不写缓存，面板保留上次数据
      if (data && data.ok) {
        const prev = Storage.get<LoonData>(KEY_CACHE, { shared: true })
        Storage.set(KEY_CACHE, mergeLoonData(prev, data), { shared: true })
      }
    } catch {}
    reloadWidgets()
    // 测延迟/测速在刷新之后串行（带冷却锁），完成再刷一次；不再 void 后台
    const lock = Storage.get<number>(KEY_REFRESH_LOCK, { shared: true }) || 0
    if (now - lock < 50000) return
    try { Storage.set(KEY_REFRESH_LOCK, now, { shared: true }) } catch {}
    const cap = <T,>(p: Promise<T>, ms: number) => Promise.race([
      p, new Promise<undefined>(r => setTimeout(() => r(undefined), ms))])
    try {
      await cap(maybeLatencyOnRefresh(endpoint, key), 15000)
      await cap(maybeSpeedOnRefresh(), 12000)
      // 慢项后台补刷（不拖面板）：机场缓存超 1 小时才拉订阅头，
      // 服务检测选中且缓存超 3 小时才探针；结果写缓存，最后一次 reload 带出
      const apCache = Storage.get<{ at: number }>(KEY_AIRPORT_CACHE, { shared: true })
      if (!apCache || Date.now() - apCache.at > 3600 * 1000) {
        await cap((async () => {
          const a = await fetchAirport()
          if (!a.total) await fetchAirportFromProfile(endpoint, key)
        })(), 8000)
      }
      const st = loadSettings()
      const sel = [...st.detailLeft, ...st.detailRight]
      if (st.showDetails && sel.some(id => id === "mediaOk" || id === "aiOk" || id.startsWith("svc"))) {
        const svcCache = Storage.get<{ at: number }>(KEY_SVC_CACHE, { shared: true })
        if (!svcCache || Date.now() - svcCache.at > 3 * 3600 * 1000) {
          const c = Storage.get<LoonData>(KEY_CACHE, { shared: true })
          await cap(fetchSvc(`${c?.activeProfile || ""}|${c?.flowMode || ""}|${c?.nodeName || ""}`), 10000)
        }
      }
    } catch {}
    finally {
      try { if (Storage.get<number>(KEY_REFRESH_LOCK, { shared: true }) === now) Storage.set(KEY_REFRESH_LOCK, 0, { shared: true }) } catch {}
      reloadWidgets()
    }
  },
})
