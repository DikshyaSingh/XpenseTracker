import NetInfo, { NetInfoSubscription } from "@react-native-community/netinfo";
import { Stack, useRouter } from "expo-router";
import { onAuthStateChanged, type User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import Toast from "react-native-toast-message";
import { auth } from "../firebase.config";
import { configureNotificationHandler, registerForPushNotificationsAsync } from "../utils/notifications";

export default function RootLayout() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isConnected, setIsConnected] = useState<boolean | null>(null);

  // Connectivity subscription
  useEffect(() => {
    let unsubscribeNetInfo: NetInfoSubscription | null = null;

    // Initial fetch
    NetInfo.fetch()
      .then((state) => {
        setIsConnected(
          Boolean(state.isConnected && state.isInternetReachable !== false)
        );
      })
      .catch(() => setIsConnected(false));

    // Subscribe to changes
    unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      setIsConnected(
        Boolean(state.isConnected && state.isInternetReachable !== false)
      );
    });

    return () => {
      if (unsubscribeNetInfo) unsubscribeNetInfo();
    };
  }, []);

  const retryConnectivityCheck = useCallback(() => {
    NetInfo.fetch()
      .then((state) => {
        setIsConnected(
          Boolean(state.isConnected && state.isInternetReachable !== false)
        );
      })
      .catch(() => setIsConnected(false));
  }, []);

  useEffect(() => {
    // Listen for authentication state changes
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      console.log('Auth state changed:', u ? `User logged in: ${u.email}` : 'User logged out');
      console.log('User details:', u ? { uid: u.uid, email: u.email, emailVerified: u.emailVerified } : null);
      setUser(u);
      setLoading(false);
    }, (error) => {
      console.error('Auth state change error:', error);
      setLoading(false);
    });

    // Cleanup subscription on unmount
    return () => unsubscribe();
  }, []);

  // Redirect based on authentication + email verification status
  useEffect(() => {
    if (!loading && isConnected) {
      console.log('Redirecting based on auth state:', { user: !!user, emailVerified: user?.emailVerified });
      if (user) {
        if (!user.emailVerified) {
          console.log('Redirecting to verify-email');
          router.replace("/(auth)/verify-email");
        } else {
          console.log('Redirecting to home');
          router.replace("/(main)/(tabs)/home");
        }
      } else {
        console.log('Redirecting to login');
        router.replace("/(auth)");
      }
    }
  }, [user, loading, isConnected, router]);

  // Notifications: configure handler once
  useEffect(() => {
    configureNotificationHandler().catch(() => {});
  }, []);

  // Notifications: register for push when user is logged in
  useEffect(() => {
    if (!user || !isConnected) return;
    registerForPushNotificationsAsync(user.uid).catch(() => {});
  }, [user, isConnected, router]);

  // If connectivity unknown or checking auth, show a loader
  if (loading || isConnected === null) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  // If offline, block navigation and show offline screen
  if (!isConnected) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          padding: 24,
          backgroundColor: "#fff",
        }}
      >
        <Text
          style={{
            fontSize: 22,
            fontWeight: "700",
            color: "#333",
            textAlign: "center",
          }}
        >
          You are offline
        </Text>
        <Text
          style={{
            marginTop: 8,
            fontSize: 14,
            color: "#666",
            textAlign: "center",
          }}
        >
          Please check your internet connection to continue.
        </Text>
        <TouchableOpacity
          onPress={retryConnectivityCheck}
          style={{
            marginTop: 20,
            backgroundColor: "#007AFF",
            paddingVertical: 12,
            paddingHorizontal: 20,
            borderRadius: 10,
          }}
        >
          <Text style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>
            Retry
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Show loading indicator while checking auth state
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(main)" />
      </Stack>
      <Toast />
    </>
  );
}
