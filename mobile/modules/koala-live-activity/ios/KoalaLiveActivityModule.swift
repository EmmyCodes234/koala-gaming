import ActivityKit
import ExpoModulesCore
import Foundation

private enum SnapshotParser {
  static func string(_ dict: [String: Any], _ key: String, _ fallback: String = "") -> String {
    if let value = dict[key] as? String { return value }
    return fallback
  }

  static func int(_ dict: [String: Any], _ key: String, _ fallback: Int = 0) -> Int {
    if let value = dict[key] as? Int { return value }
    if let value = dict[key] as? NSNumber { return value.intValue }
    if let value = dict[key] as? String, let parsed = Int(value) { return parsed }
    return fallback
  }

  static func double(_ dict: [String: Any], _ key: String) -> Double? {
    if dict[key] == nil || dict[key] is NSNull { return nil }
    if let value = dict[key] as? Double { return value }
    if let value = dict[key] as? NSNumber { return value.doubleValue }
    if let value = dict[key] as? String { return Double(value) }
    return nil
  }

  static func bool(_ dict: [String: Any], _ key: String, _ fallback: Bool = false) -> Bool {
    if let value = dict[key] as? Bool { return value }
    if let value = dict[key] as? NSNumber { return value.boolValue }
    return fallback
  }

  static func contentState(_ dict: [String: Any]) -> GameActivityAttributes.ContentState {
    let winnerRaw = dict["winner"]
    let winner: String? = winnerRaw is NSNull ? nil : (winnerRaw as? String)
    return GameActivityAttributes.ContentState(
      gameId: string(dict, "gameId"),
      status: string(dict, "status", "live"),
      dictionary: string(dict, "dictionary", "CSW24"),
      p1Name: string(dict, "p1Name", "Player 1"),
      p1Handle: string(dict, "p1Handle"),
      p1Score: int(dict, "p1Score"),
      p2Name: string(dict, "p2Name", "Player 2"),
      p2Handle: string(dict, "p2Handle"),
      p2Score: int(dict, "p2Score"),
      turn: int(dict, "turn"),
      p1Clock: int(dict, "p1Clock"),
      p2Clock: int(dict, "p2Clock"),
      turnStartedAt: double(dict, "turnStartedAt"),
      turnEndsAt: double(dict, "turnEndsAt"),
      lastWord: string(dict, "lastWord"),
      lastWordPoints: int(dict, "lastWordPoints"),
      lastWordBy: int(dict, "lastWordBy", -1),
      winner: winner,
      endReason: string(dict, "endReason"),
      pendingOutplay: bool(dict, "pendingOutplay"),
      updatedAt: double(dict, "updatedAt") ?? (Date().timeIntervalSince1970 * 1000),
      url: string(dict, "url")
    )
  }
}

private var pushEnvironment: String {
  #if DEBUG
  return "sandbox"
  #else
  return "production"
  #endif
}

public class KoalaLiveActivityModule: Module {
  private var tokenTasks: [String: Task<Void, Never>] = [:]
  private var pushToStartTask: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("KoalaLiveActivity")
    Events("onActivityTokens")

    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return false
    }

    OnStartObserving {
      self.startPushToStartObserver()
    }

    OnStopObserving {
      self.pushToStartTask?.cancel()
      self.pushToStartTask = nil
    }

    AsyncFunction("startOrUpdate") { (snapshot: [String: Any], promise: Promise) in
      guard #available(iOS 16.2, *) else {
        promise.resolve(nil)
        return
      }
      let state = SnapshotParser.contentState(snapshot)
      let gameId = state.gameId
      let dictionary = state.dictionary
      guard !gameId.isEmpty else {
        promise.resolve(nil)
        return
      }
      Task { @MainActor in
        do {
          // One live scoreboard per device: retire any other active game first.
          for activity in Activity<GameActivityAttributes>.activities where activity.attributes.gameId != gameId {
            await activity.end(nil, dismissalPolicy: .immediate)
            self.tokenTasks[activity.id]?.cancel()
            self.tokenTasks.removeValue(forKey: activity.id)
          }
          let staleDate = Date().addingTimeInterval(state.status == "done" ? 120 : 90)
          let content = ActivityContent(state: state, staleDate: staleDate)
          if let existing = Activity<GameActivityAttributes>.activities.first(where: { $0.attributes.gameId == gameId }) {
            await existing.update(content)
            self.observePushToken(activity: existing)
            promise.resolve(existing.id)
            return
          }
          let attributes = GameActivityAttributes(gameId: gameId, dictionary: dictionary)
          let activity = try Activity.request(attributes: attributes, content: content, pushType: .token)
          self.observePushToken(activity: activity)
          promise.resolve(activity.id)
        } catch {
          promise.reject("ERR_LIVE_ACTIVITY", error.localizedDescription)
        }
      }
    }

    AsyncFunction("end") { (gameId: String?, promise: Promise) in
      guard #available(iOS 16.2, *) else {
        promise.resolve(nil)
        return
      }
      Task { @MainActor in
        for activity in Activity<GameActivityAttributes>.activities {
          if let gameId, !gameId.isEmpty, activity.attributes.gameId != gameId { continue }
          await activity.end(nil, dismissalPolicy: .immediate)
          self.tokenTasks[activity.id]?.cancel()
          self.tokenTasks.removeValue(forKey: activity.id)
        }
        promise.resolve(nil)
      }
    }

    AsyncFunction("endAll") { (promise: Promise) in
      guard #available(iOS 16.2, *) else {
        promise.resolve(nil)
        return
      }
      Task { @MainActor in
        for activity in Activity<GameActivityAttributes>.activities {
          await activity.end(nil, dismissalPolicy: .immediate)
          self.tokenTasks[activity.id]?.cancel()
          self.tokenTasks.removeValue(forKey: activity.id)
        }
        promise.resolve(nil)
      }
    }
  }

  @available(iOS 16.2, *)
  private func observePushToken(activity: Activity<GameActivityAttributes>) {
    if tokenTasks[activity.id] != nil { return }
    let gameId = activity.attributes.gameId
    tokenTasks[activity.id] = Task {
      for await tokenData in activity.pushTokenUpdates {
        let token = tokenData.map { String(format: "%02x", $0) }.joined()
        self.sendEvent("onActivityTokens", [
          "activityId": activity.id,
          "gameId": gameId,
          "pushToken": token,
          "pushEnvironment": pushEnvironment,
        ])
      }
    }
  }

  @available(iOS 16.2, *)
  private func startPushToStartObserver() {
    guard #available(iOS 17.2, *) else { return }
    if pushToStartTask != nil { return }
    pushToStartTask = Task {
      for await tokenData in Activity<GameActivityAttributes>.pushToStartTokenUpdates {
        let token = tokenData.map { String(format: "%02x", $0) }.joined()
        self.sendEvent("onActivityTokens", [
          "startToken": token,
          "pushEnvironment": pushEnvironment,
        ])
      }
    }
  }
}
