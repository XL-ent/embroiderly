use embroiderly_parsers::embproj::{parse_pattern, save_pattern};
use embroiderly_pattern::{EmbroiderlyProject, Guides, Pattern};

#[test]
fn saves_guides() {
  let guides = Guides {
    vertical: vec![10.0, 12.5],
    horizontal: vec![7.0],
  };
  let embproj = EmbroiderlyProject::builder(Pattern::default())
    .guides(guides.clone())
    .build();

  let parsed = parse_pattern(&save_pattern(&embproj).unwrap()).unwrap();
  assert_eq!(parsed.guides, guides);
}
