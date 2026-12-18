import ExpoModulesCore

/// Nothing to call: the module only exists so that its sounds end up in the app (see IosSounds.podspec).
public class IosSoundsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("IosSounds")
  }
}
