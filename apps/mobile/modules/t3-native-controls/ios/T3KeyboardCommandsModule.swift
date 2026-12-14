import ExpoModulesCore
import UIKit

public final class T3KeyboardCommandsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("T3KeyboardCommands")

    View(T3KeyboardCommandsView.self) {
      Prop("enabledCommands") { (view: T3KeyboardCommandsView, commands: [String]) in
        view.setEnabledCommands(commands)
      }
      Events("onCommand")
    }
  }
}

public final class T3KeyboardCommandsView: ExpoView {
  let onCommand = EventDispatcher()
  private var enabledCommands = Set<String>()
  private let shortcutInputView = UIView(frame: .zero)

  public override var canBecomeFirstResponder: Bool { true }

  // This responder handles hardware shortcuts, so reclaiming it must not show a software keyboard.
  public override var inputView: UIView? { shortcutInputView }

  public override func canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
    if action == #selector(openCommandPalette) || action == #selector(paletteNext) || action == #selector(palettePrevious) || action == #selector(paletteDismiss),
       let input = window?.t3FirstResponder as? UITextInput,
       input.markedTextRange != nil {
      return false
    }
    // The main menu reaches these through the responder chain; grey out the ones the screen has off.
    if let identifier = T3ShortcutSpec.identifier(for: action, sender: sender),
       !enabledCommands.contains(identifier) {
      return false
    }
    return super.canPerformAction(action, withSender: sender)
  }

  public override var keyCommands: [UIKeyCommand]? {
    let isPad = UIDevice.current.userInterfaceIdiom == .pad
    var commands = [
      enabledCommand(T3ShortcutSpec.newTask),
      enabledCommand(T3ShortcutSpec.find),
      isPad
        ? enabledCommand(T3ShortcutSpec.commandPalette)
        : enabledCommand("focusSearch", input: "k", modifiers: .command, action: #selector(focusSearch), title: "Focus Search"),
      enabledCommand("paletteNext", input: UIKeyCommand.inputDownArrow, modifiers: [], action: #selector(paletteNext), title: "Next Result"),
      enabledCommand("palettePrevious", input: UIKeyCommand.inputUpArrow, modifiers: [], action: #selector(palettePrevious), title: "Previous Result"),
      enabledCommand("paletteDismiss", input: UIKeyCommand.inputEscape, modifiers: [], action: #selector(paletteDismiss), title: "Close Command Palette"),
      enabledCommand(T3ShortcutSpec.back),
      enabledCommand(T3ShortcutSpec.files),
      enabledCommand(T3ShortcutSpec.terminal),
      enabledCommand(T3ShortcutSpec.review),
      enabledCommand(T3ShortcutSpec.copyThreadReference),
      enabledCommand(T3ShortcutSpec.toggleSidebar),
      enabledCommand(T3ShortcutSpec.cycleHost),
    ].compactMap { $0 }
    if isPad {
      commands += T3ShortcutSpec.threadJumps.compactMap { enabledCommand($0) }
    }
    return commands
  }

  func setEnabledCommands(_ commands: [String]) {
    enabledCommands = Set(commands)
    if isFirstResponder {
      resignFirstResponder()
    }
    reclaimFirstResponderIfAvailable()
  }

  private func enabledCommand(_ spec: T3ShortcutSpec) -> UIKeyCommand? {
    enabledCommand(spec.identifier, input: spec.input, modifiers: spec.modifiers, action: spec.action, title: spec.title)
  }

  private func enabledCommand(
    _ identifier: String,
    input: String,
    modifiers: UIKeyModifierFlags,
    action: Selector,
    title: String
  ) -> UIKeyCommand? {
    guard enabledCommands.contains(identifier) else { return nil }
    return command(input, modifiers: modifiers, action: action, title: title)
  }

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    inputAssistantItem.leadingBarButtonGroups = []
    inputAssistantItem.trailingBarButtonGroups = []
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(reclaimFirstResponderIfAvailable),
      name: UITextView.textDidEndEditingNotification,
      object: nil
    )
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(reclaimFirstResponderIfAvailable),
      name: UITextField.textDidEndEditingNotification,
      object: nil
    )
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(reclaimFirstResponderIfAvailable),
      name: UIApplication.didBecomeActiveNotification,
      object: nil
    )
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  public override func didMoveToWindow() {
    super.didMoveToWindow()
    reclaimFirstResponderIfAvailable()
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    reclaimFirstResponderIfAvailable()
  }

  private func command(
    _ input: String,
    modifiers: UIKeyModifierFlags,
    action: Selector,
    title: String
  ) -> UIKeyCommand {
    let command = UIKeyCommand(input: input, modifierFlags: modifiers, action: action)
    command.discoverabilityTitle = title
    command.wantsPriorityOverSystemBehavior = true
    return command
  }

  // Named selectors so the main menu can name them and no other responder's method matches.
  @objc(t3NewTask) private func newTask() { emit("newTask") }
  @objc(t3OpenCommandPalette) private func openCommandPalette() { emit("commandPalette") }
  @objc private func paletteNext() { emit("paletteNext") }
  @objc private func palettePrevious() { emit("palettePrevious") }
  @objc private func paletteDismiss() { emit("paletteDismiss") }
  @objc(t3JumpToThread:) private func jumpToThread(_ sender: UIKeyCommand) {
    guard let input = sender.input else { return }
    emit("thread.jump.\(input)")
  }
  @objc(t3FocusSearch) private func focusSearch() { emit("focusSearch") }
  @objc(t3GoBack) private func goBack() { emit("back") }
  @objc(t3OpenFiles) private func openFiles() { emit("files") }
  @objc(t3OpenTerminal) private func openTerminal() { emit("terminal") }
  @objc(t3OpenReview) private func openReview() { emit("review") }
  @objc(t3CopyThreadReference) private func copyThreadReference() { emit("copyThreadReference") }
  @objc(t3ToggleSidebar) private func handleToggleSidebar() { emit("toggleSidebar") }
  @objc(t3CycleHost) private func cycleHost() { emit("cycleHost") }

  private func emit(_ command: String) {
    onCommand(["command": command])
  }

  @objc private func reclaimFirstResponderIfAvailable() {
    DispatchQueue.main.async { [weak self] in
      guard let self, self.window?.t3FirstResponder == nil else { return }
      self.becomeFirstResponder()
    }
  }
}

private extension UIView {
  var t3FirstResponder: UIResponder? {
    if isFirstResponder { return self }
    for subview in subviews {
      if let responder = subview.t3FirstResponder { return responder }
    }
    return nil
  }
}

/// A shortcut both the responder's key commands and the main menu offer.
@MainActor
struct T3ShortcutSpec {
  let identifier: String
  let input: String
  let modifiers: UIKeyModifierFlags
  let action: Selector
  let title: String

  static let newTask = T3ShortcutSpec(identifier: "newTask", input: "n", modifiers: .command, action: Selector(("t3NewTask")), title: "New Task")
  static let find = T3ShortcutSpec(identifier: "focusSearch", input: "f", modifiers: .command, action: Selector(("t3FocusSearch")), title: "Find")
  static let commandPalette = T3ShortcutSpec(identifier: "commandPalette", input: "k", modifiers: .command, action: Selector(("t3OpenCommandPalette")), title: "Command Palette")
  static let back = T3ShortcutSpec(identifier: "back", input: "[", modifiers: .command, action: Selector(("t3GoBack")), title: "Back")
  static let files = T3ShortcutSpec(identifier: "files", input: "f", modifiers: [.command, .shift], action: Selector(("t3OpenFiles")), title: "Open Files")
  static let terminal = T3ShortcutSpec(identifier: "terminal", input: "t", modifiers: [.command, .shift], action: Selector(("t3OpenTerminal")), title: "Open Terminal")
  static let review = T3ShortcutSpec(identifier: "review", input: "r", modifiers: [.command, .shift], action: Selector(("t3OpenReview")), title: "Open Review")
  static let copyThreadReference = T3ShortcutSpec(identifier: "copyThreadReference", input: "c", modifiers: [.command, .shift], action: Selector(("t3CopyThreadReference")), title: "Copy PR Link or Thread")
  static let toggleSidebar = T3ShortcutSpec(identifier: "toggleSidebar", input: "\\", modifiers: .command, action: Selector(("t3ToggleSidebar")), title: "Toggle Sidebar")
  static let cycleHost = T3ShortcutSpec(identifier: "cycleHost", input: "h", modifiers: [.command, .shift], action: Selector(("t3CycleHost")), title: "Next Machine")
  static let threadJumps = (1...9).map { index in
    T3ShortcutSpec(identifier: "thread.jump.\(index)", input: String(index), modifiers: .command, action: Selector(("t3JumpToThread:")), title: "Go to Thread \(index)")
  }

  private static let all = [newTask, find, commandPalette, back, files, terminal, review, copyThreadReference, toggleSidebar, cycleHost]

  /// The command identifier a selector stands for, or nil when it is not one of these shortcuts.
  static func identifier(for action: Selector, sender: Any?) -> String? {
    if action == Selector(("t3JumpToThread:")) {
      guard let input = (sender as? UIKeyCommand)?.input else { return nil }
      return "thread.jump.\(input)"
    }
    return all.first { $0.action == action }?.identifier
  }

  func menuCommand() -> UIKeyCommand {
    let command = UIKeyCommand(
      title: title,
      action: action,
      input: input,
      modifierFlags: modifiers,
      propertyList: identifier
    )
    command.wantsPriorityOverSystemBehavior = true
    return command
  }
}

/// The iPad menu bar (and the ⌘ shortcut overlay): the app's shortcuts, grouped like a desktop app's menus.
@MainActor
public enum T3MainMenu {
  public static func build(_ builder: any UIMenuBuilder) {
    guard builder.system == .main, UIDevice.current.userInterfaceIdiom == .pad else { return }
    // The app's own ⌘F search replaces the system Find menu, which would claim the same shortcut.
    builder.remove(menu: .find)
    builder.insertChild(
      UIMenu(options: .displayInline, children: [T3ShortcutSpec.newTask.menuCommand()]),
      atStartOfMenu: .file
    )
    builder.insertChild(
      UIMenu(options: .displayInline, children: [
        T3ShortcutSpec.find.menuCommand(),
        T3ShortcutSpec.copyThreadReference.menuCommand(),
      ]),
      atEndOfMenu: .edit
    )
    builder.insertChild(
      UIMenu(options: .displayInline, children: [
        T3ShortcutSpec.toggleSidebar.menuCommand(),
        T3ShortcutSpec.commandPalette.menuCommand(),
        T3ShortcutSpec.files.menuCommand(),
        T3ShortcutSpec.terminal.menuCommand(),
        T3ShortcutSpec.review.menuCommand(),
      ]),
      atStartOfMenu: .view
    )
    builder.insertSibling(
      UIMenu(
        title: "Go",
        identifier: UIMenu.Identifier("com.t3tools.menu.go"),
        children: [
          T3ShortcutSpec.back.menuCommand(),
          T3ShortcutSpec.cycleHost.menuCommand(),
          UIMenu(options: .displayInline, children: T3ShortcutSpec.threadJumps.map { $0.menuCommand() }),
        ]
      ),
      afterMenu: .view
    )
  }
}
