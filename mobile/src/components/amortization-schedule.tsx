import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { generateAmortizationSchedule, formatCurrency } from '@/lib/amortization';

export default function AmortizationSchedule() {
  const theme = useTheme();

  const [principal, setPrincipal] = useState('5000000');
  const [annualRate, setAnnualRate] = useState('8.5');
  const [tenureYears, setTenureYears] = useState('20');

  const p = Number(principal) || 0;
  const r = Number(annualRate) || 8.5;
  const y = Number(tenureYears) || 20;

  const schedule = useMemo(() => generateAmortizationSchedule(p, r, y), [p, r, y]);

  return (
    <ThemedView type="background" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <ThemedText type="title">Amortization Schedule</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Month-by-month breakdown of your loan repayment.
          </ThemedText>
        </View>

        <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Loan Details</ThemedText>

          <TextField
            label="Loan amount (₹)"
            value={principal}
            onChangeText={setPrincipal}
            keyboardType="numeric"
            placeholder="e.g. 50,00,000"
          />
          <View style={styles.twoColumn}>
            <View style={styles.flex1}>
              <TextField
                label="Interest rate (% p.a.)"
                value={annualRate}
                onChangeText={setAnnualRate}
                keyboardType="numeric"
                placeholder="8.5"
              />
            </View>
            <View style={styles.flex1}>
              <TextField
                label="Tenure (years)"
                value={tenureYears}
                onChangeText={setTenureYears}
                keyboardType="numeric"
                placeholder="20"
              />
            </View>
          </View>
        </ThemedView>

        {/* Summary */}
        <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Loan Summary</ThemedText>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {formatCurrency(schedule.monthlyEmi)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Monthly EMI</ThemedText>
            </View>
            <View style={styles.summaryItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {formatCurrency(schedule.totalInterest)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Total interest</ThemedText>
            </View>
            <View style={styles.summaryItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {formatCurrency(schedule.totalAmount)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Total amount</ThemedText>
            </View>
          </View>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {schedule.payoffMonth} months
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Payoff period
              </ThemedText>
            </View>
          </View>
        </ThemedView>

        {/* Schedule table */}
        <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Payment Schedule</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.subtitle}>
            First 12 months shown. Full schedule available on export.
          </ThemedText>

          <View style={styles.tableHeader}>
            <ThemedText type="smallBold" style={{ flex: 1 }}>Month</ThemedText>
            <ThemedText type="smallBold" style={{ flex: 1, textAlign: 'right' }}>Payment</ThemedText>
            <ThemedText type="smallBold" style={{ flex: 1, textAlign: 'right' }}>Principal</ThemedText>
            <ThemedText type="smallBold" style={{ flex: 1, textAlign: 'right' }}>Interest</ThemedText>
            <ThemedText type="smallBold" style={{ flex: 1, textAlign: 'right' }}>Balance</ThemedText>
          </View>

          <FlatList
            data={schedule.entries.slice(0, 12)}
            keyExtractor={(item) => String(item.month)}
            renderItem={({ item }) => (
              <View style={styles.tableRow}>
                <ThemedText type="small" style={{ flex: 1 }}>
                  {item.month}
                </ThemedText>
                <ThemedText type="small" style={{ flex: 1, textAlign: 'right' }}>
                  {formatCurrency(item.payment)}
                </ThemedText>
                <ThemedText type="small" style={{ flex: 1, textAlign: 'right' }}>
                  {formatCurrency(item.principal)}
                </ThemedText>
                <ThemedText type="small" style={{ flex: 1, textAlign: 'right' }}>
                  {formatCurrency(item.interest)}
                </ThemedText>
                <ThemedText type="small" style={{ flex: 1, textAlign: 'right' }}>
                  {formatCurrency(item.balance)}
                </ThemedText>
              </View>
            )}
            ItemSeparatorComponent={() => <View style={styles.tableDivider} />}
            showsVerticalScrollIndicator={false}
          />

          {schedule.entries.length > 12 && (
            <View style={styles.note}>
              <ThemedText type="small" themeColor="textSecondary">
                Showing 12 of {schedule.entries.length} months. Interest front-loaded in early years.
              </ThemedText>
            </View>
          )}
        </ThemedView>

        <PrimaryButton label="Export schedule" onPress={() => {}} />
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    gap: Spacing.three,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  header: {
    gap: Spacing.one,
    marginBottom: Spacing.two,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  twoColumn: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  flex1: {
    flex: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    marginVertical: Spacing.two,
  },
  summaryItem: {
    flex: 1,
    gap: Spacing.one,
  },
  subtitle: {
    marginBottom: Spacing.two,
  },
  tableHeader: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    marginBottom: Spacing.two,
  },
  tableRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.one + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  tableDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
  },
  note: {
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
});
