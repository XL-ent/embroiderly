// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod file_handle;
mod plugins;
mod services;

use tauri::Manager as _;

fn main() {
  #[cfg(feature = "cef")]
  let app = setup_app(tauri::Builder::default().runtime(tauri_runtime_cef::Cef::default()));
  #[cfg(not(feature = "cef"))]
  let app = setup_app(tauri::Builder::default().runtime(tauri_runtime_wry::Wry::default()));

  #[allow(unused)]
  app.run(|app_handle, event| {
    match event {
      // Yeah, we don't currently support MacOS, but keep the code for future use.
      #[cfg(any(target_os = "macos", target_os = "ios"))]
      tauri::RunEvent::Opened { urls } => {
        let files = urls.into_iter().filter_map(|url| url.to_file_path().ok()).collect();
        create_webview_window(app_handle, MAIN_WINDOW_LABEL, files, &[], None).unwrap();
      }
      _ => {}
    }
  });
}

/// Configures the application.
fn setup_app<R: tauri::Runtime>(mut builder: tauri::Builder<R>) -> tauri::App<R> {
  // Must be the first plugin: a second instance hands its files over and exits before it sets anything up.
  #[cfg(any(target_os = "windows", target_os = "linux"))]
  {
    builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
      open_files_in_running_app(
        app,
        collect_files_from_args(args.into_iter().skip(1), std::path::Path::new(&cwd)),
      );
    }));
  }

  builder = builder.setup(|app| {
    let app_handle = app.handle();

    services::logger::init(app_handle)?;

    #[cfg(any(target_os = "windows", target_os = "linux"))]
    {
      let files = collect_files_from_args(std::env::args().skip(1), &std::env::current_dir().unwrap_or_default());
      create_webview_window(app_handle, MAIN_WINDOW_LABEL, files, &[], None)?;
    }

    Ok(())
  });

  // {
  //   use tauri_plugin_prevent_default::Flags;
  //   builder = builder.plugin(
  //     tauri_plugin_prevent_default::Builder::new()
  //       .with_flags(Flags::all().difference(Flags::DEV_TOOLS | Flags::RELOAD))
  //       .build(),
  //   );
  // }

  builder = builder
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_updater::Builder::new().build());

  // The user picks the files to write in the system dialog, so don't ask again whether "the site" may edit them.
  // The webview only ever shows the app itself.
  builder = builder.on_permission_request(|_, kind| match kind {
    tauri::webview::PermissionKind::FileSystemAccess => tauri::webview::PermissionResponse::Allow,
    _ => tauri::webview::PermissionResponse::Default,
  });

  builder = builder.invoke_handler(tauri::generate_handler![
    open_window,
    open_tool_window,
    window_labels,
    open_log_dir,
    monitor_dpi,
    take_opened_files,
    file_handle::send_file_handle
  ]);

  builder = builder.manage(PendingFiles::default());

  #[allow(unused_mut)]
  let mut context = tauri::generate_context!();
  // The installed application and a development build share the identifier, so tell them apart by the version:
  // otherwise, one of them would hand its files over to the other instead of starting.
  // The single instance plugin treats a pre-release as an application of its own.
  #[cfg(debug_assertions)]
  if let Ok(pre) = "dev".parse() {
    context.package_info_mut().version.pre = pre;
  }

  builder.build(context).expect("Failed to build Embroiderly")
}

/// Collects file paths from command line arguments.
/// Handles both plain paths and `file://` URLs; skips flags starting with `-`.
/// Relative paths are resolved against `cwd`, the directory the arguments were given in.
fn collect_files_from_args(args: impl IntoIterator<Item = String>, cwd: &std::path::Path) -> Vec<std::path::PathBuf> {
  let mut files = Vec::new();

  for maybe_file in args {
    if maybe_file.starts_with('-') {
      continue;
    }

    if maybe_file.starts_with("file://") {
      if let Ok(url) = tauri::Url::parse(&maybe_file)
        && let Ok(path) = url.to_file_path()
      {
        files.push(path);
      }
    } else {
      files.push(cwd.join(maybe_file));
    }
  }

  files
}

/// Files passed to the application while it is already running, waiting for a window to take them.
#[derive(Default)]
struct PendingFiles(std::sync::Mutex<Vec<String>>);

/// Tells a window that there are files to take (see the `take_opened_files` command).
const FILES_OPENED_EVENT: &str = "files-opened";

/// Opens files in the running application and brings its window to the front.
#[cfg(any(target_os = "windows", target_os = "linux"))]
fn open_files_in_running_app<R: tauri::Runtime>(app: &tauri::AppHandle<R>, files: Vec<std::path::PathBuf>) {
  use tauri::Emitter as _;
  use tauri_plugin_fs::FsExt as _;

  // Tool windows show a single dialog and can't open patterns.
  let window = app.get_webview_window(MAIN_WINDOW_LABEL).or_else(|| {
    app
      .webview_windows()
      .into_iter()
      .find_map(|(label, window)| label.starts_with("window-").then_some(window))
  });

  let Some(window) = window else {
    // Creating a window from an event handler would block the event loop on Windows.
    let app = app.clone();
    std::thread::spawn(move || {
      if let Err(e) = create_webview_window(&app, MAIN_WINDOW_LABEL, files, &[], None) {
        tracing::error!("Failed to open a window for the files: {e}");
      }
    });
    return;
  };

  for file in files {
    // Allow the file to be read from the frontend.
    if let Err(e) = app.fs_scope().allow_file(&file) {
      tracing::error!("Failed to allow reading the file: {e}");
    }
    if let Ok(mut pending) = app.state::<PendingFiles>().0.lock() {
      pending.push(file.to_string_lossy().into_owned());
    }
  }

  let result = window
    .unminimize()
    .and_then(|()| window.set_focus())
    .and_then(|()| app.emit_to(window.label(), FILES_OPENED_EVENT, ()));
  if let Err(e) = result {
    tracing::error!("Failed to bring the running application to the front: {e}");
  }
}

/// Returns the files passed to the application since the last call.
/// A window calls it on `files-opened` and once it has started, as it could miss the event while loading.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)]
fn take_opened_files(pending: tauri::State<'_, PendingFiles>) -> Vec<String> {
  pending.0.lock().map_or_default(|mut files| std::mem::take(&mut *files))
}

/// The label of the window created on application startup.
/// Additional windows are labeled `window-<n>` (see the `open_window` command and `capabilities/main.json`).
const MAIN_WINDOW_LABEL: &str = "main";

/// A pattern handed over from one window to another.
/// The pattern data itself stays in the shared IndexedDB and is restored by the new window.
#[derive(serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct MovedPattern {
  id: String,
  title: String,
  /// When the file of the pattern was changed last, as far as the previous window knew.
  #[serde(default, skip_serializing_if = "Option::is_none")]
  file_modified: Option<f64>,
}

/// Opens an additional application window.
/// `patterns` are the patterns moved into the new window (may be empty for a blank window).
#[tauri::command]
async fn open_window<R: tauri::Runtime>(
  app: tauri::AppHandle<R>,
  patterns: Vec<MovedPattern>,
) -> Result<String, String> {
  let label = free_window_label(&app, "window");
  create_webview_window(&app, &label, Vec::new(), &patterns, None).map_err(|e| e.to_string())?;
  Ok(label)
}

/// What a tool window needs to get its task from the window that opened it (see `app/src/utils/tool-windows.ts`).
#[derive(serde::Serialize, serde::Deserialize)]
struct ToolWindow {
  token: String,
  opener: String,
}

/// Opens a window that shows a single dialog (e.g. the PDF export) instead of the editor.
/// Such windows are labeled `tool-<n>`.
#[tauri::command]
async fn open_tool_window<R: tauri::Runtime>(app: tauri::AppHandle<R>, tool: ToolWindow) -> Result<String, String> {
  let label = free_window_label(&app, "tool");
  create_webview_window(&app, &label, Vec::new(), &[], Some(&tool)).map_err(|e| e.to_string())?;
  Ok(label)
}

/// Returns the first `<prefix>-<n>` label not taken by an open window.
fn free_window_label<R: tauri::Runtime>(app: &tauri::AppHandle<R>, prefix: &str) -> String {
  let mut n = 1;
  loop {
    let label = format!("{prefix}-{n}");
    if app.get_webview_window(&label).is_none() {
      return label;
    }
    n += 1;
  }
}

/// Opens the folder with the log files in the file manager, so that the user can send them with a bug report.
#[tauri::command]
fn open_log_dir<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<(), String> {
  use tauri_plugin_opener::OpenerExt as _;

  let dir = services::logger::log_dir(&app).map_err(|e| e.to_string())?;
  std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
  app
    .opener()
    .open_path(dir.to_string_lossy(), None::<&str>)
    .map_err(|e| e.to_string())
}

/// Returns the labels of all currently open application windows.
#[tauri::command]
fn window_labels<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Vec<String> {
  app.webview_windows().into_keys().collect()
}

/// Returns the physical resolution (pixels per inch) of the monitor the window is on, as the monitor reports it.
/// It is used to show PDF pages at their real size. `None` if the system doesn't know it.
#[tauri::command]
#[cfg_attr(not(windows), allow(clippy::missing_const_for_fn))]
fn monitor_dpi<R: tauri::Runtime>(window: tauri::WebviewWindow<R>) -> Option<f64> {
  #[cfg(windows)]
  {
    use windows::Win32::Graphics::Gdi::{MONITOR_DEFAULTTONEAREST, MonitorFromWindow};
    use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_RAW_DPI};

    let hwnd = window.hwnd().ok()?;
    let (mut x, mut y) = (0, 0);
    // SAFETY: the window handle is valid while `window` is alive, and the pointers are valid for the call.
    unsafe {
      let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
      GetDpiForMonitor(monitor, MDT_RAW_DPI, &raw mut x, &raw mut y).ok()?;
    }
    (x > 0).then(|| f64::from(x))
  }

  #[cfg(not(windows))]
  {
    let _ = window;
    None
  }
}

/// Creates a webview window for the application.
/// Injects `window.openedFiles` with paths from file associations (may be empty)
/// and `window.movedPatterns` with patterns handed over from another window (may be empty).
/// A tool window also gets `window.toolWindow`.
fn create_webview_window<R: tauri::Runtime>(
  app: &tauri::AppHandle<R>,
  label: &str,
  files: Vec<std::path::PathBuf>,
  moved_patterns: &[MovedPattern],
  tool: Option<&ToolWindow>,
) -> anyhow::Result<tauri::WebviewWindow<R>> {
  use tauri_plugin_fs::FsExt as _;

  let fs_scope = app.fs_scope();

  let mut files_js = Vec::new();
  for file in files {
    // Allow the file to be read from the frontend.
    fs_scope.allow_file(&file)?;

    let path = file.to_string_lossy().replace('\\', "\\\\");
    files_js.push(format!("\"{path}\""));
  }

  let is_main = label == MAIN_WINDOW_LABEL;
  let moved_patterns_js = serde_json::to_string(moved_patterns)?;
  let tool_js = match tool {
    Some(tool) => format!("window.toolWindow = {};", serde_json::to_string(tool)?),
    None => String::new(),
  };

  let mut builder = tauri::WebviewWindowBuilder::new(app, label, tauri::WebviewUrl::default())
    .title(app.package_info().name.clone())
    .min_inner_size(640.0, 480.0)
    .decorations(false)
    .visible(cfg!(debug_assertions));

  // The main window opens maximized, while additional windows are meant to be placed side by side.
  builder = if is_main {
    builder.maximized(true)
  } else {
    // Cascade additional windows so they don't cover each other exactly.
    let offset = 32.0 * f64::from(u8::try_from(app.webview_windows().len() % 8).unwrap_or(0));
    builder.inner_size(1200.0, 800.0).position(80.0 + offset, 60.0 + offset)
  };

  #[allow(clippy::case_sensitive_file_extension_comparisons)]
  let webview_window = builder
    .initialization_script(format!(
      "window.openedFiles = [{}]; window.movedPatterns = {moved_patterns_js}; {tool_js}",
      files_js.join(",")
    ))
    .disable_drag_drop_handler()
    .on_web_resource_request(|request, response| {
      // Correctly resolve content type of custom assets.
      let path = request.uri().path();
      if path.ends_with(".embpal") {
        // Palette files contain plain JSON.
        response.headers_mut().insert(
          tauri::http::header::CONTENT_TYPE,
          tauri::http::HeaderValue::from_static("application/json"),
        );
      } else if path.ends_with(".embproj") || path.ends_with(".oxs") || path.ends_with(".xsd") {
        // Pattern files should be treated as binary data.
        response.headers_mut().insert(
          tauri::http::header::CONTENT_TYPE,
          tauri::http::HeaderValue::from_static("application/octet-stream"),
        );
      }
    })
    .build()?;

  // Skip opening devtools for automation testing.
  #[cfg(debug_assertions)]
  if is_main && std::env::var("TAURI_WEBVIEW_AUTOMATION").is_err() {
    webview_window.open_devtools();
  }

  Ok(webview_window)
}

#[cfg(test)]
#[path = "./main.test.rs"]
mod tests;
