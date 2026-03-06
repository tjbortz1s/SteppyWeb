export type SettingsGroup = 'llm' | 'diffusion';
export type FieldKind = 'textarea' | 'number' | 'select' | 'text';

export type FieldDef = {
  key: string;
  label: string;
  kind: FieldKind;
  rowsClass?: 'small' | 'large';
  defaultValue: string | number;
  tooltip?: string;
  keepEnabled?: boolean;
  keepDefault?: boolean;
  group?: 'settings' | 'main';
  settingsGroup?: SettingsGroup;
  options?: string[];
};

export type ModelsPayload = {
  models: {
    llm?: string[];
    text_encoder?: string[];
    diffusion?: string[];
    autoencoder?: string[];
  };
  defaults: {
    llm?: string;
    text_encoder?: string;
    diffusion?: string;
    autoencoder?: string;
  };
};

export type ModelLists = {
  llm: string[];
  text_encoder: string[];
  diffusion: string[];
  autoencoder: string[];
};

export type SelectedModels = {
  llm: string;
  text_encoder: string;
  diffusion: string;
  autoencoder: string;
};

export type SavedState = {
  schema_version: number;
  models: SelectedModels;
  editor_raw: Record<string, string>;
  keep_raw: Record<string, boolean>;
  batch_count: string;
  project_name: string;
  last_autofill_signature?: string | null;
  active_view?: 'generator' | 'history' | 'session';
  history_search_text?: string;
  preserved_payload: Record<string, unknown>;
};

export type GenerationFile = {
  filename: string;
  url: string;
  size_bytes?: number;
};

export type GenerationHistoryItem = {
  run_id: string;
  created_at: string;
  project_name?: string | null;
  project_generation_index?: number | null;
  metadata_url?: string;
  request_payload?: Record<string, unknown> | null;
  ui_state?: Partial<SavedState> | null;
  files: GenerationFile[];
  models?: {
    text_encoder?: string;
    diffusion?: string;
    autoencoder?: string;
  };
  batch?: number;
};
