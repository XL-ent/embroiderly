use embroiderly_pattern::{EmbroiderlyProject, Guides};

use crate::actions::GuidesAction;
use crate::{EditorAction, EditorEvent};

#[test]
fn test_update_guides() {
  let old_guides = Guides {
    vertical: vec![10.0],
    horizontal: vec![],
  };
  let new_guides = Guides {
    vertical: vec![10.0, 12.5],
    horizontal: vec![7.0],
  };
  let mut embproj = EmbroiderlyProject {
    guides: old_guides.clone(),
    ..Default::default()
  };
  let mut action = EditorAction::Guides(GuidesAction::Update {
    guides: new_guides.clone(),
    old_guides: None,
  });

  for _ in 0..2 {
    let events = action.perform(&mut embproj).unwrap();
    assert!(matches!(&events[0], EditorEvent::GuidesUpdate(guides) if *guides == new_guides));
    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
    assert_eq!(embproj.guides, new_guides);

    let events = action.revoke(&mut embproj).unwrap();
    assert!(matches!(&events[0], EditorEvent::GuidesUpdate(guides) if *guides == old_guides));
    assert_eq!(embproj.guides, old_guides);
  }
}

#[test]
fn test_restore_project_saved_without_guides() {
  let embproj = EmbroiderlyProject {
    guides: Guides {
      vertical: vec![12.5],
      horizontal: vec![3.0, 4.0],
    },
    ..Default::default()
  };
  let bytes = borsh::to_vec(&embproj).unwrap();
  let restored: EmbroiderlyProject = borsh::from_slice(&bytes).unwrap();
  assert_eq!(restored.guides, embproj.guides);

  // Older versions stored nothing after the display settings.
  let guides_length = borsh::to_vec(&embproj.guides).unwrap().len();
  let restored: EmbroiderlyProject = borsh::from_slice(&bytes[..bytes.len() - guides_length]).unwrap();
  assert_eq!(restored.guides, Guides::default());
  assert_eq!(restored.display_settings, embproj.display_settings);

  // A cut-off list is still an error.
  assert!(borsh::from_slice::<EmbroiderlyProject>(&bytes[..bytes.len() - 1]).is_err());
}
