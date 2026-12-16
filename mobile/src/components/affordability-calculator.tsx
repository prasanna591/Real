import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { SecondaryButton } from '@/components/secondary-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calculateAffordability, type AffordabilityResult } from '@/lib/affordability';
import { formatPrice } from '@/lib/format';

export default function AffordabilityCalculator() {
  const theme = useTheme();

  const [monthlyIncome, setMonthlyIncome] = useState('100000');
  const [monthlyObligations, setMonthlyObligations] = useState('15000');
  const [downPayment, setDownPayment] = useState('500000');
  const [annualInterestRate, setAnnualInterestRate] = useState('8.5');
  const [tenureYears, setTenureYears] = useState('20');

  const result: AffordabilityResult = useMemo(
    () =>
      calculateAffordability({
        monthlyIncome: Number(monthlyIncome) || 0,
        monthlyObligations: Number(monthlyObligations) || 0,
        downPayment: Number(downPayment) || 0,
        annualInterestRate: Number(annualInterestRate) || 8.5,
        tenureYears: Number(tenureYears) || 20,
      }),
    [monthlyIncome, monthlyObligations, downPayment, annualInterestRate, tenureYears],
  );

  return (
    <ThemedView type="background" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <ThemedText type="title">Affordability Calculator</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Find the maximum property price you can afford based on your income.
          </ThemedText>
        </View>

        <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Your Details</ThemedText>

          <TextField
            label="Monthly income (₹)"
            value={monthlyIncome}
            onChangeText={setMonthlyIncome}
            keyboardType="numeric"
            placeholder="e.g. 1,00,000"
          />
          <TextField
            label="Existing monthly obligations (₹)"
            value={monthlyObligations}
            onChangeText={setMonthlyObligations}
            keyboardType="numeric"
            placeholder="Other EMIs, credit cards, etc."
          />
          <TextField
            label="Down payment (₹)"
            value={downPayment}
            onChangeText={setDownPayment}
            keyboardType="numeric"
            placeholder="Upfront payment you can make"
          />

          <View style={styles.twoColumn}>
            <View style={styles.flex1}>
              <TextField
                label="Interest rate (% p.a.)"
                value={annualInterestRate}
                onChangeText={setAnnualInterestRate}
                keyboardType="numeric"
                placeholder="8.5"
              />
            </View>
            <View style={styles.flex1}>
              <TextField
                label="Loan tenure (years)"
                value={tenureYears}
                onChangeText={setTenureYears}
                keyboardType="numeric"
                placeholder="20"
              />
            </View>
          </View>
        </ThemedView>

        {/* Results */}
        <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Maximum Affordable Property</ThemedText>

          <View style={styles.metricRow}>
            <View style={styles.metricItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {formatPrice(result.maxPropertyValue)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Max property value
              </ThemedText>
            </View>
            <View style={styles.metricItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {formatPrice(result.maxLoanAmount)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Max loan amount
              </ThemedText>
            </View>
            <View style={styles.metricItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {formatPrice(result.monthlyEMI)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Monthly EMI
              </ThemedText>
            </View>
          </View>

          <View style={styles.metricRow}>
            <View style={styles.metricItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {formatPrice(result.monthlyHousingExpense)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Total housing expense
              </ThemedText>
            </View>
            <View style={styles.metricItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {result.housingExpenseRatio.toFixed(1)}%
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Housing / income
              </ThemedText>
            </View>
            <View style={styles.metricItem}>
              <ThemedText type="subtitle" style={{ color: theme.primary }}>
                {result.totalDebtRatio.toFixed(1)}%
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Total debt / income
              </ThemedText>
            </View>
          </View>

          <View style={styles.metricItem}>
            <ThemedText type="smallBold">Upfront cost (down payment + ~2% closing)</ThemedText>
            <ThemedText type="subtitle" style={{ color: theme.primary }}>
              {formatPrice(result.totalUpfrontCost)}
            </ThemedText>
          </View>

          {result.warnings.length > 0 && (
            <View>
              {result.warnings.map((w, i) => (
                <ThemedView
                  key={i}
                  type="backgroundElement"
                  style={[styles.warningCard, { borderColor: theme.warning }]}
                >
                  <ThemedText type="small" style={{ color: theme.warning }}>
                    ⚠ {w}
                  </ThemedText>
                </ThemedView>
              ))}
            </View>
          )}

          <View style={styles.guidance}>
            <ThemedText type="smallBold">Guidelines used:</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              • Housing expense ≤ 28% of gross monthly income
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              • Total debt (incl. housing) ≤ 36% of gross monthly income
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              • Property tax 1% + insurance 0.5% + maintenance 1% of value annually
            </ThemedText>
          </View>
        </ThemedView>

        <PrimaryButton
          label="Save calculation"
          onPress={() => {}}
          disabled={!result.affordable}
        />
        <SecondaryButton label="Clear all" onPress={() => {}} />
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
  metricRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    marginVertical: Spacing.two,
  },
  metricItem: {
    flex: 1,
    gap: Spacing.one,
  },
  warningCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.three,
    gap: Spacing.one,
    marginBottom: Spacing.two,
  },
  guidance: {
    gap: Spacing.one,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    paddingTop: Spacing.three,
    marginTop: Spacing.three,
  },
});
