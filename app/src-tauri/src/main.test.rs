use std::path::{Path, PathBuf};

use super::collect_files_from_args;

#[test]
fn collects_files_from_args() {
  let cwd = std::env::temp_dir();
  let absolute = cwd.join("Collection").join("a b.embproj");

  let args = ["--flag", "relative.embproj", &absolute.to_string_lossy()].map(String::from);
  let files = collect_files_from_args(args, &cwd);

  assert_eq!(files, vec![cwd.join("relative.embproj"), absolute]);
}

#[test]
fn collects_nothing_without_files() {
  assert_eq!(collect_files_from_args([], Path::new("")), Vec::<PathBuf>::new());
}
