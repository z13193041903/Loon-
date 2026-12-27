// 作者：KEMO
import SwiftUI

extension Color {
    init(hex: UInt) {
        self.init(red: Double((hex >> 16) & 255) / 255,
                  green: Double((hex >> 8) & 255) / 255,
                  blue: Double(hex & 255) / 255)
    }
    static let brand = Color(hex: 0x2563EB)
    static let pageBG = Color(hex: 0xF4F6FB)
    static let subText = Color(hex: 0x8A94A6)
}

struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.94 : 1)
            .animation(.spring(response: 0.28, dampingFraction: 0.62), value: configuration.isPressed)
    }
}

struct Card<Content: View>: View {
    let content: Content
    init(@ViewBuilder c: () -> Content) { content = c() }
    var body: some View {
        content.padding(16)
            .background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: 20))
            .shadow(color: .black.opacity(0.05), radius: 10, y: 4)
    }
}

struct GlassSegment: View {
    var items: [String]
    @Binding var selection: String
    @Namespace private var ns
    var body: some View {
        HStack(spacing: 4) {
            ForEach(items, id: \.self) { item in
                Button {
                    withAnimation(.spring(response: 0.35, dampingFraction: 0.8)) { selection = item }
                } label: {
                    Text(item).font(.subheadline.weight(selection == item ? .bold : .regular))
                        .foregroundColor(selection == item ? .brand : .subText)
                        .frame(maxWidth: .infinity).padding(.vertical, 9)
                        .background {
                            if selection == item {
                                RoundedRectangle(cornerRadius: 14).fill(.white)
                                    .shadow(color: .black.opacity(0.08), radius: 6, y: 2)
                                    .matchedGeometryEffect(id: "seg", in: ns)
                            }
                        }
                }.buttonStyle(PressStyle())
            }
        }
        .padding(4)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(.white.opacity(0.7), lineWidth: 1))
    }
}

struct Logo: View {
    let name: String
    var body: some View {
        let letters = name == "HO" || name == "HT" || name == "OP" ? name : String(name.prefix(2)).uppercased()
        let colors: [Color] = name.contains("Deep") ? [.blue, .cyan]
            : name.contains("OpenAI") ? [.black, .gray]
            : name.contains("Anthropic") ? [.orange, .pink]
            : name.contains("Gemini") ? [.purple, .blue]
            : [.teal, .blue]
        Text(letters).font(.caption.bold()).foregroundColor(.white)
            .frame(width: 44, height: 44)
            .background(Circle().fill(LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing)))
            .shadow(color: colors[0].opacity(0.35), radius: 6, y: 3)
    }
}

struct Badge: View {
    var text: String; var color: Color = .green
    var body: some View {
        HStack(spacing: 4) {
            Circle().fill(color).frame(width: 6, height: 6)
            Text(text).font(.caption2.weight(.medium))
        }
        .padding(.horizontal, 8).padding(.vertical, 4)
        .background(color.opacity(0.13), in: Capsule())
        .foregroundColor(color)
    }
}

struct ContentView: View {
    @EnvironmentObject var store: Store
    @State private var tab = 0
    @State private var showAdd = false
    @Namespace private var barNS

    var body: some View {
        ZStack(alignment: .bottom) {
            Color.pageBG.ignoresSafeArea()
            Group {
                switch tab {
                case 0: HomeView()
                case 1: ProvidersView()
                case 3: StatsView()
                default: SettingsView()
                }
            }
            .padding(.bottom, 92)
            .transition(.opacity.combined(with: .move(edge: .trailing)))
            .animation(.spring(response: 0.4, dampingFraction: 0.85), value: tab)

            HStack(alignment: .center) {
                barItem(0, "house.fill", "首页")
                barItem(1, "square.grid.2x2.fill", "服务商")
                Spacer()
                Button { showAdd = true } label: {
                    Image(systemName: "plus").font(.title2.bold()).foregroundColor(.white)
                        .frame(width: 56, height: 56)
                        .background(Circle().fill(Color.brand)
                            .shadow(color: .brand.opacity(0.45), radius: 12, y: 5))
                        .overlay(Circle().stroke(.white, lineWidth: 3))
                }.buttonStyle(PressStyle()).offset(y: -14)
                Spacer()
                barItem(3, "chart.bar.fill", "统计")
                barItem(4, "gearshape.fill", "设置")
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 28))
            .overlay(RoundedRectangle(cornerRadius: 28).stroke(.white.opacity(0.75), lineWidth: 1))
            .shadow(color: .black.opacity(0.09), radius: 18, y: 7)
            .padding(.horizontal, 16).padding(.bottom, 8)
        }
        .sheet(isPresented: $showAdd) { AddView() }
        .alert("余额提醒", isPresented: Binding(
            get: { store.alertMessage != nil },
            set: { if !$0 { store.alertMessage = nil } })) {
            Button("知道了", role: .cancel) {}
        } message: { Text(store.alertMessage ?? "") }
        .task { await store.downloadFromServer() }
    }

    func barItem(_ i: Int, _ icon: String, _ t: String) -> some View {
        Button {
            withAnimation(.spring(response: 0.38, dampingFraction: 0.78)) { tab = i }
        } label: {
            VStack(spacing: 2) {
                Image(systemName: icon).font(.system(size: 19, weight: tab == i ? .bold : .regular))
                Text(t).font(.caption2)
            }
            .foregroundColor(tab == i ? .brand : .subText)
            .frame(width: 54, height: 46)
            .background {
                if tab == i {
                    RoundedRectangle(cornerRadius: 16).fill(Color.brand.opacity(0.12))
                        .matchedGeometryEffect(id: "bar", in: barNS)
                }
            }
        }.buttonStyle(PressStyle())
    }
}
