package com.averagedadtris.fitness

import java.io.ByteArrayOutputStream
import java.net.URI
import java.net.HttpURLConnection
import java.nio.charset.StandardCharsets

/** Private, read-only TrainingPeaks iCalendar transfer. Never log the subscription URL. */
object TrainingCalendar {
    private const val MAX_BYTES = 2 * 1024 * 1024
    fun normalize(input: String): URI {
        val raw = input.trim()
        require(raw.length in 12..4096 && raw.none { it.isWhitespace() }) { "Paste the TrainingPeaks calendar link" }
        val normalized = when {
            raw.startsWith("webcal://", true) -> "https://" + raw.substring(9)
            raw.startsWith("http://", true) -> "https://" + raw.substring(7)
            else -> raw
        }
        val uri = try { URI(normalized) } catch (_: Exception) { throw IllegalArgumentException("Invalid calendar link") }
        val host = uri.host?.lowercase() ?: ""
        require(uri.scheme.equals("https", true) && (host == "trainingpeaks.com" || host.endsWith(".trainingpeaks.com")) &&
            uri.userInfo == null && (uri.port == -1 || uri.port == 443) && uri.fragment == null) {
            "Use the TrainingPeaks webcal or HTTPS calendar link"
        }
        return uri
    }
    fun read(uri: URI): String {
        var current = normalize(uri.toString())
        repeat(5) {
            val conn = current.toURL().openConnection() as HttpURLConnection
            try {
                conn.instanceFollowRedirects = false
                conn.connectTimeout = 15000
                conn.readTimeout = 15000
                conn.setRequestProperty("Accept", "text/calendar, text/plain, */*")
                conn.setRequestProperty("User-Agent", "FitnessDashboard/6.1")
                val code = conn.responseCode
                if (code in listOf(301, 302, 303, 307, 308)) {
                    val destination = conn.getHeaderField("Location") ?: error("Calendar redirect was incomplete")
                    current = normalize(current.resolve(destination).toString())
                } else {
                    require(code in 200..299) { "TrainingPeaks returned HTTP $code. Check the subscription link." }
                    require(conn.contentLength <= MAX_BYTES) { "Calendar feed is too large" }
                    val bytes = conn.inputStream.use { input ->
                        val out = ByteArrayOutputStream()
                        val buffer = ByteArray(16384)
                        while (true) {
                            val count = input.read(buffer)
                            if (count < 0) break
                            require(out.size() + count <= MAX_BYTES) { "Calendar feed is too large" }
                            out.write(buffer, 0, count)
                        }
                        out.toByteArray()
                    }
                    val text = String(bytes, StandardCharsets.UTF_8).trimStart('\uFEFF').trim()
                    require(text.startsWith("BEGIN:VCALENDAR", true) && text.endsWith("END:VCALENDAR", true)) {
                        "The link did not return an iCalendar feed. Copy the subscription link from TrainingPeaks settings."
                    }
                    return text
                }
            } finally { conn.disconnect() }
        }
        error("Too many calendar redirects")
    }
}
