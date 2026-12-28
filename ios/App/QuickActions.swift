import AppIntents
import Foundation

// Only navigation crosses this boundary. No account data, text or money in Siri.
enum QuickRoute: String {
    case expense, receipt, weekly
}

@MainActor
final class QuickActions {
    static let shared = QuickActions()
    private weak var bridge: DashboardBridge?
    private var pending: QuickRoute?

    func connect(_ bridge: DashboardBridge) {
        self.bridge = bridge
        if let route = pending {
            pending = nil
            bridge.request(route)
        }
    }

    func open(_ route: QuickRoute) {
        guard let bridge else { pending = route; return }
        bridge.request(route)
    }
}

struct ExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Добавить расход"
    static var description = IntentDescription("Открыть черновик расхода для проверки и сохранения.")
    static var openAppWhenRun: Bool = true
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @MainActor
    func perform() async throws -> some IntentResult {
        QuickActions.shared.open(.expense)
        return .result()
    }
}

struct ReceiptIntent: AppIntent {
    static var title: LocalizedStringResource = "Сканировать чек"
    static var description = IntentDescription("Открыть сканер. Выберите фото и проверьте сумму в приложении.")
    static var openAppWhenRun: Bool = true
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @MainActor
    func perform() async throws -> some IntentResult {
        QuickActions.shared.open(.receipt)
        return .result()
    }
}

struct WeekIntent: AppIntent {
    static var title: LocalizedStringResource = "Обзор недели"
    static var description = IntentDescription("Открыть персональный разбор расходов в приложении.")
    static var openAppWhenRun: Bool = true
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @MainActor
    func perform() async throws -> some IntentResult {
        QuickActions.shared.open(.weekly)
        return .result()
    }
}

struct ArdessaShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: ExpenseIntent(), phrases: [
            "Добавить расход в \(.applicationName)", "Записать трату в \(.applicationName)"
        ], shortTitle: "Добавить расход", systemImageName: "minus.circle.fill")
        AppShortcut(intent: ReceiptIntent(), phrases: [
            "Сканировать чек в \(.applicationName)"
        ], shortTitle: "Сканировать чек", systemImageName: "doc.viewfinder")
        AppShortcut(intent: WeekIntent(), phrases: [
            "Обзор недели в \(.applicationName)"
        ], shortTitle: "Обзор недели", systemImageName: "chart.bar.fill")
    }
}
