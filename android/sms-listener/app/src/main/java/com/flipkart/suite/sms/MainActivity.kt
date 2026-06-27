package com.flipkart.suite.sms

import android.Manifest
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity() {

    private lateinit var prefs: SharedPreferences
    private var pollJob: Job? = null
    private var heartbeatJob: Job? = null

    private lateinit var statusText: TextView
    private lateinit var sessionText: TextView
    private lateinit var apiUrlInput: EditText
    private lateinit var webhookSecretInput: EditText
    private lateinit var emailInput: EditText
    private lateinit var passwordInput: EditText

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = getSharedPreferences("flipkart_suite", Context.MODE_PRIVATE)

        statusText = findViewById(R.id.statusText)
        sessionText = findViewById(R.id.sessionText)
        apiUrlInput = findViewById(R.id.apiUrlInput)
        webhookSecretInput = findViewById(R.id.webhookSecretInput)
        emailInput = findViewById(R.id.emailInput)
        passwordInput = findViewById(R.id.passwordInput)

        apiUrlInput.setText(prefs.getString("api_base_url", "http://10.0.2.2:4000"))
        webhookSecretInput.setText(prefs.getString("webhook_secret", ""))
        emailInput.setText(prefs.getString("user_email", ""))

        findViewById<Button>(R.id.loginButton).setOnClickListener { saveAndLogin() }
        findViewById<Button>(R.id.startListenerButton).setOnClickListener { startListening() }
        findViewById<Button>(R.id.stopListenerButton).setOnClickListener { stopListening() }

        requestSmsPermission()
    }

    private fun requestSmsPermission() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(
                this,
                arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS),
                100,
            )
        }
    }

    private fun saveAndLogin() {
        val apiUrl = apiUrlInput.text.toString().trim()
        val secret = webhookSecretInput.text.toString().trim()
        val email = emailInput.text.toString().trim()
        val password = passwordInput.text.toString()

        if (apiUrl.isBlank() || secret.isBlank() || email.isBlank() || password.isBlank()) {
            Toast.makeText(this, "Fill all fields", Toast.LENGTH_SHORT).show()
            return
        }

        prefs.edit()
            .putString("api_base_url", apiUrl)
            .putString("webhook_secret", secret)
            .putString("user_email", email)
            .putString("device_id", Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID))
            .apply()

        lifecycleScope.launch {
            try {
                val token = loginToApi(apiUrl, email, password)
                prefs.edit().putString("access_token", token).apply()
                statusText.text = "Logged in as $email"
                Toast.makeText(this@MainActivity, "Login successful", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                statusText.text = "Login failed: ${e.message}"
                Toast.makeText(this@MainActivity, "Login failed", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private suspend fun loginToApi(apiUrl: String, email: String, password: String): String {
        val url = URL("$apiUrl/api/auth/login")
        val conn = url.openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.setRequestProperty("Content-Type", "application/json")
        conn.doOutput = true

        val body = JSONObject().apply {
            put("email", email)
            put("password", password)
        }
        conn.outputStream.use { it.write(body.toString().toByteArray()) }

        if (conn.responseCode !in 200..299) {
            throw Exception("HTTP ${conn.responseCode}")
        }

        val response = conn.inputStream.bufferedReader().readText()
        conn.disconnect()
        return JSONObject(response).getString("accessToken")
    }

    private fun startListening() {
        val apiUrl = prefs.getString("api_base_url", null)
        val secret = prefs.getString("webhook_secret", null)
        if (apiUrl.isNullOrBlank() || secret.isNullOrBlank()) {
            Toast.makeText(this, "Login first", Toast.LENGTH_SHORT).show()
            return
        }

        stopListening()
        statusText.text = "Listening for Flipkart SMS…"

        pollJob = lifecycleScope.launch {
            while (isActive) {
                try {
                    val sessions = fetchPendingSessions(apiUrl, secret)
                    if (sessions.isNotEmpty()) {
                        val session = sessions.first()
                        prefs.edit()
                            .putString("pending_session_id", session.getString("id"))
                            .apply()
                        sessionText.text = "Active session: ${session.getString("accountEmail")}\nID: ${session.getString("id")}"
                    } else {
                        sessionText.text = "No pending OTP sessions"
                    }
                } catch (e: Exception) {
                    sessionText.text = "Poll error: ${e.message}"
                }
                delay(5_000)
            }
        }

        heartbeatJob = lifecycleScope.launch {
            val client = OtpApiClient(apiUrl, secret)
            val deviceId = prefs.getString("device_id", "") ?: ""
            while (isActive) {
                try {
                    client.sendHeartbeat(deviceId, android.os.Build.MODEL)
                    statusText.text = "Connected — listening for SMS"
                } catch (_: Exception) {
                    statusText.text = "Heartbeat failed — check API URL"
                }
                delay(30_000)
            }
        }
    }

    private fun fetchPendingSessions(apiUrl: String, secret: String): List<JSONObject> {
        val url = URL("$apiUrl/api/otp-sessions/pending")
        val conn = url.openConnection() as HttpURLConnection
        conn.requestMethod = "GET"
        conn.setRequestProperty("X-Webhook-Secret", secret)

        if (conn.responseCode !in 200..299) return emptyList()

        val response = conn.inputStream.bufferedReader().readText()
        conn.disconnect()
        val sessions = JSONObject(response).getJSONArray("sessions")
        return (0 until sessions.length()).map { sessions.getJSONObject(it) }
    }

    private fun stopListening() {
        pollJob?.cancel()
        heartbeatJob?.cancel()
        statusText.text = "Stopped"
        sessionText.text = ""
    }

    override fun onDestroy() {
        stopListening()
        super.onDestroy()
    }
}
