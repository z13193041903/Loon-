// 作者：KEMO
import Foundation

@MainActor final class Store: ObservableObject {
    @Published var accounts: [Account] = []
    @Published var records: [ConsumptionRecord] = []
    @Published var serverURL = "https://v.iop660088.top/api"
    @Published var syncStatus = "未同步"
    @Published var lastSync: Date?
    @Published var username = ""
    @Published var alertMessage: String?
    private var token: String {
        get { UserDefaults.standard.string(forKey: "syncToken") ?? "" }
        set { UserDefaults.standard.set(newValue, forKey: "syncToken") }
    }
    var isLoggedIn: Bool { !token.isEmpty }

    init() { load(); if accounts.isEmpty { seed() } }

    func seed() {
        accounts = [
            Account(name: "hollow.kz.cl", provider: "HO", baseURL: "hollow.kz.cl", currency: .USD, balance: 0, status: "余额充足"),
            Account(name: "foxcoding", provider: "HT", baseURL: "https://api.foxcoding.ai", currency: .USD, balance: 0, status: "余额预警"),
            Account(name: "openminds.one 公益站", provider: "OP", baseURL: "openminds.one", currency: .USD, balance: 0, status: "免费", onlySaveKey: true),
            Account(name: "DeepSeek", provider: "DeepSeek", baseURL: "api.deepseek.com", currency: .CNY, balance: 40.42, status: "自动拉取", history: [40.46, 40.45, 40.44, 40.43, 40.42, 40.42, 40.42]),
            Account(name: "白时科技", provider: "白时", baseURL: "baishi.uno", currency: .USD, balance: 177.04, status: "正常", history: [177.06, 177.05, 177.04, 177.04, 177.04, 177.04, 177.04]),
            Account(name: "OpenAI", provider: "OpenAI", baseURL: "api.openai.com", currency: .USD, balance: 0, status: "免费", onlySaveKey: true)
        ]
        records = [
            ConsumptionRecord(accountName: "白时科技", amount: 0.02, currency: .USD),
            ConsumptionRecord(accountName: "DeepSeek", amount: 0.04, currency: .CNY)
        ]
        save()
    }

    func save() {
        let enc = JSONEncoder(); enc.dateEncodingStrategy = .iso8601
        if let d = try? enc.encode(accounts) { UserDefaults.standard.set(d, forKey: "accounts_v2") }
        if let d = try? enc.encode(records) { UserDefaults.standard.set(d, forKey: "records_v2") }
    }
    func load() {
        let dec = JSONDecoder(); dec.dateDecodingStrategy = .iso8601
        if let d = UserDefaults.standard.data(forKey: "accounts_v2"),
           let v = try? dec.decode([Account].self, from: d) { accounts = v }
        if let d = UserDefaults.standard.data(forKey: "records_v2"),
           let v = try? dec.decode([ConsumptionRecord].self, from: d) { records = v }
        username = UserDefaults.standard.string(forKey: "syncUser") ?? ""
    }

    func total(_ c: Currency) -> Double { accounts.filter { $0.currency == c }.map(\.balance).reduce(0, +) }
    func consumed30(_ c: Currency) -> Double { records.filter { $0.currency == c }.map(\.amount).reduce(0, +) }
    var keyCount: Int { accounts.filter { !$0.apiKey.isEmpty }.count }

    func add(_ a: Account) { accounts.append(a); save(); Task { await syncToServer() } }
    func update(_ a: Account) {
        if let i = accounts.firstIndex(where: { $0.id == a.id }) { accounts[i] = a }
        save(); Task { await syncToServer() }
    }
    func delete(_ a: Account) { accounts.removeAll { $0.id == a.id }; save(); Task { await syncToServer() } }

    // MARK: 余额查询：依次试 Sub2API / NewAPI / DeepSeek / billing
    func refresh(_ a: Account) async {
        guard !a.apiKey.isEmpty, !a.onlySaveKey else { syncStatus = "\(a.name)：仅保存 Key，未查询"; return }
        let host = a.host
        let paths = ["/v1/usage", "/api/user/self", "/user/balance", "/v1/dashboard/billing/credit_grants", "/api/usage"]
        for p in paths {
            guard let url = URL(string: "https://\(host)\(p)") else { continue }
            var r = URLRequest(url: url); r.timeoutInterval = 12
            r.setValue("Bearer \(a.apiKey)", forHTTPHeaderField: "Authorization")
            if let (data, resp) = try? await URLSession.shared.data(for: r),
               (resp as? HTTPURLResponse)?.statusCode == 200,
               let bal = Self.findBalance(data) {
                var copy = a; copy.balance = bal; copy.lastUpdated = Date(); copy.status = "正常"
                copy.history = Array((copy.history + [bal]).suffix(7))
                update(copy); syncStatus = "已刷新 \(a.name)"; checkAlert(copy); return
            }
        }
        syncStatus = "\(a.name) 查询失败：接口未返回余额，请检查 Key"
    }
    func refreshAll() async { for a in accounts where a.autoFetch { await refresh(a) } }

    static func findBalance(_ data: Data) -> Double? {
        guard let obj = try? JSONSerialization.jsonObject(with: data) else { return nil }
        let keys = ["balance", "remaining", "quota", "total_available", "available", "credit", "amount"]
        func walk(_ v: Any) -> Double? {
            if let d = v as? [String: Any] {
                for k in keys { if let n = d[k] as? NSNumber { return n.doubleValue }
                                if let s = d[k] as? String, let n = Double(s) { return n } }
                for (_, val) in d { if let r = walk(val) { return r } }
            }
            if let arr = v as? [Any] { for i in arr { if let r = walk(i) { return r } } }
            return nil
        }
        return walk(obj)
    }

    func checkAlert(_ a: Account) {
        if a.balance < a.alertThreshold {
            alertMessage = "\(a.name) 余额不足：\(a.currency.symbol)\(a.balance.money2)，请及时补充"
        }
    }

    // MARK: 服务器同步 register/login/upload/download
    private func api(_ action: String, body: [String: Any]?) async -> [String: Any]? {
        guard let url = URL(string: serverURL + "/api.php?action=" + action) else { return nil }
        var r = URLRequest(url: url); r.timeoutInterval = 15
        r.httpMethod = body == nil ? "GET" : "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !token.isEmpty { r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body { r.httpBody = try? JSONSerialization.data(withJSONObject: body) }
        guard let (data, _) = try? await URLSession.shared.data(for: r),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return obj
    }
    func register(user: String, pass: String) async { await auth("register", user, pass) }
    func login(user: String, pass: String) async { await auth("login", user, pass) }
    private func auth(_ action: String, _ user: String, _ pass: String) async {
        syncStatus = "登录中…"
        guard let res = await api(action, body: ["username": user, "password": pass]) else {
            syncStatus = "连接服务器失败，请检查网络"; return
        }
        if let t = res["token"] as? String {
            token = t; username = user
            UserDefaults.standard.set(user, forKey: "syncUser")
            syncStatus = "登录成功，正在同步…"
            await downloadFromServer(); await syncToServer()
        } else {
            syncStatus = (res["error"] as? String) ?? "登录失败，请检查账号密码"
        }
    }
    func logout() { token = ""; syncStatus = "已退出同步" }

    func syncToServer() async {
        guard isLoggedIn else { syncStatus = "未登录，未同步到服务器"; return }
        let enc = JSONEncoder(); enc.dateEncodingStrategy = .iso8601
        struct Backup: Codable { var accounts: [Account]; var records: [ConsumptionRecord] }
        guard let data = try? enc.encode(Backup(accounts: accounts, records: records)),
              let payload = String(data: data, encoding: .utf8) else { return }
        if let res = await api("upload", body: ["data": payload]), res["ok"] as? Bool == true {
            lastSync = Date(); syncStatus = "已同步到服务器"
        } else { syncStatus = "同步失败，稍后重试" }
    }
    func downloadFromServer() async {
        guard isLoggedIn, let res = await api("download", body: nil),
              let payload = res["data"] as? String, let data = payload.data(using: .utf8) else { return }
        struct Backup: Codable { var accounts: [Account]; var records: [ConsumptionRecord] }
        let dec = JSONDecoder(); dec.dateDecodingStrategy = .iso8601
        if let b = try? dec.decode(Backup.self, from: data), !b.accounts.isEmpty {
            accounts = b.accounts; records = b.records; save()
            lastSync = Date(); syncStatus = "已从服务器恢复"
        }
    }
}
