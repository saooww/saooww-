import Foundation

let cal = Calendar(identifier: .gregorian)
func sample(_ hour: Int) -> Date {
    cal.date(from: DateComponents(year: 2026, month: 11, day: 11, hour: hour, minute: 15))!
}
func fixture(_ start: Date) -> Data {
    let iso = ISO8601DateFormatter()
    iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return Data("""
        {"format":"ardessa-widgets","version":1,"generatedAt":"\(iso.string(from:start))","day":"2026-11-11","currency":"RUB",
        "today":{"remaining":234000,"allowance":482000,"shortfall":false},
        "payment":{"day":"2026-11-14","amount":800000},"english":{"phrase":"receipt","translation":"чек"}}
        """.utf8)
}
let now = sample(13)
let payload = fixture(now)
let summary = try Summary.decode(payload, now: now)
let hidden = summary.forWidgets(showAmounts: false)
precondition(!hidden.containsAmounts)
precondition(hidden.payment?.day == "2026-11-14")
precondition(hidden.english?.phrase == "receipt")
let redacted = try JSONEncoder().encode(hidden)
let asString = String(decoding: redacted, as: UTF8.self)
for digits in ["234000", "482000", "800000"] { precondition(!asString.contains(digits)) }
let secondRead = try Summary.decode(redacted, now: now)
precondition(!secondRead.containsAmounts)
precondition(summary.forWidgets(showAmounts: true).today?.remaining == 234000)
precondition(summary.money(234025).contains("25"))
precondition(summary.fresh(at: now.addingTimeInterval(7199)))
precondition(!summary.fresh(at: now.addingTimeInterval(7200)))
precondition(!summary.fresh(at: now.addingTimeInterval(-1)))
let night = try Summary.decode(fixture(sample(23)), now: sample(23))
precondition(!night.fresh(at: sample(23).addingTimeInterval(45 * 60)))
for (old, bad) in [
    ("234000", "234.55"), ("234000", "482001"), ("234000", "-9223372036854775808"),
    ("ardessa-widgets", "backup"), ("\"version\":1", "\"version\":2"),
    ("2026-11-14", "2026-11-10"), ("2026-11-14", "2026-11-31"),
    ("800000", "0"), ("\"amount\"", "\"name\":\"Ольга\",\"amount\""),
    ("\"format\"", "\"wallets\":[],\"format\""), ("receipt", String(repeating: "x", count: 8300)),
    ("RUB", "rub")
] {
    let body = String(decoding: payload, as: UTF8.self).replacingOccurrences(of: old, with: bad)
    precondition((try? Summary.decode(Data(body.utf8), now: now)) == nil, "Accepted \(old)")
}
print("Summary validation, privacy, expiration and amounts passed")

let week = (0..<7).map { i in
    Summary(format:summary.format, version:1, generatedAt:summary.generatedAt,
            day:"2026-11-\(11+i)", currency:"RUB", today:i == 0 ? summary.today : nil,
            payment:i > 3 ? nil : Summary.Payment(day:"2026-11-14",amount:nil), english:summary.english)
}
let schedule = try JSONEncoder().encode(week)
let items = try WidgetWeek.timeline(schedule, now: now)
precondition(items.count == 8 && items[0].summary?.containsAmounts == true)
precondition(items.last?.summary == nil)
precondition(items.dropFirst().allSatisfy { $0.summary?.containsAmounts != true && cal.component(.hour, from:$0.date) == 0 })
let tomorrow = cal.date(byAdding:.day,value:1,to:now)!
let future = try WidgetWeek.timeline(schedule, now: tomorrow)
precondition(future.count == 7 && future.first?.summary?.day == "2026-11-12")
precondition((try? WidgetWeek.decode(schedule, now:tomorrow, incoming:true)) == nil)
precondition((try? WidgetWeek.timeline(schedule, now:items.last!.date)) == nil)
precondition((try? Summary.decode(schedule, now:now)) == nil)
var invalid = week
invalid[1].today = summary.today
precondition((try? WidgetWeek.decode(JSONEncoder().encode(invalid), now:now, incoming:true)) == nil)
invalid[1] = week[3]
precondition((try? WidgetWeek.decode(JSONEncoder().encode(invalid), now:now, incoming:true)) == nil)
let manual = try WidgetWeek.timeline(payload, now: now)
precondition(manual.count == 2 && manual[1].date == summary.expires)
print("Widget schedule, midnight redaction, invalid dates and manual compatibility passed")

// Optional end-to-end fixture from the bundled HTML via tests/widget-bundle.mjs.
if CommandLine.arguments.contains("--bridge") {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    let stamp = ISO8601DateFormatter().date(from: "2026-11-11T11:00:01Z")!
    let received = try WidgetWeek.decode(data, now: stamp, incoming: true)
    precondition(received.first?.today?.remaining == 224000)
    precondition(received.first?.payment?.day == "2026-11-14")
    precondition(received.dropFirst().allSatisfy { !$0.containsAmounts })
    let masked = try JSONEncoder().encode(received.map { $0.forWidgets(showAmounts: false) })
    let safe = try WidgetWeek.timeline(masked, now: stamp)
    precondition(safe.count == 8 && safe.allSatisfy { $0.summary?.containsAmounts != true })
    print("WebKit demo transaction → Swift: amount, schedule and redaction passed")
}
