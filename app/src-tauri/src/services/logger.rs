#[allow(unused)]
use tauri::Manager as _;

/// The directory the log files are written to.
#[cfg_attr(debug_assertions, allow(unused_variables, clippy::unnecessary_wraps))]
pub fn log_dir<R: tauri::Runtime>(app_handle: &tauri::AppHandle<R>) -> anyhow::Result<std::path::PathBuf> {
  #[cfg(not(debug_assertions))]
  let log_dir = app_handle.path().app_log_dir()?; // In production, store logs in the application's log directory.
  #[cfg(debug_assertions)]
  let log_dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../logs"); // In development, store logs in the `app/logs/` directory.
  Ok(log_dir)
}

pub fn init<R: tauri::Runtime>(app_handle: &tauri::AppHandle<R>) -> anyhow::Result<()> {
  embroiderly_tracing::init("embroiderly", log_dir(app_handle)?)?;
  app_handle.plugin(crate::plugins::log::init())?;

  Ok(())
}
