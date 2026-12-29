use embroiderly_pattern::{Coord, EmbroiderlyProject, FullStitch, FullStitchKind, Layer, Stitch};

use crate::actions::LayerAction;
use crate::actions::layers::LayerVisibility;
use crate::{EditorAction, EditorEvent};

fn create_pattern_project() -> EmbroiderlyProject {
  EmbroiderlyProject::new(Default::default())
}

#[test]
fn test_add_layer_action() {
  let mut embproj = create_pattern_project();
  let mut action = EditorAction::Layer(LayerAction::Add { added_index: None });

  // Test performing the action.
  {
    assert_eq!(embproj.pattern.layers.len(), 1);
    let events = action.perform(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.layers.len(), 2);
    assert_eq!(embproj.pattern.layers.positions(), &[1, 0]);

    let EditorEvent::LayerAdd { index, layer } = &events[0] else {
      panic!("expected LayerAdd");
    };
    assert_eq!(index, &1);
    assert_eq!(layer.name, "");

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  // Test revoking the action.
  {
    assert_eq!(embproj.pattern.layers.len(), 2);
    let events = action.revoke(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.layers.len(), 1);

    let EditorEvent::LayerRemove(index) = &events[0] else {
      panic!("expected LayerRemove");
    };
    assert_eq!(index, &1);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

#[test]
fn test_remove_layer_action() {
  let mut embproj = create_pattern_project();
  embproj.pattern.layers.push(embroiderly_pattern::Layer::new("Layer 2"));

  let mut action = EditorAction::Layer(LayerAction::Remove {
    layer_index: 1,
    removed_layer: None,
  });

  // Test performing the action.
  {
    assert_eq!(embproj.pattern.layers.len(), 2);
    let events = action.perform(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.layers.len(), 1);

    let EditorEvent::LayerRemove(index) = &events[0] else {
      panic!("expected LayerRemove");
    };
    assert_eq!(index, &1);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  // Test revoking the action.
  {
    assert_eq!(embproj.pattern.layers.len(), 1);
    let events = action.revoke(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.layers.len(), 2);
    assert_eq!(embproj.pattern.layers[1].name, "Layer 2");

    let EditorEvent::LayerAdd { index, layer } = &events[0] else {
      panic!("expected LayerAdd");
    };
    assert_eq!(index, &1);
    assert_eq!(layer.name, "Layer 2");

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

#[test]
fn test_rename_layer_action() {
  let mut embproj = create_pattern_project();
  let mut action = EditorAction::Layer(LayerAction::Rename {
    layer_index: 0,
    name: "My Layer".to_string(),
    old_name: None,
  });

  // Test performing the action.
  {
    assert_eq!(embproj.pattern.layers[0].name, "");
    let events = action.perform(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.layers[0].name, "My Layer");

    let EditorEvent::LayerRename { layer_index, name } = &events[0] else {
      panic!("expected LayerRename");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(name, "My Layer");

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  // Test revoking the action.
  {
    let events = action.revoke(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.layers[0].name, "");

    let EditorEvent::LayerRename { layer_index, name } = &events[0] else {
      panic!("expected LayerRename");
    };
    assert_eq!(layer_index, &0);
    assert_eq!(name, "");

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

#[test]
fn test_update_layer_visibility_action() {
  let mut embproj = create_pattern_project();

  let new_visibility = LayerVisibility {
    visible: false,

    fullstitches_visible: false,
    petitestitches_visible: true,

    halfstitches_visible: true,
    quarterstitches_visible: true,

    backstitches_visible: true,
    straightstitches_visible: true,

    frenchknots_visible: true,
    beads_visible: true,
  };

  let mut action = EditorAction::Layer(LayerAction::UpdateVisibility {
    layer_index: 0,
    visibility: new_visibility.clone(),
    old_visibility: None,
  });

  // Test performing the action.
  {
    assert!(embproj.pattern.layers[0].visible);
    let events = action.perform(&mut embproj).unwrap();
    assert!(!embproj.pattern.layers[0].visible);
    assert!(!embproj.pattern.layers[0].fullstitches_visible);

    let EditorEvent::LayerUpdateVisibility {
      layer_index,
      visibility,
    } = &events[0]
    else {
      panic!("expected LayerUpdateVisibility");
    };
    assert_eq!(layer_index, &0);
    assert!(!visibility.visible);
    assert!(!visibility.fullstitches_visible);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  // Test revoking the action.
  {
    let events = action.revoke(&mut embproj).unwrap();
    assert!(embproj.pattern.layers[0].visible);
    assert!(embproj.pattern.layers[0].fullstitches_visible);

    let EditorEvent::LayerUpdateVisibility {
      layer_index,
      visibility,
    } = &events[0]
    else {
      panic!("expected LayerUpdateVisibility");
    };
    assert_eq!(layer_index, &0);
    assert!(visibility.visible);
    assert!(visibility.fullstitches_visible);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

#[test]
fn test_move_layer_action() {
  let mut embproj = create_pattern_project();
  embproj.pattern.layers.push(embroiderly_pattern::Layer::new("Layer A"));

  let mut action = EditorAction::Layer(LayerAction::Move {
    old_position: 0,
    new_position: 1,
    old_positions: None,
  });

  // Test performing the action.
  {
    let events = action.perform(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.layers.positions(), &[0, 1]);

    let EditorEvent::LayerMove(positions) = &events[0] else {
      panic!("expected LayerMove");
    };
    assert_eq!(positions, &[0, 1]);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  // Test revoking the action.
  {
    let events = action.revoke(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.layers.positions(), &[1, 0]);

    let EditorEvent::LayerMove(positions) = &events[0] else {
      panic!("expected LayerMove");
    };
    assert_eq!(positions, &[1, 0]);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

fn full(x: f32, palindex: u32) -> Stitch {
  Stitch::Full(FullStitch {
    x: Coord::new(x).unwrap(),
    y: Coord::new(0.0).unwrap(),
    palindex,
    kind: FullStitchKind::Full,
  })
}

fn stitches(layer: &Layer) -> Vec<Stitch> {
  layer.all_stitches().collect()
}

/// Three layers with overlapping stitches: at 0 all of them, at 1 the lower two, at 2 only the top one.
fn create_layered_project() -> EmbroiderlyProject {
  let mut embproj = create_pattern_project();
  let layers = &mut embproj.pattern.layers;
  layers.push(Layer::new("Middle"));
  layers.push(Layer::new("Top"));
  layers[0].name = String::from("Bottom");
  layers[0].add_stitches(vec![full(0.0, 0), full(1.0, 0), full(5.0, 0)]);
  layers[1].add_stitches(vec![full(0.0, 1), full(1.0, 1)]);
  layers[2].add_stitches(vec![full(0.0, 2), full(2.0, 2)]);
  embproj
}

fn merge(layer_indexes: &[u32]) -> EditorAction {
  EditorAction::Layer(LayerAction::Merge {
    layer_indexes: layer_indexes.to_vec(),
    merged: None,
  })
}

#[test]
fn test_merge_layers_keeps_upper_stitches() {
  let mut embproj = create_layered_project();
  let mut action = merge(&[0, 1, 2]);

  // The second round is a redo.
  for _ in 0..2 {
    action.perform(&mut embproj).unwrap();
    let layers = &embproj.pattern.layers;
    assert_eq!(layers.len(), 1);
    assert_eq!(layers.positions(), &[0]);
    assert_eq!(layers[0].name, "Bottom");
    assert_eq!(
      stitches(&layers[0]),
      vec![full(0.0, 2), full(1.0, 1), full(2.0, 2), full(5.0, 0)]
    );

    action.revoke(&mut embproj).unwrap();
    let (layers, original) = (&embproj.pattern.layers, create_layered_project().pattern.layers);
    assert_eq!(layers.positions(), original.positions());
    for (layer, original) in layers.iter().zip(original.iter()) {
      assert_eq!(layer.name, original.name);
      assert_eq!(stitches(layer), stitches(original));
    }
  }
}

#[test]
fn test_merge_layers_follows_visual_order() {
  let mut embproj = create_layered_project();
  // From top to bottom: Bottom, Top, Middle.
  embproj.pattern.layers.set_positions(vec![0, 2, 1]);

  let mut action = merge(&[0, 1]);
  let events = action.perform(&mut embproj).unwrap();
  assert!(events.iter().any(|event| matches!(event, EditorEvent::LayerRemove(0))));

  let layers = &embproj.pattern.layers;
  // "Middle" is the base now, and "Top" isn't affected.
  assert_eq!(layers[0].name, "Middle");
  assert_eq!(stitches(&layers[0]), vec![full(0.0, 0), full(1.0, 0), full(5.0, 0)]);
  assert_eq!(layers[1].name, "Top");
  assert_eq!(layers.positions(), &[1, 0]);

  let events = action.revoke(&mut embproj).unwrap();
  assert!(
    events
      .iter()
      .any(|event| matches!(event, EditorEvent::LayerMove(p) if p == &[0, 2, 1]))
  );
  let layers = &embproj.pattern.layers;
  assert_eq!(layers.positions(), &[0, 2, 1]);
  assert_eq!(layers[0].name, "Bottom");
  assert_eq!(stitches(&layers[1]), vec![full(0.0, 1), full(1.0, 1)]);
}

#[test]
fn test_merge_layers_keeps_visible_stitches_visible() {
  let mut embproj = create_layered_project();
  // Full stitches of the base are hidden, the ones of the upper layer are visible.
  embproj.pattern.layers[0].fullstitches_visible = false;
  merge(&[0, 1]).perform(&mut embproj).unwrap();
  assert!(embproj.pattern.layers[0].fullstitches_visible);

  // A hidden stitch on top doesn't replace the visible one below.
  let mut embproj = create_layered_project();
  embproj.pattern.layers[1].fullstitches_visible = false;
  merge(&[0, 1]).perform(&mut embproj).unwrap();
  assert_eq!(
    stitches(&embproj.pattern.layers[0]),
    vec![full(0.0, 0), full(1.0, 0), full(5.0, 0)]
  );
}

#[test]
fn test_merge_unknown_layer_changes_nothing() {
  let mut embproj = create_layered_project();
  assert!(merge(&[0, 7]).perform(&mut embproj).is_err());
  assert_eq!(embproj.pattern.layers.len(), 3);
}
