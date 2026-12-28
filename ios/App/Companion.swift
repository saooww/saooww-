import SwiftUI
import UniformTypeIdentifiers
import WidgetKit

@main
struct Companion: App {
    var body: some Scene {
        WindowGroup { Dashboard() }
    }
}

private struct Dashboard: View {
    @StateObject private var bridge = DashboardBridge()
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ZStack {
            DashboardView(bridge: bridge).ignoresSafeArea(.container)
            if phase != .active { Color.black.ignoresSafeArea() }
        }
        .sheet(isPresented: $bridge.showImport, onDismiss: bridge.resume) { ImportScreen() }
        .sheet(isPresented: Binding(get: { bridge.exportFile != nil }, set: { if !$0 { bridge.finishExport("cancelled") } }), onDismiss: bridge.resume) {
            if let file = bridge.exportFile {
                ExportPicker(file: file, finish: bridge.finishExport).interactiveDismissDisabled()
            }
        }
        .onOpenURL { if $0 == Launch.expense { bridge.requestExpense() } }
        .onChange(of: phase) { _, value in
            if value == .active { bridge.resume() }
            if value == .background { bridge.voice.cancel() }
        }
    }
}

private struct ImportScreen: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var choosing = false
    @State private var pending: Summary?
    @State private var showAmounts = false
    @State private var status = ""

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label("ARDESSA", systemImage: "sailboat.fill")
                        .foregroundStyle(.red).font(.headline)
                    Text("Виджеты iPhone").font(.largeTitle.bold())
                    Text("Выберите сводку из браузера. Она действует два часа или до полуночи. Для автоматических обновлений ведите операции в этом приложении.")
                    if !status.isEmpty { Text(status).foregroundStyle(.secondary) }
                }
                Section("Сводка с устройства") {
                    Button("Выбрать файл JSON") { choosing = true }
                    if let pending {
                        if let created = pending.created {
                            Text("Сводка на \(created.formatted(date: .omitted, time: .shortened))")
                        }
                        if pending.containsAmounts {
                            Toggle("Показывать суммы из этой сводки", isOn: $showAmounts)
                            Text("После импорта цифры будут видны на домашнем экране разблокированного iPhone.")
                                .font(.footnote).foregroundStyle(.secondary)
                        }
                        Button("Обновить виджеты") { importPending(pending) }.font(.headline)
                        Button("Отмена", role: .cancel) { discard() }
                    }
                    Button("Удалить сводку виджетов", role: .destructive) {
                        do {
                            discard()
                            try GroupStore.clear()
                            WidgetCenter.shared.reloadAllTimelines()
                            status = "Сводка удалена. Исходный файл остался в «Файлах»."
                        } catch { status = "Не удалось удалить сводку." }
                    }
                }
            }
            .toolbar { Button("Готово") { dismiss() } }
            .preferredColorScheme(.dark)
            .fileImporter(isPresented: $choosing, allowedContentTypes: [.json]) { result in
                discard()
                do {
                    let url = try result.get()
                    let access = url.startAccessingSecurityScopedResource()
                    defer { if access { url.stopAccessingSecurityScopedResource() } }
                    let file = try FileHandle(forReadingFrom: url)
                    defer { try? file.close() }
                    let bytes = try file.read(upToCount: Summary.maxBytes + 1) ?? Data()
                    pending = try Summary.decode(bytes, now: Date())
                    status = "Файл проверен. Подтвердите обновление."
                } catch Summary.Problem.expired { status = "Сводка устарела. Экспортируйте новую." }
                catch { status = "Нужен JSON виджетов ARDESSA. Резервная копия не подходит." }
            }
        }
        .onChange(of: phase) { _, value in
            if value == .background { discard() }
        }
    }

    private func discard() {
        pending = nil
        showAmounts = false
        status = ""
    }

    private func importPending(_ summary: Summary) {
        do {
            try GroupStore.save(summary, showAmounts: showAmounts)
            WidgetCenter.shared.reloadAllTimelines()
            discard()
            status = "Сводка сохранена. iOS обновит виджеты."
        } catch Summary.Problem.expired {
            discard()
            status = "Сводка устарела. Экспортируйте новую."
        } catch {
            status = "Не удалось записать сводку. Проверьте группу приложений в Xcode."
        }
    }
}
