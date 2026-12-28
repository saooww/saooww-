import ImageIO
import SwiftUI
import UIKit
import WidgetKit

private struct Snapshot: TimelineEntry {
    let date: Date
    let summary: Summary?

    // A scheduled day can have a lesson and a due date, but never a live balance.
    var isCurrent: Bool {
        guard let summary, let created = summary.created else { return false }
        let calendar = Calendar(identifier: .gregorian)
        return calendar.isDate(created, inSameDayAs: date)
            && Summary.dayFormat().string(from: date) == summary.day
    }
}

private struct Feed: TimelineProvider {
    func placeholder(in context: Context) -> Snapshot { Snapshot(date: Date(), summary: nil) }

    func getSnapshot(in context: Context, completion: @escaping (Snapshot) -> Void) {
        let now = Date()
        completion(Snapshot(date: now, summary: context.isPreview ? nil : try? GroupStore.read(now: now)))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Snapshot>) -> Void) {
        let now = Date()
        // Install every midnight and the final expiry in advance. Even if iOS
        // defers a reload, the next entry won't contain yesterday's amounts.
        if let days = try? GroupStore.timeline(now: now), !days.isEmpty {
            let entries = days.map { Snapshot(date: $0.date, summary: $0.summary) }
            completion(Timeline(entries: entries, policy: .atEnd))
        } else {
            // Complete file protection can temporarily prevent access after lock.
            // Never reuse a former snapshot while we wait for the next read.
            let blank = Snapshot(date: now, summary: nil)
            completion(Timeline(entries: [blank], policy: .after(now.addingTimeInterval(3600))))
        }
    }
}

private enum Ink {
    static let night = Color(red: 0.025, green: 0.055, blue: 0.092)
    static let red = Color(red: 0.97, green: 0.05, blue: 0.09)
    static let blue = Color(red: 0.57, green: 0.84, blue: 1)
    static let peach = Color(red: 1, green: 0.78, blue: 0.55)
    static let pink = Color(red: 1, green: 0.78, blue: 0.77)
}

private enum SceneArt: String {
    case poster, debt, trip

    private static let images = NSCache<NSString, UIImage>()
    var image: UIImage? {
        let key = rawValue as NSString
        if let cached = Self.images.object(forKey: key) { return cached }
        guard let url = Bundle.main.url(forResource: rawValue, withExtension: "webp"),
              let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceThumbnailMaxPixelSize: 720
              ] as CFDictionary) else { return nil }
        let art = UIImage(cgImage: image)
        Self.images.setObject(art, forKey: key)
        return art
    }
}

private struct Backdrop: View {
    let art: SceneArt

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topTrailing) {
                Ink.night
                if let image = art.image {
                    if art == .poster {
                        Image(uiImage: image).resizable()
                            .frame(width: geo.size.height * 1.55, height: geo.size.height * 1.55)
                            .offset(y: -geo.size.height * 0.14)
                    } else {
                        Image(uiImage: image).resizable().scaledToFill()
                            .frame(width: geo.size.width, height: geo.size.height, alignment: .trailing)
                    }
                }
                LinearGradient(colors: [Ink.night.opacity(0.9), Ink.night.opacity(art == .poster ? 0.72 : 0.45), .clear],
                               startPoint: .leading, endPoint: .trailing)
                LinearGradient(colors: [Ink.night.opacity(0.4), .clear, Ink.night.opacity(art == .poster ? 0.4 : 0.93)],
                               startPoint: .top, endPoint: .bottom)
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .topTrailing)
            .clipped()
        }
        .accessibilityHidden(true)
    }
}

private struct TodayView: View {
    let entry: Snapshot

    var body: some View {
        HStack(alignment: .bottom) {
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 5) {
                    Image(systemName: "sailboat.fill").foregroundStyle(Ink.red).widgetAccentable()
                    Text("ARDESSA").bold().tracking(1)
                    if entry.isCurrent, let date = entry.summary?.created, entry.summary?.today != nil {
                        Text(date, style: .time).font(.caption2).foregroundStyle(.white.opacity(0.82))
                            .privacySensitive()
                    }
                }
                .font(.caption).lineLimit(1).minimumScaleFactor(0.72)
                Spacer(minLength: 4)
                VStack(alignment: .leading, spacing: 4) {
                    if entry.isCurrent, let summary = entry.summary, let today = summary.today {
                        if today.shortfall {
                            Label("Сегодня", systemImage: "exclamationmark.triangle.fill")
                                .font(.caption.bold()).foregroundStyle(Ink.peach)
                            Text("На платежи может не хватить").font(.headline).lineLimit(2)
                        } else {
                            let over = today.remaining < 0
                            Text(over ? "Сверх лимита" : "Можно потратить")
                                .font(.subheadline).lineLimit(1).foregroundStyle(.white.opacity(0.88))
                            Text(summary.money(abs(today.remaining)))
                                .font(.title.bold()).monospacedDigit().minimumScaleFactor(0.45).lineLimit(1)
                                .foregroundStyle(over ? Ink.peach : .white)
                            if today.allowance > 0 {
                                let left = max(0, min(1, Double(today.remaining) / Double(today.allowance)))
                                ProgressView(value: left)
                                    .tint(Ink.blue)
                                    .accessibilityLabel("Остаток дневного лимита")
                            }
                        }
                    } else {
                        Text("Сегодня").font(.subheadline).foregroundStyle(Ink.blue)
                        Text(entry.isCurrent && entry.summary?.containsAmounts == false
                             ? "Суммы скрыты" : "Откройте ARDESSA")
                            .font(.headline).lineLimit(2)
                    }
                }
                .minimumScaleFactor(0.73)
                .privacySensitive()
            }
            .frame(maxWidth: 188, alignment: .leading)
            Spacer(minLength: 8)
            Link(destination: Launch.expense) {
                Image(systemName: "plus").font(.title3.bold())
                    .frame(width: 44, height: 44).background(Ink.red.gradient, in: Circle())
            }.accessibilityLabel("Новый расход")
        }
        .padding(15)
        .foregroundStyle(.white)
        .containerBackground(for: .widget) { Backdrop(art: .poster) }
    }
}

private struct PaymentView: View {
    let entry: Snapshot

    private func dateText(_ day: String) -> String {
        let formatter = Summary.dayFormat()
        guard let date = formatter.date(from: day) else { return "" }
        let calendar = Calendar(identifier: .gregorian)
        if calendar.isDate(date, inSameDayAs: entry.date) { return "Сегодня" }
        if let next = calendar.date(byAdding: .day, value: 1, to: entry.date),
           calendar.isDate(date, inSameDayAs: next) { return "Завтра" }
        formatter.locale = Locale(identifier: "ru_RU")
        formatter.dateFormat = "d MMMM"
        return formatter.string(from: date)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Label("Платёж", systemImage: "calendar")
                .font(.caption.bold()).foregroundStyle(Ink.peach).widgetAccentable()
            Spacer(minLength: 4)
            if let summary = entry.summary, let payment = summary.payment {
                Text(dateText(payment.day)).font(.headline.bold())
                if entry.isCurrent, let amount = payment.amount {
                    Text(summary.money(amount)).font(.title2.bold()).monospacedDigit()
                        .minimumScaleFactor(0.43)
                } else {
                    Text(entry.isCurrent ? "Сумма скрыта" : "По плану").font(.footnote)
                        .foregroundStyle(.white.opacity(0.82))
                }
            } else {
                Text(entry.summary == nil ? "Откройте ARDESSA" : "Нет платежей в плане")
                    .font(.headline).lineLimit(2)
            }
        }
        .lineLimit(1).minimumScaleFactor(0.65)
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(.white).privacySensitive()
        .containerBackground(for: .widget) { Backdrop(art: .debt) }
    }
}

private struct EnglishView: View {
    let entry: Snapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let wide = family == .systemMedium
        VStack(alignment: .leading, spacing: wide ? 7 : 4) {
            Label("Английский", systemImage: "book.closed.fill")
                .font(.caption.bold()).lineLimit(1).minimumScaleFactor(0.7)
                .foregroundStyle(Ink.pink).widgetAccentable()
            Spacer(minLength: 2)
            if let lesson = entry.summary?.english {
                Text(lesson.phrase).font(wide ? .title3.bold() : .subheadline.bold())
                    .lineLimit(3).minimumScaleFactor(0.72)
                Text(lesson.translation).font(wide ? .subheadline : .footnote)
                    .lineLimit(3).minimumScaleFactor(0.75).foregroundStyle(.white.opacity(0.88))
            } else {
                Text(entry.summary == nil ? "Откройте ARDESSA" : "Нет фразы на сегодня")
                    .font(.headline).lineLimit(3).minimumScaleFactor(0.72)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(.white).privacySensitive()
        .containerBackground(for: .widget) { Backdrop(art: .trip) }
    }
}

private struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Today", provider: Feed()) { TodayView(entry: $0) }
            .configurationDisplayName("Сегодня")
            .description("Остаток на день и ввод расхода.")
            .supportedFamilies([.systemMedium])
            .contentMarginsDisabled()
    }
}

private struct PaymentWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Payment", provider: Feed()) { PaymentView(entry: $0) }
            .configurationDisplayName("Ближайший платёж")
            .description("Ближайшая дата из вашего плана платежей.")
            .supportedFamilies([.systemSmall])
    }
}

private struct EnglishWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "English", provider: Feed()) { EnglishView(entry: $0) }
            .configurationDisplayName("Английский")
            .description("Фраза к поездке и перевод.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct ArdessaWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        PaymentWidget()
        EnglishWidget()
    }
}
