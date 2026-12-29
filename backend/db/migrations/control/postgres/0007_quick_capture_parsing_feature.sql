ALTER TABLE workspace_ai_feature_settings
  DROP CONSTRAINT workspace_ai_feature_settings_feature_check,
  DROP CONSTRAINT workspace_ai_feature_settings_check;
ALTER TABLE workspace_ai_feature_settings
  ADD CONSTRAINT workspace_ai_feature_settings_feature_check
    CHECK (feature IN ('roadmap_generation', 'japanese_furigana', 'plan_generation', 'quick_capture_parsing')),
  ADD CONSTRAINT workspace_ai_feature_settings_check CHECK (
    (feature = 'roadmap_generation' AND fallback_mode IN ('error', 'template'))
    OR (feature = 'japanese_furigana' AND fallback_mode IN ('error', 'local'))
    OR (feature = 'plan_generation' AND fallback_mode = 'error')
    OR (feature = 'quick_capture_parsing' AND fallback_mode = 'error')
  );