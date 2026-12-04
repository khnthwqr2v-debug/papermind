import Foundation
import UserNotifications

// MARK: - 미완료 '~하기' 항목 리마인드 푸시 알림 엔진

public final class NotificationManager {
    public static let shared = NotificationManager()

    private let center = UNUserNotificationCenter.current()
    private let dailyIdentifier = "papermind.todo.dailyReminder"
    private let testIdentifier = "papermind.todo.testReminder"

    private init() {}

    @discardableResult
    public func requestAuthorization() async -> Bool {
        do {
            return try await center.requestAuthorization(options: [.alert, .sound, .badge])
        } catch {
            return false
        }
    }

    public func authorizationStatus() async -> UNAuthorizationStatus {
        let settings = await center.notificationSettings()
        return settings.authorizationStatus
    }

    /// 미완료 '~하기' 항목이 있을 때 지정된 시각에 리마인드 로컬 알림을 예약합니다.
    public func scheduleReminders(for pendingTodos: [MemoItem], hour: Int, minute: Int) async {
        center.removePendingNotificationRequests(withIdentifiers: [dailyIdentifier])

        let incomplete = pendingTodos.filter { $0.isTodo && !$0.isCompleted }
        guard !incomplete.isEmpty else { return }

        let status = await authorizationStatus()
        guard status == .authorized || status == .provisional else { return }

        let content = UNMutableNotificationContent()
        content.title = "PaperMind · 오늘의 '~하기' \(incomplete.count)개"
        if incomplete.count == 1, let first = incomplete.first {
            content.body = "아직 완료하지 않은 할 일이 있어요: \(first.content)"
        } else {
            let preview = incomplete.prefix(2).map(\.content).joined(separator: " / ")
            content.body = "\(preview) 외 \(max(0, incomplete.count - 2))건이 기다리고 있어요."
        }
        content.sound = .default

        var dateComponents = DateComponents()
        dateComponents.hour = hour
        dateComponents.minute = minute

        let trigger = UNCalendarNotificationTrigger(dateMatching: dateComponents, repeats: true)
        let request = UNNotificationRequest(identifier: dailyIdentifier, content: content, trigger: trigger)

        try? await center.add(request)
    }

    /// 설정 화면에서 5초 뒤 테스트 알림을 보내기 위한 헬퍼입니다.
    public func scheduleTestNotification(for pendingTodos: [MemoItem]) async -> Bool {
        let granted = await requestAuthorization()
        guard granted else { return false }

        center.removePendingNotificationRequests(withIdentifiers: [testIdentifier])

        let content = UNMutableNotificationContent()
        content.title = "PaperMind 리마인드 테스트"
        if let first = pendingTodos.first {
            content.body = "미완료 '~하기': \(first.content)"
        } else {
            content.body = "모든 '~하기' 항목을 완료했어요! 새로운 메모를 남겨보세요."
        }
        content.sound = .default

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 5, repeats: false)
        let request = UNNotificationRequest(identifier: testIdentifier, content: content, trigger: trigger)

        do {
            try await center.add(request)
            return true
        } catch {
            return false
        }
    }
}
