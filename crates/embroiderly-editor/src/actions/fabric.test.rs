use embroiderly_pattern::{EmbroiderlyProject, Fabric, Guides};

use crate::actions::FabricAction;
use crate::{EditorAction, EditorEvent};

#[test]
fn test_update_fabric() {
  let mut embproj = EmbroiderlyProject::default();
  let fabric = Fabric {
    width: 100,
    height: 100,
    count: 16,
    name: String::from("Light Mocha"),
    color: String::from("DAC9B6"),
    kind: String::from("Aida"),
  };
  let mut action = EditorAction::Fabric(FabricAction::Update {
    fabric: fabric.clone(),
    old_fabric: None,
    extra_stitches: None,
  });

  // Test executing the command.
  {
    let events = action.perform(&mut embproj).unwrap();
    let EditorEvent::FabricUpdate(f) = &events[0] else {
      panic!("expected FabricUpdate");
    };
    assert_eq!(f, &fabric);

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }

  // Test revoking the command.
  {
    let events = action.revoke(&mut embproj).unwrap();
    let EditorEvent::FabricUpdate(f) = &events[0] else {
      panic!("expected FabricUpdate");
    };
    assert_eq!(f, &Fabric::default());

    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));
  }
}

fn coord(v: f32) -> embroiderly_pattern::Coord {
  embroiderly_pattern::Coord::new(v).unwrap()
}

fn full(x: f32, y: f32) -> embroiderly_pattern::FullStitch {
  embroiderly_pattern::FullStitch {
    x: coord(x),
    y: coord(y),
    palindex: 0,
    kind: embroiderly_pattern::FullStitchKind::Full,
  }
}

#[test]
fn test_update_fabric_restores_stitches_into_their_layers() {
  let mut embproj = EmbroiderlyProject::default();
  embproj.pattern.layers.push(embroiderly_pattern::Layer::new("Layer 2"));
  embproj.pattern.layers[0].fullstitches.insert(full(90.0, 90.0));
  embproj.pattern.layers[1].fullstitches.insert(full(95.0, 5.0));

  let fabric = Fabric {
    width: 50,
    height: 50,
    ..embproj.pattern.fabric.clone()
  };
  let mut action = EditorAction::Fabric(FabricAction::Update {
    fabric,
    old_fabric: None,
    extra_stitches: None,
  });

  let events = action.perform(&mut embproj).unwrap();
  let removed_layers: Vec<u32> = events
    .iter()
    .filter_map(|e| match e {
      EditorEvent::StitchesRemove { layer_index, .. } => Some(*layer_index),
      _ => None,
    })
    .collect();
  assert_eq!(removed_layers, vec![0, 1]);
  assert!(embproj.pattern.layers[0].fullstitches.is_empty());
  assert!(embproj.pattern.layers[1].fullstitches.is_empty());

  action.revoke(&mut embproj).unwrap();
  assert!(embproj.pattern.layers[0].fullstitches.contains(&full(90.0, 90.0)));
  assert!(embproj.pattern.layers[1].fullstitches.contains(&full(95.0, 5.0)));
}

#[test]
fn test_crop_fabric() {
  use embroiderly_pattern::{LineStitch, LineStitchKind, NodeStitch, NodeStitchKind, ReferenceImage, Stitch};

  let mut embproj = EmbroiderlyProject::default();
  embproj.pattern.layers.push(embroiderly_pattern::Layer::new("Layer 2"));
  embproj.pattern.layers[0].fullstitches.insert(full(10.0, 20.0));
  embproj.pattern.layers[0].fullstitches.insert(full(14.5, 21.0)); // petite-like coordinate inside cell 14
  // A back stitch on the right edge of cell 29.
  let line = LineStitch {
    x: (coord(30.0), coord(30.0)),
    y: (coord(22.0), coord(23.0)),
    palindex: 0,
    kind: LineStitchKind::Back,
  };
  embproj.pattern.layers[1].linestitches.insert(line);
  // A french knot on the node at the bottom.
  let knot = NodeStitch {
    x: coord(12.0),
    y: coord(25.0),
    rotated: false,
    palindex: 0,
    kind: NodeStitchKind::FrenchKnot,
  };
  embproj.pattern.layers[1].nodestitches.insert(knot);
  embproj.reference_image = Some(ReferenceImage {
    format: image::ImageFormat::Png,
    content: vec![],
    settings: embroiderly_pattern::ReferenceImageSettings {
      x: 3.0,
      y: 4.0,
      ..Default::default()
    },
  });
  let original_fabric = embproj.pattern.fabric.clone();

  let bounds = embproj.pattern.stitches_bounds().unwrap();
  assert_eq!(bounds, embroiderly_pattern::Bounds::new(10, 20, 20, 6));

  let mut action = EditorAction::Fabric(FabricAction::Crop {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    old_fabric: None,
  });

  // Perform.
  {
    let events = action.perform(&mut embproj).unwrap();
    assert!(matches!(events.first(), Some(EditorEvent::StitchesRemove { .. })));
    assert!(matches!(events.last(), Some(EditorEvent::PatternChanged(id)) if *id == embproj.id));

    assert_eq!(embproj.pattern.fabric.width, 20);
    assert_eq!(embproj.pattern.fabric.height, 6);
    assert_eq!(embproj.pattern.fabric.name, original_fabric.name);

    assert!(embproj.pattern.layers[0].fullstitches.contains(&full(0.0, 0.0)));
    assert!(embproj.pattern.layers[0].fullstitches.contains(&full(4.5, 1.0)));
    let moved_line = Stitch::Line(line).translated(-10.0, -20.0);
    assert!(embproj.pattern.layers[1].contains_stitch(&moved_line));
    let moved_knot = Stitch::Node(knot).translated(-10.0, -20.0);
    assert!(embproj.pattern.layers[1].contains_stitch(&moved_knot));

    let settings = embproj.reference_image.as_ref().unwrap().settings;
    assert_eq!((settings.x, settings.y), (-7.0, -16.0));

    // Nothing is left to crop.
    assert_eq!(
      embproj.pattern.stitches_bounds(),
      Some(embroiderly_pattern::Bounds::new(0, 0, 20, 6))
    );
  }

  // Revoke.
  {
    action.revoke(&mut embproj).unwrap();
    assert_eq!(embproj.pattern.fabric, original_fabric);
    assert!(embproj.pattern.layers[0].fullstitches.contains(&full(10.0, 20.0)));
    assert!(embproj.pattern.layers[1].linestitches.contains(&line));
    assert!(embproj.pattern.layers[1].nodestitches.contains(&knot));
    let settings = embproj.reference_image.as_ref().unwrap().settings;
    assert_eq!((settings.x, settings.y), (3.0, 4.0));
  }
}

#[test]
fn test_stitches_bounds_empty() {
  assert_eq!(EmbroiderlyProject::default().pattern.stitches_bounds(), None);
}

#[test]
fn test_crop_moves_guides() {
  let guides = Guides {
    vertical: vec![5.0, 12.5],
    horizontal: vec![30.0],
  };
  let mut embproj = EmbroiderlyProject {
    guides: guides.clone(),
    ..Default::default()
  };
  let mut action = EditorAction::Fabric(FabricAction::Crop {
    x: 10,
    y: 20,
    width: 20,
    height: 20,
    old_fabric: None,
  });

  let events = action.perform(&mut embproj).unwrap();
  // The guide outside the fabric is kept to be restored by undo.
  let expected = Guides {
    vertical: vec![-5.0, 2.5],
    horizontal: vec![10.0],
  };
  assert!(
    events
      .iter()
      .any(|event| matches!(event, EditorEvent::GuidesUpdate(guides) if *guides == expected))
  );

  action.revoke(&mut embproj).unwrap();
  assert_eq!(embproj.guides, guides);
}
