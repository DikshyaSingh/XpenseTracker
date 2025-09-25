import { Ionicons } from "@expo/vector-icons";
import { getAuth } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from "firebase/firestore";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Toast from "react-native-toast-message";
import { db } from "../../../firebase.config";

type Message = {
  id: string;
  text: string;
  createdAt?: any;
  createdBy?: string;
  createdByName?: string;
};

type MessageWithDate = Message & {
  dateGroup?: string;
  timeString?: string;
};

export default function ChatTab() {
  const auth = getAuth();
  const user = auth.currentUser;
  const [roomId, setRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageWithDate[]>([]);
  const [messageText, setMessageText] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const mountedRef = useRef<boolean>(false);
  const listRef = useRef<FlatList<MessageWithDate> | null>(null);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const INVERTED = true;

  // Helper function to format date like WhatsApp
  const formatMessageDate = (timestamp: any): { dateGroup: string; timeString: string } => {
    if (!timestamp) return { dateGroup: '', timeString: '' };
    
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const messageDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    
    let dateGroup = '';
    if (messageDate.getTime() === today.getTime()) {
      dateGroup = 'Today';
    } else if (messageDate.getTime() === yesterday.getTime()) {
      dateGroup = 'Yesterday';
    } else {
      const diffTime = Math.abs(now.getTime() - date.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays <= 7) {
        dateGroup = date.toLocaleDateString('en-US', { weekday: 'long' });
      } else {
        dateGroup = date.toLocaleDateString('en-US', { 
          month: 'short', 
          day: 'numeric',
          year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
        });
      }
    }
    
    const timeString = date.toLocaleTimeString('en-US', { 
      hour: 'numeric', 
      minute: '2-digit',
      hour12: true 
    });
    
    return { dateGroup, timeString };
  };

  const fetchCurrentRoomId = useCallback(async () => {
    if (!user) return null;
    try {
      const userSnap = await getDoc(doc(db, "users", user.uid));
      const ud = userSnap.exists() ? (userSnap.data() as any) : {};
      let rid = ud.currentRoomId || null;
      if (!rid) {
        const roomsQ = query(
          collection(db, "rooms"),
          where("members", "array-contains", user.uid)
        );
        const snap = await getDocs(roomsQ);
        if (!snap.empty) rid = snap.docs[0].id;
      }
      setRoomId(rid);
      return rid;
    } catch {
      Toast.show({ type: "error", text1: "Failed to load current room" });
      return null;
    }
  }, [user]);

  // Track keyboard and mount/unmount
  useEffect(() => {
    mountedRef.current = true;
    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      setKeyboardOffset(e.endCoordinates.height);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => setKeyboardOffset(0));
    return () => {
      mountedRef.current = false;
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Live-subscribe to currentRoomId so switching rooms updates chat immediately
  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const unsubUser = onSnapshot(doc(db, "users", user.uid), (snap) => {
      const ud: any = snap.exists() ? snap.data() : {};
      const rid = ud.currentRoomId || null;
      // Clear messages immediately when switching
      setMessages([]);
      setRoomId(rid);
    }, () => {
      // On error fallback to one-time fetch
      fetchCurrentRoomId();
    });
    return () => {
      unsubUser();
    };
  }, [user, fetchCurrentRoomId]);

  // Subscribe to messages for the active room
  useEffect(() => {
    let unsubscribe: undefined | (() => void);
    if (!user || !roomId) {
      setLoading(false);
      setMessages([]);
      return;
    }
    try {
      const msgsRef = collection(db, "rooms", roomId, "messages");
      const q = query(msgsRef, orderBy("createdAt", "asc"));
      unsubscribe = onSnapshot(q, (snap) => {
        if (!mountedRef.current) return;
        const list: MessageWithDate[] = [];
        snap.forEach((d) => {
          const data: any = d.data();
          const { dateGroup, timeString } = formatMessageDate(data.createdAt);
          list.push({
            id: d.id,
            text: data.text || "",
            createdAt: data.createdAt,
            createdBy: data.createdBy,
            createdByName: data.createdByName,
            dateGroup,
            timeString,
          });
        });
        setMessages(list);
        setLoading(false);
      });
    } catch {
      Toast.show({ type: "error", text1: "Failed to load chat" });
      setLoading(false);
    }
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user, roomId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchCurrentRoomId();
    setRefreshing(false);
  }, [fetchCurrentRoomId]);

  const handleSendMessage = async () => {
    if (!user) {
      Toast.show({ type: "error", text1: "Please login to chat" });
      return;
    }
    const rid = roomId || (await fetchCurrentRoomId());
    if (!rid) return;
    if (!messageText.trim()) {
      Toast.show({ type: "info", text1: "Type a message" });
      return;
    }
    setSending(true);
    try {
      await addDoc(collection(db, "rooms", rid, "messages"), {
        text: messageText.trim(),
        createdAt: Timestamp.now(),
        createdBy: user.uid,
        createdByName: user.displayName || "User",
      });
      setMessageText("");
    } catch {
      Toast.show({ type: "error", text1: "Failed to send message" });
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator color="#007AFF" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {!roomId ? (
          <View style={styles.center}>
            <Text style={{ color: "#666" }}>
              Join or create a room to start chatting
            </Text>
          </View>
        ) : (
          <FlatList
            data={[...messages].reverse()}
            inverted={INVERTED}
            ref={(r) => {
              listRef.current = r;
            }}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[
              styles.list,
              INVERTED ? { paddingTop: 76, paddingBottom: 0 } : { paddingBottom: 76 }
            ]}
            renderItem={({ item, index }) => {
              const prevItem = index < messages.length - 1 ? messages[messages.length - 1 - index - 1] : null;
              const showDateSeparator = !prevItem || prevItem.dateGroup !== item.dateGroup;
              
              return (
                <View>
                  {showDateSeparator && item.dateGroup && (
                    <View style={styles.dateSeparator}>
                      <Text style={styles.dateSeparatorText}>{item.dateGroup}</Text>
                    </View>
                  )}
                  <View
                    style={[
                      styles.bubble,
                      item.createdBy === user?.uid ? styles.me : styles.other,
                    ]}
                  >
                    <Text style={styles.sender}>
                      {item.createdBy === user?.uid
                        ? "You"
                        : item.createdByName || "Member"}
                    </Text>
                    <Text style={styles.text}>{item.text}</Text>
                    <Text style={[
                      styles.timestamp,
                      item.createdBy === user?.uid ? styles.timestampMe : styles.timestampOther
                    ]}>
                      {item.timeString}
                    </Text>
                  </View>
                </View>
              );
            }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={["#007AFF"]}
                tintColor={"#007AFF"}
              />
            }
          />
        )}
        <View style={[styles.inputRow, { bottom: keyboardOffset }]}>
          <TextInput
            style={styles.input}
            placeholder="Type a message"
            placeholderTextColor={"#999"}
            value={messageText}
            onChangeText={setMessageText}
          />
          <TouchableOpacity
            style={[
              styles.send,
              (sending || !messageText.trim()) && styles.sendDisabled,
            ]}
            onPress={handleSendMessage}
            disabled={sending || !messageText.trim()}
          >
            <Ionicons name="send" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
    container: { 
      flex: 1, 
      backgroundColor: "#F8F9FA" 
    },
    center: { 
      flex: 1, 
      justifyContent: "center", 
      alignItems: "center" 
    },
    list: { 
      padding: 12,
      paddingBottom: 76 // Space for input
    },
    bubble: { 
      padding: 12, 
      borderRadius: 16, 
      marginBottom: 8, 
      maxWidth: "80%",
      minWidth: "20%", // Ensure minimum width
    },
    me: { 
      backgroundColor: "#E3F2FD", 
      alignSelf: "flex-end",
      marginLeft: "20%", // Push to right side
    },
    other: { 
      backgroundColor: "#fff", 
      alignSelf: "flex-start",
      marginRight: "20%", // Push to left side
      borderWidth: 1,
      borderColor: "#EEE",
    },
    sender: { 
      fontSize: 12, 
      color: "#666", 
      marginBottom: 4,
      fontWeight: "500",
    },
    text: {
      fontSize: 16, // Slightly larger font
      color: "#333",
      lineHeight: 20, // Better line spacing
      flexShrink: 1, // Allow text to wrap
      flexWrap: 'wrap', // Ensure text wrapping
    },
    inputRow: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: "row",
      alignItems: "center",
      padding: 12,
      backgroundColor: "#fff",
      borderTopWidth: 1,
      borderTopColor: "#EEE",
    },
    input: {
      flex: 1,
      backgroundColor: "#f8f9fa",
      borderWidth: 1,
      borderColor: "#EEE",
      borderRadius: 24, // More rounded
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginRight: 8,
      fontSize: 16,
      maxHeight: 100, // Limit height for multiline
    },
    send: { 
      backgroundColor: "#007AFF", 
      padding: 12, 
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      width: 44,
      height: 44,
    },
    sendDisabled: { 
      backgroundColor: "#9EC9FF" 
    },
    dateSeparator: {
      alignItems: 'center',
      marginVertical: 12,
    },
    dateSeparatorText: {
      backgroundColor: '#E0E0E0',
      color: '#666',
      fontSize: 12,
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 12,
      fontWeight: '500',
    },
    timestamp: {
      fontSize: 10,
      marginTop: 4,
      opacity: 0.7,
    },
    timestampMe: {
      color: '#666',
      textAlign: 'right',
    },
    timestampOther: {
      color: '#999',
      textAlign: 'left',
    },
  });
