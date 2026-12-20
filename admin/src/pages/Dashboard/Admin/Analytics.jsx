import { useState, useEffect, useRef } from 'react';
import { exportToCSV } from '../../../utils/export';
import AnalyticsHero from '../../../components/admin/analytics/AnalyticsHero';
import AnalyticsKpiRow from '../../../components/admin/analytics/AnalyticsKpiRow';
import RevenueTrendChart from '../../../components/admin/analytics/RevenueTrendChart';
import StudentGrowthChart from '../../../components/admin/analytics/StudentGrowthChart';
import CourseDistributionChart from '../../../components/admin/analytics/CourseDistributionChart';
import EngagementMetricsChart from '../../../components/admin/analytics/EngagementMetricsChart';
import FunnelAnalytics from '../../../components/admin/analytics/FunnelAnalytics';
import CohortRetention from '../../../components/admin/analytics/CohortRetention';
import EngagementOverview from '../../../components/admin/analytics/EngagementOverview';
import LearnerSatisfactionTrendsCard from '../../../components/admin/analytics/LearnerSatisfactionTrendsCard';
import { apiFetch } from '../../../api/config';

const toRangeSlug = (range) =>
  String(range || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'range';

const buildAnalyticsExportRows = (analyticsData, loadedRange) => {
  const rows = [];
  const kpi = analyticsData?.kpiSummary;
  if (kpi) {
    rows.push(
      { DateRange: loadedRange, Section: 'KPI Summary', Label: 'Total Revenue', Value: kpi.revenue.value, Detail: `raw=${kpi.revenue.raw ?? ''}` },
      { DateRange: loadedRange, Section: 'KPI Summary', Label: 'Total Students', Value: kpi.students.value, Detail: `raw=${kpi.students.raw ?? ''}` },
      { DateRange: loadedRange, Section: 'KPI Summary', Label: 'Active Users', Value: kpi.activeUsers.value, Detail: `raw=${kpi.activeUsers.raw ?? ''}` },
      { DateRange: loadedRange, Section: 'KPI Summary', Label: 'Completion Rate', Value: kpi.completionRate.value, Detail: `raw=${kpi.completionRate.raw ?? ''}` },
    );
  }
  for (const item of analyticsData?.monthlyStats || []) {
    rows.push({
      DateRange: loadedRange,
      Section: 'Monthly Stats',
      Label: item.name,
      Value: item.students,
      Detail: `revenueLakhs=${item.revenue}`,
    });
  }
  for (const item of analyticsData?.courseDistribution || []) {
    rows.push({
      DateRange: loadedRange,
      Section: 'Course Distribution',
      Label: item.name,
      Value: `${item.value}%`,
      Detail: '',
    });
  }
  for (const item of analyticsData?.engagementData || []) {
    rows.push({
      DateRange: loadedRange,
      Section: 'Engagement',
      Label: item.name,
      Value: item.sessions,
      Detail: `avgDuration=${item.avgDuration ?? 0}`,
    });
  }
  for (const stage of analyticsData?.funnelStages || []) {
    rows.push({
      DateRange: loadedRange,
      Section: 'Funnel',
      Label: stage.stage,
      Value: stage.count,
      Detail: `${stage.pct}%`,
    });
  }
  if (analyticsData?.cohortRetention) {
    rows.push({
      DateRange: loadedRange,
      Section: 'Cohort Retention',
      Label: analyticsData.cohortRetention.available === false ? 'Unavailable' : 'Cohorts',
      Value: analyticsData.cohortRetention.cohorts?.length || 0,
      Detail: analyticsData.cohortRetention.reason || '',
    });
  }
  return rows;
};

const Analytics = () => {
  const [dateRange, setDateRange] = useState('Last 6 Months');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadedRange, setLoadedRange] = useState(null);
  const [errorState, setErrorState] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const requestIdRef = useRef(0);

  const activeError =
    errorState &&
    errorState.range === dateRange &&
    errorState.retryCount === retryCount
      ? errorState.message
      : null;

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    const requestedRange = dateRange;
    const requestedAttempt = retryCount;
    const params = new URLSearchParams({ range: requestedRange });

    apiFetch(`/admin/analytics?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted || requestIdRef.current !== requestId) {
          return;
        }
        setAnalyticsData(data.data);
        setLoadedRange(requestedRange);
        setErrorState(null);
      })
      .catch((err) => {
        if (
          err?.name === 'AbortError' ||
          controller.signal.aborted ||
          requestIdRef.current !== requestId
        ) {
          return;
        }
        console.error('Analytics fetch failed:', err);
        setAnalyticsData(null);
        setLoadedRange(null);
        setErrorState({
          range: requestedRange,
          retryCount: requestedAttempt,
          message: err?.message || 'Failed to load analytics data.',
        });
      });

    return () => {
      controller.abort();
    };
  }, [dateRange, retryCount]);

  const kpi = analyticsData?.kpiSummary;
  const isRangeSynced =
    Boolean(analyticsData) && loadedRange === dateRange && !activeError;
  const loading = !isRangeSynced && !activeError;
  const canExport = isRangeSynced && Boolean(kpi);
  const error = activeError;
  const heroStats = {
    revenueGrowth:
      isRangeSynced && kpi
        ? `${kpi.revenue.value} total`
        : error
          ? 'Unavailable'
          : 'Loading...',
    studentGrowth:
      isRangeSynced && kpi
        ? `${kpi.students.value} students`
        : error
          ? 'Unavailable'
          : 'Loading...',
  };

  const handleExport = () => {
    if (!canExport) return;
    const rangeSlug = toRangeSlug(loadedRange);
    exportToCSV(
      buildAnalyticsExportRows(analyticsData, loadedRange),
      ['DateRange', 'Section', 'Label', 'Value', 'Detail'],
      `platform-analytics-report-${rangeSlug}.csv`
    );
  };

  const handleGenerateReport = () => {
    if (!canExport) return;
    const rangeSlug = toRangeSlug(loadedRange);
    const funnelMap = Object.fromEntries(
      (analyticsData?.funnelStages || []).map((s) => [s.stage, s.count])
    );
    exportToCSV(
      [
        {
          reportDate: new Date().toISOString().split('T')[0],
          dateRange: loadedRange,
          totalRevenue: kpi.revenue.value,
          totalStudents: kpi.students.value,
          activeUsers: kpi.activeUsers.value,
          completionRate: kpi.completionRate.value,
          monthlyPeriods: analyticsData?.monthlyStats?.length ?? 0,
          courseCategories: analyticsData?.courseDistribution?.length ?? 0,
          funnelSignups: funnelMap.Signups ?? 0,
          funnelEnrolled: funnelMap.Enrolled ?? 0,
          funnelCompleted: funnelMap.Completed ?? 0,
          cohortRetentionStatus:
            analyticsData?.cohortRetention?.available === false
              ? 'Unavailable'
              : 'Available',
        },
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
      `lms-analytics-summary-report-${rangeSlug}.csv`
    );
  };

  return (
    <div className="space-y-6 md:space-y-8 animate-fade-in relative z-10 pb-16 min-h-full rounded-2xl p-4 md:p-6 border border-border shadow-sm bg-card/60 backdrop-blur-xl font-body">
      <AnalyticsHero
        revenueGrowth={heroStats.revenueGrowth}
        studentGrowth={heroStats.studentGrowth}
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        onExport={handleExport}
        onGenerateReport={handleGenerateReport}
        exportDisabled={!canExport}
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-4 text-sm"
        >
          <span className="admin-text-primary">{error}</span>
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="px-3 py-1.5 rounded-lg font-semibold border border-red-500/40 hover:bg-red-500/20 admin-text-primary transition-colors shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <AnalyticsKpiRow kpiData={kpi} loading={loading} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RevenueTrendChart data={analyticsData?.monthlyStats} loading={loading} />
        <StudentGrowthChart data={analyticsData?.monthlyStats} loading={loading} />
        <CourseDistributionChart data={analyticsData?.courseDistribution} loading={loading} />
        <EngagementMetricsChart data={analyticsData?.engagementData} loading={loading} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <FunnelAnalytics data={analyticsData?.funnelStages} loading={loading} />
        <CohortRetention data={analyticsData?.cohortRetention} loading={loading} />
      </div>

      <EngagementOverview metrics={analyticsData?.engagementOverview} loading={loading} />

      <div className="grid grid-cols-1">
        <LearnerSatisfactionTrendsCard satisfactionData={analyticsData?.satisfactionData} isLoading={loading} />
      </div>
    </div>
  );
};

export default Analytics;
