require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "primer-io-react-native"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]

  s.platforms    = { :ios => "13.0" }
  s.source       = { :git => "https://github.com/primer-io/primer-sdk-react-native.git", :tag => "#{s.version}" }

  s.source_files = "ios/**/*.{h,m,mm,swift}"
  s.private_header_files = ['ios/PrimerSwiftInterop.h' ]
  s.resources = ["ios/Fonts/PrimerInterVariable.ttf"]

  s.dependency "React-Core"
  s.dependency "PrimerSDK", "3.0.0-beta.10"

  s.pod_target_xcconfig = {
    "SWIFT_ENABLE_EXPLICIT_MODULES" => "NO"
  }

  install_modules_dependencies(s)
end
