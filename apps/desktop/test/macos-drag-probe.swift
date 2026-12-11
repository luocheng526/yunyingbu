import CoreGraphics
import Foundation

let coordinates = CommandLine.arguments.dropFirst().compactMap(Double.init)
guard coordinates.count == 4 else { exit(2) }
guard CGPreflightPostEventAccess() else {
    FileHandle.standardError.write(Data("Quartz input posting is unavailable to this runner.\n".utf8))
    exit(77)
}

let start = CGPoint(x: coordinates[0], y: coordinates[1])
let end = CGPoint(x: coordinates[2], y: coordinates[3])
let source = CGEventSource(stateID: .hidSystemState)

func send(_ type: CGEventType, at point: CGPoint) {
    guard let event = CGEvent(mouseEventSource: source, mouseType: type,
                              mouseCursorPosition: point, mouseButton: .left) else { exit(3) }
    event.setIntegerValueField(.mouseEventClickState, value: 1)
    event.post(tap: .cghidEventTap)
}

send(.mouseMoved, at: start)
Thread.sleep(forTimeInterval: 0.15)
send(.leftMouseDown, at: start)
Thread.sleep(forTimeInterval: 0.15)
if start != end {
    for step in 1...8 {
        let progress = CGFloat(step) / 8
        send(.leftMouseDragged, at: CGPoint(x: start.x + progress * (end.x - start.x),
                                           y: start.y + progress * (end.y - start.y)))
        Thread.sleep(forTimeInterval: 0.045)
    }
}
send(.leftMouseUp, at: end)
