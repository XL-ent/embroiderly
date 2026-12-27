use tracing_subscriber::layer::SubscriberExt as _;
use tracing_subscriber::util::SubscriberInitExt as _;

pub const EMBROIDERLY_LOGS_DIR_ENV_VAR: &str = "EMBROIDERLY_LOGS_DIR";

/// How many logs of the previous runs are kept next to the current one.
const PREVIOUS_LOGS_COUNT: usize = 5;

const DEFAULT_LOG_LEVEL: tracing::Level = tracing::Level::INFO;

#[cfg(debug_assertions)]
const APPLICATION_LOG_LEVEL: tracing::Level = tracing::Level::TRACE;
#[cfg(not(debug_assertions))]
const APPLICATION_LOG_LEVEL: tracing::Level = tracing::Level::DEBUG;

pub fn init(binary_name: &str, logs_dir: std::path::PathBuf) -> anyhow::Result<()> {
  if !logs_dir.exists() {
    std::fs::create_dir_all(&logs_dir)?;
  }

  keep_previous_logs(binary_name, &logs_dir);

  let logging_filter = default_env_filter();
  let file_layer = tracing_subscriber::fmt::layer()
    .with_ansi(false)
    .with_span_events(tracing_subscriber::fmt::format::FmtSpan::ACTIVE)
    .with_writer(
      std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(logs_dir.join(format!("{binary_name}.log")))?,
    );
  let stderr_layer = tracing_subscriber::fmt::layer()
    .with_ansi(cfg!(debug_assertions))
    .with_span_events(tracing_subscriber::fmt::format::FmtSpan::ACTIVE)
    .with_writer(std::io::stderr);

  tracing_subscriber::registry()
    .with(logging_filter)
    .with(file_layer)
    .with(stderr_layer)
    .init();
  std::panic::set_hook(Box::new(tracing_panic::panic_hook));

  Ok(())
}

/// Renames `<name>.log` to `<name>.1.log`, `<name>.1.log` to `<name>.2.log`, and so on, dropping the oldest one.
/// This way, the log of a run that hung or crashed is still there after the application is started again.
///
/// Logs are not worth failing the startup, so errors are ignored: at worst, the current log is overwritten.
fn keep_previous_logs(binary_name: &str, logs_dir: &std::path::Path) {
  let previous_log = |n: usize| logs_dir.join(format!("{binary_name}.{n}.log"));

  let current_log = logs_dir.join(format!("{binary_name}.log"));
  if !current_log.exists() {
    return;
  }

  for n in (1..PREVIOUS_LOGS_COUNT).rev() {
    let _ = std::fs::rename(previous_log(n), previous_log(n + 1));
  }
  let _ = std::fs::rename(current_log, previous_log(1));
}

#[must_use]
pub fn default_env_filter() -> tracing_subscriber::EnvFilter {
  tracing_subscriber::EnvFilter::try_from_env("EMBROIDERLY_LOG").unwrap_or_else(|_| {
    let directives = [
      format!("{DEFAULT_LOG_LEVEL}"),
      format!("embroiderly={APPLICATION_LOG_LEVEL}"),
      format!("embroiderly_wasm={APPLICATION_LOG_LEVEL}"),
      format!("webview={APPLICATION_LOG_LEVEL}"),
    ];
    tracing_subscriber::EnvFilter::new(directives.join(","))
  })
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn keeps_logs_of_previous_runs() {
    let dir = std::env::temp_dir().join(format!("embroiderly-tracing-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let read = |name: &str| std::fs::read_to_string(dir.join(name)).ok();

    // Nothing to keep on the very first run.
    keep_previous_logs("app", &dir);
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);

    for run in 1..=PREVIOUS_LOGS_COUNT + 2 {
      keep_previous_logs("app", &dir);
      std::fs::write(dir.join("app.log"), run.to_string()).unwrap();
    }

    assert_eq!(read("app.log").as_deref(), Some("7"));
    assert_eq!(read("app.1.log").as_deref(), Some("6"));
    assert_eq!(read("app.5.log").as_deref(), Some("2"));
    assert_eq!(read("app.6.log"), None);

    std::fs::remove_dir_all(&dir).unwrap();
  }
}
