use embroiderly_pattern::*;

use crate::actions::StitchAction;
use crate::{EditorAction, EditorEvent};

fn create_pattern_project() -> EmbroiderlyProject {
  let mut embproj = EmbroiderlyProject::default();

  // top-left petite
  embproj.pattern.layers[0].fullstitches.insert(FullStitch {
    x: Coord::new(0.0).unwrap(),
    y: Coord::new(0.0).unwrap(),
    palindex: 0,
    kind: FullStitchKind::Petite,
  });
  // top-right quarter
  embproj.pattern.layers[0].partstitches.insert(PartStitch {
    x: Coord::new(0.5).unwrap(),
    y: Coord::new(0.0).unwrap(),
    palindex: 0,
    kind: PartStitchKind::Quarter,
    direction: PartStitchDirection::Forward,
  });
  // bottom-left petite
  embproj.pattern.layers[0].fullstitches.insert(FullStitch {
    x: Coord::new(0.0).unwrap(),
    y: Coord::new(0.5).unwrap(),
    palindex: 0,
    kind: FullStitchKind::Petite,
  });
  // bottom-right quarter
  embproj.pattern.layers[0].partstitches.insert(PartStitch {
    x: Coord::new(0.5).unwrap(),
    y: Coord::new(0.5).unwrap(),
    palindex: 0,
    kind: PartStitchKind::Quarter,
    direction: PartStitchDirection::Backward,
  });

  embproj
}

#[test]
fn test_remove_stitch_at_nothing_present() {
  let mut embproj = EmbroiderlyProject::default();
  let mut action = EditorAction::Stitch(StitchAction::RemoveAt {
    layer_index: 0,
    x: 0.3,
    y: 0.3,
    removed_stitches: None,
  });

  let events = action.perform(&mut embproj).unwrap();

  assert!(events.is_empty());
}

#[test]
fn test_remove_stitch_at_removes_and_restores() {
  // create_pattern_project has: petite@(0,0), quarter@(0.5,0)Forward, petite@(0,0.5), quarter@(0.5,0.5)Backward.
  let mut embproj = create_pattern_project();
  // Point (0.2, 0.2): frac=(0.2,0.2), snap=(0,0), direction=Backward.
  // Candidates: Full@(0,0), Petite@(0,0), Half@(0,0)Backward, Quarter@(0,0)Backward.
  // Present: only Petite@(0,0).
  let mut action = EditorAction::Stitch(StitchAction::RemoveAt {
    layer_index: 0,
    x: 0.2,
    y: 0.2,
    removed_stitches: None,
  });

  {
    let events = action.perform(&mut embproj).unwrap();
    let EditorEvent::StitchesRemove { layer_index, stitches } = &events[0] else {
      panic!("expected StitchesRemove");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(stitches.len(), 1);
    assert!(matches!(
      stitches[0],
      Stitch::Full(FullStitch {
        kind: FullStitchKind::Petite,
        ..
      })
    ));

    assert_eq!(embproj.pattern.layers[0].fullstitches.len(), 1); // bottom-left petite remains
    assert_eq!(embproj.pattern.layers[0].partstitches.len(), 2); // unchanged

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  {
    let events = action.revoke(&mut embproj).unwrap();
    let EditorEvent::StitchesAdd { layer_index, stitches } = &events[0] else {
      panic!("expected StitchesAdd");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(stitches.len(), 1);

    assert_eq!(embproj.pattern.layers[0].fullstitches.len(), 2); // petite restored
    assert_eq!(embproj.pattern.layers[0].partstitches.len(), 2);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

#[test]
fn test_remove_stitch_at_forward_direction_removes_correct_quarter() {
  let mut embproj = create_pattern_project();
  // Point (0.7, 0.2): frac=(0.7, 0.2), snap=(0.5, 0), direction=Forward (frac_x > 0.5 && frac_y < 0.5).
  // Candidates: Full@(0,0), Petite@(0.5,0), Half@(0,0)Forward, Quarter@(0.5,0)Forward.
  // create_pattern_project has no Full or Petite at (0.5,0) and no Half stitches —
  // only the top-right Quarter@(0.5,0)Forward is present.
  let mut action = EditorAction::Stitch(StitchAction::RemoveAt {
    layer_index: 0,
    x: 0.7,
    y: 0.2,
    removed_stitches: None,
  });

  let events = action.perform(&mut embproj).unwrap();
  let EditorEvent::StitchesRemove { stitches, .. } = &events[0] else {
    panic!("expected StitchesRemove");
  };
  assert_eq!(stitches.len(), 1);
  assert!(matches!(
    stitches[0],
    Stitch::Part(PartStitch {
      kind: PartStitchKind::Quarter,
      direction: PartStitchDirection::Forward,
      ..
    })
  ));
  assert_eq!(embproj.pattern.layers[0].fullstitches.len(), 2); // both petites untouched
  assert_eq!(embproj.pattern.layers[0].partstitches.len(), 1); // bottom-right quarter remains
}

#[test]
fn test_add_stitch_to_default_layer() {
  let mut embproj = create_pattern_project();
  let stitch = Stitch::Full(FullStitch {
    x: Coord::new(0.0).unwrap(),
    y: Coord::new(0.0).unwrap(),
    palindex: 0,
    kind: FullStitchKind::Full,
  });
  let mut action = EditorAction::Stitch(StitchAction::Add {
    layer_index: 0,
    stitch,
    conflicts: None,
  });

  // Test executing the command.
  {
    let events = action.perform(&mut embproj).unwrap();
    let EditorEvent::StitchesAdd { layer_index, stitches } = &events[0] else {
      panic!("expected StitchesAdd");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(stitches.len(), 1);
    assert_eq!(stitches[0], stitch);

    let EditorEvent::StitchesRemove { layer_index, stitches } = &events[1] else {
      panic!("expected StitchesRemove");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(stitches.len(), 4);

    assert_eq!(embproj.pattern.layers[0].fullstitches.len(), 1);
    assert_eq!(embproj.pattern.layers[0].partstitches.len(), 0);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  // Test revoking the command.
  {
    let events = action.revoke(&mut embproj).unwrap();
    let EditorEvent::StitchesRemove { layer_index, stitches } = &events[0] else {
      panic!("expected StitchesRemove");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(stitches.len(), 1);
    assert_eq!(stitches[0], stitch);

    let EditorEvent::StitchesAdd { layer_index, stitches } = &events[1] else {
      panic!("expected StitchesAdd");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(stitches.len(), 4);

    assert_eq!(embproj.pattern.layers[0].fullstitches.len(), 2);
    assert_eq!(embproj.pattern.layers[0].partstitches.len(), 2);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

#[test]
fn test_add_stitch_to_custom_layer() {
  let mut embproj = create_pattern_project();
  embproj.pattern.layers.push(embroiderly_pattern::Layer::default()); // Adding a second layer.

  let stitch = Stitch::Full(FullStitch {
    x: Coord::new(1.0).unwrap(),
    y: Coord::new(1.0).unwrap(),
    palindex: 0,
    kind: FullStitchKind::Full,
  });
  let mut action = EditorAction::Stitch(StitchAction::Add {
    layer_index: 1,
    stitch,
    conflicts: None,
  });

  let events = action.perform(&mut embproj).unwrap();
  let EditorEvent::StitchesAdd { layer_index, stitches } = &events[0] else {
    panic!("expected StitchesAdd");
  };
  assert_eq!(layer_index, &1);
  assert_eq!(stitches.len(), 1);
  assert_eq!(stitches[0], stitch);

  let EditorEvent::StitchesRemove { layer_index, stitches } = &events[1] else {
    panic!("expected StitchesRemove");
  };
  assert_eq!(layer_index, &1);
  assert_eq!(stitches.len(), 0);

  // Layer 0 (default) must be untouched.
  assert_eq!(embproj.pattern.layers[0].fullstitches.len(), 2);
  assert_eq!(embproj.pattern.layers[0].partstitches.len(), 2);
  // Layer 1 (custom) must contain the new stitch.
  assert_eq!(embproj.pattern.layers[1].fullstitches.len(), 1);

  assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
}

#[test]
fn test_remove_stitch() {
  let mut embproj = create_pattern_project();
  let stitch = Stitch::Full(FullStitch {
    x: Coord::new(0.0).unwrap(),
    y: Coord::new(0.0).unwrap(),
    palindex: 0,
    kind: FullStitchKind::Petite,
  });
  let mut action = EditorAction::Stitch(StitchAction::Remove {
    layer_index: 0,
    target_stitch: stitch,
    actual_stitch: None,
  });

  // Test executing the command.
  {
    let events = action.perform(&mut embproj).unwrap();
    let EditorEvent::StitchesRemove { layer_index, stitches } = &events[0] else {
      panic!("expected StitchesRemove");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(stitches.len(), 1);
    assert_eq!(stitches[0], stitch);
    assert_eq!(embproj.pattern.layers[0].fullstitches.len(), 1);
    assert_eq!(embproj.pattern.layers[0].partstitches.len(), 2);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  // Test revoking the command.
  {
    let events = action.revoke(&mut embproj).unwrap();
    let EditorEvent::StitchesAdd { layer_index, stitches } = &events[0] else {
      panic!("expected StitchesAdd");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(stitches.len(), 1);
    assert_eq!(stitches[0], stitch);
    assert_eq!(embproj.pattern.layers[0].fullstitches.len(), 2);
    assert_eq!(embproj.pattern.layers[0].partstitches.len(), 2);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

fn full(x: f32, y: f32, palindex: u32) -> Stitch {
  Stitch::Full(FullStitch {
    x: Coord::new(x).unwrap(),
    y: Coord::new(y).unwrap(),
    palindex,
    kind: FullStitchKind::Full,
  })
}

fn layer_full_stitches(embproj: &EmbroiderlyProject) -> Vec<(f32, f32, u32)> {
  embproj.pattern.layers[0]
    .fullstitches
    .iter()
    .map(|s| (s.x.into(), s.y.into(), s.palindex))
    .collect()
}

#[test]
fn test_replace_removes_adds_and_restores() {
  let mut embproj = EmbroiderlyProject::default();
  embproj
    .pattern
    .add_stitches(0, vec![full(0.0, 0.0, 1), full(1.0, 0.0, 2), full(2.0, 0.0, 3)]);
  let before = layer_full_stitches(&embproj);

  // A horizontal flip of the cells 0..=1: (0,0)=1 and (1,0)=2 swap places; (2,0) is replaced by a fill.
  let mut action = EditorAction::Stitch(StitchAction::Replace {
    layer_index: 0,
    remove: vec![full(0.0, 0.0, 1), full(1.0, 0.0, 2)],
    add: vec![full(1.0, 0.0, 1), full(0.0, 0.0, 2), full(2.0, 0.0, 5)],
    removed: None,
    conflicts: None,
  });

  let events = action.perform(&mut embproj).unwrap();
  assert_eq!(
    layer_full_stitches(&embproj),
    vec![(0.0, 0.0, 2), (1.0, 0.0, 1), (2.0, 0.0, 5)]
  );
  assert!(matches!(&events[0], EditorEvent::StitchesRemove { stitches, .. } if stitches.len() == 3));
  assert!(matches!(&events[1], EditorEvent::StitchesAdd { stitches, .. } if stitches.len() == 3));

  action.revoke(&mut embproj).unwrap();
  assert_eq!(layer_full_stitches(&embproj), before);

  // Redo gives the same result again.
  action.perform(&mut embproj).unwrap();
  assert_eq!(
    layer_full_stitches(&embproj),
    vec![(0.0, 0.0, 2), (1.0, 0.0, 1), (2.0, 0.0, 5)]
  );
}

#[test]
fn test_replace_delete_only() {
  let mut embproj = EmbroiderlyProject::default();
  embproj
    .pattern
    .add_stitches(0, vec![full(0.0, 0.0, 1), full(1.0, 0.0, 2)]);

  let mut action = EditorAction::Stitch(StitchAction::Replace {
    layer_index: 0,
    remove: vec![full(0.0, 0.0, 1), full(5.0, 5.0, 1)],
    add: vec![],
    removed: None,
    conflicts: None,
  });

  action.perform(&mut embproj).unwrap();
  assert_eq!(layer_full_stitches(&embproj), vec![(1.0, 0.0, 2)]);

  let events = action.revoke(&mut embproj).unwrap();
  assert_eq!(layer_full_stitches(&embproj), vec![(0.0, 0.0, 1), (1.0, 0.0, 2)]);
  assert!(matches!(&events[0], EditorEvent::StitchesAdd { stitches, .. } if stitches.len() == 1));
}

#[test]
fn test_replace_nothing_to_do_emits_no_events() {
  let mut embproj = EmbroiderlyProject::default();
  let mut action = EditorAction::Stitch(StitchAction::Replace {
    layer_index: 0,
    remove: vec![full(0.0, 0.0, 1)],
    add: vec![],
    removed: None,
    conflicts: None,
  });
  assert!(action.perform(&mut embproj).unwrap().is_empty());
}

#[test]
fn test_stitch_actions_on_missing_layer_return_error() {
  let mut embproj = create_pattern_project();
  let mut action = EditorAction::Stitch(StitchAction::RemoveAt {
    layer_index: 1,
    x: 0.3,
    y: 0.3,
    removed_stitches: None,
  });

  assert!(matches!(
    action.perform(&mut embproj),
    Err(crate::Error::LayerNotFound(1))
  ));
}
