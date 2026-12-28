import Foundation

/// A one-way, user-selected snapshot. Monetary values are integer hundredths.
struct Summary: Codable {
    struct Today: Codable {
        let remaining: Int
        let allowance: Int
        let shortfall: Bool
    }
    struct Payment: Codable {
        let day: String
        let amount: Int?
    }
    struct English: Codable {
        let phrase: String
        let translation: String
    }

    let format: String
    let version: Int
    let generatedAt: String
    let day: String
    let currency: String
    var today: Today?
    var payment: Payment?
    let english: English?

    enum Problem: Error { case invalid, expired, unavailable }
    static let maxBytes = 8192
    private static let maxMinor = 9_007_199_254_740_991

    static func dayFormat() -> DateFormatter {
        let date = DateFormatter()
        date.locale = Locale(identifier: "en_US_POSIX")
        date.calendar = Calendar(identifier: .gregorian)
        date.timeZone = .current
        date.dateFormat = "yyyy-MM-dd"
        date.isLenient = false
        return date
    }

    var created: Date? {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.date(from: generatedAt)
    }

    /// The timeline contains an explicit expiry entry, independent of network refreshes.
    var expires: Date {
        guard let start = created,
              let midnight = Calendar(identifier: .gregorian).dateInterval(of: .day, for: start)?.end
        else { return .distantPast }
        return min(midnight, start.addingTimeInterval(2 * 3600))
    }

    func fresh(at time: Date) -> Bool {
        guard let start = created, start <= time, time < expires else { return false }
        let date = Self.dayFormat()
        return day == date.string(from: start) && day == date.string(from: time)
    }

    var containsAmounts: Bool { today != nil || payment?.amount != nil }

    /// Redact before writing into the App Group. Hidden amounts never reach the widget.
    func forWidgets(showAmounts: Bool) -> Summary {
        var result = self
        if !showAmounts {
            result.today = nil
            if let payment { result.payment = Payment(day: payment.day, amount: nil) }
        }
        return result
    }

    static func decode(_ data: Data, now: Date, scheduled: Bool = false) throws -> Summary {
        guard data.count <= maxBytes,
              let raw = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              Set(raw.keys).isSubset(of: ["format", "version", "generatedAt", "day", "currency", "today", "payment", "english"]),
              let value = try? JSONDecoder().decode(Summary.self, from: data),
              value.format == "ardessa-widgets", value.version == 1,
              value.currency.range(of: "^[A-Z]{3}$", options: .regularExpression) != nil,
              value.created != nil
        else { throw Problem.invalid }
        let validFields = ["today": ["remaining", "allowance", "shortfall"],
                           "payment": ["day", "amount"], "english": ["phrase", "translation"]]
        for (key, fields) in validFields {
            if let nested = raw[key] as? [String: Any], !Set(nested.keys).isSubset(of: fields) {
                throw Problem.invalid
            }
        }
        if let today = value.today {
            guard (0...maxMinor).contains(today.allowance),
                  (-maxMinor...today.allowance).contains(today.remaining) else { throw Problem.invalid }
        }
        if let payment = value.payment {
            let formatter = dayFormat()
            guard let date = formatter.date(from: payment.day),
                  formatter.string(from: date) == payment.day, payment.day >= value.day,
                  payment.amount.map({ (1...maxMinor).contains($0) }) ?? true else { throw Problem.invalid }
        }
        if let english = value.english {
            for word in [english.phrase, english.translation] {
                guard !word.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                      word.count <= 160, word.rangeOfCharacter(from: .controlCharacters) == nil
                else { throw Problem.invalid }
            }
        }
        guard scheduled || value.fresh(at: now) else { throw Problem.expired }
        return value
    }

    func money(_ minor: Int) -> String {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "ru_RU")
        formatter.numberStyle = .currency
        formatter.currencyCode = currency
        formatter.maximumFractionDigits = 2
        formatter.minimumFractionDigits = minor % 100 == 0 ? 0 : 2
        let value = NSDecimalNumber(decimal: Decimal(minor) / 100)
        return formatter.string(from: value) ?? "\(value.stringValue) \(currency)"
    }
}

enum Launch {
    static let expense = URL(string: "ardessa-local-widget://expense")!
}

struct WidgetDay {
    let date: Date
    let summary: Summary?
}

/// Native automatic updates use a seven-day schedule. The manual importer
/// accepts only the v1 single object, so it cannot extend its two-hour limit.
enum WidgetWeek {
    static func decode(_ data: Data, now: Date, incoming: Bool) throws -> [Summary] {
        guard data.count <= Summary.maxBytes * 7,
              let rows = try JSONSerialization.jsonObject(with: data) as? [[String:Any]],
              rows.count == 7 else { throw Summary.Problem.invalid }
        let week = try rows.map {
            try Summary.decode(JSONSerialization.data(withJSONObject: $0), now: now, scheduled: true)
        }
        let first = week[0]
        guard let start = first.created, start <= now, !incoming || first.fresh(at: now)
        else { throw Summary.Problem.expired }
        let cal = Calendar(identifier: .gregorian)
        let formatter = Summary.dayFormat()
        for (i, row) in week.enumerated() {
            guard let date = cal.date(byAdding: .day, value: i, to: start),
                  row.day == formatter.string(from: date),
                  row.generatedAt == first.generatedAt, row.currency == first.currency,
                  i == 0 || !row.containsAmounts else { throw Summary.Problem.invalid }
        }
        return week
    }

    static func timeline(_ data: Data, now: Date) throws -> [WidgetDay] {
        if let one = try? Summary.decode(data, now: now) {
            return [WidgetDay(date: now, summary: one), WidgetDay(date: one.expires, summary: nil)]
        }
        let week = try decode(data, now: now, incoming: false)
        let formatter = Summary.dayFormat()
        let today = formatter.string(from: now)
        guard let index = week.firstIndex(where: { $0.day == today }) else { throw Summary.Problem.expired }
        let cal = Calendar(identifier: .gregorian)
        let todayStart = cal.startOfDay(for: now)
        return try (index...7).map { i in
            guard let start = cal.date(byAdding: .day, value: i-index, to: todayStart) else {
                throw Summary.Problem.invalid
            }
            return WidgetDay(date: max(start, now), summary: i < 7 ? week[i] : nil)
        }
    }
}
