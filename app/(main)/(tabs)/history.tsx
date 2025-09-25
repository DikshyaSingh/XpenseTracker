import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { getAuth } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, Timestamp, updateDoc, where } from 'firebase/firestore';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { Calendar } from 'react-native-calendars';
import Toast from 'react-native-toast-message';
import { db } from '../../../firebase.config';

const History = () => {
  const router = useRouter();
  const auth = getAuth();
  const user = auth.currentUser;

  type Transaction = {
    id: string;
    description?: string;
    amount: number;
    type: 'income' | 'expense';
    createdAt?: any;
    createdBy?: string;
    createdByName?: string;
  };

  type Room = {
    id: string;
    name?: string;
    createdBy?: string;
  };

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [filteredTransactions, setFilteredTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCalendar, setShowCalendar] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [currentTransaction, setCurrentTransaction] = useState<Transaction | null>(null);
  const [editDescription, setEditDescription] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomData, setRoomData] = useState<Room | null>(null);
  const [userIdToName, setUserIdToName] = useState<Record<string, string>>({});

  // Function to get the current room ID, prefer user's currentRoomId
  const fetchUserRoom = useCallback(async () => {
    try {
      setError(null);
      if (!user) {
        setError('User not authenticated. Please sign in again.');
        setLoading(false);
        return null;
      }
      
      // Check user doc for persisted currentRoomId
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      const userData = userSnap.exists() ? userSnap.data() as any : {};
      let currentId = userData.currentRoomId || null;

      // If not set, fallback to first joined room
      if (!currentId) {
        const roomsQueryRef = query(
          collection(db, 'rooms'),
          where('members', 'array-contains', user.uid)
        );
        const roomsSnapshot = await getDocs(roomsQueryRef);
        if (!roomsSnapshot.empty) {
          currentId = roomsSnapshot.docs[0].id;
        }
      }

      if (currentId) {
        const roomSnap = await getDoc(doc(db, 'rooms', currentId));
        if (roomSnap.exists()) {
          setRoomId(currentId);
          setRoomData({ id: currentId, ...(roomSnap.data() as any) });
          return currentId;
        } else {
          setError('Selected room no longer exists.');
        }
      } else {
        setError('No rooms found. Please create or join a room first.');
        setRoomId(null);
        setRoomData(null);
        return null;
      }
    } catch (error) {
      console.error('Error fetching user rooms:', error);
      setError('Failed to load your rooms. Please check your internet connection.');
      setRoomId(null);
      setRoomData(null);
      return null;
    }
  }, [user]);

  const fetchTransactions = useCallback(async () => {
    try {
      setError(null);
      
      if (!user) {
        setError('User not authenticated. Please sign in again.');
        setLoading(false);
        return;
      }

      // If roomId is not available, try to fetch it first
      let currentRoomId = roomId;
      if (!currentRoomId) {
        currentRoomId = await fetchUserRoom();
        if (!currentRoomId) {
          setLoading(false);
          return;
        }
      }
      
      const transactionsRef = collection(db, 'rooms', currentRoomId, 'transactions');
      const transactionsQuery = query(
        transactionsRef,
        orderBy('createdAt', 'desc')
      );
      
      const querySnapshot = await getDocs(transactionsQuery);
      
      const transactionsData: Transaction[] = [];
      const creatorIds = new Set<string>();
      querySnapshot.forEach((document) => {
        const data = document.data();
        const tx: Transaction = {
          id: document.id,
          description: data.description || '',
          amount: Number(data.amount || 0),
          type: data.type || 'expense',
          createdAt: data.createdAt,
          createdBy: data.createdBy,
          createdByName: data.createdByName,
        };
        transactionsData.push(tx);
        if (tx.createdBy) creatorIds.add(tx.createdBy);
      });
      
      // Fetch user names for creators not already included
      const nameMap: Record<string, string> = { ...userIdToName };
      for (const uid of Array.from(creatorIds)) {
        if (!nameMap[uid]) {
          try {
            const userDoc = await getDoc(doc(db, 'users', uid));
            if (userDoc.exists()) {
              const ud: any = userDoc.data();
              nameMap[uid] = ud.displayName || ud.username || (ud.email ? ud.email.split('@')[0] : 'User');
            } else {
              nameMap[uid] = 'User';
            }
          } catch {
            nameMap[uid] = 'User';
          }
        }
      }
      setUserIdToName(nameMap);

      setTransactions(transactionsData);
    } catch (error) {
      console.error('Error fetching transactions:', error);
      setError('Failed to load transactions. Please check your internet connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [roomId, user, fetchUserRoom, userIdToName]);

  // Add pull-to-refresh handler
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      // Refresh both room and transactions
      await fetchUserRoom();
      await fetchTransactions();
    } catch (error) {
      console.error('Error refreshing:', error);
    } finally {
      setRefreshing(false);
    }
  }, [fetchUserRoom, fetchTransactions]);

  const filterTransactions = useCallback(() => {
    let filtered = [...transactions];
    
    const now = new Date();
    switch (selectedFilter) {
      case 'today':
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        filtered = filtered.filter(t => {
          const transactionDate = t.createdAt?.toDate ? t.createdAt.toDate() : new Date(t.createdAt);
          return transactionDate >= todayStart;
        });
        break;
      case 'yesterday':
        const yesterdayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        const yesterdayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        filtered = filtered.filter(t => {
          const transactionDate = t.createdAt?.toDate ? t.createdAt.toDate() : new Date(t.createdAt);
          return transactionDate >= yesterdayStart && transactionDate < yesterdayEnd;
        });
        break;
      case 'month':
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        filtered = filtered.filter(t => {
          const transactionDate = t.createdAt?.toDate ? t.createdAt.toDate() : new Date(t.createdAt);
          return transactionDate >= monthStart;
        });
        break;
      default:
        break;
    }
    
    if (selectedDate) {
      const selectedDateObj = new Date(selectedDate);
      const selectedDateStart = new Date(
        selectedDateObj.getFullYear(),
        selectedDateObj.getMonth(),
        selectedDateObj.getDate()
      );
      const selectedDateEnd = new Date(
        selectedDateObj.getFullYear(),
        selectedDateObj.getMonth(),
        selectedDateObj.getDate() + 1
      );
      
      filtered = filtered.filter(t => {
        const transactionDate = t.createdAt?.toDate ? t.createdAt.toDate() : new Date(t.createdAt);
        return transactionDate >= selectedDateStart && transactionDate < selectedDateEnd;
      });
    }
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(t => 
        t.description && t.description.toLowerCase().includes(query)
      );
    }
    
    setFilteredTransactions(filtered);
  }, [transactions, selectedFilter, searchQuery, selectedDate]);

  // Effects
  useEffect(() => {
    if (user) {
      const loadData = async () => {
        await fetchUserRoom();
        await fetchTransactions();
      };
      loadData();
    } else {
      setError('User not authenticated. Please sign in again.');
      setLoading(false);
    }
  }, [user, fetchUserRoom, fetchTransactions]);

  useEffect(() => {
    filterTransactions();
  }, [filterTransactions]);

  type CalendarDay = { dateString: string };
  const handleDateSelect = (day: CalendarDay) => {
    setSelectedDate(day.dateString);
    setShowCalendar(false);
  };

  const clearDateFilter = () => {
    setSelectedDate('');
  };

  // Check if current user can edit/delete this transaction
  const canUserModifyTransaction = (transaction: Transaction) => {
    if (!user || !roomData) return false;
    
    // User can modify if they created the transaction OR they are the room admin
    return transaction.createdBy === user.uid || roomData.createdBy === user.uid;
  };

  const openEditModal = (transaction: Transaction) => {
    if (!canUserModifyTransaction(transaction)) {
      Toast.show({ type: 'error', text1: 'Permission denied' });
      return;
    }
    
    setCurrentTransaction(transaction);
    setEditDescription(transaction.description || '');
    setEditAmount(transaction.amount.toString());
    setEditModalVisible(true);
  };

  const handleUpdateTransaction = async () => {
    if (!editDescription || !editAmount) {
      Toast.show({ type: 'error', text1: 'Please fill all fields' });
      return;
    }

    try {
      if (!roomId || !currentTransaction) {
        Toast.show({ type: 'error', text1: 'Room not found' });
        return;
      }
      
      const transactionRef = doc(db, 'rooms', roomId, 'transactions', currentTransaction.id);
      await updateDoc(transactionRef, {
        description: editDescription,
        amount: parseFloat(editAmount),
        updatedAt: Timestamp.now()
      });
      
      Toast.show({ type: 'success', text1: 'Transaction updated' });
      setEditModalVisible(false);
      await fetchTransactions();
    } catch (error) {
      console.error('Error updating transaction:', error);
      Toast.show({ type: 'error', text1: 'Failed to update transaction' });
    }
  };

  const handleDeleteTransaction = async (transaction: Transaction) => {
    if (!canUserModifyTransaction(transaction)) {
      Toast.show({ type: 'error', text1: 'Permission denied' });
      return;
    }

    // Simple confirmation flow using toast cues
    try {
      if (!roomId) {
        Toast.show({ type: 'error', text1: 'Room not found' });
        return;
      }
      await deleteDoc(doc(db, 'rooms', roomId, 'transactions', transaction.id));
      Toast.show({ type: 'success', text1: 'Transaction deleted' });
      await fetchTransactions();
    } catch (error) {
      console.error('Error deleting transaction:', error);
      Toast.show({ type: 'error', text1: 'Failed to delete transaction' });
    }
  };

  const formatTransactionDate = (timestamp: any) => {
    if (!timestamp) return 'Unknown date';
    try {
      const parsedDate: Date = timestamp?.toDate ? timestamp.toDate() : (timestamp instanceof Date ? timestamp : new Date(timestamp));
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
    } catch (error) {
      console.error('Error formatting date:', error);
      return 'Invalid date';
    }
  };

  const renderTransaction = ({ item }: { item: Transaction }) => {
    const canModify = canUserModifyTransaction(item);
    
    return (
      <TouchableOpacity 
        style={styles.transactionItem}
        onPress={() => router.push({
          pathname: '/(main)/transaction-detail',
          params: {
            transactionId: item.id,
            title: item.description || 'No description',
            amount: item.amount.toString(),
            type: item.type,
            userName: item.createdByName || (item.createdBy ? userIdToName[item.createdBy] : null) || 'Unknown User',
            date: item.createdAt?.toDate ? item.createdAt.toDate().toISOString() : new Date(item.createdAt).toISOString(),
            formattedDate: formatTransactionDate(item.createdAt)
          }
        })}
        activeOpacity={0.7}
      >
        <View style={styles.transactionIcon}>
          <Ionicons 
            name={item.type === 'income' ? 'arrow-down' : 'arrow-up'} 
            size={20} 
            color={item.type === 'income' ? '#4CAF50' : '#FF3B30'} 
          />
        </View>
        
        <View style={styles.transactionDetails}>
          <Text style={styles.transactionDescription} numberOfLines={2}>
            {item.description || 'No description'}
          </Text>
          <Text style={styles.transactionDate}>
            {formatTransactionDate(item.createdAt)}
          </Text>
          {item.createdBy !== user?.uid && (
            <Text style={styles.transactionAddedByText}>
              Added by {item.createdByName || (item.createdBy ? userIdToName[item.createdBy] : null) || 'Unknown User'}
            </Text>
          )}
        </View>
        
        <View style={styles.transactionAmountContainer}>
          <Text style={[
            styles.transactionAmount,
            { color: item.type === 'income' ? '#4CAF50' : '#FF3B30' }
          ]}>
            {item.type === 'income' ? '+' : '-'} ₹{Math.abs(item.amount || 0).toFixed(2)}
          </Text>
        </View>
        
        <View style={styles.transactionActions}>
          <TouchableOpacity 
            onPress={(e) => {
              e.stopPropagation();
              openEditModal(item);
            }}
            style={styles.actionButton}
            disabled={!canModify}
          >
            <Ionicons 
              name="create-outline" 
              size={20} 
              color={canModify ? "#007AFF" : "#CCC"} 
            />
          </TouchableOpacity>
          <TouchableOpacity 
            onPress={(e) => {
              e.stopPropagation();
              handleDeleteTransaction(item);
            }}
            style={styles.actionButton}
            disabled={!canModify}
          >
            <Ionicons 
              name="trash-outline" 
              size={20} 
              color={canModify ? "#FF3B30" : "#CCC"} 
            />
          </TouchableOpacity>
        </View>
        
        <Ionicons name="chevron-forward" size={16} color="#ccc" style={styles.chevronIcon} />
      </TouchableOpacity>
    );
  };

  const handleRetry = async () => {
    setLoading(true);
    setError(null);
    await fetchUserRoom();
    await fetchTransactions();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading transactions...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Sticky Header */}
      <View style={styles.stickyHeader}>
        {error && filteredTransactions.length > 0 && (
          <View style={styles.errorContainer}>
            <Ionicons name="warning" size={20} color="#FF3B30" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={handleRetry} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Search Box */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#999" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by description"
            placeholderTextColor={"#999"}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={20} color="#999" />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Filter Options */}
        <View style={styles.filterContainer}>
          <TouchableOpacity
            style={[styles.filterButton, selectedFilter === 'all' && styles.filterButtonActive]}
            onPress={() => setSelectedFilter('all')}
          >
            <Text style={[styles.filterButtonText, selectedFilter === 'all' && styles.filterButtonTextActive]}>All</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterButton, selectedFilter === 'today' && styles.filterButtonActive]}
            onPress={() => setSelectedFilter('today')}
          >
            <Text style={[styles.filterButtonText, selectedFilter === 'today' && styles.filterButtonTextActive]}>Today</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterButton, selectedFilter === 'yesterday' && styles.filterButtonActive]}
            onPress={() => setSelectedFilter('yesterday')}
          >
            <Text style={[styles.filterButtonText, selectedFilter === 'yesterday' && styles.filterButtonTextActive]}>Yesterday</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterButton, selectedFilter === 'month' && styles.filterButtonActive]}
            onPress={() => setSelectedFilter('month')}
          >
            <Text style={[styles.filterButtonText, selectedFilter === 'month' && styles.filterButtonTextActive]}>This Month</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterButton, selectedDate !== '' && styles.filterButtonActive]}
            onPress={() => setShowCalendar(true)}
          >
            <Text style={[styles.filterButtonText, selectedDate !== '' && styles.filterButtonTextActive]}>
              {selectedDate ? new Date(selectedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Select Date'}
            </Text>
          </TouchableOpacity>
          {selectedDate && (
            <TouchableOpacity style={styles.clearDateButton} onPress={clearDateFilter}>
              <Ionicons name="close" size={16} color="#FF3B30" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Scrollable Transaction List */}
      <FlatList
        data={filteredTransactions}
        renderItem={renderTransaction}
        keyExtractor={item => item.id}
        contentContainerStyle={{ paddingBottom: 16, flexGrow: 1 }}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListHeaderComponent={
          <View style={styles.resultsContainer}>
            <Text style={styles.resultsText}>
              {filteredTransactions.length} transactions found
            </Text>
          </View>
        }
        ListEmptyComponent={(
          <View style={styles.emptyState}>
            <Ionicons name="receipt-outline" size={64} color="#CCC" />
            <Text style={styles.emptyStateText}>No transactions found</Text>
            <Text style={styles.emptyStateSubtext}>
              {searchQuery || selectedDate || selectedFilter !== 'all' 
                ? 'Try changing your search or filters' 
                : 'Your transactions will appear here'}
            </Text>
          </View>
        )}
      />

      {/* Calendar Modal */}
      <Modal
        visible={showCalendar}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCalendar(false)}
      >
        <View style={styles.calendarModal}>
          <View style={styles.calendarContainer}>
            <Calendar
              onDayPress={handleDateSelect}
              markedDates={{
                [selectedDate]: { selected: true, selectedColor: '#007AFF' }
              }}
              theme={{
                todayTextColor: '#007AFF',
                arrowColor: '#007AFF',
                selectedDayBackgroundColor: '#007AFF',
                selectedDayTextColor: '#ffffff'
              }}
            />
            <TouchableOpacity
              style={styles.closeCalendarButton}
              onPress={() => setShowCalendar(false)}
            >
              <Text style={styles.closeCalendarText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Edit Transaction Modal */}
      <Modal
        visible={editModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.editModal}>
          <View style={styles.editModalContent}>
            <Text style={styles.editModalTitle}>Edit Transaction</Text>
            
            <View style={styles.editInputContainer}>
              <Text style={styles.editInputLabel}>Description</Text>
              <TextInput
                style={styles.editInput}
                value={editDescription}
                onChangeText={setEditDescription}
                placeholder="Enter description"
              />
            </View>
            
            <View style={styles.editInputContainer}>
              <Text style={styles.editInputLabel}>Amount</Text>
              <TextInput
                style={styles.editInput}
                value={editAmount}
                onChangeText={setEditAmount}
                placeholder="Enter amount"
                keyboardType="decimal-pad"
              />
            </View>
            
            <View style={styles.editModalButtons}>
              <TouchableOpacity
                style={[styles.editModalButton, styles.cancelButton]}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.editModalButton, styles.updateButton]}
                onPress={handleUpdateTransaction}
              >
                <Text style={styles.updateButtonText}>Update</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  stickyHeader: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
    paddingBottom: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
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
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
  },

  refreshButton: {
    padding: 8,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 16,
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
    color: 'white',
    fontWeight: 'bold',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    margin: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EEE',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 48,
    fontSize: 16,
  },
  filterContainer: {
    paddingHorizontal: 16,
    marginBottom: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  filterButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F0F0F0',
    marginRight: 8,
    marginBottom: 8,
  },
  filterButtonActive: {
    backgroundColor: '#007AFF',
  },
  filterButtonText: {
    color: '#666',
    fontWeight: '500',
    fontSize: 13,
  },
  filterButtonTextActive: {
    color: '#fff',
  },
  clearDateButton: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFEBEE',
    marginLeft: 8,
  },
  calendarModal: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  calendarContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    width: '90%',
  },
  closeCalendarButton: {
    marginTop: 16,
    padding: 12,
    alignItems: 'center',
    backgroundColor: '#F0F0F0',
    borderRadius: 8,
  },
  closeCalendarText: {
    color: '#333',
    fontWeight: '500',
  },
  resultsContainer: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  resultsText: {
    marginVertical:8,

    fontSize: 14,
    color: '#666',
  },
  transactionsList: {
    padding: 16,
  },
  transactionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  transactionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F0F8FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  transactionDetails: {
    flex: 1,
  },
  transactionDescription: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 4,
  },
  transactionDate: {
    fontSize: 12,
    color: '#999',
  },
  transactionAmountContainer: {
    marginRight: 12,
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  transactionAddedByText: {
    fontSize: 12,
    color: '#777',
    marginTop: 4,
  },
  transactionActions: {
    flexDirection: 'row',
  },
  actionButton: {
    padding: 8,
    marginLeft: 8,
  },
  chevronIcon: {
    marginLeft: 8,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyStateText: {
    fontSize: 18,
    color: '#666',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  editModal: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  editModalContent: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    width: '90%',
  },
  editModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 24,
    textAlign: 'center',
  },
  editInputContainer: {
    marginBottom: 16,
  },
  editInputLabel: {
    fontSize: 16,
    color: '#333',
    marginBottom: 8,
  },
  editInput: {
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  editModalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  editModalButton: {
    flex: 1,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 8,
  },
  cancelButton: {
    backgroundColor: '#F0F0F0',
  },
  cancelButtonText: {
    color: '#333',
    fontWeight: 'bold',
  },
  updateButton: {
    backgroundColor: '#007AFF',
  },
  updateButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default History;