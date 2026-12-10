// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "DearbitKit",
    platforms: [.iOS(.v16)],
    products: [.library(name: "DearbitKit", targets: ["DearbitKit"])],
    targets: [
        .target(name: "DearbitKit", resources: [.copy("Cats"), .copy("SampleReceipt.png"), .copy("PaperEditor.html")]),
        .testTarget(name: "DearbitKitTests", dependencies: ["DearbitKit"])
    ]
)
