package com.flipkart.suite.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Telephony
import android.telephony.SmsMessage
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Listens for android.provider.Telephony.SMS_RECEIVED broadcasts.
 * Regex-searches for Flipkart + 6-digit OTP, then POSTs to /api/webhook/otp.
 */
class SmsOtpReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "FlipkartSmsOtp"
        // Matches: "123456 is your OTP for Flipkart" and variants
        private val FLIPKART_OTP_REGEX = Regex(
            """(?i)(?:flipkart|fkrt)[\s\S]{0,80}?(\d{6})|(\d{6})[\s\S]{0,40}?(?:flipkart|fkrt)"""
        )
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

        val messages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            Telephony.Sms.Intents.getMessagesFromIntent(intent)
        } else {
            @Suppress("DEPRECATION")
            val pdu = intent.extras?.get("pdus") as? Array<*>
            pdu?.mapNotNull { p ->
                SmsMessage.createFromPdu(p as ByteArray)
            }?.toTypedArray()
        } ?: return

        val fullBody = messages.joinToString(" ") { it.messageBody ?: "" }
        Log.d(TAG, "SMS received: ${fullBody.take(80)}…")

        val otp = extractOtp(fullBody) ?: return
        Log.i(TAG, "Flipkart OTP extracted: $otp")

        val prefs = context.getSharedPreferences("flipkart_suite", Context.MODE_PRIVATE)
        val sessionId = prefs.getString("pending_session_id", null)
        val apiBase = prefs.getString("api_base_url", "http://10.0.2.2:4000") ?: return
        val webhookSecret = prefs.getString("webhook_secret", "") ?: return
        val deviceId = prefs.getString("device_id", android.provider.Settings.Secure.ANDROID_ID) ?: return

        if (sessionId.isNullOrBlank()) {
            Log.w(TAG, "No pending sessionId — OTP discarded")
            return
        }

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val client = OtpApiClient(apiBase, webhookSecret)
                val response = client.postOtp(
                    sessionId = sessionId,
                    otp = otp,
                    smsBody = fullBody,
                    deviceId = deviceId,
                )
                Log.i(TAG, "Webhook response: $response")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to POST OTP", e)
            }
        }
    }

    private fun extractOtp(body: String): String? {
        val match = FLIPKART_OTP_REGEX.find(body) ?: return null
        return match.groupValues[1].ifBlank { match.groupValues[2] }.ifBlank { null }
    }
}
