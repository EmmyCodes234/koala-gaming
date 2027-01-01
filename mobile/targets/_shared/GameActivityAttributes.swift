import Foundation
import ActivityKit

// Shared between the main app (ActivityKit controller) and the Widget extension.
@available(iOS 16.2, *)
struct GameActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var gameId: String
    var status: String
    var dictionary: String
    var p1Name: String
    var p1Handle: String
    var p1Score: Int
    var p2Name: String
    var p2Handle: String
    var p2Score: Int
    var turn: Int
    var p1Clock: Int
    var p2Clock: Int
    var turnStartedAt: Double?
    var turnEndsAt: Double?
    var lastWord: String
    var lastWordPoints: Int
    var lastWordBy: Int
    var winner: String?
    var endReason: String
    var pendingOutplay: Bool
    var updatedAt: Double
    var url: String
  }

  var gameId: String
  var dictionary: String
}
