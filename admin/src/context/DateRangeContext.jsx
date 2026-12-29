import { useCallback, useMemo, useState } from 'react';
import {
  DateRangeContext,
  endOfDay,
  formatDateRange,
  getPresetRange,
  rangeScaleFactor,
  startOfDay,
} from './dateRangeUtils';

export function DateRangeProvider({ children }) {
  const defaultRange = getPresetRange('last7');
  const [preset, setPreset] = useState('last7');
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);

  const applyPreset = useCallback((nextPreset) => {
    if (nextPreset === 'custom') {
      setPreset('custom');
      return;
    }
    const { start, end } = getPresetRange(nextPreset);
    setPreset(nextPreset);
    setStartDate(start);
    setEndDate(end);
  }, []);

  const setCustomRange = useCallback((start, end) => {
    setPreset('custom');
    setStartDate(startOfDay(start));
    setEndDate(endOfDay(end));
  }, []);

  const label = useMemo(
    () => formatDateRange(startDate, endDate),
    [startDate, endDate]
  );

  const scaleFactor = useMemo(
    () => rangeScaleFactor(startDate, endDate),
    [startDate, endDate]
  );

  const value = useMemo(
    () => ({
      preset,
      startDate,
      endDate,
      label,
      scaleFactor,
      applyPreset,
      setCustomRange,
    }),
    [preset, startDate, endDate, label, scaleFactor, applyPreset, setCustomRange]
  );

  return (
    <DateRangeContext.Provider value={value}>{children}</DateRangeContext.Provider>
  );
}
