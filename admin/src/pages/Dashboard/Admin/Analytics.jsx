import { useState, useEffect, useCallback } from 'react';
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

const Analytics = () => {
  const [dateRange, setDateRange] = useState('Last 6 Months');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const now = new Date();
      const endDate = new Date(now);
      endDate.setHours(23, 59, 59, 999);
      const startDate = new Date(now);
      switch (dateRange) {
        case 'Today':
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'Last 7 Days':
          startDate.setDate(startDate.getDate() - 6);
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'Last 30 Days':
          startDate.setDate(startDate.getDate() - 29);
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'Last 6 Months':
          startDate.setDate(1);
          startDate.setMonth(startDate.getMonth() - 5);
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'All Time':
          startDate.setTime(0);
          break;
        default:
          startDate.setDate(1);
          startDate.setMonth(startDate.getMonth() - 5);
          startDate.setHours(0, 0, 0, 0);
      }
      const params = new URLSearchParams({
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        range: dateRange,
      });
      const response = await apiFetch(`/admin/analytics?${params.toString()}`);
      setAnalyticsData(response.data || null);
      setFetchError('');
    } catch (err) {
      console.error('Analytics fetch failed:', err);
      setAnalyticsData(null);
      setFetchError(err.message || 'Unable to load analytics. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

  const kpi = analyticsData?.kpiSummary || (fetchError ? { revenue: { value: '—' }, students: { value: '—' }, activeUsers: { value: '—' }, completionRate: { value: '—' } } : null);
  const heroStats = {
    revenueGrowth: kpi ? `${kpi.revenue.value} total` : 'Loading...',
    studentGrowth: kpi ? `${kpi.students.value} students` : 'Loading...'
  };

  const handleExport = () => {
    if (!analyticsData) return;
    const rows = [];
    const append = (section, value) => {
      const flatten = (item, path = '') => {
        if (Array.isArray(item)) {
          item.forEach((entry, index) => flatten(entry, path ? `${path}[${index + 1}]` : String(index + 1)));
        } else if (item && typeof item === 'object') {
          Object.entries(item).forEach(([key, entry]) => flatten(entry, path ? `${path}.${key}` : key));
        } else {
          rows.push({ section, field: path, value: item ?? '' });
        }
      };
      flatten(value);
    };
    Object.entries(analyticsData).forEach(([section, value]) => append(section, value));
    exportToCSV(rows, ['section', 'field', 'value'], `platform-analytics-${dateRange.toLowerCase().replaceAll(' ', '-')}.csv`);
  };

  const handleGenerateReport = () => handleExport();

  return (
    <div className="space-y-6 md:space-y-8 animate-fade-in relative z-10 pb-16 min-h-full rounded-2xl p-4 md:p-6 border border-border shadow-sm bg-card/60 backdrop-blur-xl font-body">
      <AnalyticsHero
        revenueGrowth={heroStats.revenueGrowth}
        studentGrowth={heroStats.studentGrowth}
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        onExport={handleExport}
        onGenerateReport={handleGenerateReport}
      />

      {fetchError && (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600">
          Analytics could not be loaded: {fetchError}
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
        <LearnerSatisfactionTrendsCard satisfactionData={analyticsData?.satisfactionData || (fetchError ? { daily: [], weekly: [], monthly: [], quarterly: [] } : undefined)} isLoading={loading} />
      </div>
    </div>
  );
};

export default Analytics;
