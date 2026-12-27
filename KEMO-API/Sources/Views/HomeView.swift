// 作者：KEMO
import SwiftUI
import Charts

struct HomeView: View {
    @EnvironmentObject var store: Store
    @State private var page = 0
    @State private var seg = "余额"
    @State private var expanded: Set<UUID> = []
    @State private var showAll = false
    @State private var month = Date()
    @State private var editAccount: Account?
    @State private var copied = false

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                header
                TabView(selection: $page) {
                    ForEach(0..<Currency.allCases.count, id: \.self) { i in
                        overview(Currency.allCases[i]).tag(i).padding(.horizontal, 2)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .frame(height: 196)
                indicators
                monthBar
                HStack {
                    Circle().fill(Color.brand).frame(width: 7, height: 7)
                    Text("我的账户").font(.headline)
                    Spacer()
                    Button(showAll ? "收起" : "展开 \(store.accounts.count) 个") {
                        withAnimation(.spring(response: 0.45, dampingFraction: 0.82)) {
                            showAll.toggle()
                            expanded = showAll ? Set(store.accounts.map(\.id)) : []
                        }
                    }.font(.caption).foregroundColor(.subText)
                }
                GlassSegment(items: ["余额 \(store.accounts.count)", "订阅 0", "密钥 \(store.keyCount)"],
                             selection: Binding(get: { seg.hasPrefix("余额") ? "余额 \(store.accounts.count)" : seg.hasPrefix("订阅") ? "订阅 0" : "密钥 \(store.keyCount)" },
                                                set: { seg = String($0.prefix(2)) }))
                if seg == "订阅" { subscriptionEmpty }
                else if seg == "密钥" { keyList }
                else { accountList }
                if copied { Text("已复制 ✓").font(.caption).foregroundColor(.green).transition(.opacity) }
            }.padding()
        }
        .refreshable { await store.refreshAll() }
        .sheet(item: $editAccount) { a in AddView(existing: a) }
    }

    var header: some View {
        HStack(spacing: 8) {
            Text("API").font(.caption.bold()).foregroundColor(.subText)
                .padding(.horizontal, 8).padding(.vertical, 4)
                .background(.ultraThinMaterial, in: Capsule())
            Text("KEMO").font(.title2.bold())
            Spacer()
            Image(systemName: "receipt").font(.title3).foregroundColor(.subText)
        }
    }

    var indicators: some View {
        HStack(spacing: 6) {
            ForEach(0..<3, id: \.self) { i in
                Capsule().fill(i == page ? (i == 2 ? Color.red : Color.brand) : Color.gray.opacity(0.3))
                    .frame(width: i == page ? 22 : 7, height: 7)
                    .animation(.spring(response: 0.35, dampingFraction: 0.8), value: page)
            }
        }
    }

    var monthBar: some View {
        HStack {
            Button { month = Calendar.current.date(byAdding: .month, value: -1, to: month) ?? month } label: {
                Image(systemName: "chevron.left")
            }
            Text(month, format: .dateTime.year().month()).font(.subheadline.bold())
            Button { month = Calendar.current.date(byAdding: .month, value: 1, to: month) ?? month } label: {
                Image(systemName: "chevron.right")
            }
            Spacer()
            GlassSegment(items: Currency.allCases.map(\.rawValue),
                         selection: Binding(get: { Currency.allCases[page].rawValue },
                                            set: { v in withAnimation { page = Currency.allCases.firstIndex { $0.rawValue == v } ?? 0 } }))
                .frame(width: 210)
        }
    }

    func overview(_ c: Currency) -> some View {
        let total = store.total(c)
        let enough = total > 10
        return VStack(alignment: .leading, spacing: 9) {
            HStack {
                Circle().fill(enough ? Color.green : .red).frame(width: 8, height: 8)
                Text(enough ? "超过999天" : "请及时补充").font(.caption).foregroundColor(.subText)
                Spacer()
                Text(c.rawValue).font(.caption.bold()).foregroundColor(.brand)
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(.ultraThinMaterial, in: Capsule())
            }
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                Text(c.symbol).font(.title3.bold())
                Text("\(Int(total))").font(.system(size: 42, weight: .bold))
                    .contentTransition(.numericText())
                Text("." + String(format: "%02d", Int((total - Double(Int(total))) * 100)))
                    .font(.title3).foregroundColor(.subText)
            }
            HStack {
                Text("30天消耗 \(c.symbol)\(store.consumed30(c).money2)").font(.caption).foregroundColor(.subText)
                Spacer()
                Badge(text: enough ? "余额充足" : "余额不足", color: enough ? .green : .red)
            }
            Chart(Array(store.accounts.filter { $0.currency == c }.flatMap(\.history).enumerated()), id: \.offset) { i, v in
                LineMark(x: .value("d", i), y: .value("v", v))
                    .foregroundStyle(Color.brand).interpolationMethod(.catmullRom)
                AreaMark(x: .value("d", i), y: .value("v", v))
                    .foregroundStyle(Color.brand.opacity(0.14)).interpolationMethod(.catmullRom)
            }
            .frame(height: 42).chartXAxis(.hidden).chartYAxis(.hidden)
        }
        .padding(18)
        .background(LinearGradient(colors: [Color(hex: 0xDCE8FF), .white],
                                   startPoint: .topLeading, endPoint: .bottomTrailing),
                    in: RoundedRectangle(cornerRadius: 22))
        .shadow(color: .brand.opacity(0.12), radius: 14, y: 6)
    }

    var accountList: some View {
        VStack(spacing: showAll ? 14 : -34) {
            ForEach(Array(store.accounts.enumerated()), id: \.element.id) { idx, a in
                accountCard(a)
                    .zIndex(Double(store.accounts.count - idx))
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .animation(.spring(response: 0.5, dampingFraction: 0.84), value: showAll)
    }

    func accountCard(_ a: Account) -> some View {
        let open = expanded.contains(a.id) || showAll
        return Card {
            VStack(alignment: .leading, spacing: 11) {
                HStack(spacing: 12) {
                    Logo(name: a.provider)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(a.name).font(.headline).lineLimit(1)
                        Text(a.host).font(.caption).foregroundColor(.subText).lineLimit(1)
                    }
                    Spacer()
                    if a.status.contains("预警") { Circle().fill(Color(hex: 0xF59E0B)).frame(width: 9, height: 9) }
                    Badge(text: a.status, color: a.status.contains("预警") ? .orange : .green)
                    Menu {
                        Button("编辑") { editAccount = a }
                        Button("复制 Key") { copy(a.apiKey) }
                        Button("删除", role: .destructive) { store.delete(a) }
                    } label: { Image(systemName: "ellipsis").foregroundColor(.subText) }
                }
                HStack(alignment: .firstTextBaseline) {
                    Text(a.currency.symbol).font(.headline)
                    Text("\(Int(a.balance))").font(.system(size: 32, weight: .bold))
                    Text("." + String(format: "%02d", Int((a.balance - Double(Int(a.balance))) * 100)))
                        .foregroundColor(.subText)
                    Spacer()
                    Text("7日消耗走势").font(.caption2).foregroundColor(.subText)
                }
                if open {
                    Divider()
                    HStack {
                        miniStat("近7日消耗", "\(a.currency.symbol)0.00")
                        miniStat("预计可用", a.daysLeftText)
                        miniStat("最近更新", a.lastUpdated)
                    }
                    if a.history.count > 1 {
                        Chart(Array(a.history.enumerated()), id: \.offset) { i, v in
                            LineMark(x: .value("d", i), y: .value("v", v))
                                .foregroundStyle(Color.brand).interpolationMethod(.catmullRom)
                        }.frame(height: 46).chartXAxis(.hidden).chartYAxis(.hidden)
                    }
                    HStack(spacing: 10) {
                        Text("密钥 \(a.maskedKey)").font(.caption).foregroundColor(.subText).lineLimit(1)
                        Spacer()
                        actionBtn("arrow.clockwise", "刷新") { Task { await store.refresh(a) } }
                        actionBtn("doc.on.doc", "复制密钥") { copy(a.apiKey) }
                        actionBtn("pencil", "编辑") { editAccount = a }
                    }
                }
            }
            .contentShape(Rectangle())
            .onTapGesture {
                withAnimation(.spring(response: 0.45, dampingFraction: 0.82)) {
                    if expanded.contains(a.id) { expanded.remove(a.id) } else { expanded.insert(a.id) }
                }
            }
        }
    }

    func miniStat(_ t: String, _ v: String) -> some View {
        VStack(spacing: 3) {
            Text(t).font(.caption2).foregroundColor(.subText)
            Text(v).font(.subheadline.bold())
        }.frame(maxWidth: .infinity)
    }
    func miniStat(_ t: String, _ d: Date) -> some View {
        VStack(spacing: 3) {
            Text(t).font(.caption2).foregroundColor(.subText)
            Text(d, style: .relative).font(.subheadline.bold())
        }.frame(maxWidth: .infinity)
    }
    func actionBtn(_ icon: String, _ t: String, _ act: @escaping () -> Void) -> some View {
        Button(action: act) {
            Label(t, systemImage: icon).font(.caption.bold()).foregroundColor(.brand)
                .padding(.horizontal, 10).padding(.vertical, 7)
                .background(.ultraThinMaterial, in: Capsule())
        }.buttonStyle(PressStyle())
    }
    func copy(_ s: String) {
        UIPasteboard.general.string = s
        withAnimation { copied = true }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.4) { withAnimation { copied = false } }
    }

    var subscriptionEmpty: some View {
        Card {
            VStack(spacing: 12) {
                Image(systemName: "calendar.badge.clock").font(.system(size: 42)).foregroundColor(.subText)
                Text("此分类暂无账户").font(.headline)
                Text("前往服务商配置").font(.subheadline.bold()).foregroundColor(.white)
                    .padding(.horizontal, 18).padding(.vertical, 10)
                    .background(Color.brand, in: Capsule())
            }.frame(maxWidth: .infinity).padding(.vertical, 18)
        }
    }

    var keyList: some View {
        VStack(spacing: 14) {
            ForEach(store.accounts.filter { !$0.apiKey.isEmpty }) { a in
                Card {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Logo(name: a.provider)
                            VStack(alignment: .leading) {
                                Text(a.name).bold(); Text(a.host).font(.caption).foregroundColor(.subText)
                            }
                            Spacer()
                            if a.onlySaveKey { Badge(text: "仅保存", color: .brand) }
                        }
                        HStack {
                            Text("•••• •••• •••• " + String(a.apiKey.suffix(4))).font(.system(.body, design: .monospaced))
                            Spacer()
                            Button { copy(a.apiKey) } label: { Image(systemName: "doc.on.doc") }
                        }
                        Text("Key 保存在本机钥匙串").font(.caption2).foregroundColor(.subText)
                        HStack {
                            Button("复制 Key") { copy(a.apiKey) }
                            Button("复制地址") { copy(a.baseURL) }
                            Spacer()
                            Link("打开官网", destination: URL(string: "https://\(a.host)")!)
                        }.font(.caption.bold())
                    }
                }
            }
            if store.keyCount == 0 {
                Card { Text("暂无密钥，添加账户时填写 Key 后显示").foregroundColor(.subText) }
            }
        }
    }
}
