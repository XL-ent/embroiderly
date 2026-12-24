use embroiderly_pattern::{EmbroiderlyProject, Guides};

use crate::EditorEvent;
use crate::error::Result;

#[cfg(test)]
#[path = "guides.test.rs"]
mod tests;

#[derive(Debug, Clone, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub enum GuidesAction {
  Update { guides: Guides, old_guides: Option<Guides> },
}

impl GuidesAction {
  pub fn perform(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::Update { guides, old_guides } => {
        let prev = std::mem::replace(&mut embproj.guides, guides.clone());
        old_guides.get_or_insert(prev);
        Ok(vec![
          EditorEvent::GuidesUpdate(guides.clone()),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
    }
  }

  pub fn revoke(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::Update { old_guides, .. } => {
        let old = old_guides.take().ok_or(crate::error::Error::ActionNotPerformed)?;
        embproj.guides = old.clone();
        Ok(vec![
          EditorEvent::GuidesUpdate(old),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
    }
  }
}
