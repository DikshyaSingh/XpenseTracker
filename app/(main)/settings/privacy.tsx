import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { getAuth } from 'firebase/auth';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { db } from '../../../firebase.config';

export default function PrivacySettings() {
  const auth = getAuth();
  const user = auth.currentUser;
  const router = useRouter();
  const [prefs, setPrefs] = useState({
    showEmail: false,
    showProfilePicture: true,
  });

  useEffect(() => {
    const load = async () => {
      if (!user) return;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          const d: any = snap.data();
          setPrefs({
            showEmail: d.showEmail ?? false,
            showProfilePicture: d.showProfilePicture ?? true,
          });
        }
      } catch {}
    };
    load();
  }, [user]);

  const updatePref = async (key: keyof typeof prefs, value: boolean) => {
    if (!user) return;
    setPrefs(prev => ({ ...prev, [key]: value }));
    try {
      await updateDoc(doc(db, 'users', user.uid), { [key]: value, updatedAt: new Date() } as any);
    } catch {
      Toast.show({ type: 'error', text1: 'Failed to update privacy settings' });
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color="#007AFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Privacy & Security</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.item}>
          <View style={styles.itemLeft}>
            <Ionicons name="mail-outline" size={20} color="#666" />
            <Text style={styles.itemText}>Show Email to Room Members</Text>
          </View>
          <Switch value={prefs.showEmail} onValueChange={(v) => updatePref('showEmail', v)} />
        </View>
        <View style={styles.item}>
          <View style={styles.itemLeft}>
            <Ionicons name="person-circle-outline" size={20} color="#666" />
            <Text style={styles.itemText}>Show Profile Picture</Text>
          </View>
          <Switch value={prefs.showProfilePicture} onValueChange={(v) => updatePref('showProfilePicture', v)} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
    marginTop: 45,
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  content: { padding: 20 },
  item: { backgroundColor: '#FFF', borderRadius: 12, padding: 16, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemLeft: { flexDirection: 'row', alignItems: 'center' },
  itemText: { marginLeft: 10, color: '#333', fontWeight: '600' },
});


