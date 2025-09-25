import { Stack } from "expo-router";

export default function MainLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="room/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="create_room" options={{ presentation: "modal", headerShown: true, title: "Create Room" }} />
      <Stack.Screen name="select_room" options={{ headerShown: true, title: "Select Room" }} />
      <Stack.Screen name="reports" options={{ headerShown: true, title: "Reports" }} />
      <Stack.Screen name="transaction-detail" options={{ headerShown: true, title: "Transaction Detail" }} />
    </Stack>
  );
}