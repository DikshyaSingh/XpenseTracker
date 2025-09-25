import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { getAuth } from 'firebase/auth';
import { addDoc, collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import Toast from 'react-native-toast-message';
import { db } from '../../../firebase.config';
import { sendPushNotifications } from '../../../utils/notifications';

const Home = () => {
  const router = useRouter();
  const auth = getAuth();
  const user = auth.currentUser;
  type Room = { id: string; name?: string; balance?: number };
  type Activity = { id: string; type: 'income' | 'expense'; title: string; amount: number; userName: string; date: Date; formattedDate: string };
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'income' | 'expense' | ''>('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [userRooms, setUserRooms] = useState<Room[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localProfileImage, setLocalProfileImage] = useState<string | null>(null);

  // Initialize with zero values
  const [dashboardData, setDashboardData] = useState({
    totalBalance: 0,
    monthlyExpenses: 0,
    monthlyIncome: 0,
    recentActivities: [] as Activity[],
  });

  // Load profile image from local storage
  useEffect(() => {
    const loadProfileImage = async () => {
      try {
        if (!user) return;
        const PROFILE_IMAGE_KEY = `profile_image_${user.uid}`;
        const imageUri = await AsyncStorage.getItem(PROFILE_IMAGE_KEY);
        if (imageUri) {
          setLocalProfileImage(imageUri);
        } else {
          setLocalProfileImage(null);
        }
      } catch (e) {
        console.error('Error loading profile image:', e);
        setLocalProfileImage(null);
      }
    };
    loadProfileImage();
  }, [user]);

  const formatTransactionDate = (date: any) => {
    if (!date) return 'Unknown date';
    const parsedDate: Date = date?.toDate ? date.toDate() : (date instanceof Date ? date : new Date(date));
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - parsedDate.getTime());
    const diffMinutes = Math.floor(diffTime / (1000 * 60));
    const diffHours = Math.floor(diffTime / (1000 * 60 * 60));
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    // Show relative time for recent transactions
    if (diffMinutes < 1) {
      return 'Just now';
    } else if (diffMinutes < 60) {
      return `${diffMinutes} min ago`;
    } else if (diffHours < 24) {
      return `${diffHours} hr ago`;
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      // For older transactions, show actual date
      if (parsedDate.getFullYear() === now.getFullYear()) {
        return parsedDate.toLocaleDateString('en-IN', { 
          day: 'numeric', 
          month: 'short' 
        });
      } else {
        return parsedDate.toLocaleDateString('en-IN', { 
          day: 'numeric', 
          month: 'short', 
          year: '2-digit' 
        });
      }
    }
  };

  const fetchUserRooms = useCallback(async () => {
    if (!user) {
      console.log('No user logged in');
      setError('You need to be logged in.');
      return;
    }
    
    try {
      // Load currentRoomId from user doc
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      const userData = userSnap.exists() ? userSnap.data() as any : {};
      const persistedCurrentRoomId = userData.currentRoomId || null;

      // Fetch rooms where the user is a member
      const roomsQuery = query(
        collection(db, 'rooms'),
        where('members', 'array-contains', user.uid)
      );
      const roomsSnapshot = await getDocs(roomsQuery);
      const rooms = roomsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...(doc.data() as Partial<Room>),
      })) as Room[];
      setUserRooms(rooms);
      
      // Set selected room based on persisted currentRoomId, fallback to first
      if (rooms.length > 0) {
        const found = rooms.find(r => r.id === persistedCurrentRoomId) || rooms[0];
        setSelectedRoom(found);
        setError(null);
      } else {
        setError('No rooms found. Create or join a room to get started.');
      }
    } catch (error) {
      console.error('Error fetching user rooms:', error);
      setError('Failed to load your rooms. Please check your connection.');
    }
  }, [user]);

  const fetchDashboardData = useCallback(async () => {
    if (!user) return;
    
    try {
      setError(null);
      // Calculate total balance from all rooms
      let totalBalance = 0;
      let monthlyIncome = 0;
      let monthlyExpenses = 0;
      const recentActivities: Activity[] = [];

      // Fetch transactions from current room only if selected; otherwise all rooms
      const roomsToLoad = selectedRoom ? [selectedRoom] : userRooms;
      for (const room of roomsToLoad) {
        try {
          const transactionsQuery = query(
            collection(db, 'rooms', room.id, 'transactions')
          );
          const transactionsSnapshot = await getDocs(transactionsQuery);
          
          transactionsSnapshot.forEach(doc => {
            const transaction: any = doc.data();
            const amount: number = Number(transaction.amount || 0);
            const createdAt: Date = transaction.createdAt ? (transaction.createdAt.toDate ? transaction.createdAt.toDate() : new Date(transaction.createdAt)) : new Date();
            
            totalBalance += amount;
            
            // Calculate monthly income/expenses (last 30 days)
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            
            if (createdAt >= thirtyDaysAgo) {
              if (amount > 0) {
                monthlyIncome += amount;
              } else {
                monthlyExpenses += Math.abs(amount);
              }
            }

            // Add to recent activities
            recentActivities.push({
              id: doc.id,
              type: amount > 0 ? 'income' : 'expense',
              title: transaction.description || 'Unknown',
              amount: amount,
              userName: transaction.createdByName || 'Unknown User',
              date: createdAt,
              formattedDate: formatTransactionDate(createdAt)
            });
          });
        } catch (roomError) {
          console.error(`Error fetching transactions for room ${room.id}:`, roomError);
        }
      }

      // Sort by date (newest first) and limit to 10 transactions
      const sortedActivities = recentActivities
        .sort((a, b) => b.date.getTime() - a.date.getTime())
        .slice(0, 10);

      setDashboardData({
        totalBalance,
        monthlyExpenses,
        monthlyIncome,
        recentActivities: sortedActivities
      });
    } catch (error: any) {
      console.error('Error fetching dashboard data:', error);
      setError('Failed to load your financial data. Please try again.');
    }
  }, [user, userRooms, selectedRoom]);

  // Load rooms on mount
  useEffect(() => {
    setIsLoading(true);
    fetchUserRooms().catch(e => {
      console.error('Error initializing rooms:', e);
      setError('Failed to load rooms. Please try again.');
    });
  }, [fetchUserRooms]);

  // After rooms/user state changes, load dashboard and end loading
  useEffect(() => {
    const loadDashboard = async () => {
      try {
        await fetchDashboardData();
      } finally {
        setIsLoading(false);
      }
    };
    loadDashboard();
  }, [fetchDashboardData]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      setError(null);
      await fetchUserRooms();
      await fetchDashboardData();
    } catch (error) {
      console.error('Error refreshing data:', error);
      setError('Failed to refresh data. Pull to refresh again.');
    } finally {
      setRefreshing(false);
    }
  };

  const openModal = (type: 'income' | 'expense') => {
    if (!user) {
      Toast.show({ type: 'error', text1: 'Please login to add transactions' });
      router.push('/(auth)');
      return;
    }
    
    if (userRooms.length === 0) {
      Toast.show({ type: 'info', text1: 'Create or join a room to add transactions' });
      router.push('/(main)/select_room');
      return;
    }
    
    setModalType(type);
    setModalVisible(true);
  };

  const closeModal = () => {
    setModalVisible(false);
    setAmount('');
    setDescription('');
  };

  const handleAddTransaction = async () => {
    if (!user || !selectedRoom) {
      Toast.show({ type: 'error', text1: 'Login and select a room first' });
      return;
    }

    if (!amount || !description) {
      Toast.show({ type: 'error', text1: 'Please fill in all fields' });
      return;
    }

    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      Toast.show({ type: 'error', text1: 'Enter a valid amount > 0' });
      return;
    }

    setLoading(true);

    try {
      // Add transaction to the specific room's transactions subcollection
      const transactionAmount = modalType === 'income' ? numericAmount : -numericAmount;
      const transactionData = {
        amount: transactionAmount,
        description: description.trim(),
        type: modalType,
        createdAt: new Date(),
        createdBy: user.uid,
        createdByName: user.displayName || 'Unknown User',
        roomId: selectedRoom.id,
        roomName: selectedRoom.name
      };

      // Add to room's transactions subcollection
      const transactionsRef = collection(db, 'rooms', selectedRoom.id, 'transactions');
      await addDoc(transactionsRef, transactionData);

      // Update room balance
      const roomRef = doc(db, 'rooms', selectedRoom.id);
      const newBalance = (selectedRoom.balance || 0) + transactionAmount;
      await updateDoc(roomRef, {
        balance: newBalance,
        updatedAt: new Date()
      });

      // Update selected room balance locally
      setSelectedRoom({
        ...selectedRoom,
        balance: newBalance
      });

      // Update dashboard data
      setDashboardData(prev => ({
        totalBalance: prev.totalBalance + transactionAmount,
        monthlyIncome: modalType === 'income' ? prev.monthlyIncome + numericAmount : prev.monthlyIncome,
        monthlyExpenses: modalType === 'expense' ? prev.monthlyExpenses + numericAmount : prev.monthlyExpenses,
        recentActivities: [
          {
            id: Date.now().toString(),
            type: (modalType as 'income' | 'expense'),
            title: description.trim(),
            amount: transactionAmount,
            userName: user.displayName || 'You',
            date: new Date(),
            formattedDate: 'Just now'
          },
          ...prev.recentActivities.slice(0, 9)
        ]
      }));

      // Notify other room members (excluding self)
      try {
        const roomDoc = await getDoc(doc(db, 'rooms', selectedRoom.id));
        const members: string[] = (roomDoc.exists() ? (roomDoc.data() as any).members : []) || [];
        const recipients = members.filter((m: string) => m !== user.uid);
        if (recipients.length > 0) {
          const tokens: string[] = [];
          for (const memberId of recipients) {
            try {
              const memberSnap = await getDoc(doc(db, 'users', memberId));
              const memberData = memberSnap.exists() ? (memberSnap.data() as any) : {};
              const memberTokens: string[] = memberData.expoPushTokens || [];
              tokens.push(...memberTokens);
            } catch {}
          }
          if (tokens.length > 0) {
            const verb = modalType === 'income' ? 'added income' : 'added expense';
            await sendPushNotifications(tokens, selectedRoom.name || 'Room update', `${user.displayName || 'A member'} ${verb}: ₹${numericAmount}`);
          }
        }
      } catch (e) {
        console.log('Notification send skipped', e);
      }

      Toast.show({ type: 'success', text1: `${modalType === 'income' ? 'Income' : 'Expense'} added`, text2: `${selectedRoom.name}` });
      closeModal();

    } catch (error: any) {
      console.error('Error adding transaction:', error);
      
      let errorMessage = 'Failed to add transaction. Please try again.';
      
      if (error?.code === 'permission-denied') {
        errorMessage = 'You do not have permission to add transactions to this room.';
      } else if (error?.code === 'unavailable') {
        errorMessage = 'Network error. Please check your internet connection.';
      } else if (error?.code === 'invalid-argument') {
        errorMessage = 'Invalid data provided. Please check your inputs.';
      }
      
      Toast.show({ type: 'error', text1: 'Transaction failed', text2: errorMessage });
    } finally {
      setLoading(false);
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

  const renderSummaryCard = (title: string, amount: number, iconName: any, color: string) => (
    <View style={[styles.summaryCard, { borderLeftColor: color }]}> 
      <View style={styles.summaryContent}>
        <Text style={styles.summaryTitle}>{title}</Text>
        <Text style={[styles.summaryAmount, { color }]}>{formatCurrency(amount)}</Text>
      </View>
      <View style={[styles.iconContainer, { backgroundColor: color + '20' }]}>
        <Ionicons name={iconName} size={24} color={color} />
      </View>
    </View>
  );

  const renderActivityItem = (item: Activity, index: number) => (
    <TouchableOpacity 
      key={item.id} 
      style={styles.activityItem}
      onPress={() => router.push({
        pathname: '/(main)/transaction-detail',
        params: {
          transactionId: item.id,
          title: item.title,
          amount: item.amount.toString(),
          type: item.type,
          userName: item.userName,
          date: item.date.toISOString(),
          formattedDate: item.formattedDate
        }
      })}
      activeOpacity={0.7}
    >
      <View style={[
        styles.activityIcon, 
        { backgroundColor: item.type === 'income' ? '#E8F5E9' : '#FFEBEE' }
      ]}>
        <Ionicons 
          name={item.type === 'income' ? 'arrow-down' : 'arrow-up'} 
          size={20} 
          color={item.type === 'income' ? '#4CAF50' : '#F44336'} 
        />
      </View>
      
      <View style={styles.activityDetails}>
        <Text style={styles.activityTitle} numberOfLines={1}>{item.title}</Text>
        <Text style={styles.activityUser}>{item.userName}</Text>
      </View>
      
      <View style={styles.activityRightSection}>
        <Text style={[
          styles.activityAmount, 
          { color: item.amount >= 0 ? '#4CAF50' : '#F44336' }
        ]}>
          {item.amount >= 0 ? '+' : ''}{formatCurrency(item.amount)}
        </Text>
        <Text style={styles.activityDate}>{item.formattedDate}</Text>
      </View>
      
      <Ionicons name="chevron-forward" size={16} color="#ccc" style={styles.chevronIcon} />
    </TouchableOpacity>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading your financial data...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#007AFF']}
            tintColor={'#007AFF'}
          />
        }
      >
        {error && (
          <View style={styles.errorContainer}>
            <Ionicons name="warning" size={20} color="#FF3B30" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={onRefresh} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hello, {user?.displayName || 'User'}!</Text>
            <Text style={styles.subtitle}>{'Here\'s you go..'}</Text>
          </View>
          <TouchableOpacity 
            style={styles.profileButton}
            onPress={() => router.push('/(main)/(tabs)/profile')}
          >
            <Image
              source={{ uri: localProfileImage || user?.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?ixlib=rb-4.0.3&auto=format&fit=crop&w=200&q=80' }}
              style={styles.profileImage}
              onError={() => {
                setLocalProfileImage(null);
              }}
            />
          </TouchableOpacity>
        </View>

        {/* Summary Cards */}
        <View style={styles.summaryContainer}>
          {renderSummaryCard('Total Balance', dashboardData.totalBalance, 'wallet', '#2196F3')}
          {renderSummaryCard('Monthly Expenses', dashboardData.monthlyExpenses, 'trending-down', '#F44336')}
          {renderSummaryCard('Monthly Income', dashboardData.monthlyIncome, 'trending-up', '#4CAF50')}
        </View>

        {/* Room Selection */}
        {userRooms.length > 0 && selectedRoom && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Current Room</Text>
            <TouchableOpacity
              style={styles.roomSelector}
              onPress={() => router.push({ pathname: '/(main)/room/[id]', params: { id: selectedRoom.id } })}
              activeOpacity={0.8}
            >
              <Text style={styles.selectedRoomText}>
                {selectedRoom?.name}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[styles.changeRoomText, { backgroundColor: 'transparent', color: '#007AFF' }]}>View</Text>
                <Ionicons name="chevron-forward" size={18} color="#007AFF" />
              </View>
            </TouchableOpacity>
          </View>
        )}

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsContainer}>
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => router.push('/(main)/select_room')}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#E3F2FD' }]}>
                <Ionicons name="add-circle" size={24} color="#2196F3" />
              </View>
              <Text style={styles.actionText}>Create Room</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => openModal('income')}
              disabled={userRooms.length === 0}
            >
              <View style={[styles.actionIcon, { 
                backgroundColor: userRooms.length === 0 ? '#ccc' : '#E8F5E9' 
              }]}>
                <Ionicons name="add" size={24} color={userRooms.length === 0 ? '#666' : '#4CAF50'} />
              </View>
              <Text style={[styles.actionText, userRooms.length === 0 && styles.disabledText]}>
                Add Income
              </Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => openModal('expense')}
              disabled={userRooms.length === 0}
            >
              <View style={[styles.actionIcon, { 
                backgroundColor: userRooms.length === 0 ? '#ccc' : '#FFF3E0' 
              }]}>
                <Ionicons name="remove" size={24} color={userRooms.length === 0 ? '#666' : '#FF9800'} />
              </View>
              <Text style={[styles.actionText, userRooms.length === 0 && styles.disabledText]}>
                Add Expense
              </Text>
            </TouchableOpacity>

           

            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => router.push('/(main)/reports')}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#F3E5F5' }]}>
                <Ionicons name="stats-chart" size={24} color="#9C27B0" />
              </View>
              <Text style={styles.actionText}>Reports</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Activity */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            <TouchableOpacity onPress={() => router.push('/(main)/(tabs)/history')}>
              <Text style={styles.seeAll}>See All</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.activityContainer}>
            {dashboardData.recentActivities.length > 0 ? (
              dashboardData.recentActivities.map((activity, index) => (
                <View key={activity.id}>
                  {renderActivityItem(activity, index)}
                  {index !== dashboardData.recentActivities.length - 1 && (
                    <View style={styles.divider} />
                  )}
                </View>
              ))
            ) : (
              <View style={styles.noActivityContainer}>
                <Ionicons name="receipt-outline" size={48} color="#ccc" />
                <Text style={styles.noActivityText}>No transactions yet</Text>
                <Text style={styles.noActivitySubtext}>Add your first transaction to see it here</Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Add Income/Expense Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={closeModal}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView 
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalContainer}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Add {modalType === 'income' ? 'Income' : 'Expense'} to {selectedRoom?.name}
              </Text>
              <TouchableOpacity onPress={closeModal} style={styles.closeButton}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalContent}>
              <Text style={styles.inputLabel}>Amount (₹)</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter amount"
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
                autoFocus={true}
              />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder={`What's this ${modalType} for?`}
                value={description}
                onChangeText={setDescription}
                multiline={true}
                numberOfLines={3}
              />

              <TouchableOpacity
                style={[styles.submitButton, loading && styles.disabledButton]}
                onPress={handleAddTransaction}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>
                    Add to {selectedRoom?.name}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  greeting: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  subtitle: {
    width:"100%",
    fontSize: 14,
    color: '#666',
    marginTop: 4,
    flexShrink: 1, // Allows text to wrap to multiple lines
    flexWrap: 'wrap', // Ensures text wraps properly
  },
  profileButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
  },
  profileImage: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  summaryContainer: {
    paddingHorizontal: 20,
    marginTop: 10,
  },
  summaryCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  summaryContent: {
    flex: 1,
  },
  summaryTitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  summaryAmount: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  section: {
    marginTop: 10,
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  seeAll: {
    fontSize: 14,
    color: '#2196F3',
    fontWeight: '500',
  },
  roomSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    marginTop:10,
  },
  selectedRoomText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  changeRoomButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  changeRoomText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  actionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop:12,
  },
  actionButton: {
    width: '48%',
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  actionIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    textAlign: 'center',
  },
  disabledText: {
    color: '#999',
  },
  activityContainer: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    minHeight: 100,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4, // Add horizontal padding for better spacing
  },
  activityIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  activityDetails: {
    flex: 1,
    marginRight: 8,
    minWidth: 0, // Allow text to shrink properly on Android
    maxWidth: '100%', // Limit width to ensure right section has space
  },
  activityTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 4,
  },
  activityUser: {
    fontSize: 12,
    color: '#666',
  },
  activityRightSection: {
    alignItems: 'flex-end',
    minWidth: 100, // Ensure minimum width for right section
    flexShrink: 0, // Prevent shrinking on Android
  },
  activityAmount: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  activityDate: {
    fontSize: 12,
    color: '#999',
    minWidth: 100, 
    textAlign: 'right', 
  },
  chevronIcon: {
    marginLeft: 8,
  },
  divider: {
    height: 1,
    backgroundColor: '#EEE',
    marginLeft: 52,
  },
  noActivityContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  noActivityText: {
    textAlign: 'center',
    color: '#666',
    fontSize: 16,
    fontWeight: '500',
    marginTop: 16,
  },
  noActivitySubtext: {
    textAlign: 'center',
    color: '#999',
    fontSize: 14,
    marginTop: 4,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 12,
    marginHorizontal: 20,
    marginTop: 12,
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
    color: 'white',
    fontWeight: 'bold',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    backgroundColor: 'white',
    borderRadius:20,
    width: '100%',
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
    marginRight: 10,
  },
  closeButton: {
    padding: 4,
  },
  modalContent: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#333',
    marginBottom: 20,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: '#ccc',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default Home;