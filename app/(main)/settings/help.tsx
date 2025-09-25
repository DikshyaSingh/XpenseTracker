import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function HelpSupport() {
  const router = useRouter();
  const openMail = () => {
    Linking.openURL('mailto:support@xpensetracker.app?subject=Support%20Request');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color="#007AFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Help & Support</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>FAQs</Text>
          <View style={styles.faqItem}>
            <Text style={styles.faqQ}>How do I create or join a room?</Text>
            <Text style={styles.faqA}>Use the Home quick actions or the Select Room page to create a room or join with an invite code.</Text>
          </View>
          <View style={styles.faqItem}>
            <Text style={styles.faqQ}>How are reports calculated?</Text>
            <Text style={styles.faqA}>Reports summarize your room transactions by month and year, separating income and expenses.</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.contact} onPress={openMail}>
          <Ionicons name="mail-outline" size={20} color="#007AFF" />
          <Text style={styles.contactText}>Contact Support</Text>
        </TouchableOpacity>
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
  card: { backgroundColor: '#FFF', borderRadius: 12, padding: 16 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#333', marginBottom: 10 },
  faqItem: { marginBottom: 12 },
  faqQ: { fontWeight: '700', color: '#444', marginBottom: 4 },
  faqA: { color: '#666' },
  contact: { marginTop: 16, flexDirection: 'row', alignItems: 'center' },
  contactText: { marginLeft: 8, color: '#007AFF', fontWeight: '700' },
});


