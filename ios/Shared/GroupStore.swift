import Foundation

enum GroupStore {
    private static func file(prepare: Bool = false) throws -> URL {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "ArdessaAppGroup") as? String,
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
        else { throw Summary.Problem.unavailable }
        var directory = container.appendingPathComponent("LocalSummary", isDirectory: true)
        if prepare {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            var settings = URLResourceValues()
            settings.isExcludedFromBackup = true
            try directory.setResourceValues(settings)
        }
        return directory.appendingPathComponent("summary-v1.json")
    }

    static func read(now: Date) throws -> Summary {
        guard let summary = try timeline(now: now).first?.summary else { throw Summary.Problem.expired }
        return summary
    }

    static func timeline(now: Date) throws -> [WidgetDay] {
        try WidgetWeek.timeline(Data(contentsOf: file()), now: now)
    }

    static func update(_ data: Data, showAmounts: Bool) throws {
        let week = try WidgetWeek.decode(data, now: Date(), incoming: true)
        let safe = week.map { $0.forWidgets(showAmounts: showAmounts) }
        let output = try JSONEncoder().encode(safe)
        try output.write(to: file(prepare: true), options: [.atomic, .completeFileProtection])
    }

    static func save(_ summary: Summary, showAmounts: Bool) throws {
        guard summary.fresh(at: Date()) else { throw Summary.Problem.expired }
        let data = try JSONEncoder().encode(summary.forWidgets(showAmounts: showAmounts))
        try data.write(to: file(prepare: true), options: [.atomic, .completeFileProtection])
    }

    static func clear() throws {
        do { try FileManager.default.removeItem(at: file()) }
        catch let error as CocoaError where error.code == .fileNoSuchFile { return }
    }
}
