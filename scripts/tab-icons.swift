// Renders the tab bar SF Symbols a little smaller than iOS's default size.
// Run: swift scripts/tab-icons.swift  (writes assets/tabs/*@2x.png, *@3x.png)
import AppKit

let pointSize: CGFloat = 20
let names = [
  "house", "house.fill", "map", "map.fill", "calendar",
  "envelope", "envelope.open.fill", "gearshape", "gearshape.fill",
]
// The open envelope's raised flap is taller; shrink it to the other icons' height.
let sizes: [String: CGFloat] = ["envelope.open.fill": 18]
let out = URL(fileURLWithPath: "assets/tabs", isDirectory: true)
try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)

for name in names {
  let config = NSImage.SymbolConfiguration(
    pointSize: sizes[name] ?? pointSize, weight: .regular)
  guard let symbol = NSImage(systemSymbolName: name, accessibilityDescription: nil)?
    .withSymbolConfiguration(config)
  else { fatalError("missing symbol \(name)") }
  for scale in [2, 3] {
    let size = symbol.size
    let rep = NSBitmapImageRep(
      bitmapDataPlanes: nil,
      pixelsWide: Int((size.width * CGFloat(scale)).rounded(.up)),
      pixelsHigh: Int((size.height * CGFloat(scale)).rounded(.up)),
      bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
      colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    rep.size = size
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    symbol.draw(in: NSRect(origin: .zero, size: size))
    NSColor.black.set()
    NSRect(origin: .zero, size: size).fill(using: .sourceAtop)
    NSGraphicsContext.restoreGraphicsState()
    let file = name.replacingOccurrences(of: ".", with: "-") + "@\(scale)x.png"
    try rep.representation(using: .png, properties: [:])!
      .write(to: out.appendingPathComponent(file))
  }
}
