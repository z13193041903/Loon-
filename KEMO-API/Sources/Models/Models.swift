// 作者：KEMO
import Foundation
import SwiftUI

enum Currency: String, Codable, CaseIterable, Identifiable {
    case CNY, USD, QUOTA
    var id: String { rawValue }
    var symbol: String { self == .CNY ? "¥" : self == .USD ? "$" : "" }
}

struct Account: Identifiable, Codable, Hashable {
    var id = UUID()
    var name: String
    var provider: String
    var baseURL: String
    var apiKey: String = ""
    var currency: Currency = .CNY
    var balance: Double = 0
    var status: String = "正常"
    var autoFetch: Bool = true
    var alertThreshold: Double = 10
    var onlySaveKey: Bool = false
    var lastUpdated: Date = Date()
    var history: [Double] = []
    var note: String = ""
    var models: String = ""
    var rate: Double = 1
    var subscription: Bool = false
    var host: String {
        baseURL.replacingOccurrences(of: "https://", with: "")
            .replacingOccurrences(of: "http://", with: "")
            .components(separatedBy: "/").first ?? baseURL
    }
    var maskedKey: String {
        guard apiKey.count > 8 else { return apiKey.isEmpty ? "未填写" : "••••••••" }
        return String(apiKey.prefix(3)) + "••••••••" + String(apiKey.suffix(4))
    }
    var daysLeftText: String {
        let daily = max(0.0001, history.suffix(7).reduce(0, +) / 10000)
        let days = balance / daily
        return days > 999 ? "超过999天" : "约\(Int(days))天"
    }
}

struct Endpoint: Identifiable, Codable, Hashable {
    var id = UUID(); var name: String; var baseURL: String; var provider: String
}

struct ConsumptionRecord: Identifiable, Codable, Hashable {
    var id = UUID(); var date: Date = Date(); var accountName: String
    var amount: Double; var currency: Currency
}

struct UsageSnapshot: Identifiable, Codable {
    var id = UUID(); var date: Date = Date(); var accountID: UUID; var balance: Double
}

struct Vendor: Identifiable, Hashable {
    var id: String { name }
    var name: String; var tag: String; var baseURL: String; var colorHex: UInt
    static let quick: [Vendor] = [
        Vendor(name: "DeepSeek", tag: "余额验证", baseURL: "api.deepseek.com", colorHex: 0x2563EB),
        Vendor(name: "OpenAI", tag: "仅保存 Key", baseURL: "api.openai.com", colorHex: 0x111111),
        Vendor(name: "Anthropic", tag: "仅保存 Key", baseURL: "api.anthropic.com", colorHex: 0xD97757),
        Vendor(name: "Google Gemini", tag: "仅保存 Key", baseURL: "generativelanguage.googleapis.com", colorHex: 0x7C5CFC)
    ]
    static let all: [Vendor] = quick + [
        Vendor(name: "白时科技", tag: "余额验证", baseURL: "baishi.uno", colorHex: 0x0E7490),
        Vendor(name: "hollow.kz.cl", tag: "余额验证", baseURL: "hollow.kz.cl", colorHex: 0x334155),
        Vendor(name: "foxcoding", tag: "余额验证", baseURL: "https://api.foxcoding.ai", colorHex: 0xB45309),
        Vendor(name: "openminds.one", tag: "仅保存 Key", baseURL: "openminds.one", colorHex: 0x059669),
        Vendor(name: "自定义 API", tag: "自定义", baseURL: "", colorHex: 0x64748B)
    ]
}

struct ModelRank: Identifiable {
    var id: String { name }
    var name: String; var score: Double; var price: Double; var context: String; var usage: String
    static let sample: [ModelRank] = [
        ModelRank(name: "DeepSeek V3", score: 92, price: 0.27, context: "128K", usage: "高"),
        ModelRank(name: "GPT-4o mini", score: 89, price: 0.15, context: "128K", usage: "高"),
        ModelRank(name: "Claude Sonnet", score: 95, price: 3.0, context: "200K", usage: "中"),
        ModelRank(name: "Gemini Flash", score: 88, price: 0.10, context: "1M", usage: "高")
    ]
}

extension Double {
    var money2: String { String(format: "%.2f", self) }
}
