import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import {
    SafeAreaView,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';

const TransactionDetail = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  
  const {
    transactionId,
    title,
    amount,
    type,
    userName,
    date
  } = params;

  const transactionDate = new Date(date as string);
  const isIncome = type === 'income';
  const amountValue = parseFloat(amount as string);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatFullDate = (date: Date) => {
    return date.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const formatFullTime = (date: Date) => {
    return date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Transaction Icon and Amount */}
        <View style={styles.amountSection}>
          <View style={[
            styles.transactionIcon,
            { backgroundColor: isIncome ? '#E8F5E9' : '#FFEBEE' }
          ]}>
            <Ionicons 
              name={isIncome ? 'arrow-down' : 'arrow-up'} 
              size={32} 
              color={isIncome ? '#4CAF50' : '#F44336'} 
            />
          </View>
          
          <Text style={[
            styles.amount,
            { color: isIncome ? '#4CAF50' : '#F44336' }
          ]}>
            {isIncome ? '+' : ''}{formatCurrency(Math.abs(amountValue))}
          </Text>
          
          <Text style={styles.transactionType}>
            {isIncome ? 'Money Received' : 'Money Spent'}
          </Text>
        </View>

        {/* Transaction Details Card */}
        <View style={styles.detailsCard}>
          <Text style={styles.cardTitle}>Transaction Details</Text>
          
          <View style={styles.detailRow}>
            <View style={styles.detailLeft}>
              <Ionicons name="receipt-outline" size={20} color="#666" />
              <Text style={styles.detailLabel}>Description</Text>
            </View>
            <Text style={styles.detailValue}>{title}</Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.detailRow}>
            <View style={styles.detailLeft}>
              <Ionicons name="person-outline" size={20} color="#666" />
              <Text style={styles.detailLabel}>Added by</Text>
            </View>
            <Text style={styles.detailValue}>{userName}</Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.detailRow}>
            <View style={styles.detailLeft}>
              <Ionicons name="calendar-outline" size={20} color="#666" />
              <Text style={styles.detailLabel}>Date</Text>
            </View>
            <Text style={styles.detailValue}>{formatFullDate(transactionDate)}</Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.detailRow}>
            <View style={styles.detailLeft}>
              <Ionicons name="time-outline" size={20} color="#666" />
              <Text style={styles.detailLabel}>Time</Text>
            </View>
            <Text style={styles.detailValue}>{formatFullTime(transactionDate)}</Text>
          </View>

          <View style={styles.separator} />

          <View style={styles.detailRow}>
            <View style={styles.detailLeft}>
              <Ionicons name="card-outline" size={20} color="#666" />
              <Text style={styles.detailLabel}>Type</Text>
            </View>
            <View style={[
              styles.typeBadge,
              { backgroundColor: isIncome ? '#E8F5E9' : '#FFEBEE' }
            ]}>
              <Text style={[
                styles.typeText,
                { color: isIncome ? '#4CAF50' : '#F44336' }
              ]}>
                {isIncome ? 'Income' : 'Expense'}
              </Text>
            </View>
          </View>

          <View style={styles.separator} />

          <View style={styles.detailRow}>
            <View style={styles.detailLeft}>
              <Ionicons name="finger-print-outline" size={20} color="#666" />
              <Text style={styles.detailLabel}>Transaction ID</Text>
            </View>
            <Text style={[styles.detailValue, styles.transactionId]}>{transactionId}</Text>
          </View>
        </View>

        {/* Status Card */}
        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
            <View style={styles.statusTextContainer}>
              <Text style={styles.statusTitle}>Transaction Successful</Text>
              <Text style={styles.statusSubtitle}>This transaction has been completed</Text>
            </View>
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  amountSection: {
    alignItems: 'center',
    paddingVertical: 40,
    backgroundColor: '#fff',
    marginTop: 20,
    borderRadius: 16,
    marginBottom: 20,
  },
  transactionIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  amount: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  transactionType: {
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
  },
  detailsCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 20,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  detailLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  detailLabel: {
    fontSize: 16,
    color: '#666',
    marginLeft: 12,
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
    textAlign: 'right',
    flex: 1,
  },
  transactionId: {
    fontSize: 12,
    color: '#999',
    fontFamily: 'monospace',
  },
  separator: {
    height: 1,
    backgroundColor: '#E5E5E5',
    marginVertical: 4,
  },
  typeBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  typeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  statusCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  statusSubtitle: {
    fontSize: 14,
    color: '#666',
  },
});

export default TransactionDetail;
