// 作者：KEMO
import SwiftUI
import UserNotifications

struct SettingsView: View {
    @EnvironmentObject var store: Store
    @AppStorage("defaultCurrency") private var dc = "CNY"
    @AppStorage("appearance") private var ap = "system"
    @AppStorage("notifyOn") private var notify = true
    @AppStorage("codexNotify") private var codex = true
    @AppStorage("alertThreshold") private var threshold = 10.0
    @AppStorage("dailyReport") private var daily = true
    @State private var user = ""
    @State private var pass = ""
    @State private var email = ""

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                Text("设置").font(.title2.bold()).frame(maxWidth: .infinity, alignment: .leading)
                Card {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("首页显示").bold()
                        Text("默认币种").font(.caption).foregroundColor(.subText)
                        GlassSegment(items: ["CNY", "USD"], selection: $dc)
                    }
                }
                Card {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("外观").bold()
                        HStack(spacing: 12) {
                            ForEach(0..<3, id: \.self) { idx in
                                let k = ["system", "light", "dark"][idx]
                                let t = ["跟随系统", "浅色", "深色"][idx]
                                Button { withAnimation { ap = k } } label: {
                                    VStack(spacing: 7) {
                                        RoundedRectangle(cornerRadius: 14)
                                            .fill(k == "dark" ? Color.black : Color.white)
                                            .frame(height: 74)
                                            .overlay(alignment: .topLeading) {
                                                VStack(alignment: .leading, spacing: 5) {
                                                    Capsule().fill(Color.brand).frame(width: 34, height: 7)
                                                    Capsule().fill(.gray.opacity(0.35)).frame(width: 48, height: 7)
                                                    Capsule().fill(.gray.opacity(0.35)).frame(width: 40, height: 7)
                                                }.padding(10)
                                            }
                                            .overlay(RoundedRectangle(cornerRadius: 14)
                                                .stroke(ap == k ? Color.brand : .gray.opacity(0.3), lineWidth: 2))
                                        HStack(spacing: 4) {
                                            if ap == k { Image(systemName: "checkmark.circle.fill").foregroundColor(.brand) }
                                            Text(t).font(.caption).foregroundColor(.primary)
                                        }
                                    }
                                }.buttonStyle(PressStyle())
                            }
                        }
                    }
                }
                Card {
                    VStack(spacing: 12) {
                        Toggle(isOn: $notify) {
                            Label("系统通知", systemImage: "bell.fill").foregroundColor(.green)
                            Text(notify ? "已开启" : "已关闭").font(.caption).foregroundColor(.subText)
                        }
                        Divider()
                        Toggle(isOn: $codex) {
                            VStack(alignment: .leading) {
                                Text("Codex 活动提醒")
                                Text("临时额度重置、赠送剩余次数").font(.caption).foregroundColor(.subText)
                            }
                        }
                        HStack {
                            Text("查看活动消息").font(.caption); Spacer()
                            Image(systemName: "chevron.right").font(.caption).foregroundColor(.subText)
                        }
                        Text("活动信息不代表个人账户余额").font(.caption2).foregroundColor(.subText)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Link("来源：Codex Reset ↗", destination: URL(string: "https://example.com")!)
                            .font(.caption).frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .onChange(of: notify) { on in
                        if on { UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in } }
                    }
                }
                Card {
                    VStack(alignment: .leading, spacing: 11) {
                        HStack {
                            Image(systemName: "server.rack").foregroundColor(.green)
                            Text("我的服务器同步").bold()
                            Spacer()
                            Badge(text: store.isLoggedIn ? "已登录" : "未登录", color: store.isLoggedIn ? .green : .orange)
                        }
                        Text(store.serverURL).font(.caption).foregroundColor(.subText)
                        Text("数据保存在你的服务器，手机坏了重装登录即可恢复全部 Key。")
                            .font(.caption).foregroundColor(.subText)
                        if store.isLoggedIn {
                            Text("账号：\(store.username)").font(.caption)
                            if let d = store.lastSync {
                                Text("最后同步：\(d, style: .time)").font(.caption).foregroundColor(.subText)
                            }
                            HStack {
                                Button("立即同步") { Task { await store.syncToServer() } }
                                    .buttonStyle(.borderedProminent)
                                Button("从服务器恢复") { Task { await store.downloadFromServer() } }
                                    .buttonStyle(.bordered)
                                Button("退出", role: .destructive) { store.logout() }
                            }.font(.caption.bold())
                        } else {
                            TextField("账号", text: $user).autocapitalization(.none).textFieldStyle(.roundedBorder)
                            SecureField("密码", text: $pass).textFieldStyle(.roundedBorder)
                            HStack {
                                Button("注册并登录") { Task { await store.register(user: user, pass: pass) } }
                                    .buttonStyle(.borderedProminent)
                                Button("登录") { Task { await store.login(user: user, pass: pass) } }
                                    .buttonStyle(.bordered)
                            }.font(.caption.bold())
                        }
                        Text(store.syncStatus).font(.caption).foregroundColor(.brand)
                    }
                }
                Card {
                    VStack(alignment: .leading, spacing: 11) {
                        Text("余额提醒与每日日报").bold()
                        HStack {
                            Text("提醒线").font(.subheadline); Spacer()
                            Text("\(threshold.money2)").bold()
                            Stepper("", value: $threshold, in: 0...1000, step: 5).labelsHidden()
                        }
                        Toggle("每天 08:00 自动查余额", isOn: $daily)
                        TextField("提醒邮箱（QQ邮箱）", text: $email)
                            .autocapitalization(.none).keyboardType(.emailAddress).textFieldStyle(.roundedBorder)
                        Button("立即执行一次") { Task { await store.refreshAll() } }
                            .buttonStyle(.bordered)
                    }.font(.subheadline)
                }
                Card {
                    VStack(spacing: 10) {
                        HStack { Text("关于"); Spacer(); Text("版本 1.0").foregroundColor(.subText) }
                        Text("密钥加密传输、服务器加密存储，页面默认遮挡。仅供本人使用。")
                            .font(.caption).foregroundColor(.subText)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            }.padding()
        }
    }
}
