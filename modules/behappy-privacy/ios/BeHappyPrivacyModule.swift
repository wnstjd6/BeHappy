import CryptoKit
import ExpoModulesCore
import Foundation
import LocalAuthentication

private enum PayloadError: Error { case invalidKey, invalidData }

private func bytes(_ encoded: String) throws -> Data {
  guard let data = Data(base64Encoded: encoded) else { throw PayloadError.invalidData }
  return data
}
private func keyBytes(_ value: String) throws -> Data {
  let data = try bytes(value)
  guard data.count == 32 else { throw PayloadError.invalidKey }
  return data
}

public class BeHappyPrivacyModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BeHappyPrivacy")
    AsyncFunction("confirmOwner") { () async throws -> Bool in
      let context = LAContext()
      return try await context.evaluatePolicy(.deviceOwnerAuthentication,
                                              localizedReason: "둘만의 암호화 열쇠를 확인해요.")
    }
    Function("newKey") {
      SymmetricKey(size: .bits256).withUnsafeBytes { Data($0).base64EncodedString() }
    }
    Function("newId") { UUID().uuidString.lowercased() }
    Function("fingerprint") { (value: String) -> String in
      SHA256.hash(data: try keyBytes(value)).map { String(format: "%02x", $0) }.joined()
    }
    AsyncFunction("seal") { (value: String, input: String, context: String, binary: Bool) -> String in
      let data = binary ? try bytes(input) : Data(input.utf8)
      let box = try AES.GCM.seal(data, using: SymmetricKey(data: try keyBytes(value)),
                                 authenticating: Data(context.utf8))
      guard let result = box.combined else { throw PayloadError.invalidData }
      return result.base64EncodedString()
    }
    AsyncFunction("open") { (value: String, encoded: String, context: String, binary: Bool) -> String in
      let data = try AES.GCM.open(AES.GCM.SealedBox(combined: bytes(encoded)),
                                  using: SymmetricKey(data: keyBytes(value)),
                                  authenticating: Data(context.utf8))
      if binary { return data.base64EncodedString() }
      guard let text = String(data: data, encoding: .utf8) else { throw PayloadError.invalidData }
      return text
    }
  }
}
