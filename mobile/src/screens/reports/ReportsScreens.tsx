import React, {useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {
  ArrowLeft,
  BarChart3,
  Download,
  FileSpreadsheet,
  PieChart,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react-native';
import RNFS from 'react-native-fs';
import Share from 'react-native-share';
import {ReportApi} from '../../api';
import {errorMessage, getAuthToken} from '../../api/client';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useReportSummary, useReportCategories, useReportDaily, useReportMembers} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {BarChart, DonutChart, Legend, LineChart} from '../../components/charts';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  ProgressBar,
  SectionHeader,
  Skeleton,
  Txt,
} from '../../components/ui';
import {formatMoney, clampPercent} from '../../utils/money';

function useReportData() {
  const summary = useReportSummary();
  const categories = useReportCategories();
  const daily = useReportDaily();
  const members = useReportMembers();
  return {summary, categories, daily, members};
}

function SummaryHero({currency}: {currency: string}) {
  const summary = useReportSummary();
  const {colors} = useTheme();
  const data = summary.data;
  if (!data) {
    return <Skeleton height={180} />;
  }
  return (
    <Card style={{backgroundColor: colors.primary, borderColor: colors.primary}}>
      <Txt variant="caption" color="rgba(255,255,255,0.7)">Net group spend</Txt>
      <Txt variant="hero" color="#FFFFFF" style={{marginTop: 2}}>{formatMoney(data.net_spend_minor, currency)}</Txt>
      <View style={{flexDirection: 'row', marginTop: 8, gap: 8}}>
        <Badge label={`${data.expense_count} expenses`} color="#FFFFFF" backgroundColor="rgba(255,255,255,0.16)" />
        <Badge label={`${data.days} days`} color="#FFFFFF" backgroundColor="rgba(255,255,255,0.16)" />
      </View>
      <View style={{flexDirection: 'row', marginTop: 18, gap: 14}}>
        <View style={{flex: 1}}>
          <Txt variant="caption" color="rgba(255,255,255,0.7)">Per day</Txt>
          <Txt variant="small" color="#FFFFFF" style={{fontFamily: fonts.medium, marginTop: 2}}>{formatMoney(data.average_per_day_minor, currency)}</Txt>
        </View>
        <View style={{flex: 1}}>
          <Txt variant="caption" color="rgba(255,255,255,0.7)">Per member</Txt>
          <Txt variant="small" color="#FFFFFF" style={{fontFamily: fonts.medium, marginTop: 2}}>{formatMoney(data.average_per_member_minor, currency)}</Txt>
        </View>
        <View style={{flex: 1}}>
          <Txt variant="caption" color="rgba(255,255,255,0.7)">Settled</Txt>
          <Txt variant="small" color="#FFFFFF" style={{fontFamily: fonts.medium, marginTop: 2}}>{formatMoney(data.settled_minor, currency)}</Txt>
        </View>
      </View>
    </Card>
  );
}

export function ReportsScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Reports'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const {summary: summaryQuery, categories: categoriesQuery, daily: dailyQuery, members: membersQuery} = useReportData();
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const currency = summaryQuery.data?.currency ?? trip?.currency ?? 'INR';
  const summary = summaryQuery.data;

  const categoryData = useMemo(
    () =>
      (summary?.by_category ?? []).slice(0, 6).map(row => ({
        label: row.name,
        value: row.net_minor,
        color: row.color,
      })),
    [summary],
  );

  const memberData = useMemo(() => {
    const members = summary?.balances?.members ?? [];
    return [...members].sort((a, b) => b.share_minor - a.share_minor).slice(0, 8);
  }, [summary]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([summaryQuery.refetch(), categoriesQuery.refetch(), dailyQuery.refetch(), membersQuery.refetch()]);
    setRefreshing(false);
  };

  const exportFile = async (kind: 'csv' | 'pdf') => {
    const token = getAuthToken();
    if (!token || !trip) {
      return;
    }
    setExporting(kind);
    try {
      const url = kind === 'csv' ? ReportApi.csvUrl(trip.id) : ReportApi.pdfUrl(trip.id);
      const path = `${RNFS.CachesDirectoryPath}/goasplit-${trip.id}-report.${kind}`;
      const result = await RNFS.downloadFile({
        fromUrl: url,
        toFile: path,
        headers: {Authorization: `Bearer ${token}`, Accept: kind === 'csv' ? 'text/csv' : 'application/pdf'},
      }).promise;
      if (result.statusCode >= 400) {
        throw new Error('Export failed');
      }
      await Share.open({
        url: `file://${path}`,
        type: kind === 'csv' ? 'text/csv' : 'application/pdf',
        filename: `goasplit-report.${kind}`,
        failOnCancel: false,
      });
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setExporting(null);
    }
  };

  if (summaryQuery.isLoading && !summary) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
        <View style={{padding: 16}}><Skeleton height={260} /></View>
      </SafeAreaView>
    );
  }

  if (!summary) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
        <Header title="Reports" onBack={() => navigation.goBack()} />
        <EmptyState icon={BarChart3} title="No report data" description="Add expenses to unlock reports." />
      </SafeAreaView>
    );
  }

  const topCategories = summary.by_category.slice(0, 5);

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <Header
        title="Reports"
        onBack={() => navigation.goBack()}
        right={
          <Pressable onPress={() => navigation.navigate('Analytics')} style={{paddingHorizontal: 8}}>
            <PieChart size={20} color={colors.text} />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 60}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
        <SummaryHero currency={currency} />

        <Card style={{marginTop: 12}}>
          <SectionHeader title="Spending trend" subtitle="Daily group spend" />
          <LineChart
            values={(dailyQuery.data?.days ?? []).map(day => day.spend_minor / 100)}
            height={150}
            color={colors.primary}
          />
          {summary.average_per_day_minor > 0 ? (
            <Txt variant="caption" color={colors.muted} style={{marginTop: 6}}>
              Average {formatMoney(summary.average_per_day_minor, currency)} per day across {summary.days} days.
            </Txt>
          ) : null}
        </Card>

        <Card style={{marginTop: 12}}>
          <SectionHeader title="Where it went" subtitle="Top categories" />
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <DonutChart
              data={categoryData.length ? categoryData : [{label: 'None', value: 1, color: colors.surfaceAlt}]}
              size={132}
              centerTitle={formatMoney(summary.net_spend_minor, currency)}
              centerSubtitle="net spend"
            />
            <View style={{flex: 1, marginLeft: 16, gap: 9}}>
              {topCategories.map(row => (
                <View key={`${row.category_id}-${row.name}`}>
                  <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                    <View style={{flexDirection: 'row', alignItems: 'center', flex: 1}}>
                      <View style={[styles.dot, {backgroundColor: row.color}]} />
                      <Txt variant="caption" color={colors.textSoft} numberOfLines={1} style={{flex: 1}}>{row.name}</Txt>
                    </View>
                    <Txt variant="caption" style={{fontFamily: fonts.medium}}>{row.percent}%</Txt>
                  </View>
                  <ProgressBar value={clampPercent(row.percent)} color={row.color} height={4} />
                </View>
              ))}
              {topCategories.length === 0 ? <Txt variant="caption" color={colors.muted}>No categorised spend yet.</Txt> : null}
            </View>
          </View>
        </Card>

        <Card style={{marginTop: 12}}>
          <SectionHeader title="Who spent it" subtitle="Share of group spend" />
          {memberData.length === 0 ? (
            <Txt variant="caption" color={colors.muted}>No member data yet.</Txt>
          ) : (
            memberData.map(member => (
              <View key={member.member_id} style={{flexDirection: 'row', alignItems: 'center', marginBottom: 11}}>
                <Avatar name={member.display_name} url={member.avatar_url} size={32} />
                <View style={{flex: 1, marginLeft: 10}}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                    <Txt variant="caption" style={{fontFamily: fonts.medium}}>{member.display_name}</Txt>
                    <Txt variant="caption" color={colors.muted}>{formatMoney(member.share_minor, currency)}</Txt>
                  </View>
                  <View style={{marginTop: 4}}>
                    <ProgressBar
                      value={summary.net_spend_minor ? clampPercent((member.share_minor / summary.net_spend_minor) * 100) : 0}
                      height={5}
                    />
                  </View>
                </View>
              </View>
            ))
          )}
        </Card>

        <Card style={{marginTop: 12}}>
          <SectionHeader title="Payment methods" subtitle="How the group paid" />
          {summary.by_payment_method.length === 0 ? (
            <Txt variant="caption" color={colors.muted}>No payments recorded.</Txt>
          ) : (
            summary.by_payment_method.map(method => {
              const total = summary.by_payment_method.reduce((sum, row) => sum + row.amount_minor, 0);
              return (
                <View key={method.method} style={{marginBottom: 10}}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4}}>
                    <Txt variant="caption" color={colors.textSoft} style={{textTransform: 'capitalize'}}>{method.method.replace(/_/g, ' ')}</Txt>
                    <Txt variant="caption" color={colors.muted}>{formatMoney(method.amount_minor, currency)} · {method.count}</Txt>
                  </View>
                  <ProgressBar value={total ? clampPercent((method.amount_minor / total) * 100) : 0} height={5} color={colors.secondary} />
                </View>
              );
            })
          )}
        </Card>

        {summary.largest_expense ? (
          <Pressable onPress={() => navigation.navigate('ExpenseDetail', {expenseId: summary.largest_expense!.id})}>
            <Card style={{marginTop: 12}}>
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                <View style={[styles.iconWrap, {backgroundColor: colors.secondarySoft}]}>
                  <TrendingUp size={18} color={colors.secondary} />
                </View>
                <View style={{flex: 1, marginLeft: 10}}>
                  <Txt variant="caption" color={colors.muted}>Largest expense</Txt>
                  <Txt variant="small" style={{fontFamily: fonts.medium, marginTop: 1}} numberOfLines={1}>
                    {summary.largest_expense.title}
                  </Txt>
                </View>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>
                  {formatMoney(summary.largest_expense.base_amount_minor, currency)}
                </Txt>
              </View>
            </Card>
          </Pressable>
        ) : null}

        <SectionHeader title="Export" subtitle="Share a clean record of the trip" />
        <View style={{flexDirection: 'row', gap: 8}}>
          <Button
            title="CSV"
            icon={FileSpreadsheet}
            variant="soft"
            onPress={() => exportFile('csv')}
            loading={exporting === 'csv'}
            style={{flex: 1}}
          />
          <Button
            title="PDF"
            icon={Download}
            variant="soft"
            onPress={() => exportFile('pdf')}
            loading={exporting === 'pdf'}
            style={{flex: 1}}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function AnalyticsScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Analytics'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {summary: summaryQuery, dailyQuery, categoriesQuery} = useReportData();
  const [refreshing, setRefreshing] = useState(false);
  const currency = summaryQuery.data?.currency ?? trip?.currency ?? 'INR';
  const summary = summaryQuery.data;
  const categories = summary?.by_category ?? [];

  if (!summary) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
        <Header title="Analytics" onBack={() => navigation.goBack()} />
        <View style={{padding: 16}}><Skeleton height={220} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <Header title="Analytics" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 50}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([summaryQuery.refetch(), dailyQuery.refetch(), categoriesQuery.refetch()]);
              setRefreshing(false);
            }}
            tintColor={colors.primary}
          />
        }>
        <View style={{flexDirection: 'row', gap: 10}}>
          <Card style={{flex: 1}}>
            <Receipt size={18} color={colors.primary} />
            <Txt variant="h2" style={{marginTop: 8}}>{summary.expense_count}</Txt>
            <Txt variant="caption" color={colors.muted}>Expenses</Txt>
          </Card>
          <Card style={{flex: 1}}>
            <Users size={18} color={colors.secondary} />
            <Txt variant="h2" style={{marginTop: 8}}>{summary.active_members}</Txt>
            <Txt variant="caption" color={colors.muted}>Active members</Txt>
          </Card>
          <Card style={{flex: 1}}>
            <Wallet size={18} color={colors.success} />
            <Txt variant="h2" style={{marginTop: 8}}>{summary.days}</Txt>
            <Txt variant="caption" color={colors.muted}>Trip days</Txt>
          </Card>
        </View>

        <Card style={{marginTop: 12}}>
          <SectionHeader title="Daily spend" subtitle="Net of refunds" />
          <BarChart
            data={(dailyQuery.data?.days ?? []).map(day => ({
              label: day.date.slice(8),
              value: day.spend_minor / 100,
              highlight: day.over_budget,
            }))}
            height={130}
          />
        </Card>

        <Card style={{marginTop: 12}}>
          <SectionHeader title="Category mix" subtitle="Share of net spend" />
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <DonutChart
              data={categories.slice(0, 7).map(row => ({label: row.name, value: row.net_minor, color: row.color}))}
              size={140}
              centerTitle={`${categories.length}`}
              centerSubtitle="categories"
            />
            <View style={{flex: 1, marginLeft: 12}}>
              <Legend
                data={categories.slice(0, 5).map(row => ({
                  label: row.name,
                  value: `${row.percent}%`,
                  color: row.color,
                }))}
              />
            </View>
          </View>
        </Card>

        <Card style={{marginTop: 12}}>
          <SectionHeader title="Monthly net" subtitle="Across the trip" />
          {(summary.by_month ?? []).length === 0 ? (
            <Txt variant="caption" color={colors.muted}>Nothing recorded yet.</Txt>
          ) : (
            (summary.by_month ?? []).map(month => (
              <View key={month.month} style={{marginBottom: 10}}>
                <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                  <Txt variant="caption" color={colors.textSoft}>{month.month}</Txt>
                  <Txt variant="caption" style={{fontFamily: fonts.medium}}>{formatMoney(month.net_minor, currency)}</Txt>
                </View>
              </View>
            ))
          )}
        </Card>

        <Card style={{marginTop: 12}}>
          <SectionHeader title="Category detail" />
          {categories.map(row => (
            <View key={`${row.category_id}-${row.name}`} style={{flexDirection: 'row', paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border}}>
              <View style={[styles.dot, {backgroundColor: row.color, marginTop: 5}]} />
              <View style={{flex: 1}}>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{row.name}</Txt>
                <Txt variant="caption" color={colors.muted}>{row.count} expenses · {row.percent}%</Txt>
              </View>
              <Txt variant="small" style={{fontFamily: fonts.medium}}>{formatMoney(row.net_minor, currency)}</Txt>
            </View>
          ))}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

export function TripSummaryScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'TripSummary'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const summaryQuery = useReportSummary();
  const currency = summaryQuery.data?.currency ?? trip?.currency ?? 'INR';
  const summary = summaryQuery.data;

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <Header title="Trip summary" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 50}}>
        {!summary ? (
          <Skeleton height={180} />
        ) : (
          <>
            <Card>
              <Txt variant="caption" color={colors.muted}>Total trip cost</Txt>
              <Txt variant="hero" style={{marginTop: 2}}>{formatMoney(summary.combined_spend_minor, currency)}</Txt>
              <Txt variant="caption" color={colors.muted} style={{marginTop: 4}}>
                Group {formatMoney(summary.net_spend_minor, currency)} + personal {formatMoney(summary.personal_spend_minor, currency)}
              </Txt>
              <View style={{flexDirection: 'row', marginTop: 16, gap: 12}}>
                <View style={{flex: 1}}>
                  <Txt variant="caption" color={colors.muted}>Per day</Txt>
                  <Txt variant="small" style={{fontFamily: fonts.medium, marginTop: 2}}>{formatMoney(summary.average_per_day_minor, currency)}</Txt>
                </View>
                <View style={{flex: 1}}>
                  <Txt variant="caption" color={colors.muted}>Per member</Txt>
                  <Txt variant="small" style={{fontFamily: fonts.medium, marginTop: 2}}>{formatMoney(summary.average_per_member_minor, currency)}</Txt>
                </View>
                <View style={{flex: 1}}>
                  <Txt variant="caption" color={colors.muted}>Settled</Txt>
                  <Txt variant="small" style={{fontFamily: fonts.medium, marginTop: 2}}>{formatMoney(summary.settled_minor, currency)}</Txt>
                </View>
              </View>
            </Card>

            <SectionHeader title="Highlights" />
            <Card style={{marginBottom: 8}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                <Txt variant="small" color={colors.textSoft}>Expenses recorded</Txt>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{summary.expense_count}</Txt>
              </View>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 9}}>
                <Txt variant="small" color={colors.textSoft}>Refunded</Txt>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{formatMoney(summary.refunded_minor, currency)}</Txt>
              </View>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 9}}>
                <Txt variant="small" color={colors.textSoft}>Active members</Txt>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{summary.active_members}</Txt>
              </View>
            </Card>

            <Button title="Open full reports" onPress={() => navigation.navigate('Reports')} style={{marginTop: 14}} />

            <SectionHeader title="Category breakdown" />
            {summary.by_category.slice(0, 6).map(row => (
              <View key={`${row.category_id}-${row.name}`} style={{flexDirection: 'row', alignItems: 'center', paddingVertical: 10}}>
                <View style={[styles.dot, {backgroundColor: row.color}]} />
                <Txt variant="small" style={{flex: 1}}>{row.name}</Txt>
                <Txt variant="caption" color={colors.muted} style={{marginRight: 8}}>{row.percent}%</Txt>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{formatMoney(row.net_minor, currency)}</Txt>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Header({title, onBack, right}: {title: string; onBack: () => void; right?: React.ReactNode}) {
  const {colors} = useTheme();
  return (
    <View style={styles.header}>
      <IconButton onPress={onBack}>
        <ArrowLeft size={20} color={colors.text} />
      </IconButton>
      <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>{title}</Txt>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  dot: {width: 9, height: 9, borderRadius: 5, marginRight: 8},
  iconWrap: {width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center'},
});
