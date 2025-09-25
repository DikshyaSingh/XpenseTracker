import { Ionicons } from "@expo/vector-icons";
import { getAuth } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { db } from "../../firebase.config";

type Tx = {
  id: string;
  amount: number;
  type: "income" | "expense";
  createdAt?: any;
  description?: string;
};

const monthShort = (mm: string) => {
  const idx = Math.max(0, Math.min(11, Number(mm) - 1));
  const names = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return names[idx];
};

const formatMonthKey = (key: string) => {
  // key is YYYY-MM
  const [y, m] = key.split("-");
  return `${monthShort(m)} ${y}`;
};

export default function Reports() {
  const auth = getAuth();
  const user = auth.currentUser;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [view, setView] = useState<"monthly" | "yearly">("monthly");

  const fetchRoomId = useCallback(async () => {
    if (!user) return null;
    try {
      const userSnap = await getDoc(doc(db, "users", user.uid));
      const userData = userSnap.exists() ? (userSnap.data() as any) : {};
      let id = userData.currentRoomId || null;
      if (!id) {
        const roomsQ = query(
          collection(db, "rooms"),
          where("members", "array-contains", user.uid)
        );
        const snap = await getDocs(roomsQ);
        if (!snap.empty) id = snap.docs[0].id;
      }
      setRoomId(id);
      return id;
    } catch {
      setError("Failed to load room.");
      return null;
    }
  }, [user]);

  const fetchTransactions = useCallback(async () => {
    if (!user) {
      setError("Not signed in");
      setLoading(false);
      return;
    }
    try {
      setError(null);
      let id = roomId;
      if (!id) id = await fetchRoomId();
      if (!id) {
        setLoading(false);
        return;
      }
      const txRef = collection(db, "rooms", id, "transactions");
      const txQ = query(txRef, orderBy("createdAt", "desc"));
      const snap = await getDocs(txQ);
      const list: Tx[] = [];
      snap.forEach((d) => {
        const data: any = d.data();
        list.push({
          id: d.id,
          amount: Number(data.amount || 0),
          type:
            data.type || (Number(data.amount || 0) >= 0 ? "income" : "expense"),
          createdAt: data.createdAt,
          description: data.description || "",
        });
      });
      setTransactions(list);
    } catch {
      setError("Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [user, roomId, fetchRoomId]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchTransactions();
    setRefreshing(false);
  }, [fetchTransactions]);

  const getMonthKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const getYearKey = (d: Date) => `${d.getFullYear()}`;

  const monthly = useMemo(() => {
    const map: Record<string, { income: number; expense: number }> = {};
    for (const t of transactions) {
      const dt = t.createdAt?.toDate
        ? t.createdAt.toDate()
        : new Date(t.createdAt || Date.now());
      const key = getMonthKey(dt);
      if (!map[key]) map[key] = { income: 0, expense: 0 };
      if (t.amount >= 0) map[key].income += t.amount;
      else map[key].expense += Math.abs(t.amount);
    }
    return Object.entries(map)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ({ key: k, ...v }));
  }, [transactions]);

  const yearly = useMemo(() => {
    const map: Record<string, { income: number; expense: number }> = {};
    for (const t of transactions) {
      const dt = t.createdAt?.toDate
        ? t.createdAt.toDate()
        : new Date(t.createdAt || Date.now());
      const key = getYearKey(dt);
      if (!map[key]) map[key] = { income: 0, expense: 0 };
      if (t.amount >= 0) map[key].income += t.amount;
      else map[key].expense += Math.abs(t.amount);
    }
    return Object.entries(map)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ({ key: k, ...v }));
  }, [transactions]);

  const formatCurrency = (n: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(n);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading reports...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#007AFF"]}
            tintColor={"#007AFF"}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.viewSwitch}>
            <TouchableOpacity
              style={[
                styles.switchBtn,
                view === "monthly" && styles.switchActive,
              ]}
              onPress={() => setView("monthly")}
            >
              <Text
                style={[
                  styles.switchText,
                  view === "monthly" && styles.switchTextActive,
                ]}
              >
                Monthly
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.switchBtn,
                view === "yearly" && styles.switchActive,
              ]}
              onPress={() => setView("yearly")}
            >
              <Text
                style={[
                  styles.switchText,
                  view === "yearly" && styles.switchTextActive,
                ]}
              >
                Yearly
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Ionicons name="warning" size={18} color="#FF3B30" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {view === "monthly" ? (
          <View style={styles.cards}>
            {monthly.length > 0 && (
              <View style={styles.chartCard}>
                <Text style={styles.chartTitle}>Monthly Overview</Text>
                <View style={styles.chartArea}>
                  {(() => {
                    const maxVal = Math.max(
                      ...monthly.map((m) => m.income + m.expense),
                      1
                    );
                    return (
                      <View style={styles.chartBarsRow}>
                        {monthly.map((m) => {
                          const total = m.income + m.expense;
                          const barHeight = Math.max((total / maxVal) * 140, 4);
                          const incomeHeight =
                            (m.income / (total || 1)) * barHeight;
                          const expenseHeight =
                            (m.expense / (total || 1)) * barHeight;
                          return (
                            <View key={m.key} style={styles.chartBarWrapper}>
                              <View
                                style={[styles.chartBar, { height: barHeight }]}
                              >
                                <View
                                  style={[
                                    styles.chartBarIncome,
                                    { height: incomeHeight },
                                  ]}
                                />
                                <View
                                  style={[
                                    styles.chartBarExpense,
                                    { height: expenseHeight },
                                  ]}
                                />
                              </View>
                              <Text style={styles.chartBarLabel}>
                                {monthShort(m.key.split("-")[1])}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    );
                  })()}
                </View>
                <View style={styles.chartLegend}>
                  <View
                    style={[styles.legendDot, { backgroundColor: "#4CAF50" }]}
                  />
                  <Text style={styles.legendText}>Income</Text>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: "#F44336", marginLeft: 12 },
                    ]}
                  />
                  <Text style={styles.legendText}>Expense</Text>
                </View>
              </View>
            )}
            {monthly.map((m) => (
              <View key={m.key} style={styles.card}>
                <Text style={styles.cardTitle}>{formatMonthKey(m.key)}</Text>
                <View style={styles.cardRow}>
                  <Text
                    style={[
                      styles.badge,
                      { backgroundColor: "#E8F5E9", color: "#2E7D32" },
                    ]}
                  >
                    Income {formatCurrency(m.income)}
                  </Text>
                  <Text
                    style={[
                      styles.badge,
                      { backgroundColor: "#FFEBEE", color: "#C62828" },
                    ]}
                  >
                    Expense {formatCurrency(m.expense)}
                  </Text>
                </View>
                <View style={styles.progressBar}>
                  {(() => {
                    const total = m.income + m.expense;
                    const incPct = total ? (m.income / total) * 100 : 0;
                    return (
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressIncome,
                            { width: `${incPct}%` },
                          ]}
                        />
                      </View>
                    );
                  })()}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.cards}>
            {yearly.length > 0 && (
              <View style={styles.chartCard}>
                <Text style={styles.chartTitle}>Yearly Overview</Text>
                <View style={styles.chartArea}>
                  {(() => {
                    const maxVal = Math.max(
                      ...yearly.map((y) => y.income + y.expense),
                      1
                    );
                    return (
                      <View style={styles.chartBarsRow}>
                        {yearly.map((y) => {
                          const total = y.income + y.expense;
                          const barHeight = Math.max((total / maxVal) * 140, 4);
                          const incomeHeight =
                            (y.income / (total || 1)) * barHeight;
                          const expenseHeight =
                            (y.expense / (total || 1)) * barHeight;
                          return (
                            <View key={y.key} style={styles.chartBarWrapper}>
                              <View
                                style={[styles.chartBar, { height: barHeight }]}
                              >
                                <View
                                  style={[
                                    styles.chartBarIncome,
                                    { height: incomeHeight },
                                  ]}
                                />
                                <View
                                  style={[
                                    styles.chartBarExpense,
                                    { height: expenseHeight },
                                  ]}
                                />
                              </View>
                              <Text style={styles.chartBarLabel}>{y.key}</Text>
                            </View>
                          );
                        })}
                      </View>
                    );
                  })()}
                </View>
                <View style={styles.chartLegend}>
                  <View
                    style={[styles.legendDot, { backgroundColor: "#4CAF50" }]}
                  />
                  <Text style={styles.legendText}>Income</Text>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: "#F44336", marginLeft: 12 },
                    ]}
                  />
                  <Text style={styles.legendText}>Expense</Text>
                </View>
              </View>
            )}
            {yearly.map((y) => (
              <View key={y.key} style={styles.card}>
                <Text style={styles.cardTitle}>{y.key}</Text>
                <View style={styles.cardRow}>
                  <Text
                    style={[
                      styles.badge,
                      { backgroundColor: "#E8F5E9", color: "#2E7D32" },
                    ]}
                  >
                    Income {formatCurrency(y.income)}
                  </Text>
                  <Text
                    style={[
                      styles.badge,
                      { backgroundColor: "#FFEBEE", color: "#C62828" },
                    ]}
                  >
                    Expense {formatCurrency(y.expense)}
                  </Text>
                </View>
                <View style={styles.progressBar}>
                  {(() => {
                    const total = y.income + y.expense;
                    const incPct = total ? (y.income / total) * 100 : 0;
                    return (
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressIncome,
                            { width: `${incPct}%` },
                          ]}
                        />
                      </View>
                    );
                  })()}
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>Quick Summary</Text>
          {(() => {
            const income = transactions
              .filter((t) => t.amount >= 0)
              .reduce((s, t) => s + t.amount, 0);
            const expense = transactions
              .filter((t) => t.amount < 0)
              .reduce((s, t) => s + Math.abs(t.amount), 0);
            return (
              <View style={styles.summaryRow}>
                <Text
                  style={[
                    styles.badge,
                    { backgroundColor: "#E3F2FD", color: "#1565C0" },
                  ]}
                >
                  Total Income {formatCurrency(income)}
                </Text>
                <Text
                  style={[
                    styles.badge,
                    { backgroundColor: "#FFF3E0", color: "#EF6C00" },
                  ]}
                >
                  Total Expense {formatCurrency(expense)}
                </Text>
              </View>
            );
          })()}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8F9FA" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, color: "#666" },
  header: { padding: 20, paddingTop: 10 },
  title: { fontSize: 24, fontWeight: "bold", color: "#333" },
  viewSwitch: { flexDirection: "row", marginTop: 12 },
  switchBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#EEE",
    marginRight: 8,
  },
  switchActive: { backgroundColor: "#007AFF" },
  switchText: { color: "#333", fontWeight: "600" },
  switchTextActive: { color: "#FFF" },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFEBEE",
    marginHorizontal: 16,
    padding: 12,
    borderRadius: 8,
  },
  errorText: { color: "#D32F2F", marginLeft: 8 },
  cards: { paddingHorizontal: 16, paddingBottom: 12 },
  chartCard: {
    backgroundColor: "#FFF",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#333",
    marginBottom: 12,
  },
  chartArea: { paddingHorizontal: 6, paddingBottom: 8 },
  chartBarsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  chartBarWrapper: { alignItems: "center", width: 36, marginHorizontal: 4 },
  chartBar: {
    width: 24,
    borderRadius: 6,
    overflow: "hidden",
    justifyContent: "flex-end",
    backgroundColor: "#EEE",
  },
  chartBarIncome: { width: "100%", backgroundColor: "#4CAF50" },
  chartBarExpense: { width: "100%", backgroundColor: "#F44336" },
  chartBarLabel: {
    fontSize: 11,
    color: "#666",
    marginTop: 6,
    textAlign: "center",
    width: "100%",
  },
  chartLegend: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    flexWrap: "wrap",
  },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  legendText: { marginLeft: 6, color: "#555", fontSize: 13, fontWeight: "600" },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#333",
    marginBottom: 8,
  },
  cardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    overflow: "hidden",
    fontWeight: "700",
  },
  progressBar: { marginTop: 4 },
  progressTrack: {
    height: 8,
    backgroundColor: "#EEE",
    borderRadius: 6,
    overflow: "hidden",
  },
  progressIncome: { height: 8, backgroundColor: "#4CAF50" },
  summary: { padding: 16 },
  summaryTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 10,
  },
  summaryRow: { flexDirection: "row", justifyContent: "space-between" },
});
