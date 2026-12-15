import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { PrimaryButton } from '@/components/primary-button';
import { SecondaryButton } from '@/components/secondary-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/session';
import { sendOTP, verifyOTP } from '@/services/api';
import type { CustomerUser } from '@/types/api';

type Step = 'contact' | 'code';

export default function OtpLoginScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { signIn } = useSession();

  const [step, setStep] = useState<Step>('contact');
  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const purpose = 'login';
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendEnabled, setResendEnabled] = useState(true);
  const [resendSeconds, setResendSeconds] = useState(0);

  const isEmail = contact.includes('@');

  const handleSendCode = async () => {
    setError(null);
    const trimmed = contact.trim();
    if (trimmed.length < 1) {
      setError('Please enter your phone number or email');
      return;
    }
    if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setError('Please enter a valid email address');
      return;
    }
    if (!isEmail && !/^\+?[0-9]{7,15}$/.test(trimmed.replace(/\s/g, ''))) {
      setError('Please enter a valid phone number');
      return;
    }

    setIsSubmitting(true);
    try {
      await sendOTP({ contact: trimmed, purpose });
      setStep('code');
      startResendTimer();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send code. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyCode = async () => {
    setError(null);
    if (code.trim().length < 4) {
      setError('Please enter the verification code');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await verifyOTP({ contact: contact.trim(), code: code.trim(), purpose });
      if (!result.success || !result.user) {
        setError(result.message || 'Verification failed');
        return;
      }
      await signIn(result.user as CustomerUser, result.access_token ?? undefined);
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startResendTimer = () => {
    setResendSeconds(60);
    setResendEnabled(false);
    const t = setInterval(() => {
      setResendSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
      if (resendSeconds <= 1) {
        clearInterval(t);
        setResendEnabled(true);
      }
    }, 1000);
    return () => clearInterval(t);
  };

  const handleResend = () => {
    void handleSendCode();
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.back()}
              hitSlop={10}
              style={styles.back}>
              <Ionicons name="chevron-back" size={24} color={theme.text} />
            </Pressable>
            <ThemedText type="title">
              {step === 'contact' ? 'Sign in' : 'Verify code'}
            </ThemedText>
          </View>

          {step === 'contact' ? (
            <View style={styles.card}>
              <ThemedText type="smallBold" style={{ marginBottom: Spacing.one }}>
                Enter your phone number or email
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                We&apos;ll send a one-time code to sign you in. No password needed.
              </ThemedText>
              <TextField
                label="Phone or email"
                value={contact}
                onChangeText={setContact}
                placeholder="example@email.com or +91 98400 12345"
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete={isEmail ? 'email' : 'tel'}
              />
              {error && <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText>}
              <PrimaryButton
                label="Send code"
                onPress={handleSendCode}
                loading={isSubmitting}
              />
              <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center', marginTop: Spacing.two }}>
                Don&apos;t have an account? We&apos;ll create one for you.
              </ThemedText>
            </View>
          ) : (
            <View style={styles.card}>
              <ThemedText type="smallBold" style={{ marginBottom: Spacing.one }}>
                Enter the code sent to {contact}
              </ThemedText>
              <View style={styles.codeRow}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <View key={i} style={styles.codeBox}>
                    <TextInput
                      value={code[i] ?? ''}
                      onChangeText={(t) => {
                        const next = (code + t).slice(0, 6);
                        setCode(next.padEnd(6, ' '));
                      }}
                      keyboardType="number-pad"
                      maxLength={1}
                      style={styles.codeInput}
                      textAlign="center"
                      autoCapitalize="none"
                    />
                  </View>
                ))}
              </View>
              {error && <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText>}
              <PrimaryButton
                label="Verify & continue"
                onPress={handleVerifyCode}
                loading={isSubmitting}
              />
              <View style={styles.resendRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  Didn&apos;t receive the code?
                </ThemedText>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleResend}
                  disabled={!resendEnabled}
                  style={styles.resendLink}>
                  <ThemedText
                    type="smallBold"
                    style={{
                      color: resendEnabled ? theme.primary : theme.textSecondary,
                    }}>
                    {resendEnabled ? 'Resend code' : `Resend in ${resendSeconds}s`}
                  </ThemedText>
                </Pressable>
              </View>
              <SecondaryButton
                label="Use a different contact"
                onPress={() => {
                  setStep('contact');
                  setCode('');
                }}
              />
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  back: {
    padding: Spacing.one,
  },
  card: {
    gap: Spacing.three,
  },
  codeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'center',
    marginVertical: Spacing.one,
  },
  codeBox: {
    width: 48,
    height: 56,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  codeInput: {
    fontSize: 20,
    fontWeight: '600',
    color: '#0F172A',
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  resendLink: {
    paddingVertical: Spacing.one,
  },
});
