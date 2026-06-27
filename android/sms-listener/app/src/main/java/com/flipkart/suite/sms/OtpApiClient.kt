package com.flipkart.suite.sms

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class OtpApiClient(
    private val baseUrl: String,
    private val webhookSecret: String,
) {
    suspend fun postOtp(
        sessionId: String,
        otp: String,
        smsBody: String,
        deviceId: String,
    ): String = withContext(Dispatchers.IO) {
        val url = URL("$baseUrl/api/webhook/otp")
        val conn = url.openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.setRequestProperty("Content-Type", "application/json")
        conn.setRequestProperty("X-Webhook-Secret", webhookSecret)
        conn.doOutput = true

        val body = JSONObject().apply {
            put("sessionId", sessionId)
            put("otp", otp)
            put("smsBody", smsBody)
            put("deviceId", deviceId)
        }

        conn.outputStream.use { it.write(body.toString().toByteArray()) }

        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val response = stream.bufferedReader().readText()
        conn.disconnect()
        response
    }

    suspend fun sendHeartbeat(deviceId: String, deviceName: String?): String =
        withContext(Dispatchers.IO) {
            val url = URL("$baseUrl/api/webhook/apk/heartbeat")
            val conn = url.openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("X-Webhook-Secret", webhookSecret)
            conn.doOutput = true

            val body = JSONObject().apply {
                put("deviceId", deviceId)
                put("deviceName", deviceName ?: android.os.Build.MODEL)
            }
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            conn.inputStream.bufferedReader().readText()
        }
}
