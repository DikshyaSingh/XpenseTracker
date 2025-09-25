import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getAuth } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, onSnapshot, orderBy, query } from 'firebase/firestore';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { db } from '../../../firebase.config';

type Transaction = {
  id: string;
  amount: number;
  type?: 'income' | 'expense';
  createdAt?: any;
};

type Room = {
  id: string;
  name?: string;
  balance?: number;
  members?: string[];
  createdBy?: string;
};

type Member = {
  uid: string;
  displayName?: string;
  email?: string;
  photoURL?: string;
  isAdmin?: boolean;
};


const RoomDetails = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const auth = getAuth();
  const user = auth.currentUser;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [totals, setTotals] = useState({ balance: 0, income: 0, expense: 0 });

  const fetchRoom = useCallback(async () => {
    if (!id) {
      setError('Room not found');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const roomRef = doc(db, 'rooms', id);
      const snap = await getDoc(roomRef);
      if (!snap.exists()) {
        setError('Room does not exist');
        setLoading(false);
        return;
      }
      const data = snap.data() as Partial<Room>;
      const currentRoom: Room = {
        id: snap.id,
        name: data.name,
        balance: Number(data.balance || 0),
        members: data.members || [],
        createdBy: data.createdBy,
      };
      setRoom(currentRoom);

      // Fetch transactions and compute totals
      const txRef = collection(db, 'rooms', snap.id, 'transactions');
      const txQuery = query(txRef);
      const txSnap = await getDocs(txQuery);
      let balance = 0;
      let income = 0;
      let expense = 0;
      txSnap.forEach(t => {
        const d = t.data() as Partial<Transaction>;
        const amt = Number(d.amount || 0);
        balance += amt;
        if (amt > 0) income += amt; else expense += Math.abs(amt);
      });
      setTotals({ balance, income, expense });

      // Fetch member profiles
      const memberUids = currentRoom.members || [];
      const fetchedMembers: Member[] = [];
      
      for (const uid of memberUids) {
        try {
          const userDoc = await getDoc(doc(db, 'users', uid));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            fetchedMembers.push({
              uid,
              displayName: userData.displayName || userData.username || userData.email?.split('@')[0] || 'User',
              email: userData.email,
              photoURL: userData.photoURL,
              isAdmin: uid === currentRoom.createdBy
            });
          } else {
            // If user document doesn't exist, use fallback info
            fetchedMembers.push({ 
              uid, 
              displayName: 'Unknown User',
              isAdmin: uid === currentRoom.createdBy
            });
          }
        } catch (error) {
          console.error('Error fetching user:', uid, error);
          fetchedMembers.push({ 
            uid, 
            displayName: 'Error loading user',
            isAdmin: uid === currentRoom.createdBy
          });
        }
      }
      
      // Sort admin first, then alphabetically by name
      fetchedMembers.sort((a, b) => {
        if (a.isAdmin && !b.isAdmin) return -1;
        if (!a.isAdmin && b.isAdmin) return 1;
        return (a.displayName || '').localeCompare(b.displayName || '');
      });
      
      setMembers(fetchedMembers);
    } catch (e) {
      console.error('Error loading room:', e);
      setError('Failed to load room details. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchRoom();
  }, [fetchRoom]);

  // Toast on transaction changes
  useEffect(() => {
    if (!id) return;
    try {
      const txRef = collection(db, 'rooms', String(id), 'transactions');
      const txQ = query(txRef, orderBy('createdAt', 'desc'));
      const unsub = onSnapshot(txQ, (snap) => {
        snap.docChanges().forEach(change => {
          const data: any = change.doc.data();
          const desc = data.description || 'Transaction';
          if (change.type === 'added') {
            Toast.show({ type: 'success', text1: 'New transaction', text2: desc });
          } else if (change.type === 'modified') {
            Toast.show({ type: 'info', text1: 'Transaction updated', text2: desc });
          } else if (change.type === 'removed') {
            Toast.show({ type: 'error', text1: 'Transaction deleted', text2: desc });
          }
        });
      });
      return () => unsub();
    } catch (e) {
      console.error('Failed to subscribe transactions', e);
    }
  }, [id]);


  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchRoom();
    } finally {
      setRefreshing(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading room...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#007AFF"]} tintColor={'#007AFF'} />
        }
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color="#007AFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{room?.name || 'Room'}</Text>
          <TouchableOpacity onPress={fetchRoom} style={styles.refreshButton}>
            <Ionicons name="refresh" size={22} color="#007AFF" />
          </TouchableOpacity>
        </View>

        {error && (
          <View style={styles.errorContainer}>
            <Ionicons name="warning" size={20} color="#FF3B30" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={fetchRoom} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Summary</Text>
          <View style={styles.summaryGrid}>
            <View style={[styles.summaryCard, { borderLeftColor: '#2196F3' }]}>
              <Text style={styles.cardTitle}>Total Balance</Text>
              <Text style={[styles.cardValue, { color: totals.balance >= 0 ? '#2196F3' : '#FF3B30' }]}>{formatCurrency(totals.balance)}</Text>
            </View>
            <View style={[styles.summaryCard, { borderLeftColor: '#4CAF50' }]}>
              <Text style={styles.cardTitle}>Total Income</Text>
              <Text style={[styles.cardValue, { color: '#4CAF50' }]}>{formatCurrency(totals.income)}</Text>
            </View>
            <View style={[styles.summaryCard, { borderLeftColor: '#FF3B30' }]}>
              <Text style={styles.cardTitle}>Total Expense</Text>
              <Text style={[styles.cardValue, { color: '#FF3B30' }]}>{formatCurrency(totals.expense)}</Text>
            </View>
          </View>
        </View>


        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Members</Text>
          <View style={styles.membersList}>
            {members.length === 0 ? (
              <Text style={styles.emptyNote}>No members found</Text>
            ) : (
              members.map((member) => (
                <View key={member.uid} style={[
                  styles.memberItem,
                  member.isAdmin && styles.adminMemberItem
                ]}>
                  <View style={[
                    styles.memberAvatar,
                    member.isAdmin && styles.adminAvatar
                  ]}>
                    <Ionicons 
                      name="person" 
                      size={18} 
                      color={member.isAdmin ? "#FFD700" : "#007AFF"} 
                    />
                    {member.isAdmin && (
                      <View style={styles.adminBadge}>
                        <Ionicons name="star" size={10} color="#FFF" />
                      </View>
                    )}
                  </View>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>
                      {member.displayName}
                      {member.isAdmin && (
                        <Text style={styles.adminText}> (Admin)</Text>
                      )}
                    </Text>
                    <Text style={styles.memberSub}>
                      {member.email || member.uid}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
    marginTop: 45,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 8,
    color: '#666',
  },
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
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  refreshButton: {
    padding: 6,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 12,
    margin: 16,
    borderRadius: 8,
  },
  errorText: {
    flex: 1,
    color: '#FF3B30',
    marginLeft: 8,
    marginRight: 12,
  },
  retryButton: {
    backgroundColor: '#FF3B30',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 4,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    margin: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  summaryGrid: {
    gap: 12,
  },
  summaryCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 14,
    borderLeftWidth: 4,
  },
  cardTitle: {
    fontSize: 13,
    color: '#666',
    marginBottom: 6,
  },
  cardValue: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  membersList: {
    gap: 10,
  },
  chatContainer: {
    backgroundColor: '#F7F9FC',
    borderRadius: 12,
    padding: 12,
  },
  chatList: {
    maxHeight: 220,
  },
  chatBubble: {
    padding: 10,
    borderRadius: 10,
    marginBottom: 8,
  },
  chatBubbleMe: {
    backgroundColor: '#E3F2FD',
    alignSelf: 'flex-end',
    maxWidth: '80%',
  },
  chatBubbleOther: {
    backgroundColor: '#FFF',
    alignSelf: 'flex-start',
    maxWidth: '80%',
  },
  chatSender: {
    fontSize: 11,
    color: '#666',
    marginBottom: 4,
  },
  chatText: {
    fontSize: 14,
    color: '#333',
  },
  chatInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#EEE',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 8,
  },
  sendButton: {
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#9EC9FF',
  },
  memberItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F9FC',
    padding: 12,
    borderRadius: 10,
  },
  adminMemberItem: {
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#FFECB3',
  },
  memberAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E6F0FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    position: 'relative',
  },
  adminAvatar: {
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#FFD700',
  },
  adminBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#FFA000',
    borderRadius: 8,
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  adminText: {
    color: '#FFA000',
    fontWeight: 'bold',
    fontSize: 13,
  },
  memberSub: {
    fontSize: 12,
    color: '#777',
    marginTop: 2,
  },
  emptyNote: {
    color: '#777',
    fontSize: 14,
    textAlign: 'center',
    padding: 16,
  },
});

export default RoomDetails;