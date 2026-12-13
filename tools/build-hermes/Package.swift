// swift-tools-version: 6.0
import PackageDescription

// Separate package so it loads before Hermes/hermesvm.xcframework exists.
// From the repo root:
//   swift package --package-path BuildTools \
//     --allow-writing-to-package-directory --allow-writing-to-directory "$PWD" --allow-network-connections all build-hermes
let package = Package(
  name: "BuildTools",
  targets: [
    .plugin(
      name: "BuildHermes",
      capability: .command(
        intent: .custom(verb: "build-hermes", description: "Build hermesvm.xcframework + hermesc"),
        permissions: [
          .writeToPackageDirectory(reason: "Clones Hermes into vendor/ and writes Hermes/ + hermesc"),
          .allowNetworkConnections(scope: .all(), reason: "Fetches the pinned Hermes commit from GitHub"),
        ]
      )
    )
  ]
)
