import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import Analytics, { buildAnalyticsQuery } from './Analytics';

const mockApiFetch = vi.fn();
const mockExportToCSV = vi.fn();

vi.mock('../../../api/config', () => ({
  apiFetch: (...args) => mockApiFetch(...args),
}));

vi.mock('../../../utils/export', () => ({
  exportToCSV: (...args) => mockExportToCSV(...args),
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }) => <div {...props}>{children}</div>,
    section: ({ children, ...props }) => <section {...props}>{children}</section>,
    button: ({ children, whileHover, whileTap, ...props }) => (
      <button {...props}>{children}</button>
    ),
  },
  AnimatePresence: ({ children }) => <>{children}</>,
}));

vi.mock('../../../components/admin/analytics/AnalyticsKpiRow', () => ({
  default: ({ kpiData, loading }) => (
    <div data-testid="kpi-row" data-loading={String(loading)}>
      {kpiData?.revenue?.value || 'none'}
    </div>
  ),
}));
vi.mock('../../../components/admin/analytics/RevenueTrendChart', () => ({
  default: () => <div data-testid="revenue-chart" />,
}));
vi.mock('../../../components/admin/analytics/StudentGrowthChart', () => ({
  default: () => <div data-testid="student-chart" />,
}));
vi.mock('../../../components/admin/analytics/CourseDistributionChart', () => ({
  default: () => <div data-testid="course-chart" />,
}));
vi.mock('../../../components/admin/analytics/EngagementMetricsChart', () => ({
  default: () => <div data-testid="engagement-chart" />,
}));
vi.mock('../../../components/admin/analytics/FunnelAnalytics', () => ({
  default: () => <div data-testid="funnel-chart" />,
}));
vi.mock('../../../components/admin/analytics/CohortRetention', () => ({
  default: () => <div data-testid="cohort-retention" />,
}));
vi.mock('../../../components/admin/analytics/EngagementOverview', () => ({
  default: () => <div data-testid="engagement-overview" />,
}));
vi.mock('../../../components/admin/analytics/LearnerSatisfactionTrendsCard', () => ({
  default: () => <div data-testid="satisfaction-card" />,
}));

function makePayload(revenueValue, studentCount) {
  return {
    success: true,
    data: {
      kpiSummary: {
        revenue: { value: revenueValue, raw: 1000 },
        students: { value: studentCount, raw: Number(studentCount) },
        activeUsers: { value: '10', raw: 10 },
        completionRate: { value: '50%', raw: 50 },
      },
      monthlyStats: [],
      courseDistribution: [],
      engagementData: [],
      funnelStages: [],
      cohortRetention: { weeks: [], cohorts: [] },
      engagementOverview: [],
      satisfactionData: { daily: [], weekly: [], monthly: [], quarterly: [] },
    },
  };
}

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('Analytics page date filtering, request cancellation, and CSV export', () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    mockExportToCSV.mockReset();
  });

  it('buildAnalyticsQuery builds expected startDate/endDate query strings', () => {
    const fixedNow = new Date('2026-10-15T12:00:00.000Z');
    expect(buildAnalyticsQuery('All Time', fixedNow)).toBe('');

    const last7 = buildAnalyticsQuery('Last 7 Days', fixedNow);
    expect(last7).toContain('startDate=');
    expect(last7).toContain('endDate=');

    const params = new URLSearchParams(last7);
    expect(params.get('endDate')).toBe('2026-10-15T12:00:00.000Z');
    expect(params.get('startDate')).toBe('2026-10-08T12:00:00.000Z');
  });

  it('disables export while loading, aborts/ignores out-of-order responses, and exports matching range data', async () => {
    const firstReq = createDeferred();
    const secondReq = createDeferred();
    const signals = [];

    mockApiFetch
      .mockImplementationOnce((_path, options) => {
        signals.push(options?.signal);
        return firstReq.promise;
      })
      .mockImplementationOnce((_path, options) => {
        signals.push(options?.signal);
        return secondReq.promise;
      });

    render(<Analytics />);

    const exportBtn = screen.getByRole('button', { name: /export/i });
    const generateBtn = screen.getByRole('button', { name: /generate report/i });

    // Disabled while initial request is loading
    expect(exportBtn).toBeDisabled();
    expect(generateBtn).toBeDisabled();

    // Switch date range before first request finishes
    fireEvent.click(screen.getByRole('button', { name: /last 6 months/i }));
    fireEvent.click(screen.getByRole('button', { name: /^last 7 days$/i }));

    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
    expect(exportBtn).toBeDisabled();
    expect(generateBtn).toBeDisabled();

    // Resolve the NEWER request first
    await act(async () => {
      secondReq.resolve(makePayload('₹7.0K', '70'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('kpi-row')).toHaveTextContent('₹7.0K');
    });
    expect(exportBtn).not.toBeDisabled();
    expect(generateBtn).not.toBeDisabled();

    // Resolve the STALE first request out of order — must be ignored!
    await act(async () => {
      firstReq.resolve(makePayload('₹99.0K', '999'));
    });

    expect(screen.getByTestId('kpi-row')).toHaveTextContent('₹7.0K');

    // Trigger export and verify it uses the fresh Last 7 Days data and filename
    fireEvent.click(exportBtn);
    expect(mockExportToCSV).toHaveBeenCalledWith(
      [
        { Metric: 'Total Revenue', Value: '₹7.0K' },
        { Metric: 'Total Students', Value: '70' },
        { Metric: 'Active Users', Value: '10' },
        { Metric: 'Completion Rate', Value: '50%' },
      ],
      ['Metric', 'Value'],
      'platform-analytics-last-7-days-report.csv',
    );

    fireEvent.click(generateBtn);
    expect(mockExportToCSV).toHaveBeenLastCalledWith(
      [
        expect.objectContaining({
          dateRange: 'Last 7 Days',
          revenue: '₹7.0K',
          students: '70',
          activeUsers: '10',
          completionRate: '50%',
        }),
      ],
      ['reportDate', 'dateRange', 'revenue', 'students', 'activeUsers', 'completionRate'],
      'lms-analytics-summary-last-7-days-report.csv',
    );
  });
});
