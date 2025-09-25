import { useRouter } from 'expo-router';
import { getAuth, onAuthStateChanged, sendEmailVerification } from 'firebase/auth';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';

export default function VerifyEmail() {
  const router = useRouter();
  const auth = getAuth();
  const [user, setUser] = useState(auth.currentUser);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState<number>(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, [auth]);

  const handleResend = async () => {
    if (!user) {
      Toast.show({ type: 'error', text1: 'No user logged in' });
      return;
    }
    try {
      setSending(true);
      setError(null);
      await sendEmailVerification(user);
      Toast.show({ type: 'success', text1: 'Verification email sent' });
      setCooldown(60);
      const timer = setInterval(() => {
        setCooldown(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (e: any) {
      console.error('Resend verify error:', e);
      if (e?.code === 'auth/too-many-requests') {
        setError('Too many requests. Please wait a bit and try again.');
        setCooldown(Math.max(cooldown, 60));
      } else if (e?.code === 'auth/network-request-failed') {
        setError('Network error. Please check your internet connection.');
      } else {
        setError('Failed to send verification email. Try again later.');
      }
      if (error) Toast.show({ type: 'error', text1: error });
    } finally {
      setSending(false);
    }
  };

  const handleContinue = async () => {
    if (!user) return;
    try {
      setChecking(true);
      setError(null);
      await user.reload();
      const refreshed = auth.currentUser;
      if (refreshed && refreshed.emailVerified) {
        router.replace('/(main)/select_room');
      } else {
        Toast.show({ type: 'info', text1: 'Not verified yet', text2: 'Please verify your email before continuing.' });
      }
    } catch (e: any) {
      console.error('Verify check error:', e);
      setError('Failed to check verification status.');
      Toast.show({ type: 'error', text1: 'Failed to check verification status' });
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Verify your email</Text>
        <Text style={styles.subtitle}>We sent a verification link to your email address. Please verify to continue.</Text>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <TouchableOpacity style={[styles.primaryBtn, (sending || checking) && styles.disabled]} onPress={handleContinue} disabled={sending || checking}>
          {checking ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>I verified, Continue</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={[styles.secondaryBtn, (sending || cooldown>0) && styles.disabled]} onPress={handleResend} disabled={sending || cooldown>0}>
          {sending ? <ActivityIndicator color="#007AFF" /> : <Text style={styles.secondaryText}>{cooldown>0 ? `Resend in ${cooldown}s` : 'Resend Email'}</Text>}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.replace('/(auth)')}>
          <Text style={styles.link}>Back to Sign in</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 24 },
  errorBox: { backgroundColor: '#FFEBEE', padding: 12, borderRadius: 8, marginBottom: 16, width: '100%' },
  errorText: { color: '#FF3B30', textAlign: 'center' },
  primaryBtn: { backgroundColor: '#007AFF', padding: 14, borderRadius: 12, width: '100%', alignItems: 'center', marginBottom: 12 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  secondaryBtn: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#007AFF', padding: 14, borderRadius: 12, width: '100%', alignItems: 'center', marginBottom: 16 },
  secondaryText: { color: '#007AFF', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  link: { color: '#007AFF', fontWeight: '600' },
});


