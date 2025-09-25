// app/create_room.tsx
import { useRouter } from 'expo-router';
import { getAuth } from 'firebase/auth';
import { arrayUnion, doc, setDoc, updateDoc } from 'firebase/firestore';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import Toast from 'react-native-toast-message';
import { db } from '../../firebase.config';

export default function CreateRoomScreen() {
  const [roomName, setRoomName] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const auth = getAuth();
  const user = auth.currentUser;

  const generateInviteCode = () => {
    // Generate a 6-character alphanumeric code
    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += characters.charAt(Math.floor(Math.random() * characters.length));
    }
    return result;
  };

  const generateRoomId = (name:any) => {
    // Create a URL-friendly ID based on room name + random string
    const normalizedName = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
    
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    return `${normalizedName}-${randomSuffix}`;
  };

  const createRoom = async () => {
    if (!roomName.trim()) {
      Toast.show({ type: 'error', text1: 'Room name is required' });
      return;
    }

    if (!user) {
      Toast.show({ type: 'error', text1: 'Please login to create a room' });
      router.replace('/(auth)');
      return;
    }

    setLoading(true);

    try {
      const inviteCode = generateInviteCode();
      const roomId = generateRoomId(roomName);
      
      // Create room document with custom ID
      const roomRef = doc(db, 'rooms', roomId);
      await setDoc(roomRef, {
        id: roomId,
        name: roomName.trim(),
        createdBy: user.uid,
        creatorName: user.displayName || 'Unknown User',
        createdAt: new Date(),
        members: [user.uid],
        memberCount: 1,
        inviteCode: inviteCode,
        expenses: [],
        income: [],
      });

      // Add room to user's rooms array and set as current
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        roomsJoined: arrayUnion(roomId),
        currentRoomId: roomId,
        updatedAt: new Date()
      });

      Toast.show({ type: 'success', text1: 'Room created', text2: `Invite: ${inviteCode}` });
      router.replace('/(main)/(tabs)/home');

    } catch (error) {
      console.error('Error creating room:', error);
      Toast.show({ type: 'error', text1: 'Failed to create room' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.header}>
          <Text style={styles.title}>Create New Room</Text>
          <Text style={styles.subtitle}>Start tracking expenses with others</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Room Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter a name for your room"
              placeholderTextColor="#999"
              value={roomName}
              onChangeText={setRoomName}
              maxLength={30}
            />
            <Text style={styles.charCount}>{roomName.length}/30</Text>
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.disabledButton]}
            onPress={createRoom}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Create Room</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backButtonText}>Back to Room Selection</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollContainer: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  form: {
    width: '100%',
  },
  inputContainer: {
    marginBottom: 25,
  },
  label: {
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
  },
  charCount: {
    fontSize: 12,
    color: '#999',
    textAlign: 'right',
    marginTop: 4,
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 15,
  },
  disabledButton: {
    backgroundColor: '#ccc',
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  backButton: {
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  backButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
  },
});