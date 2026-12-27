// 作者：KEMO
import SwiftUI

struct AddView: View {
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss
    var existing: Account?
    @State private var name = ""
    @State private var url = ""
    @State private var key = ""
    @State private var showKey = false
    @State private var only = false
    @State private var provider = "DeepSeek"
    @State private var currency = "CNY"
    @State private var autoFetch = true
    @State private var subscription = false
    @State private var threshold = "10"
    @State private var rate = "1"
    @State private var models = ""
    @State private var note = ""
    @State private var error = ""
    @State private var saving = false

    var body: some View {
        NavigationStack {
            Form {
                Section("添加方式") {
                    GlassSegment(items: ["自动监控", "仅保存Key"],
                                 selection: Binding(get: { only ? "仅保存Key" : "自动监控" },
                                                    set: { only = $0 == "仅保存Key" }))
                    Text(only ? "仅保存 Key，不查询余额" : "余额来源自动识别，保存前先测通")
                        .font(.caption).foregroundColor(.subText)
                }
                Section("服务商") {
                    Picker("厂商", selection: $provider) {
                        ForEach(Vendor.all.map(\.name), id: \.self) { Text($0) }
                    }
                    .onChange(of: provider) { p in
                        if let v = Vendor.all.first(where: { $0.name == p }), url.isEmpty { url = v.baseURL }
                        if name.isEmpty { name = p }
                    }
                }
                Section("基础配置") {
                    TextField("名称", text: $name)
                    TextField("Base URL，如 baishi.uno", text: $url).autocapitalization(.none)
                    Picker("币种", selection: $currency) {
                        ForEach(Currency.allCases) { Text($0.rawValue).tag($0.rawValue) }
                    }
                }
                Section("API 接入配置") {
                    HStack {
                        if showKey { TextField("API Key", text: $key).autocapitalization(.none) }
                        else { SecureField("API Key", text: $key) }
                        Button { showKey.toggle() } label: {
                            Image(systemName: showKey ? "eye.slash" : "eye")
                        }
                    }
                    TextField("常用模型（逗号分隔）", text: $models).autocapitalization(.none)
                }
                Section("账户查询与提醒") {
                    Toggle("自动刷新余额", isOn: $autoFetch)
                    Toggle("订阅套餐", isOn: $subscription)
                    HStack { Text("余额提醒线"); Spacer()
                        TextField("10", text: $threshold).keyboardType(.decimalPad).multilineTextAlignment(.trailing) }
                    HStack { Text("额度换算倍率"); Spacer()
                        TextField("1", text: $rate).keyboardType(.decimalPad).multilineTextAlignment(.trailing) }
                }
                Section("备注") { TextField("备注（可选）", text: $note) }
                if !error.isEmpty {
                    Section { Text(error).foregroundColor(.red).font(.caption) }
                }
            }
            .navigationTitle(existing == nil ? "添加账户" : "编辑账户")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("取消") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(saving ? "保存中…" : "保存") { save() }.disabled(saving)
                }
            }
            .onAppear { fill() }
        }
        .presentationDetents([.large])
        .presentationDragIndicator(.visible)
    }

    func fill() {
        guard let a = existing else { return }
        name = a.name; url = a.baseURL; key = a.apiKey; only = a.onlySaveKey
        provider = a.provider; currency = a.currency.rawValue
        autoFetch = a.autoFetch; subscription = a.subscription
        threshold = String(a.alertThreshold); rate = String(a.rate)
        models = a.models; note = a.note
    }

    func save() {
        if name.trimmingCharacters(in: .whitespaces).isEmpty { error = "请填写名称"; return }
        if url.trimmingCharacters(in: .whitespaces).isEmpty { error = "请填写 Base URL"; return }
        if !only && key.isEmpty { error = "自动监控需要填写 API Key，或切换为仅保存Key"; return }
        saving = true
        var a = existing ?? Account(name: name, provider: provider, baseURL: url)
        a.name = name; a.provider = provider; a.baseURL = url; a.apiKey = key
        a.onlySaveKey = only; a.currency = Currency(rawValue: currency) ?? .CNY
        a.autoFetch = autoFetch; a.subscription = subscription
        a.alertThreshold = Double(threshold) ?? 10; a.rate = Double(rate) ?? 1
        a.models = models; a.note = note
        a.status = only ? "仅保存" : "正常"
        Task {
            if existing == nil { store.add(a) } else { store.update(a) }
            if !only { await store.refresh(a) }
            saving = false; dismiss()
        }
    }
}
