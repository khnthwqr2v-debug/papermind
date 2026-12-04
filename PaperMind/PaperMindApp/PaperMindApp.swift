import SwiftUI

@main
struct PaperMindApp: App {
    @StateObject private var store = PaperMindStore.shared
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .tint(PaperTheme.accentTerracotta)
                .task {
                    _ = await NotificationManager.shared.requestAuthorization()
                    await NotificationManager.shared.scheduleReminders(
                        for: store.pendingTodos,
                        hour: store.reminderHour,
                        minute: store.reminderMinute
                    )
                }
                .onChange(of: scenePhase) { _, newPhase in
                    if newPhase == .active {
                        store.reload()
                        Task {
                            await NotificationManager.shared.scheduleReminders(
                                for: store.pendingTodos,
                                hour: store.reminderHour,
                                minute: store.reminderMinute
                            )
                        }
                    }
                }
        }
    }
}
