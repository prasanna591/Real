import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { SecondaryButton } from '@/components/secondary-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatPrice } from '@/lib/format';
import { listProjects } from '@/services/api';
import {
  compareProjects,
  getComparisonBadge,
  getPropertyTypeLabel,
} from '@/lib/comparison';
import type { Project } from '@/types/api';

export default function PropertyComparison() {
  const theme = useTheme();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await listProjects({ status: 'active' });
      setProjects(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void loadProjects(), 0);
    return () => clearTimeout(t);
  }, [loadProjects]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.locality.toLowerCase().includes(q),
    );
  }, [projects, searchQuery]);

  const isSelected = (id: number) => selectedIds.has(id);
  const toggleSelection = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedProjects = projects.filter((p) => selectedIds.has(p.id));

  const comparison = useMemo(
    () => (selectedProjects.length >= 2 ? compareProjects(selectedProjects) : null),
    [selectedProjects],
  );

  const MAX_SELECTIONS = 4;

  return (
    <ThemedView type="background" style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <ThemedText type="title">Compare Properties</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Select 2–4 properties to compare side by side.
          </ThemedText>
        </View>

        {error && (
          <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.danger }]}>
            <ThemedText type="small" style={{ color: theme.danger }}>
              {error}
            </ThemedText>
          </ThemedView>
        )}

        {/* Selection list */}
        <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Select Projects ({selectedIds.size}/${MAX_SELECTIONS})</ThemedText>

          <TextField
            label="Search projects"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by name, city, or locality"
            autoCapitalize="none"
          />

          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ThemedText type="small" themeColor="textSecondary">
                Loading projects…
              </ThemedText>
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.emptyContainer}>
              <ThemedText type="small" themeColor="textSecondary">
                No projects match your search.
              </ThemedText>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => {
                const sel = isSelected(item.id);
                const startingPrice = item.starting_price ? Number(item.starting_price) : 0;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => {
                      if (selectedIds.size >= MAX_SELECTIONS && !sel) return;
                      toggleSelection(item.id);
                    }}
                    style={[
                      styles.projectRow,
                      sel && { backgroundColor: theme.primarySoft, borderColor: theme.primary },
                    ]}>
                    <View style={styles.projectInfo}>
                      <ThemedText type="smallBold">{item.name}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                        {[item.locality, item.city].filter(Boolean).join(', ')}
                      </ThemedText>
                      <View style={styles.projectMeta}>
                        <ThemedText type="small" themeColor="textSecondary">
                          {getPropertyTypeLabel(item.property_type)}
                        </ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {formatPrice(startingPrice)}
                        </ThemedText>
                      </View>
                    </View>
                    <ThemedText
                      type="smallBold"
                      style={{
                        color: sel ? theme.primary : theme.textSecondary,
                      }}>
                      {sel ? '✓ Selected' : 'Select'}
                    </ThemedText>
                  </Pressable>
                );
              }}
              ItemSeparatorComponent={() => <View style={styles.listDivider} />}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
            />
          )}
        </ThemedView>

        {/* Comparison table */}
        {comparison && comparison.columns.length > 0 && (
          <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
            <ThemedText type="smallBold">Side-by-Side Comparison</ThemedText>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tableWrap}>
              <View style={styles.tableContainer}>
                {/* Header row */}
                <View style={styles.tableHeaderRow}>
                  <View style={styles.headerCell}>{'Feature'}</View>
                  {comparison.columns.map((col) => (
                    <View key={col.project.id} style={styles.projectHeaderCell}>
                      <ThemedText type="subtitle" style={{ color: theme.primary }}>
                        {col.project.name}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {col.project.city}
                      </ThemedText>
                      <View style={styles.badgeContainer}>
                        <ThemedText
                          type="smallBold"
                          style={{
                            color: '#fff',
                            backgroundColor: getComparisonBadge(col.score).color,
                            paddingHorizontal: Spacing.one + 2,
                            paddingVertical: 2,
                            borderRadius: 4,
                            fontSize: 10,
                          }}>
                          {getComparisonBadge(col.score).label} ({col.score})
                        </ThemedText>
                      </View>
                    </View>
                  ))}
                </View>

                {/* Price row */}
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}>Starting Price</View>
                  {comparison.columns.map((col) => (
                    <View key={col.project.id} style={styles.valueCell}>
                      <ThemedText type="smallBold">
                        {formatPrice(
                          col.project.starting_price ? Number(col.project.starting_price) : 0,
                        )}
                      </ThemedText>
                    </View>
                  ))}
                </View>

                {/* Type row */}
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}>Property Type</View>
                  {comparison.columns.map((col) => (
                    <View key={col.project.id} style={styles.valueCell}>
                      <ThemedText type="small">
                        {getPropertyTypeLabel(col.project.property_type)}
                      </ThemedText>
                    </View>
                  ))}
                </View>

                {/* EMI row */}
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}>Est. Monthly EMI</View>
                  {comparison.columns.map((col) => (
                    <View key={col.project.id} style={styles.valueCell}>
                      <ThemedText type="smallBold">{formatPrice(col.emi)}</ThemedText>
                    </View>
                  ))}
                </View>

                {/* Amenities row */}
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}>Key Amenities</View>
                  {comparison.columns.map((col) => (
                    <View key={col.project.id} style={styles.valueCell}>
                      <ThemedText type="small" numberOfLines={2}>
                        {col.project.amenities.slice(0, 4).join(', ')}
                        {col.project.amenities.length > 4 ? ` +${col.project.amenities.length - 4} more` : ''}
                      </ThemedText>
                    </View>
                  ))}
                </View>

                {/* Possession row */}
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}>Possession</View>
                  {comparison.columns.map((col) => (
                    <View key={col.project.id} style={styles.valueCell}>
                      <ThemedText type="small">
                        {col.possessionYear?.toString() ?? 'TBA'}
                      </ThemedText>
                    </View>
                  ))}
                </View>

                {/* Pros row */}
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}>Pros</View>
                  {comparison.columns.map((col) => (
                    <View key={col.project.id} style={styles.valueCell}>
                      {col.pros.map((p, i) => (
                        <ThemedText key={i} type="small" themeColor="textSecondary">
                          • {p}
                        </ThemedText>
                      ))}
                    </View>
                  ))}
                </View>

                {/* Cons row */}
                <View style={styles.tableRow}>
                  <View style={styles.labelCell}>Cons</View>
                  {comparison.columns.map((col) => (
                    <View key={col.project.id} style={styles.valueCell}>
                      {col.cons.map((c, i) => (
                        <ThemedText key={i} type="small" themeColor="textSecondary">
                          • {c}
                        </ThemedText>
                      ))}
                    </View>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.summaryRow}>
              {comparison.bestValue && (
                <View style={styles.summaryItem}>
                  <ThemedText type="smallBold">Best Value</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {comparison.bestValue.name}
                  </ThemedText>
                </View>
              )}
              {comparison.lowestEMI && (
                <View style={styles.summaryItem}>
                  <ThemedText type="smallBold">Lowest EMI</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {comparison.lowestEMI.name}
                  </ThemedText>
                </View>
              )}
              {comparison.earliestPossession && (
                <View style={styles.summaryItem}>
                  <ThemedText type="smallBold">Earliest Possession</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {comparison.earliestPossession.name}
                  </ThemedText>
                </View>
              )}
            </View>

            <SecondaryButton
              label="Clear selection"
              onPress={() => setSelectedIds(new Set())}
              style={styles.clearButton}
            />
          </ThemedView>
        )}

        {selectedIds.size > 0 && selectedIds.size < 2 && (
          <View style={styles.hint}>
            <ThemedText type="small" themeColor="textSecondary">
              Select at least 2 properties to compare.
            </ThemedText>
          </View>
        )}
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
  projectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    borderColor: '#E2E8F0',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  projectInfo: {
    flex: 1,
    gap: Spacing.one,
  },
  projectMeta: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  listDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
  },
  listContent: {
    paddingBottom: Spacing.two,
  },
  loadingContainer: {
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  emptyContainer: {
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  hint: {
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  tableWrap: {
    gap: Spacing.two,
    paddingBottom: Spacing.two,
  },
  tableContainer: {
    minWidth: 700,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    paddingBottom: Spacing.three,
    marginBottom: Spacing.three,
  },
  headerCell: {
    width: 120,
    paddingBottom: Spacing.two,
  },
  projectHeaderCell: {
    width: 140,
    alignItems: 'center',
    gap: Spacing.one,
  },
  badgeContainer: {
    marginTop: Spacing.one,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  labelCell: {
    width: 120,
    flexShrink: 0,
  },
  valueCell: {
    width: 140,
    alignItems: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
  },
  summaryItem: {
    flex: 1,
    gap: Spacing.one,
  },
  clearButton: {
    marginTop: Spacing.three,
    alignSelf: 'center',
  },
});
