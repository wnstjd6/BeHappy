Pod::Spec.new do |s|
  s.name = 'BeHappyIcons'
  s.version = '1.0.0'
  s.summary = 'Home screen icon selection for BeHappy'
  s.homepage = 'https://expo.dev'
  s.license = { :type => 'Private' }
  s.author = 'BeHappy'
  s.source = { :git => 'file://' + File.expand_path('..', __dir__) }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.source_files = '*.swift'
  s.dependency 'ExpoModulesCore'
end
