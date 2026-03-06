import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { GenerationHistoryCard } from './components/GenerationHistoryCard';
import { LatestGenerationCard } from './components/LatestGenerationCard';
import { LoadSettingsReviewCard, type LoadChoiceKey, type LoadChoices } from './components/LoadSettingsReviewCard';
import { ModelsCard } from './components/ModelsCard';
import { RequestEditorCard } from './components/RequestEditorCard';
import { SessionCard } from './components/SessionCard';
import { SettingsCard } from './components/SettingsCard';
import { StatusCard } from './components/StatusCard';
import type {
  FieldDef,
  GenerationHistoryItem,
  ModelsPayload,
  SavedState,
  SelectedModels
} from './types/acestep';

const STORAGE_KEY = 'acestep_ui_state_v2';

const FIELD_DEFS: FieldDef[] = [
  {
    key: 'caption',
    label: 'Caption',
    kind: 'textarea',
    rowsClass: 'small',
    defaultValue: '',
    tooltip: 'Required. Natural language music description; used by both LLM and diffusion text encoder.',
    keepEnabled: true,
    keepDefault: true
  },
  {
    key: 'lyrics',
    label: 'Lyrics',
    kind: 'textarea',
    rowsClass: 'large',
    defaultValue: '',
    tooltip:
      'Empty string means LLM generates lyrics. Use [Instrumental] for no vocals. Any other text is used as provided.',
    keepEnabled: true,
    keepDefault: false
  },
  {
    key: 'bpm',
    label: 'BPM',
    kind: 'number',
    defaultValue: 0,
    tooltip: 'Beats per minute. 0 means unset and LLM will choose.',
    keepEnabled: true,
    keepDefault: false
  },
  {
    key: 'duration',
    label: 'Duration (seconds)',
    kind: 'number',
    defaultValue: 0,
    tooltip: 'Target duration in seconds. 0 means LLM chooses. Runtime clamps to 1..600.',
    keepEnabled: true,
    keepDefault: false
  },
  {
    key: 'keyscale',
    label: 'Keyscale',
    kind: 'select',
    defaultValue: '',
    tooltip: 'Musical key/scale (example: C major, F# minor). Empty means LLM fills it.',
    options: [
      '',
      'C major',
      'C minor',
      'C# major',
      'C# minor',
      'D major',
      'D minor',
      'D# major',
      'D# minor',
      'E major',
      'E minor',
      'F major',
      'F minor',
      'F# major',
      'F# minor',
      'G major',
      'G minor',
      'G# major',
      'G# minor',
      'A major',
      'A minor',
      'A# major',
      'A# minor',
      'B major',
      'B minor'
    ],
    keepEnabled: true,
    keepDefault: false
  },
  {
    key: 'timesignature',
    label: 'Timesignature',
    kind: 'text',
    defaultValue: '',
    tooltip: 'Time signature numerator as string (example: 4 for 4/4). Empty means LLM fills it.',
    keepEnabled: true,
    keepDefault: false
  },
  {
    key: 'vocal_language',
    label: 'Vocal Language',
    kind: 'select',
    defaultValue: 'en',
    tooltip: 'BCP-47 language code for lyrics (en, fr, ja). unknown lets LLM decide.',
    options: ['en', 'unknown', 'fr', 'de', 'es', 'it', 'pt', 'ja', 'ko', 'zh', 'ru', 'ar', 'hi'],
    keepEnabled: true,
    keepDefault: true
  },
  {
    key: 'seed',
    label: 'Seed',
    kind: 'text',
    defaultValue: '-1',
    tooltip: 'RNG seed. -1 means random seed.',
    keepEnabled: false,
    group: 'settings',
    settingsGroup: 'llm'
  },
  {
    key: 'lm_temperature',
    label: 'LM Temperature',
    kind: 'number',
    defaultValue: 0.85,
    tooltip: 'LLM sampling temperature. Lower is more deterministic.',
    keepEnabled: false,
    group: 'settings',
    settingsGroup: 'llm'
  },
  {
    key: 'lm_cfg_scale',
    label: 'LM CFG Scale',
    kind: 'number',
    defaultValue: 2,
    tooltip: 'LLM classifier-free guidance scale. 1.0 disables CFG.',
    keepEnabled: false,
    group: 'settings',
    settingsGroup: 'llm'
  },
  {
    key: 'lm_top_p',
    label: 'LM Top P',
    kind: 'number',
    defaultValue: 0.9,
    tooltip: 'Nucleus sampling cutoff. 1.0 disables top-p filtering.',
    keepEnabled: false,
    group: 'settings',
    settingsGroup: 'llm'
  },
  {
    key: 'lm_top_k',
    label: 'LM Top K',
    kind: 'number',
    defaultValue: 0,
    tooltip: 'Top-k sampling. 0 disables hard top-k.',
    keepEnabled: false,
    group: 'settings',
    settingsGroup: 'llm'
  },
  {
    key: 'lm_negative_prompt',
    label: 'LM Negative Prompt',
    kind: 'textarea',
    rowsClass: 'small',
    defaultValue: '',
    tooltip: 'Negative caption for LM CFG in phase 2.',
    keepEnabled: false,
    group: 'main'
  },
  {
    key: 'inference_steps',
    label: 'Inference Steps',
    kind: 'number',
    defaultValue: 8,
    tooltip: 'Diffusion denoising steps. Turbo preset is 8, SFT preset is 50.',
    keepEnabled: false,
    group: 'settings',
    settingsGroup: 'diffusion'
  },
  {
    key: 'guidance_scale',
    label: 'Guidance Scale',
    kind: 'number',
    defaultValue: 0,
    tooltip: 'Diffusion CFG scale. 0.0 means auto: turbo->1.0, SFT/base->7.0.',
    keepEnabled: false,
    group: 'settings',
    settingsGroup: 'diffusion'
  },
  {
    key: 'shift',
    label: 'Shift',
    kind: 'number',
    defaultValue: 3,
    tooltip: 'Flow-matching schedule shift. Turbo preset 3.0, SFT preset 6.0.',
    keepEnabled: false,
    group: 'settings',
    settingsGroup: 'diffusion'
  }
];

const PROFILES: Record<string, { label: string; values: Record<string, string | number> }> = {
  turbo_baseline: {
    label: 'Turbo baseline',
    values: {
      inference_steps: 8,
      guidance_scale: 0,
      shift: 3,
      lm_temperature: 0.85,
      lm_cfg_scale: 2,
      lm_top_p: 0.9,
      lm_top_k: 0,
      seed: -1
    }
  },
  high_step_recipe: {
    label: 'High-step recipe (experimental)',
    values: {
      inference_steps: 65,
      guidance_scale: 4.0,
      shift: 6.0
    }
  }
};

function defaultsRaw(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of FIELD_DEFS) out[field.key] = String(field.defaultValue);
  return out;
}

function defaultsKeep(): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const field of FIELD_DEFS) {
    if (field.keepEnabled === false) continue;
    out[field.key] = !!field.keepDefault;
  }
  return out;
}

function rawToPayload(
  rawMap: Record<string, string>,
  basePayload: Record<string, unknown> = {},
  requireCaption = false
): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...basePayload };
  for (const field of FIELD_DEFS) {
    const raw = Object.prototype.hasOwnProperty.call(rawMap, field.key)
      ? String(rawMap[field.key] ?? '')
      : String(field.defaultValue);

    if (field.kind === 'number') {
      if (raw.trim() === '') {
        payload[field.key] = field.defaultValue;
      } else {
        const asNum = Number(raw);
        if (!Number.isFinite(asNum)) throw new Error(`Invalid number for '${field.key}'`);
        payload[field.key] = asNum;
      }
      continue;
    }

    if (field.key === 'seed') {
      const asNum = Number(raw);
      payload[field.key] = Number.isFinite(asNum) ? asNum : raw;
      continue;
    }

    payload[field.key] = raw;
  }

  if (requireCaption && !String(payload.caption || '').trim()) throw new Error('Caption is required.');
  return payload;
}

function payloadToRaw(payload: Record<string, unknown>): Record<string, string> {
  const out = defaultsRaw();
  for (const field of FIELD_DEFS) {
    const value = payload[field.key];
    out[field.key] = value === undefined || value === null ? String(field.defaultValue) : String(value);
  }
  return out;
}

function asJsonBlob(text: string): Blob {
  return new Blob([text], { type: 'application/json' });
}

function filenameFromUrl(url: string, fallback: string): string {
  const clean = String(url || '').split('?')[0];
  const seg = clean.substring(clean.lastIndexOf('/') + 1);
  return seg ? decodeURIComponent(seg) : fallback;
}

function toNumberOrNull(raw: string): number | null {
  const v = raw.trim();
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function collectCommonSenseWarnings(editorRaw: Record<string, string>, batchCount: string): string[] {
  const warnings: string[] = [];
  const duration = toNumberOrNull(editorRaw.duration || '');
  if (duration !== null && duration !== 0 && (duration < 1 || duration > 600)) {
    warnings.push(`duration=${duration} is outside the typical 1..600s range in README.`);
  }

  const bpm = toNumberOrNull(editorRaw.bpm || '');
  if (bpm !== null && bpm !== 0 && (bpm < 40 || bpm > 240)) {
    warnings.push(`bpm=${bpm} is unusual (common music range is around 40..240).`);
  }

  const lmTemp = toNumberOrNull(editorRaw.lm_temperature || '');
  if (lmTemp !== null && (lmTemp <= 0 || lmTemp > 2.0)) {
    warnings.push(`lm_temperature=${lmTemp} is unusual; typical is about 0.7..1.2 (default 0.85).`);
  }

  const lmCfg = toNumberOrNull(editorRaw.lm_cfg_scale || '');
  if (lmCfg !== null && (lmCfg < 1.0 || lmCfg > 6.0)) {
    warnings.push(`lm_cfg_scale=${lmCfg} is unusual; typical CFG is around 1..4.`);
  }

  const topP = toNumberOrNull(editorRaw.lm_top_p || '');
  if (topP !== null && (topP <= 0 || topP > 1.0)) {
    warnings.push(`lm_top_p=${topP} should usually be in (0, 1].`);
  }

  const topK = toNumberOrNull(editorRaw.lm_top_k || '');
  if (topK !== null && (topK < 0 || topK > 1000)) {
    warnings.push(`lm_top_k=${topK} is unusual; common values are 0..200.`);
  }

  const steps = toNumberOrNull(editorRaw.inference_steps || '');
  if (steps !== null && (steps < 1 || steps > 100)) {
    warnings.push(`inference_steps=${steps} is unusual; turbo is 8 and SFT is 50.`);
  }

  const guidance = toNumberOrNull(editorRaw.guidance_scale || '');
  if (guidance !== null && (guidance < 0 || guidance > 12)) {
    warnings.push(`guidance_scale=${guidance} is unusual; README defaults are auto/turbo=1 and SFT=7.`);
  }

  const shift = toNumberOrNull(editorRaw.shift || '');
  if (shift !== null && (shift <= 0 || shift > 10)) {
    warnings.push(`shift=${shift} is unusual; common presets are 3.0 (turbo) or 6.0 (SFT).`);
  }

  const seedRaw = (editorRaw.seed || '').trim();
  if (seedRaw !== '' && !/^-?\d+$/.test(seedRaw)) warnings.push(`seed='${seedRaw}' is not an integer.`);

  const batchRaw = batchCount.trim();
  const batch = Number(batchRaw);
  if (batchRaw === '' || !Number.isInteger(batch) || batch < 1 || batch > 100) {
    warnings.push(`batch=${batchRaw || '(empty)'} must be an integer in 1..100.`);
  }

  return warnings;
}

const SHORT_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ordinalSuffix(day: number): string {
  if (day >= 11 && day <= 13) return 'th';
  if (day % 10 === 1) return 'st';
  if (day % 10 === 2) return 'nd';
  if (day % 10 === 3) return 'rd';
  return 'th';
}

function spokenDate(date: Date): string {
  const month = SHORT_MONTH_NAMES[date.getMonth()] ?? 'Jan';
  const day = date.getDate();
  return `${month} ${day}${ordinalSuffix(day)} ${date.getFullYear()}`;
}

function defaultProjectNameValue(): string {
  return spokenDate(new Date());
}

function textSignature(raw: Record<string, string>): string {
  return `${raw.caption ?? ''}\n<LYRICS>\n${raw.lyrics ?? ''}`;
}

function defaultLoadChoices(): LoadChoices {
  return {
    music_fields: true,
    llm_fields: true,
    diffusion_fields: true,
    models: true
  };
}

export function App(): JSX.Element {
  const [status, setStatus] = useState<string>('Loading models...');
  const [result, setResult] = useState<string>('');
  const [models, setModels] = useState<{
    llm: string[];
    text_encoder: string[];
    diffusion: string[];
    autoencoder: string[];
  }>({ llm: [], text_encoder: [], diffusion: [], autoencoder: [] });
  const [selectedModels, setSelectedModels] = useState({
    llm: '',
    text_encoder: '',
    diffusion: '',
    autoencoder: ''
  });
  const [editorRaw, setEditorRaw] = useState<Record<string, string>>(() => {
    const raw = defaultsRaw();
    raw.caption =
      'Upbeat pop rock anthem with driving electric guitars, punchy drums, catchy vocal hooks, and a singalong chorus';
    raw.inference_steps = '8';
    raw.shift = '3';
    raw.vocal_language = 'en';
    return raw;
  });
  const [keepRaw, setKeepRaw] = useState<Record<string, boolean>>(() => defaultsKeep());
  const [batchCount, setBatchCount] = useState<string>('1');
  const [projectName, setProjectName] = useState<string>(() => defaultProjectNameValue());
  const [lastAutofillSignature, setLastAutofillSignature] = useState<string | null>(null);
  const [preservedPayload, setPreservedPayload] = useState<Record<string, unknown>>({});
  const [activeView, setActiveView] = useState<'generator' | 'history' | 'session' | 'load_review'>('generator');
  const [busyFill, setBusyFill] = useState(false);
  const [busyGen, setBusyGen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearchText, setHistorySearchText] = useState('');
  const [historyItems, setHistoryItems] = useState<GenerationHistoryItem[]>([]);
  const [historyTotalMatches, setHistoryTotalMatches] = useState(0);
  const [latestGeneration, setLatestGeneration] = useState<GenerationHistoryItem | null>(null);
  const [stateHydrated, setStateHydrated] = useState(false);
  const [pendingLoadItem, setPendingLoadItem] = useState<GenerationHistoryItem | null>(null);
  const [loadChoices, setLoadChoices] = useState<LoadChoices>(() => defaultLoadChoices());

  const mainFields = useMemo(() => FIELD_DEFS.filter((f) => f.group !== 'settings'), []);
  const llmFields = useMemo(
    () => FIELD_DEFS.filter((f) => f.group === 'settings' && f.settingsGroup === 'llm'),
    []
  );
  const diffFields = useMemo(
    () => FIELD_DEFS.filter((f) => f.group === 'settings' && f.settingsGroup === 'diffusion'),
    []
  );
  const canGenerate = useMemo(
    () => lastAutofillSignature !== null && lastAutofillSignature === textSignature(editorRaw),
    [editorRaw, lastAutofillSignature]
  );
  const musicFieldKeys = useMemo(() => mainFields.map((f) => f.key), [mainFields]);
  const llmFieldKeys = useMemo(() => llmFields.map((f) => f.key), [llmFields]);
  const diffusionFieldKeys = useMemo(() => diffFields.map((f) => f.key), [diffFields]);

  const saveState = useCallback(() => {
    const state: SavedState = {
      schema_version: 1,
      models: selectedModels,
      editor_raw: editorRaw,
      keep_raw: keepRaw,
      batch_count: batchCount,
      project_name: projectName,
      last_autofill_signature: lastAutofillSignature,
      active_view: activeView === 'load_review' ? 'history' : activeView,
      history_search_text: historySearchText,
      preserved_payload: preservedPayload
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [
    activeView,
    batchCount,
    editorRaw,
    historySearchText,
    keepRaw,
    lastAutofillSignature,
    preservedPayload,
    projectName,
    selectedModels
  ]);

  useEffect(() => {
    if (!stateHydrated) return;
    saveState();
  }, [saveState, stateHydrated]);

  const warnAndConfirm = useCallback(
    (actionLabel: string): boolean => {
      const warnings = collectCommonSenseWarnings(editorRaw, batchCount);
      if (warnings.length === 0) return true;
      const message =
        `Common-sense warnings before ${actionLabel}:\n\n` +
        warnings.map((w) => `- ${w}`).join('\n') +
        '\n\nContinue anyway?';
      return window.confirm(message);
    },
    [batchCount, editorRaw]
  );

  const applyProfile = useCallback(
    (profileKey: string) => {
      const profile = PROFILES[profileKey];
      if (!profile) return;
      setEditorRaw((prev) => {
        const next = { ...prev };
        for (const [key, value] of Object.entries(profile.values)) next[key] = String(value);
        return next;
      });
      setStatus(`Applied profile: ${profile.label}`);
    },
    [setEditorRaw]
  );

  useEffect(() => {
    const loadModels = async () => {
      try {
        const res = await fetch('/models');
        if (!res.ok) throw new Error(`Failed to load models: ${res.status}`);
        const payload = (await res.json()) as ModelsPayload;
        const llm = payload.models.llm || [];
        const textEncoder = payload.models.text_encoder || [];
        const diffusion = payload.models.diffusion || [];
        const autoencoder = payload.models.autoencoder || [];
        if (!llm.length || !textEncoder.length || !diffusion.length || !autoencoder.length) {
          throw new Error('One or more model folders are empty. Check SteppyWeb/app_config.json');
        }

        setModels({
          llm,
          text_encoder: textEncoder,
          diffusion,
          autoencoder
        });

        const stateRaw = localStorage.getItem(STORAGE_KEY);
        let loaded = false;
        if (stateRaw) {
          try {
            const state = JSON.parse(stateRaw) as Partial<SavedState>;
            if (state.editor_raw) setEditorRaw({ ...defaultsRaw(), ...state.editor_raw });
            if (state.keep_raw) setKeepRaw({ ...defaultsKeep(), ...state.keep_raw });
            if (typeof state.batch_count === 'string') setBatchCount(state.batch_count);
            setProjectName(
              typeof state.project_name === 'string' && state.project_name.trim()
                ? state.project_name
                : defaultProjectNameValue()
            );
            setLastAutofillSignature(typeof state.last_autofill_signature === 'string' ? state.last_autofill_signature : null);
            if (state.active_view === 'generator' || state.active_view === 'history' || state.active_view === 'session') {
              setActiveView(state.active_view);
            }
            if (typeof state.history_search_text === 'string') setHistorySearchText(state.history_search_text);
            if (state.preserved_payload && typeof state.preserved_payload === 'object') {
              setPreservedPayload(state.preserved_payload as Record<string, unknown>);
            }
            if (state.models) {
              setSelectedModels({
                llm: state.models.llm || payload.defaults.llm || llm[0],
                text_encoder: state.models.text_encoder || payload.defaults.text_encoder || textEncoder[0],
                diffusion: state.models.diffusion || payload.defaults.diffusion || diffusion[0],
                autoencoder: state.models.autoencoder || payload.defaults.autoencoder || autoencoder[0]
              });
            } else {
              setSelectedModels({
                llm: payload.defaults.llm || llm[0],
                text_encoder: payload.defaults.text_encoder || textEncoder[0],
                diffusion: payload.defaults.diffusion || diffusion[0],
                autoencoder: payload.defaults.autoencoder || autoencoder[0]
              });
            }
            loaded = true;
          } catch {
            loaded = false;
          }
        }

        if (!loaded) {
          setSelectedModels({
            llm: payload.defaults.llm || llm[0],
            text_encoder: payload.defaults.text_encoder || textEncoder[0],
            diffusion: payload.defaults.diffusion || diffusion[0],
            autoencoder: payload.defaults.autoencoder || autoencoder[0]
          });
        }

        setStatus(loaded ? 'Models loaded. State restored.' : 'Models loaded. Ready.');
      } catch (err) {
        setStatus(String(err));
      } finally {
        setStateHydrated(true);
      }
    };

    void loadModels();
  }, []);

  const loadGenerationHistory = useCallback(
    async (search: string) => {
      setHistoryLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('limit', '50');
        if (search.trim()) params.set('search', search.trim());
        const res = await fetch(`/generation-history?${params.toString()}`);
        if (!res.ok) throw new Error(`Failed to load generation history (${res.status})`);
        const payload = (await res.json()) as {
          items?: GenerationHistoryItem[];
          total_matches?: number;
        };
        setHistoryItems(Array.isArray(payload.items) ? payload.items : []);
        setHistoryTotalMatches(Number(payload.total_matches || 0));
      } catch (err) {
        setStatus(String(err));
      } finally {
        setHistoryLoading(false);
      }
    },
    [setStatus]
  );

  useEffect(() => {
    if (activeView !== 'history') return;
    void loadGenerationHistory(historySearchText);
  }, [activeView, historySearchText, loadGenerationHistory]);

  const onFillWithLlm = useCallback(async () => {
    if (!warnAndConfirm('LLM fill')) {
      setStatus('Canceled after warnings.');
      return;
    }

    setBusyFill(true);
    setStatus('Running LLM fill...');
    try {
      const rawBefore = { ...editorRaw };
      const llmRaw: Record<string, string> = {};
      for (const field of FIELD_DEFS) {
        if (field.keepEnabled === false) {
          llmRaw[field.key] = rawBefore[field.key];
          continue;
        }
        llmRaw[field.key] = keepRaw[field.key] ? rawBefore[field.key] : String(field.defaultValue);
      }

      setEditorRaw(llmRaw);
      const payload = rawToPayload(llmRaw, {}, true);

      const form = new FormData();
      form.append('llm_model_name', selectedModels.llm);
      form.append('input_file', asJsonBlob(JSON.stringify(payload, null, 2)), 'request.json');

      const res = await fetch('/rewrite-json', { method: 'POST', body: form });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`LLM fill failed (${res.status}): ${errText}`);
      }

      const data = (await res.json()) as { output_json?: Record<string, unknown>; model_name?: string };
      const llmOutput = data.output_json || {};
      const mergedOutput: Record<string, unknown> = { ...llmOutput };
      for (const field of FIELD_DEFS) {
        if (field.keepEnabled === false) mergedOutput[field.key] = rawBefore[field.key];
      }

      setPreservedPayload(mergedOutput);
      const mergedRaw = payloadToRaw(mergedOutput);
      setEditorRaw(mergedRaw);
      setLastAutofillSignature(textSignature(mergedRaw));
      setStatus(`LLM fill complete using ${data.model_name || selectedModels.llm}`);
    } catch (err) {
      setStatus(String(err));
    } finally {
      setBusyFill(false);
    }
  }, [editorRaw, keepRaw, selectedModels.llm, warnAndConfirm]);

  const onGenerateAndDownload = useCallback(async () => {
    if (!canGenerate) {
      setStatus('Run Autofill Settings again after changing Caption or Lyrics.');
      return;
    }
    if (!warnAndConfirm('audio generation')) {
      setStatus('Canceled after warnings.');
      return;
    }

    setBusyGen(true);
    setStatus('Running diffusion/audio generation...');
    try {
      const payload = rawToPayload(editorRaw, preservedPayload, true);
      const form = new FormData();
      form.append('text_encoder_model_name', selectedModels.text_encoder);
      form.append('diffusion_model_name', selectedModels.diffusion);
      form.append('autoencoder_model_name', selectedModels.autoencoder);
      form.append('response_mode', 'urls');
      form.append('batch', batchCount.trim() || '1');
      if (projectName.trim()) form.append('project_name', projectName.trim());
      form.append(
        'ui_state_json',
        JSON.stringify({
          schema_version: 1,
          models: selectedModels,
          editor_raw: editorRaw,
          keep_raw: keepRaw,
          batch_count: batchCount,
          project_name: projectName,
          active_view: activeView,
          history_search_text: historySearchText,
          preserved_payload: preservedPayload
        })
      );
      form.append('input_file', asJsonBlob(JSON.stringify(payload, null, 2)), 'request0.json');

      const res = await fetch('/generate-audio', { method: 'POST', body: form });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Audio generation failed (${res.status}): ${errText}`);
      }

      const data = (await res.json()) as {
        files?: string[];
        run_id?: string;
        metadata_url?: string;
        project_name?: string | null;
        project_generation_index?: number | null;
      };
      const files = Array.isArray(data.files) ? data.files : [];
      if (!files.length) throw new Error('Generation returned no artifact URLs.');
      const latestFiles = files.map((urlPath) => ({
        filename: filenameFromUrl(urlPath, 'audio.wav'),
        url: urlPath
      }));
      setLatestGeneration({
        run_id: data.run_id || 'unknown',
        created_at: new Date().toISOString(),
        project_name: data.project_name || null,
        project_generation_index: data.project_generation_index ?? null,
        files: latestFiles
      });

      setResult(
        `Saved ${files.length} file(s).\n` +
          `Run: ${data.run_id || '(unknown)'}\n` +
          `Project: ${
            data.project_name
              ? `${data.project_name}${data.project_generation_index ? ` #${data.project_generation_index}` : ''}`
              : '(none)'
          }\n` +
          `Metadata: ${data.metadata_url || '(missing)'}\n` +
          `Files:\n${files.map((n) => `- ${n}`).join('\n')}\n` +
          `Models:\n- llm: ${selectedModels.llm}\n- text_encoder: ${
          selectedModels.text_encoder
        }\n- diffusion: ${selectedModels.diffusion}\n- autoencoder: ${selectedModels.autoencoder}`
      );
      setStatus(`Audio generated and saved (${files.length} file(s)).`);
      void loadGenerationHistory(historySearchText);
    } catch (err) {
      setStatus(String(err));
    } finally {
      setBusyGen(false);
    }
  }, [
    batchCount,
    canGenerate,
    editorRaw,
    historySearchText,
    keepRaw,
    loadGenerationHistory,
    preservedPayload,
    projectName,
    selectedModels,
    activeView,
    warnAndConfirm
  ]);

  const onLoadHistoryItem = useCallback(
    (item: GenerationHistoryItem) => {
      setPendingLoadItem(item);
      setLoadChoices(defaultLoadChoices());
      setActiveView('load_review');
      setStatus(`Choose which fields to load from ${item.run_id}.`);
    },
    []
  );

  const onLoadChoiceChange = useCallback((key: LoadChoiceKey, checked: boolean) => {
    setLoadChoices((prev) => ({ ...prev, [key]: checked }));
  }, []);

  const onSubmitLoadChoices = useCallback(() => {
    if (!pendingLoadItem) return;
    const uiState = pendingLoadItem.ui_state;
    if (typeof uiState?.project_name === 'string' && uiState.project_name.trim()) {
      setProjectName(uiState.project_name);
    } else if (typeof pendingLoadItem.project_name === 'string' && pendingLoadItem.project_name.trim()) {
      setProjectName(pendingLoadItem.project_name);
    }

    const sourceRaw = (() => {
      if (uiState?.editor_raw && typeof uiState.editor_raw === 'object') {
        return Object.fromEntries(
          Object.entries(uiState.editor_raw).map(([k, v]) => [k, String(v ?? '')])
        ) as Record<string, string>;
      }
      if (pendingLoadItem.request_payload && typeof pendingLoadItem.request_payload === 'object') {
        return payloadToRaw(pendingLoadItem.request_payload);
      }
      return null;
    })();

    if (sourceRaw) {
      const selectedKeys = new Set<string>();
      if (loadChoices.music_fields) {
        for (const k of musicFieldKeys) selectedKeys.add(k);
      }
      if (loadChoices.llm_fields) {
        for (const k of llmFieldKeys) selectedKeys.add(k);
      }
      if (loadChoices.diffusion_fields) {
        for (const k of diffusionFieldKeys) selectedKeys.add(k);
      }
      if (selectedKeys.size > 0) {
        setEditorRaw((prev) => {
          const next = { ...prev };
          for (const key of selectedKeys) {
            if (Object.prototype.hasOwnProperty.call(sourceRaw, key)) {
              next[key] = sourceRaw[key];
            }
          }
          return next;
        });
      }
    }
    if (loadChoices.music_fields) {
      setLastAutofillSignature(sourceRaw ? textSignature(sourceRaw) : null);
    }

    if (loadChoices.models) {
      if (uiState?.models) {
        setSelectedModels((prev) => ({
          llm: uiState.models?.llm || prev.llm,
          text_encoder: uiState.models?.text_encoder || prev.text_encoder,
          diffusion: uiState.models?.diffusion || prev.diffusion,
          autoencoder: uiState.models?.autoencoder || prev.autoencoder
        }));
      } else if (pendingLoadItem.models) {
        setSelectedModels((prev) => ({
          llm: prev.llm,
          text_encoder: pendingLoadItem.models?.text_encoder || prev.text_encoder,
          diffusion: pendingLoadItem.models?.diffusion || prev.diffusion,
          autoencoder: pendingLoadItem.models?.autoencoder || prev.autoencoder
        }));
      }
    }

    setPendingLoadItem(null);
    setActiveView('generator');
    setStatus(`Loaded selected settings from ${pendingLoadItem.run_id}.`);
  }, [diffusionFieldKeys, llmFieldKeys, loadChoices, musicFieldKeys, pendingLoadItem]);

  const onCancelLoadChoices = useCallback(() => {
    setPendingLoadItem(null);
    setActiveView('history');
    setStatus('Canceled loading settings.');
  }, []);

  const resetEditor = useCallback(() => {
    const raw = defaultsRaw();
    raw.caption =
      'Upbeat pop rock anthem with driving electric guitars, punchy drums, catchy vocal hooks, and a singalong chorus';
    raw.inference_steps = '8';
    raw.shift = '3';
    raw.vocal_language = 'en';
    setPreservedPayload({});
    setEditorRaw(raw);
    setLastAutofillSignature(null);
    setKeepRaw(defaultsKeep());
    setBatchCount('1');
    setProjectName(defaultProjectNameValue());
    setActiveView('generator');
    setHistorySearchText('');
    setResult('');
  }, []);

  const onFieldValueChange = useCallback((key: string, value: string) => {
    setEditorRaw((prev) => ({ ...prev, [key]: value }));
    if (key === 'caption' || key === 'lyrics') setLastAutofillSignature(null);
  }, []);

  const onFieldKeepChange = useCallback((key: string, checked: boolean) => {
    setKeepRaw((prev) => ({ ...prev, [key]: checked }));
  }, []);

  const onModelChange = useCallback((modelKey: keyof SelectedModels, value: string) => {
    setSelectedModels((prev) => ({ ...prev, [modelKey]: value }));
  }, []);

  const onResetSession = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    resetEditor();
    setStatus('Editor reset and saved state cleared.');
  }, [resetEditor]);

  return (
    <div className="wrap">
      <div className="top-shell">
        <div className="top-left">
        <div className="project-name-top">
          <label htmlFor="projectNameTop" title="Optional project label saved in generation metadata.">
            Current Project Name [?]
          </label>
          <input
            id="projectNameTop"
            className="project-name-input"
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            placeholder="Project name"
            title="Optional project label saved in generation metadata."
          />
        </div>

        <div className="view-tabs">
          <button
            className={activeView === 'generator' ? 'view-tab tab-active' : 'view-tab tab-inactive'}
            onClick={() => setActiveView('generator')}
          >
            Generator
          </button>
          <button
            className={activeView === 'history' ? 'view-tab tab-active' : 'view-tab tab-inactive'}
            onClick={() => setActiveView('history')}
          >
            History
          </button>
          <button
            className={activeView === 'session' ? 'view-tab tab-active' : 'view-tab tab-inactive'}
            onClick={() => setActiveView('session')}
          >
            Session
          </button>
        </div>
        </div>
        <div className="brand-title">SteppyWeb</div>
      </div>

      {activeView === 'generator' ? (
        <>
          <ModelsCard models={models} selectedModels={selectedModels} onModelChange={onModelChange} />

          <div className="layout">
            <div className="main-col">
              <RequestEditorCard
                fields={mainFields}
                editorRaw={editorRaw}
                keepRaw={keepRaw}
                batchCount={batchCount}
                busyFill={busyFill}
                busyGen={busyGen}
                canGenerate={canGenerate}
                onValueChange={onFieldValueChange}
                onKeepChange={onFieldKeepChange}
                onBatchCountChange={setBatchCount}
                onFillWithLlm={() => void onFillWithLlm()}
                onGenerateAndDownload={() => void onGenerateAndDownload()}
              />
            </div>
            <div className="side-col">
              <SettingsCard
                title="LLM Settings"
                fields={llmFields}
                editorRaw={editorRaw}
                keepRaw={keepRaw}
                onValueChange={onFieldValueChange}
                onKeepChange={onFieldKeepChange}
              />
              <SettingsCard
                title="Diffusion Settings"
                fields={diffFields}
                editorRaw={editorRaw}
                keepRaw={keepRaw}
                onValueChange={onFieldValueChange}
                onKeepChange={onFieldKeepChange}
              />
            </div>
          </div>

          {latestGeneration ? (
            <LatestGenerationCard
              item={latestGeneration}
              onDismiss={() => setLatestGeneration(null)}
              onLoadSettings={() => onLoadHistoryItem(latestGeneration)}
            />
          ) : null}
        </>
      ) : activeView === 'history' ? (
        <GenerationHistoryCard
          searchText={historySearchText}
          onSearchTextChange={setHistorySearchText}
          onRefresh={() => void loadGenerationHistory(historySearchText)}
          onLoadItem={onLoadHistoryItem}
          loading={historyLoading}
          items={historyItems}
          totalMatches={historyTotalMatches}
        />
      ) : activeView === 'load_review' ? (
        <LoadSettingsReviewCard
          runId={pendingLoadItem?.run_id || 'the selected generation'}
          choices={loadChoices}
          onChoiceChange={onLoadChoiceChange}
          onCancel={onCancelLoadChoices}
          onSubmit={onSubmitLoadChoices}
        />
      ) : (
        <SessionCard
          onApplyTurboBaseline={() => applyProfile('turbo_baseline')}
          onApplyHighStepRecipe={() => applyProfile('high_step_recipe')}
          onReset={onResetSession}
        />
      )}

      <StatusCard status={status} result={result} />
    </div>
  );
}
