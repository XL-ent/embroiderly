//! Gives the frontend a `FileSystemFileHandle` of a file it knows only by the path.
//!
//! The editor reads, saves and remembers files by such handles, the same as when the user picks a file in the dialog.
//! Browsers don't create them from paths, but `WebView2` lets the application do it.

/// Sends the handle of the file to the calling window as a web message with the given token
/// (see `app/src/utils/file-handles.ts`).
/// Only the files passed to the application are allowed, not any path the frontend asks for.
/// Returns `false` if the webview can't create handles, so there is no message to wait for.
#[tauri::command]
pub async fn send_file_handle<R: tauri::Runtime>(
  window: tauri::WebviewWindow<R>,
  path: std::path::PathBuf,
  token: String,
) -> Result<bool, String> {
  use tauri::Manager as _;
  use tauri_plugin_fs::FsExt as _;

  if !window.app_handle().fs_scope().is_allowed(&path) {
    return Err(String::from("The file is not allowed"));
  }

  send(&window, path, token).await.map_err(|e| e.to_string())
}

#[cfg(not(windows))]
#[allow(clippy::unused_async)]
async fn send<R: tauri::Runtime>(
  _window: &tauri::WebviewWindow<R>,
  _path: std::path::PathBuf,
  _token: String,
) -> anyhow::Result<bool> {
  Ok(false)
}

#[cfg(windows)]
async fn send<R: tauri::Runtime>(
  window: &tauri::WebviewWindow<R>,
  path: std::path::PathBuf,
  token: String,
) -> anyhow::Result<bool> {
  let (tx, mut rx) = tauri::async_runtime::channel(1);
  window.with_webview(move |webview| {
    let result = webview
      .downcast_ref::<tauri_runtime_wry::Webview>()
      .map_or(Ok(false), |webview| {
        post_file_handle(webview, &path, &token).map(|()| true)
      });
    let _ = tx.try_send(result);
  })?;

  let sent = rx
    .recv()
    .await
    .ok_or_else(|| anyhow::anyhow!("The webview is closed"))??;
  Ok(sent)
}

#[cfg(windows)]
fn post_file_handle(webview: &tauri_runtime_wry::Webview, path: &std::path::Path, token: &str) -> anyhow::Result<()> {
  use webview2_com::Microsoft::Web::WebView2::Win32::{
    COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION_READ_WRITE, ICoreWebView2_23, ICoreWebView2Environment14,
  };
  use windows::core::{HSTRING, IUnknown, Interface as _};

  let message = serde_json::json!({ "type": "file-handle", "token": token }).to_string();

  // SAFETY: it is called on the main thread, which owns the webview, and the pointers are valid for the calls.
  unsafe {
    let environment = webview.environment().cast::<ICoreWebView2Environment14>()?;
    let core = webview.controller().CoreWebView2()?.cast::<ICoreWebView2_23>()?;

    let handle = environment.CreateWebFileSystemFileHandle(
      &HSTRING::from(path.as_os_str()),
      COREWEBVIEW2_FILE_SYSTEM_HANDLE_PERMISSION_READ_WRITE,
    )?;

    let mut items = [Some(handle.cast::<IUnknown>()?)];
    let mut objects = None;
    environment.CreateObjectCollection(1, items.as_mut_ptr(), &raw mut objects)?;
    let objects = objects.ok_or_else(|| anyhow::anyhow!("No object collection"))?;

    core.PostWebMessageAsJsonWithAdditionalObjects(&HSTRING::from(message), &objects)?;
  }

  Ok(())
}
