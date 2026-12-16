import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AmortizationSchedule from '@/components/amortization-schedule';
import { ThemedView } from '@/components/themed-view';

export default function AmortizationScreen() {
  const router = useRouter();
  void router;

  return (
    <ThemedView type="background" style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AmortizationSchedule />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center',
  },
});
