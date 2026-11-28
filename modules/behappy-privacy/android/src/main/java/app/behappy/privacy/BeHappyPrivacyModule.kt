package app.behappy.privacy

import android.util.Base64
import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

class BeHappyPrivacyModule : Module() {
  private val random = SecureRandom()
  private fun encode(data: ByteArray) = Base64.encodeToString(data, Base64.NO_WRAP)
  private fun decode(value: String) = Base64.decode(value, Base64.NO_WRAP)
  private fun key(value: String) = decode(value).also { require(it.size == 32) }
  private fun cipher(mode: Int, value: String, nonce: ByteArray, context: String): Cipher {
    return Cipher.getInstance("AES/GCM/NoPadding").apply {
      init(mode, SecretKeySpec(key(value), "AES"), GCMParameterSpec(128, nonce))
      updateAAD(context.toByteArray(Charsets.UTF_8))
    }
  }
  override fun definition() = ModuleDefinition {
    Name("BeHappyPrivacy")
    AsyncFunction("confirmOwner") { promise: Promise ->
      val activity = appContext.currentActivity as? FragmentActivity
      if (activity == null) {
        promise.resolve(false)
      } else {
        activity.runOnUiThread {
          try {
            val prompt = BiometricPrompt(activity, object : BiometricPrompt.AuthenticationCallback() {
              override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                promise.resolve(true)
              }
              override fun onAuthenticationError(code: Int, message: CharSequence) {
                promise.resolve(false)
              }
            })
            prompt.authenticate(BiometricPrompt.PromptInfo.Builder()
              .setTitle("둘만의 암호화 열쇠 확인")
              .setDeviceCredentialAllowed(true)
              .build())
          } catch (error: RuntimeException) {
            promise.resolve(false)
          }
        }
      }
    }
    Function("newKey") { encode(ByteArray(32).also(random::nextBytes)) }
    Function("newId") { UUID.randomUUID().toString() }
    Function("fingerprint") { value: String ->
      MessageDigest.getInstance("SHA-256").digest(key(value)).joinToString("") { "%02x".format(it) }
    }
    AsyncFunction("seal") { value: String, input: String, context: String, binary: Boolean ->
      val nonce = ByteArray(12).also(random::nextBytes)
      val plain = if (binary) decode(input) else input.toByteArray(Charsets.UTF_8)
      encode(nonce + cipher(Cipher.ENCRYPT_MODE, value, nonce, context).doFinal(plain))
    }
    AsyncFunction("open") { value: String, input: String, context: String, binary: Boolean ->
      val box = decode(input)
      require(box.size >= 28)
      val plain = cipher(Cipher.DECRYPT_MODE, value, box.copyOfRange(0, 12), context)
        .doFinal(box, 12, box.size - 12)
      if (binary) encode(plain) else String(plain, Charsets.UTF_8)
    }
  }
}
