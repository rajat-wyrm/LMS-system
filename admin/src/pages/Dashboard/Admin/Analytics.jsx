import { useState, useEffect, useCallback, useRef } from 'react';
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

export function buildAnalyticsQuery(dateRange, now = new Date()) {
  if (!dateRange || dateRange === 'All Time') return '';
  const end = new Date(now);
  const start = new Date(now);

  switch (dateRange) {
    case 'Today':
      start.setHours(0, 0, 0, 0);
      break;
    case 'Last 7 Days':
      start.setDate(start.getDate() - 7);
      break;
    case 'Last 30 Days':
      start.setDate(start.getDate() - 30);
      break;
    case 'Last 6 Months':
      start.setMonth(start.getMonth() - 6);
      break;
    default:
      return '';
  }

  return `?startDate=${encodeURIComponent(start.toISOString())}&endDate=${encodeURIComponent(end.toISOString())}`;
}

function toRangeSlug(dateRange) {
  return String(dateRange || 'all-time')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const Analytics = () => {
  const [dateRange, setDateRange] = useState('Last 6 Months');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadedRange, setLoadedRange] = useState(null);
  const [loading, setLoading] = useState(true);
  const requestIdRef = useRef(0);
  const abortControllerRef = useRef(null);

  const fetchAnalytics = useCallback(async (targetRange) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++requestIdRef.current;

    setLoading(true);
    try {
      const query = buildAnalyticsQuery(targetRange);
      const data = await apiFetch(`/admin/analytics${query}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || requestId !== requestIdRef.current) {
        return;
      }
      setAnalyticsData(data.data);
      setLoadedRange(targetRange);
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || requestId !== requestIdRef.current) {
        return;
      }
      console.error('Analytics fetch failed:', err);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchAnalytics(dateRange);
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [dateRange, fetchAnalytics]);

  const isDataFresh = Boolean(analyticsData) && !loading && loadedRange === dateRange;
  const exportDisabled = !isDataFresh;
  const kpi = analyticsData?.kpiSummary;
  const heroStats = {
    revenueGrowth: isDataFresh && kpi ? `${kpi.revenue.value} total` : 'Loading...',
    studentGrowth: isDataFresh && kpi ? `${kpi.students.value} students` : 'Loading...'
  };

  const handleExport = () => {
    if (exportDisabled || !kpi) return;
    const slug = toRangeSlug(loadedRange);
    exportToCSV(
      [
        { Metric: 'Total Revenue', Value: kpi.revenue.value },
        { Metric: 'Total Students', Value: kpi.students.value },
        { Metric: 'Active Users', Value: kpi.activeUsers.value },
        { Metric: 'Completion Rate', Value: kpi.completionRate.value },
      ],
      ['Metric', 'Value'],
      `platform-analytics-${slug}-report.csv`
    );
  };

  const handleGenerateReport = () => {
    if (exportDisabled || !analyticsData || !kpi) return;
    const slug = toRangeSlug(loadedRange);
    exportToCSV(
      [{
        reportDate: new Date().toISOString().split('T')[0],
        dateRange: loadedRange,
        revenue: kpi.revenue.value,
        students: kpi.students.value,
        activeUsers: kpi.activeUsers.value,
        completionRate: kpi.completionRate.value,
      }],
      ['reportDate', 'dateRange', 'revenue', 'students', 'activeUsers', 'completionRate'],
      `lms-analytics-summary-${slug}-report.csv`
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
        exportDisabled={exportDisabled}
      />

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
