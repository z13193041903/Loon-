// 作者：KEMO
import SwiftUI

struct ProvidersView: View {
    @EnvironmentObject var store: Store
    @State private var seg = "服务商"
    @State private var q = ""
    @State private var filter = "全部"
    @State private var showAdd = false
    @State private var rankTab = "综合"
    @State private var rankSort = "综合评分"

    var filtered: [Account] {
        store.accounts.filter {
            (q.isEmpty || $0.name.localizedCaseInsensitiveContains(q) || $0.host.localizedCaseInsensitiveContains(q))
            && (filter == "全部" || (filter == "自动监控" ? !$0.onlySaveKey : $0.onlySaveKey))
        }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                HStack {
                    GlassSegment(items: ["服务商", "模型榜"], selection: $seg)
                    Image(systemName: "line.3.horizontal.decrease.circle").foregroundColor(.subText)
                }
                if seg == "模型榜" { modelRank } else { providers }
            }.padding()
        }
        .sheet(isPresented: $showAdd) { AddView() }
    }

    var providers: some View {
        VStack(spacing: 16) {
            HStack {
                Text("我的端点").font(.headline); Spacer()
                Text("全部端点 · \(store.accounts.count) >").font(.caption).foregroundColor(.subText)
            }
            HStack {
                Image(systemName: "magnifyingglass").foregroundColor(.subText)
                TextField("搜索端点", text: $q).autocapitalization(.none)
            }
            .padding(11).background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14))
            GlassSegment(items: ["全部", "自动监控", "仅保存Key"], selection: $filter)
            ForEach(filtered) { a in
                Card {
                    HStack(spacing: 12) {
                        Logo(name: a.provider)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(a.name).bold().lineLimit(1)
                            Text(a.host).font(.caption).foregroundColor(.subText).lineLimit(1)
                        }
                        Spacer()
                        if a.status.contains("预警") { Circle().fill(Color.orange).frame(width: 9, height: 9) }
                        Badge(text: a.onlySaveKey ? "仅保存" : "自动监控", color: a.onlySaveKey ? .brand : .green)
                        Button { UIPasteboard.general.string = a.apiKey } label: { Image(systemName: "doc.on.doc") }
                        Menu {
                            Button("刷新余额") { Task { await store.refresh(a) } }
                            Button("删除", role: .destructive) { store.delete(a) }
                        } label: { Image(systemName: "ellipsis").foregroundColor(.subText) }
                    }
                }
            }
            HStack {
                Text("快速添加").font(.headline); Spacer()
                Text("全部厂商 >").font(.caption).foregroundColor(.subText)
            }
            ForEach(Vendor.quick) { v in vendorRow(v) }
            Text("全部厂商").font(.headline).frame(maxWidth: .infinity, alignment: .leading)
            ForEach(Vendor.all) { v in vendorRow(v) }
            Button { showAdd = true } label: {
                Label("添加自定义 API", systemImage: "plus.circle")
                    .font(.headline).foregroundColor(.brand).padding()
            }.buttonStyle(PressStyle())
        }
    }

    func vendorRow(_ v: Vendor) -> some View {
        Button { showAdd = true } label: {
            Card {
                HStack(spacing: 12) {
                    Logo(name: v.name)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(v.name).bold().foregroundColor(.primary)
                        Text(v.baseURL).font(.caption).foregroundColor(.subText)
                    }
                    Spacer()
                    Badge(text: v.tag, color: .brand)
                    Image(systemName: "chevron.right").foregroundColor(.subText)
                }
            }
        }.buttonStyle(PressStyle())
    }

    var modelRank: some View {
        VStack(spacing: 14) {
            GlassSegment(items: ["编程", "推理", "综合", "热度"], selection: $rankTab)
            GlassSegment(items: ["综合评分", "性价比", "最低单价"], selection: $rankSort)
            ForEach(Array(sortedModels.enumerated()), id: \.element.id) { i, m in
                Card {
                    HStack(spacing: 12) {
                        Text("\(i + 1)").font(.title3.bold()).foregroundColor(i < 3 ? .brand : .subText)
                            .frame(width: 30)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(m.name).bold()
                            Text("上下文 \(m.context) · 用量\(m.usage)").font(.caption).foregroundColor(.subText)
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: 3) {
                            Text(String(format: "%.0f分", m.score)).bold().foregroundColor(.brand)
                            Text("$\(m.price.money2)/1M").font(.caption).foregroundColor(.subText)
                        }
                    }
                }
            }
            Text("参考分按价格与上下文计算，仅供参考").font(.caption2).foregroundColor(.subText)
        }
    }
    var sortedModels: [ModelRank] {
        switch rankSort {
        case "最低单价": return ModelRank.sample.sorted { $0.price < $1.price }
        case "性价比": return ModelRank.sample.sorted { $0.score / max($0.price, 0.01) > $1.score / max($1.price, 0.01) }
        default: return ModelRank.sample.sorted { $0.score > $1.score }
        }
    }
}
