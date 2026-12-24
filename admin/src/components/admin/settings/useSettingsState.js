
import { useCallback, useEffect, useRef, useState } from 'react';
import { ACCENT_PRESETS, DEFAULT_SETTINGS } from './constants';
import { apiRequest } from '../../../utils/api';

function mergeSettings(parsed) {
  return {
    profile: { ...DEFAULT_SETTINGS.profile, ...parsed?.profile },
    quickPrefs: { ...DEFAULT_SETTINGS.quickPrefs, ...parsed?.quickPrefs },
    notifPrefs: { ...DEFAULT_SETTINGS.notifPrefs, ...parsed?.notifPrefs },
    platform: { ...DEFAULT_SETTINGS.platform, ...parsed?.platform },
    billing: { ...DEFAULT_SETTINGS.billing, ...parsed?.billing },
    security: { ...DEFAULT_SETTINGS.security, ...parsed?.security },
    appearancePrefs: {
      ...DEFAULT_SETTINGS.appearancePrefs,
      ...parsed?.appearancePrefs,
    },
  };
}

function getAccent(settings) {
  const id = settings?.quickPrefs?.accentId;
  return ACCENT_PRESETS.find((p) => p.id === id)?.value
    ?? ACCENT_PRESETS[0].value;
}

export function applyAccentCss(value) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--admin-accent', value);
}

export function useSettingsState() {
  const [settings, setSettings] = useState(() => mergeSettings(DEFAULT_SETTINGS));
  const [accent, setAccentState] = useState(() => getAccent(DEFAULT_SETTINGS));
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const savedSettingsRef = useRef(mergeSettings(DEFAULT_SETTINGS));

  useEffect(() => {
    let active = true;

    const loadFromServer = async () => {
      try {
        setLoading(true);
        setLoadError('');

        const response = await apiRequest('/v1/admin/settings');
        const loaded = mergeSettings(response.settings || DEFAULT_SETTINGS);

        if (!active) return;

        savedSettingsRef.current = loaded;
        setSettings(loaded);
        setAccentState(getAccent(loaded));
        setDirty(false);
      } catch (error) {
        if (!active) return;
        setLoadError(error.message || 'Unable to load admin settings');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadFromServer();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    applyAccentCss(accent);
  }, [accent]);

  const markDirty = useCallback(() => setDirty(true), []);

  const updateProfile = useCallback((patch) => {
    setSettings((s) => ({
      ...s,
      profile: {
        ...s.profile,
        ...patch,
        lastUpdated: 'Just now',
      },
    }));
    markDirty();
  }, [markDirty]);

  const updateQuickPrefs = useCallback((patch) => {
    setSettings((s) => ({
      ...s,
      quickPrefs: { ...s.quickPrefs, ...patch },
    }));
    markDirty();
  }, [markDirty]);

  const updateNotifPrefs = useCallback((key, value) => {
    setSettings((s) => ({
      ...s,
      notifPrefs: { ...s.notifPrefs, [key]: value },
    }));
    markDirty();
  }, [markDirty]);

  const updatePlatform = useCallback((patch) => {
    setSettings((s) => ({
      ...s,
      platform: { ...s.platform, ...patch },
    }));
    markDirty();
  }, [markDirty]);

  const updateBilling = useCallback((patch) => {
    setSettings((s) => ({
      ...s,
      billing: { ...s.billing, ...patch },
    }));
    markDirty();
  }, [markDirty]);

  const updateSecurity = useCallback((patch) => {
    setSettings((s) => ({
      ...s,
      security: { ...s.security, ...patch },
    }));
    markDirty();
  }, [markDirty]);

  const updateAppearancePrefs = useCallback((patch) => {
    setSettings((s) => ({
      ...s,
      appearancePrefs: { ...s.appearancePrefs, ...patch },
    }));
    markDirty();
  }, [markDirty]);

  const setAccent = useCallback((value, presetId) => {
    const id =
      presetId ??
      ACCENT_PRESETS.find((p) => p.value === value)?.id ??
      'custom';

    setAccentState(value);
    setSettings((s) => ({
      ...s,
      quickPrefs: { ...s.quickPrefs, accentId: id },
    }));
    applyAccentCss(value);
    markDirty();
  }, [markDirty]);

  const saveAll = useCallback(async () => {
    const response = await apiRequest('/v1/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    });

    const saved = mergeSettings(response.settings || settings);

    savedSettingsRef.current = saved;
    setSettings(saved);
    setAccentState(getAccent(saved));
    setDirty(false);

    return true;
  }, [settings]);

  const exportSettings = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      accent,
      ...settings,
    };

    const blob = new Blob(
      [JSON.stringify(payload, null, 2)],
      { type: 'application/json' }
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uptoskills-settings-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [settings, accent]);

  const resetDirty = useCallback(() => {
    const saved = mergeSettings(savedSettingsRef.current);
    setSettings(saved);
    setAccentState(getAccent(saved));
    setDirty(false);
  }, []);

  return {
    settings,
    accent,
    dirty,
    loading,
    loadError,
    markDirty,
    updateProfile,
    updateQuickPrefs,
    updateNotifPrefs,
    updatePlatform,
    updateBilling,
    updateSecurity,
    updateAppearancePrefs,
    setAccent,
    saveAll,
    exportSettings,
    resetDirty,
  };
}
