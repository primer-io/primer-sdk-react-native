// swift-tools-version: 6.0

import PackageDescription

let reactDependencies: [Target.Dependency] = [
    .product(name: "ReactHeaders", package: "ReactNative"),
    .product(name: "ReactNativeHeaders", package: "ReactNative"),
    .product(name: "ReactNativeDependenciesHeaders", package: "ReactNative"),
    .product(name: "ReactAppHeaders", package: "React-GeneratedCode")
]

let objcSources = [
    "Headless Universal Checkout/Managers/Ach/PrimerRNHeadlessUniversalCheckoutStripeAchUserDetailsComponent.m",
    "Headless Universal Checkout/Managers/Ach/RNTAchMandateManager.m",
    "Headless Universal Checkout/Managers/Assets Manager/RNTAssetsManager.m",
    "Headless Universal Checkout/Managers/Klarna/KlarnaPaymentView Manager/RNTPrimerKlarnaPaymentViewManager.m",
    "Headless Universal Checkout/Managers/Klarna/PrimerRNHeadlessUniversalCheckoutKlarnaComponent.m",
    "Headless Universal Checkout/Managers/Payment Method Managers/RNPrimerHeadlessUniversalCheckoutVaultManager.m",
    "Headless Universal Checkout/Managers/Payment Method Managers/RNTNativeUIManager.m",
    "Headless Universal Checkout/Managers/Payment Method Managers/RNTRawDataManager.m",
    "Headless Universal Checkout/Managers/RNTRedirectManager.m",
    "Headless Universal Checkout/RNTPrimerHeadlessUniversalCheckout.m",
    "NativePrimer/RCTNativePrimer.m",
    "NativePrimer/RCTNativePrimer+TurboModule.mm"
]

let package = Package(
    name: "PrimerIoReactNative",
    platforms: [.iOS("15.1")],
    products: [
        .library(name: "PrimerIoReactNative", targets: ["PrimerIoReactNative"])
    ],
    dependencies: [
        .package(name: "ReactNative", path: "../../../../xcframeworks"),
        .package(name: "React-GeneratedCode", path: "../../../ios"),
        .package(url: "https://github.com/primer-io/primer-sdk-ios", "2.54.0-0"..<"2.54.1")
    ],
    targets: [
        .target(
            name: "PrimerIoReactNativeSwift",
            dependencies: reactDependencies + [
                .product(name: "PrimerSDK", package: "primer-sdk-ios")
            ],
            path: "ios/Sources",
            exclude: objcSources,
            swiftSettings: [
                .swiftLanguageMode(.v5)
            ]
        ),
        .target(
            name: "PrimerIoReactNative",
            dependencies: reactDependencies + ["PrimerIoReactNativeSwift"],
            path: "ios",
            sources: objcSources.map { "Sources/\($0)" },
            publicHeadersPath: "Sources/NativePrimer",
            cSettings: [
                .headerSearchPath(".")
            ],
            cxxSettings: [
                .define("RCT_NEW_ARCH_ENABLED", to: "1"),
                .define("DEBUG", .when(configuration: .debug)),
                .define("NDEBUG", .when(configuration: .release))
            ]
        )
    ],
    cxxLanguageStandard: .cxx20
)
