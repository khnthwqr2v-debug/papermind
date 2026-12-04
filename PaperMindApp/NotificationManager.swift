import Foundation
import UserNotifications

class NotificationManager {
    static let shared = NotificationManager()
    
    func requestPermission() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
    }
    
    // '~하기' 항목이 생성되면 24시간 뒤 미완료 리마인드 예약
    func scheduleReminder(for item: ChecklistItem) {
        let content = UNMutableNotificationContent()
        content.title = "잊고 있던 할 일이 있어요"
        content.body = "어제 적어둔 '\(item.title)', 아직 체크되지 않았어요!"
        content.sound = .default
        
        // 24시간(86400초) 후 알림
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 86400, repeats: false)
        let request = UNNotificationRequest(identifier: item.id.uuidString, content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request)
    }
    
    // 완료 체크 시 예약된 알림 즉시 취소
    func cancelReminder(for itemID: UUID) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [itemID.uuidString])
    }
}
