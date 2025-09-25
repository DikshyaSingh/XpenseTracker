import { Ionicons } from "@expo/vector-icons"; // Expo’s icon pack
import { Tabs, useRouter } from "expo-router";
import { TouchableOpacity } from "react-native";

export default function TabsLayout() {
  const router = useRouter();
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerTitleStyle:{
          fontWeight: "bold", 
        },
        headerTitleAlign: 'center', // This centers the title
        tabBarActiveTintColor: "#2e86de",   // Active icon/text color
        tabBarInactiveTintColor: "gray",   // Inactive icon/text color
        tabBarStyle: {
          backgroundColor: "#fff",         // Background color
          borderTopWidth: 1,
          borderTopColor: "#ddd",
          height: 72,
          paddingBottom: 14,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 12,
        },
        headerRight: () => (
          <TouchableOpacity
            onPress={() => {
              try {
                router.push('/(main)/settings/notifications');
              } catch {}
            }}
            style={{ paddingHorizontal: 16 }}
          >
            <Ionicons name="notifications-outline" size={22} color="#111" />
          </TouchableOpacity>
        ),
      }}
    >
      <Tabs.Screen
        name="home"
        
        options={{
          title:"Xpense Tracker",
          tabBarLabel: "Home",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title:"Transaction History",
          tabBarLabel: "History",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="time-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title:"Chat",
          tabBarLabel: "Chat",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-ellipses-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title:"Profile",
          tabBarLabel: "Profile",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
