import ActivityKit
import SwiftUI
import WidgetKit

private let koalaInk = Color(red: 0.96, green: 0.95, blue: 0.93)
private let koalaMuted = Color(red: 0.68, green: 0.65, blue: 0.6)
private let koalaGold = Color(red: 0.96, green: 0.72, blue: 0.25)
private let koalaEmerald = Color(red: 0.31, green: 0.63, blue: 0.51)
private let koalaCrimson = Color(red: 0.88, green: 0.24, blue: 0.32)
private let koalaCard = Color(red: 0.14, green: 0.13, blue: 0.12)
private let koalaTile = Color(red: 0.23, green: 0.22, blue: 0.2)

@main
struct KoalaLiveGameWidgetBundle: WidgetBundle {
  var body: some Widget {
    GameLiveActivity()
  }
}

struct GameLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: GameActivityAttributes.self) { context in
      LockScreenGameView(state: context.state)
        .activityBackgroundTint(koalaCard)
        .activitySystemActionForegroundColor(koalaGold)
    } dynamicIsland: { context in
      let state = context.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          HStack(spacing: 6) {
            Circle().fill(state.turn == 0 && state.status == "live" ? koalaEmerald : koalaTile)
              .frame(width: 8, height: 8)
            Text(state.p1Name).font(.system(size: 13, weight: .bold)).foregroundColor(koalaInk).lineLimit(1)
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          HStack(spacing: 6) {
            Text(state.p2Name).font(.system(size: 13, weight: .bold)).foregroundColor(koalaInk).lineLimit(1)
            Circle().fill(state.turn == 1 && state.status == "live" ? koalaEmerald : koalaTile)
              .frame(width: 8, height: 8)
          }
        }
        DynamicIslandExpandedRegion(.center) {
          Text("\(state.p1Score) - \(state.p2Score)")
            .font(.system(size: 17, weight: .heavy))
            .foregroundColor(koalaInk)
            .monospacedDigit()
        }
        DynamicIslandExpandedRegion(.bottom) {
          HStack(spacing: 12) {
            ClockLabel(seconds: state.p1Clock, isActive: state.turn == 0 && state.status == "live", endsAt: state.turnEndsAt)
            if state.status == "done" {
              Text(finalLabel(state)).font(.system(size: 12, weight: .bold)).foregroundColor(koalaGold)
            } else if !state.lastWord.isEmpty {
              Text("\(state.lastWord) +\(state.lastWordPoints)")
                .font(.system(size: 12, weight: .semibold))
                .foregroundColor(koalaMuted)
                .lineLimit(1)
            }
            ClockLabel(seconds: state.p2Clock, isActive: state.turn == 1 && state.status == "live", endsAt: state.turnEndsAt)
          }
        }
      } compactLeading: {
        Text("\(state.p1Score)")
          .font(.system(size: 14, weight: .heavy))
          .foregroundColor(state.turn == 0 && state.status == "live" ? koalaGold : koalaInk)
          .monospacedDigit()
      } compactTrailing: {
        Text("\(state.p2Score)")
          .font(.system(size: 14, weight: .heavy))
          .foregroundColor(state.turn == 1 && state.status == "live" ? koalaGold : koalaInk)
          .monospacedDigit()
      } minimal: {
        Text("\(state.p1Score)-\(state.p2Score)")
          .font(.system(size: 12, weight: .heavy))
          .foregroundColor(koalaInk)
          .monospacedDigit()
      }
      .widgetURL(URL(string: "koala://game/\(state.gameId)"))
      .keylineTint(koalaGold)
    }
  }
}

private func finalLabel(_ state: GameActivityAttributes.ContentState) -> String {
  if state.winner == "draw" { return "Draw" }
  if state.winner == "0" { return "\(state.p1Name) won" }
  if state.winner == "1" { return "\(state.p2Name) won" }
  return "Final"
}

private func clockText(_ seconds: Int) -> String {
  let s = abs(seconds)
  return String(format: "%d:%02d", s / 60, s % 60)
}

struct ClockLabel: View {
  let seconds: Int
  let isActive: Bool
  let endsAt: Double?

  var body: some View {
    if isActive, let endsAt {
      let endDate = Date(timeIntervalSince1970: endsAt / 1000.0)
      if endDate > Date() {
        Text(timerInterval: Date()...endDate, countsDown: true)
          .font(.system(size: 14, weight: .heavy))
          .foregroundColor(koalaGold)
          .monospacedDigit()
          .frame(width: 58, alignment: .center)
      } else {
        Text("0:00")
          .font(.system(size: 14, weight: .heavy))
          .foregroundColor(koalaCrimson)
          .monospacedDigit()
      }
    } else {
      Text(clockText(seconds))
        .font(.system(size: 14, weight: .heavy))
        .foregroundColor(seconds < 0 ? koalaCrimson : koalaInk)
        .monospacedDigit()
    }
  }
}

struct LockScreenGameView: View {
  let state: GameActivityAttributes.ContentState

  var body: some View {
    VStack(spacing: 10) {
      HStack {
        Text("KOALA")
          .font(.system(size: 10, weight: .heavy))
          .foregroundColor(koalaGold)
          .kerning(1.4)
        Spacer()
        if state.status == "done" {
          Text(finalLabel(state))
            .font(.system(size: 11, weight: .bold))
            .foregroundColor(koalaGold)
        } else if !state.lastWord.isEmpty {
          Text("\(state.lastWord) +\(state.lastWordPoints)")
            .font(.system(size: 11, weight: .semibold))
            .foregroundColor(koalaMuted)
            .lineLimit(1)
        }
      }

      HStack(spacing: 12) {
        PlayerColumn(
          name: state.p1Name,
          handle: state.p1Handle,
          score: state.p1Score,
          clock: state.p1Clock,
          active: state.turn == 0 && state.status == "live",
          endsAt: state.turnEndsAt
        )
        Text("-")
          .font(.system(size: 18, weight: .heavy))
          .foregroundColor(koalaMuted)
        PlayerColumn(
          name: state.p2Name,
          handle: state.p2Handle,
          score: state.p2Score,
          clock: state.p2Clock,
          active: state.turn == 1 && state.status == "live",
          endsAt: state.turnEndsAt,
          trailing: true
        )
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .widgetURL(URL(string: "koala://game/\(state.gameId)"))
  }
}

struct PlayerColumn: View {
  let name: String
  let handle: String
  let score: Int
  let clock: Int
  let active: Bool
  let endsAt: Double?
  var trailing: Bool = false

  var body: some View {
    VStack(alignment: trailing ? .trailing : .leading, spacing: 3) {
      HStack(spacing: 5) {
        if active && !trailing {
          Circle().fill(koalaEmerald).frame(width: 6, height: 6)
        }
        if trailing { Spacer(minLength: 0) }
        Text(name)
          .font(.system(size: 13, weight: .bold))
          .foregroundColor(koalaInk)
          .lineLimit(1)
        if trailing {
          Spacer(minLength: 0)
        }
        if active && trailing {
          Circle().fill(koalaEmerald).frame(width: 6, height: 6)
        }
      }
      HStack(spacing: 8) {
        if trailing {
          ClockLabel(seconds: clock, isActive: active, endsAt: endsAt)
          Text("\(score)").font(.system(size: 24, weight: .heavy)).foregroundColor(koalaInk).monospacedDigit()
        } else {
          Text("\(score)").font(.system(size: 24, weight: .heavy)).foregroundColor(koalaInk).monospacedDigit()
          ClockLabel(seconds: clock, isActive: active, endsAt: endsAt)
        }
      }
      Text("@\(handle)")
        .font(.system(size: 10, weight: .medium))
        .foregroundColor(koalaMuted)
        .lineLimit(1)
    }
    .frame(maxWidth: .infinity, alignment: trailing ? .trailing : .leading)
  }
}
