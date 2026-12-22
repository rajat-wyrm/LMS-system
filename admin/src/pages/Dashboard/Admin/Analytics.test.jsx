import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Analytics from './Analytics';
import { apiFetch } from '../../../api/config';
import { exportToCSV } from '../../../utils/export';

vi.mock('../../../api/config', () => ({
  apiFetch: vi.fn(),
}));

vi.mock('../../../utils/export', () => ({
  exportToCSV: vi.fn(),
}));

// Lightweight stubs for chart components that rely on ResizeObserver/layout
vi.mock('../../../components/admin/analytics/RevenueTrendChart', () => ({
  default: () => <div data-testid="revenue-trend-chart" />,
}));
vi.mock('../../../components/admin/analytics/StudentGrowthChart', () => ({
  default: () => <div data-testid="student-growth-chart" />,
}));
vi.mock('../../../components/admin/analytics/CourseDistributionChart', () => ({
  default: () => <div data-testid="course-distribution-chart" />,
}));
vi.mock('../../../components/admin/analytics/EngagementMetricsChart', () => ({
  default: () => <div data-testid="engagement-metrics-chart" />,
}));
vi.mock('../../../components/admin/analytics/EngagementOverview', () => ({
  default: () => <div data-testid="engagement-overview" />,
}));
vi.mock('../../../components/admin/analytics/LearnerSatisfactionTrendsCard', () => ({
  default: () => <div data-testid="satisfaction-card" />,
}));

const makeAnalyticsResponse = (range, revenueValue, studentsValue) => ({
  success: true,
  data: {
    dateRange: range,
    monthlyStats: [{ name: 'Dec', students: 8, revenue: 0.1 }],
    courseDistribution: [{ name: 'Programming', value: 100, color: '#8B5CF6' }],
    engagementData: [{ name: 'Mon', sessions: 3, avgDuration: 0 }],
    funnelStages: [
      { stage: 'Signups', count: 10, pct: 100, color: '#3B82F6' },
      { stage: 'Enrolled', count: 5, pct: 50, color: '#8B5CF6' },
      { stage: 'Completed', count: 2, pct: 20, color: '#10B981' },
    ],
    cohortRetention: {
      available: false,
      reason: 'Cohort retention is unavailable because historical weekly learner activity logs are not stored.',
      weeks: [],
      cohorts: [],
    },
    kpiSummary: {
      revenue: { value: revenueValue, raw: 1000 },
      students: { value: studentsValue, raw: 10 },
      activeUsers: { value: '4', raw: 4 },
      completionRate: { value: '40%', raw: 40 },
    },
  },
});

const createDeferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('Analytics page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests analytics with the selected range and disables exports until data matches', async () => {
    const user = userEvent.setup();
    const initial = createDeferred();
    const nextRange = createDeferred();

    apiFetch
      .mockReturnValueOnce(initial.promise)
      .mockReturnValueOnce(nextRange.promise);

    render(<Analytics />);

    const exportBtn = screen.getByRole('button', { name: /^export$/i });
    const reportBtn = screen.getByRole('button', { name: /generate report/i });

    expect(exportBtn).toBeDisabled();
    expect(reportBtn).toBeDisabled();
    expect(apiFetch).toHaveBeenCalledWith(
      '/admin/analytics?range=Last+6+Months',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    initial.resolve(makeAnalyticsResponse('Last 6 Months', '₹1.2L', '120'));

    await waitFor(() => {
      expect(exportBtn).toBeEnabled();
      expect(reportBtn).toBeEnabled();
    });
    expect(screen.getByText(/cohort retention is unavailable/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /last 6 months/i }));
    await user.click(screen.getByRole('button', { name: /last 7 days/i }));

    expect(exportBtn).toBeDisabled();
    expect(reportBtn).toBeDisabled();
    expect(apiFetch).toHaveBeenLastCalledWith(
      '/admin/analytics?range=Last+7+Days',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    nextRange.resolve(makeAnalyticsResponse('Last 7 Days', '₹10K', '8'));

    await waitFor(() => {
      expect(exportBtn).toBeEnabled();
      expect(reportBtn).toBeEnabled();
    });

    await user.click(exportBtn);
    expect(exportToCSV).toHaveBeenCalledWith(
      expect.arrayContaining([
        { DateRange: 'Last 7 Days', Section: 'KPI Summary', Label: 'Total Revenue', Value: '₹10K', Detail: 'raw=1000' },
        { DateRange: 'Last 7 Days', Section: 'Monthly Stats', Label: 'Dec', Value: 8, Detail: 'revenueLakhs=0.1' },
        { DateRange: 'Last 7 Days', Section: 'Course Distribution', Label: 'Programming', Value: '100%', Detail: '' },
        { DateRange: 'Last 7 Days', Section: 'Engagement', Label: 'Mon', Value: 3, Detail: 'avgDuration=0' },
        { DateRange: 'Last 7 Days', Section: 'Funnel', Label: 'Signups', Value: 10, Detail: '100%' },
        expect.objectContaining({ DateRange: 'Last 7 Days', Section: 'Cohort Retention', Label: 'Unavailable' }),
      ]),
      ['DateRange', 'Section', 'Label', 'Value', 'Detail'],
      'platform-analytics-report-last-7-days.csv',
    );

    await user.click(reportBtn);
    expect(exportToCSV).toHaveBeenLastCalledWith(
      [
        expect.objectContaining({
          dateRange: 'Last 7 Days',
          totalRevenue: '₹10K',
          totalStudents: '8',
          activeUsers: '4',
          completionRate: '40%',
          monthlyPeriods: 1,
          courseCategories: 1,
          funnelSignups: 10,
          funnelEnrolled: 5,
          funnelCompleted: 2,
          cohortRetentionStatus: 'Unavailable',
        }),
      ],
      [
        'reportDate',
        'dateRange',
        'totalRevenue',
        'totalStudents',
        'activeUsers',
        'completionRate',
        'monthlyPeriods',
        'courseCategories',
        'funnelSignups',
        'funnelEnrolled',
        'funnelCompleted',
        'cohortRetentionStatus',
      ],
      'lms-analytics-summary-report-last-7-days.csv',
    );
  });

  it('aborts and ignores stale out-of-order responses', async () => {
    const user = userEvent.setup();
    const first = createDeferred();
    const second = createDeferred();
    const signals = [];

    apiFetch.mockImplementation((url, options) => {
      signals.push(options.signal);
      return signals.length === 1 ? first.promise : second.promise;
    });

    render(<Analytics />);

    await user.click(screen.getByRole('button', { name: /last 6 months/i }));
    await user.click(screen.getByRole('button', { name: /last 30 days/i }));

    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);

    // Resolve the newer request first
    second.resolve(makeAnalyticsResponse('Last 30 Days', '₹50K', '42'));
    await waitFor(() => {
      expect(screen.getByText('₹50K total')).toBeInTheDocument();
    });

    // Late resolution of the aborted older request must be ignored
    first.resolve(makeAnalyticsResponse('Last 6 Months', '₹9.9L', '999'));
    await waitFor(() => {
      expect(screen.getByText('₹50K total')).toBeInTheDocument();
    });
    expect(screen.queryByText('₹9.9L total')).not.toBeInTheDocument();
  });

  it('shows an error alert with retry and keeps export disabled when API fails', async () => {
    const user = userEvent.setup();
    apiFetch
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(makeAnalyticsResponse('Last 6 Months', '₹20K', '15'));

    render(<Analytics />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Network down');
    expect(screen.getByRole('button', { name: /^export$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /generate report/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('₹20K total')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /^export$/i })).toBeEnabled();
  });
});
