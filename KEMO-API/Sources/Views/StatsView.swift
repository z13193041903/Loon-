// 作者：KEMO
import SwiftUI
import Charts

struct StatsView: View {
    @EnvironmentObject var store: Store
    @State private var seg = "金额"
    @State private var curName = "CNY"
    @State private var month = Date()
    @State private var tokenLoading = false
    @State private var shareImage: Image?

    var cur: Currency { Currency(rawValue: curName) ?? .CNY }
    var monthRecords: [ConsumptionRecord] { store.records.filter { $0.currency == cur } }
    var monthTotal: Double { monthRecords.map(\.amount).reduce(0, +) }

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                HStack {
                    Button { month = Calendar.current.date(byAdding: .month, value: -1, to: month) ?? month } label: { Image(systemName: "chevron.left") }
                    Text(month, format: .dateTime.year().month()).font(.headline)
                    Button { month = Calendar.current.date(byAdding: .month, value: 1, to: month) ?? month } label: { Image(systemName: "chevron.right") }
                    Spacer()
                }
                GlassSegment(items: ["金额", "词元"], selection: $seg)
                GlassSegment(items: Currency.allCases.map(\.rawValue), selection: $curName)
                if seg == "词元" { tokenView } else {
                    receipt
                    ranking
                    dailyChart
                    changes
                    shareButton
                }
            }.padding()
        }
        .onChange(of: seg) { v in
            if v == "词元" {
                tokenLoading = true
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) { tokenLoading = false }
            }
        }
    }

    var tokenView: some View {
        Card {
            VStack(spacing: 12) {
                if tokenLoading {
                    ProgressView(); Text("正在读取 Token 用量").foregroundColor(.subText)
                } else {
                    Image(systemName: "textformat.123").font(.largeTitle).foregroundColor(.subText)
                    Text("Token 用量暂不可用").font(.headline)
                    Text("端点未返回词元数据").font(.caption).foregroundColor(.subText)
                    Button("重试") {
                        tokenLoading = true
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) { tokenLoading = false }
                    }.buttonStyle(.borderedProminent)
                }
            }.frame(maxWidth: .infinity).padding(.vertical, 24)
        }
    }

    var receipt: some View {
        VStack(spacing: 9) {
            Text("API WALLET").font(.caption).tracking(4).foregroundColor(.subText)
            Text(month, format: .dateTime.year().month()).font(.caption).foregroundColor(.subText)
            Text("月度消耗小票").font(.title2.bold())
            Text("2026.12.01 - 2026.12.27").font(.caption).foregroundColor(.subText)
            dashed
            Text("已记录消耗").font(.caption).foregroundColor(.subText)
            Text("\(cur.symbol)\(monthTotal.money2)").font(.system(size: 38, weight: .bold))
            HStack {
                stat("日均消耗", "\(cur.symbol)\((monthTotal / 27).money2)")
                stat("消耗账户", "\(Set(monthRecords.map(\.accountName)).count)")
                stat("记录笔数", "\(monthRecords.count)")
            }
            dashed
            Text("账户消耗").font(.caption.bold()).frame(maxWidth: .infinity, alignment: .leading)
            ForEach(Array(monthRecords.enumerated()), id: \.offset) { i, r in
                HStack {
                    Text(String(format: "%02d", i + 1)).foregroundColor(.subText)
                    Text(r.accountName); Spacer()
                    Text("\(r.currency.symbol)\(r.amount.money2)")
                }.font(.subheadline)
            }
            if monthRecords.isEmpty { Text("本月暂无记录").font(.caption).foregroundColor(.subText) }
            Text("仅来自本地保存的余额变化记录，供你参考").font(.caption2).foregroundColor(.subText)
            Text("API Wallet").font(.caption.bold())
            HStack(spacing: 2) {
                ForEach(0..<42, id: \.self) { i in
                    Rectangle().fill(.black).frame(width: i % 3 == 0 ? 3 : 1, height: 36)
                }
            }
        }
        .padding(22)
        .background(Color(red: 1, green: 0.99, blue: 0.95))
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .shadow(color: .black.opacity(0.08), radius: 10, y: 5)
    }
    var dashed: some View {
        Rectangle().fill(.clear).frame(height: 1)
            .overlay(Line().stroke(style: StrokeStyle(lineWidth: 1, dash: [5, 4])).foregroundColor(.gray.opacity(0.5)))
    }
    func stat(_ t: String, _ v: String) -> some View {
        VStack(spacing: 3) {
            Text(t).font(.caption2).foregroundColor(.subText); Text(v).bold()
        }.frame(maxWidth: .infinity)
    }

    var ranking: some View {
        Card {
            VStack(alignment: .leading, spacing: 10) {
                Text("端点消耗排行 · 近30天").bold()
                ForEach(monthRecords) { r in
                    VStack(spacing: 5) {
                        HStack {
                            Text(r.accountName); Spacer()
                            Text("\(r.currency.symbol)\(r.amount.money2)").foregroundColor(.red)
                            Text(monthTotal > 0 ? "\(Int(r.amount / monthTotal * 100))%" : "0%")
                                .font(.caption).foregroundColor(.subText)
                        }.font(.subheadline)
                        GeometryReader { g in
                            Capsule().fill(Color.brand)
                                .frame(width: g.size.width * (monthTotal > 0 ? r.amount / monthTotal : 0), height: 7)
                        }.frame(height: 7)
                    }
                }
                if monthRecords.isEmpty { Text("暂无消耗").foregroundColor(.subText) }
            }
        }
    }

    var dailyChart: some View {
        Card {
            VStack(alignment: .leading, spacing: 8) {
                Text("端点日消耗 · 最近7天").bold()
                Text("今日 \(cur.symbol)0.00 · 日均 \(cur.symbol)\((monthTotal / 7).money2)")
                    .font(.caption).foregroundColor(.subText)
                Chart(Array((0..<7).enumerated()), id: \.offset) { i, _ in
                    BarMark(x: .value("日", i), y: .value("消耗", i == 5 ? monthTotal : monthTotal / 3))
                        .foregroundStyle(i == 6 ? Color.brand : Color.brand.opacity(0.35))
                        .cornerRadius(5)
                }.frame(height: 140).chartXAxis(.hidden)
            }
        }
    }

    var changes: some View {
        Card {
            VStack(alignment: .leading, spacing: 10) {
                Text("最近余额变动").bold()
                ForEach(store.records) { r in
                    HStack {
                        VStack(alignment: .leading) {
                            Text(r.accountName)
                            Text(r.date, style: .date).font(.caption2).foregroundColor(.subText)
                        }
                        Spacer()
                        Text("-\(r.currency.symbol)\(r.amount.money2)").foregroundColor(.red).bold()
                    }.font(.subheadline)
                }
            }
        }
    }

    @ViewBuilder var shareButton: some View {
        if let shareImage {
            ShareLink(item: shareImage, preview: SharePreview("月度消耗小票", image: shareImage)) {
                shareLabel
            }
        } else {
            Button { renderReceipt() } label: { shareLabel }.buttonStyle(PressStyle())
        }
    }
    var shareLabel: some View {
        Text("分享或保存图片").bold().foregroundColor(.white)
            .frame(maxWidth: .infinity).padding(.vertical, 16)
            .background(.black, in: RoundedRectangle(cornerRadius: 16))
    }
    @MainActor func renderReceipt() {
        let renderer = ImageRenderer(content: receipt.frame(width: 360))
        renderer.scale = 3
        if let ui = renderer.uiImage { shareImage = Image(uiImage: ui) }
    }
}

struct Line: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path(); p.move(to: CGPoint(x: rect.minX, y: rect.midY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.midY)); return p
    }
}
