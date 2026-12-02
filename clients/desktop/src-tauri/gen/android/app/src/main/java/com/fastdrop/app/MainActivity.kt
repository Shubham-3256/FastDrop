package com.fastdrop.app

import android.Manifest
import android.app.Activity
import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors

class MainActivity : TauriActivity() {
    private var multicastLock: WifiManager.MulticastLock? = null
    private var activeWebView: WebView? = null
    private val ioExecutor = Executors.newSingleThreadExecutor()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        applySystemBarTheme(isDark = true)
        cleanupStagedCache()
        requestRuntimePermissions()
    }

    @Suppress("DEPRECATION")
    private fun applySystemBarTheme(isDark: Boolean) {
        val barColor = if (isDark) Color.parseColor("#0A0A0A") else Color.parseColor("#FFFFFF")
        window.statusBarColor = barColor
        window.navigationBarColor = barColor
        val insets = WindowInsetsControllerCompat(window, window.decorView)
        insets.isAppearanceLightStatusBars = !isDark
        insets.isAppearanceLightNavigationBars = !isDark
    }

    override fun onResume() {
        super.onResume()
        acquireMulticastLock()
    }

    override fun onPause() {
        releaseMulticastLock()
        super.onPause()
    }

    override fun onDestroy() {
        ioExecutor.shutdownNow()
        releaseMulticastLock()
        cleanupStagedCache()
        super.onDestroy()
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        activeWebView = webView
        webView.addJavascriptInterface(AndroidBridge(), "FastDropAndroid")
    }

    private fun acquireMulticastLock() {
        try {
            if (multicastLock == null) {
                val wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
                multicastLock = wifi?.createMulticastLock("FastDropMulticastLock")?.apply {
                    setReferenceCounted(false)
                }
            }
            if (multicastLock?.isHeld == false) {
                multicastLock?.acquire()
            }
        } catch (_: Exception) {
            // Best-effort lock; manual IP still works if firmware restricts multicast
        }
    }

    private fun releaseMulticastLock() {
        try {
            if (multicastLock?.isHeld == true) {
                multicastLock?.release()
            }
        } catch (_: Exception) {
        }
    }

    private fun requestRuntimePermissions() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (!hasPerm(Manifest.permission.POST_NOTIFICATIONS)) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS)
            }
        } else if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.S_V2) {
            if (!hasPerm(Manifest.permission.READ_EXTERNAL_STORAGE)) {
                needed.add(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
        }
        if (needed.isNotEmpty()) {
            requestPermissions(needed.toTypedArray()) { _ -> }
        }
    }

    private fun hasPerm(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
    }

    private fun cleanupStagedCache() {
        try {
            val stagedRoot = File(cacheDir, "fastdrop_staged")
            if (stagedRoot.exists()) {
                stagedRoot.deleteRecursively()
            }
        } catch (_: Exception) {
        }
    }

    private fun sanitizeSegment(name: String): String {
        return name.replace(Regex("""[\\/:*?"<>|\r\n]"""), "_")
            .trim()
            .ifEmpty { "file_${System.currentTimeMillis()}" }
    }

    private fun queryDisplayName(uri: Uri): String {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) {
                    val raw = cursor.getString(idx)
                    if (!raw.isNullOrBlank()) {
                        return sanitizeSegment(raw)
                    }
                }
            }
        }
        return sanitizeSegment(uri.lastPathSegment ?: "shared_file.bin")
    }

    private fun copyUriToStagedFile(uri: Uri, targetDir: File): String? {
        val name = queryDisplayName(uri)
        val outFile = File(targetDir, name)
        contentResolver.openInputStream(uri)?.use { input ->
            FileOutputStream(outFile).use { output ->
                val buf = ByteArray(65536)
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    output.write(buf, 0, n)
                }
                output.flush()
            }
        } ?: return null
        return outFile.absolutePath
    }

    private fun collectDocumentTree(
        treeUri: Uri,
        documentId: String,
        destDir: File,
        outPaths: MutableList<String>
    ) {
        val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, documentId)
        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE
        )
        contentResolver.query(childrenUri, projection, null, null, null)?.use { cursor ->
            val idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
            val nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
            val mimeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE)
            while (cursor.moveToNext()) {
                val childId = if (idIdx >= 0) cursor.getString(idIdx) else continue
                val childName = sanitizeSegment(
                    if (nameIdx >= 0) cursor.getString(nameIdx) ?: "item" else "item"
                )
                val mime = if (mimeIdx >= 0) cursor.getString(mimeIdx) else ""
                if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {
                    val subDir = File(destDir, childName)
                    subDir.mkdirs()
                    collectDocumentTree(treeUri, childId, subDir, outPaths)
                } else {
                    val childUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childId)
                    copyUriToStagedFile(childUri, destDir)?.let { outPaths.add(it) }
                }
            }
        }
    }

    private fun dispatchStagedPaths(paths: List<String>) {
        val json = JSONArray(paths).toString()
        runOnUiThread {
            activeWebView?.evaluateJavascript(
                "window.__fastdropOnAndroidFilesStaged && window.__fastdropOnAndroidFilesStaged($json);",
                null
            )
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun openSafFilePicker() {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            }
            launchActivityForResult(intent) { result ->
                if (result?.resultCode != Activity.RESULT_OK) {
                    dispatchStagedPaths(emptyList())
                    return@launchActivityForResult
                }
                val data = result.data
                val uris = mutableListOf<Uri>()
                data?.clipData?.let { clip ->
                    for (i in 0 until clip.itemCount) {
                        clip.getItemAt(i).uri?.let { uris.add(it) }
                    }
                } ?: data?.data?.let { uris.add(it) }

                ioExecutor.execute {
                    val batchDir = File(cacheDir, "fastdrop_staged/${UUID.randomUUID()}")
                    batchDir.mkdirs()
                    val staged = mutableListOf<String>()
                    for (u in uris) {
                        copyUriToStagedFile(u, batchDir)?.let { staged.add(it) }
                    }
                    dispatchStagedPaths(staged)
                }
            }
        }

        @JavascriptInterface
        fun openSafFolderPicker() {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
            launchActivityForResult(intent) { result ->
                if (result?.resultCode != Activity.RESULT_OK) {
                    dispatchStagedPaths(emptyList())
                    return@launchActivityForResult
                }
                val treeUri = result.data?.data ?: run {
                    dispatchStagedPaths(emptyList())
                    return@launchActivityForResult
                }
                ioExecutor.execute {
                    val batchDir = File(cacheDir, "fastdrop_staged/${UUID.randomUUID()}")
                    batchDir.mkdirs()
                    val staged = mutableListOf<String>()
                    val docId = DocumentsContract.getTreeDocumentId(treeUri)
                    collectDocumentTree(treeUri, docId, batchDir, staged)
                    dispatchStagedPaths(staged)
                }
            }
        }

        @JavascriptInterface
        fun openWifiSettings() {
            runOnUiThread {
                startActivity(Intent(Settings.ACTION_WIFI_SETTINGS))
            }
        }

        @JavascriptInterface
        fun setThemeBars(isDark: Boolean) {
            runOnUiThread {
                applySystemBarTheme(isDark)
            }
        }

        @JavascriptInterface
        fun openDownloadFolder() {
            runOnUiThread {
                try {
                    startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun saveToDownloads(sourcePath: String, relativeName: String) {
            ioExecutor.execute {
                val src = File(sourcePath)
                if (!src.exists() || !src.isFile) return@execute
                val fileName = sanitizeSegment(File(relativeName).name.ifEmpty { src.name })
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        val values = ContentValues().apply {
                            put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                            put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream")
                            put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/FastDrop")
                            put(MediaStore.Downloads.IS_PENDING, 1)
                        }
                        val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                            ?: return@execute
                        contentResolver.openOutputStream(uri)?.use { out ->
                            src.inputStream().use { input ->
                                input.copyTo(out, 65536)
                            }
                        }
                        values.clear()
                        values.put(MediaStore.Downloads.IS_PENDING, 0)
                        contentResolver.update(uri, values, null, null)
                    } else {
                        @Suppress("DEPRECATION")
                        val dlDir = File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                            "FastDrop"
                        )
                        dlDir.mkdirs()
                        val dst = File(dlDir, fileName)
                        src.inputStream().use { input ->
                            FileOutputStream(dst).use { out ->
                                input.copyTo(out, 65536)
                            }
                        }
                    }
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun startForegroundSync(title: String) {
            val svcIntent = Intent(this@MainActivity, FastDropTransferService::class.java).apply {
                putExtra(FastDropTransferService.EXTRA_TITLE, title)
            }
            ContextCompat.startForegroundService(this@MainActivity, svcIntent)
        }

        @JavascriptInterface
        fun stopForegroundSync() {
            stopService(Intent(this@MainActivity, FastDropTransferService::class.java))
        }
    }
}
