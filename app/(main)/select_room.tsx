import { useRouter } from 'expo-router';
import { getAuth } from 'firebase/auth';
import { arrayUnion, collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import Toast from 'react-native-toast-message';
import { db } from '../../firebase.config';

export default function SelectRoomScreen() {
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const auth = getAuth();
  const user = auth.currentUser;

  const handleJoinRoom = async () => {
    if (!user) {
      Toast.show({ type: 'error', text1: 'Please log in to join a room' });
      router.replace('/(auth)');
      return;
    }

    if (!inviteCode.trim()) {
      Toast.show({ type: 'error', text1: 'Please enter an invite code' });
      return;
    }

    setLoading(true);

    try {
      // Get all rooms to search for the invite code
      const roomsRef = collection(db, 'rooms');
      const roomsSnapshot = await getDocs(roomsRef);
      
      let targetRoom: any = null;
      let roomId: string | null = null;
      
      roomsSnapshot.forEach((doc) => {
        const roomData = doc.data();
        if (roomData.inviteCode && roomData.inviteCode.toUpperCase() === inviteCode.trim().toUpperCase()) {
          targetRoom = roomData;
          roomId = doc.id;
        }
      });
      
      if (!targetRoom) {
        Toast.show({ type: 'error', text1: 'Invalid invite code' });
        return;
      }
      
      // Check if user is already a member
      if (targetRoom.members && (targetRoom.members as string[]).includes(user.uid)) {
        Toast.show({ type: 'info', text1: 'Already a member', text2: 'Redirecting to home...' });
        // Redirect to home page instead of room detail page
        router.replace('/(main)/(tabs)/home');
        return;
      }

      // Add user to the room members
      const roomRef = doc(db, 'rooms', roomId!);
      await updateDoc(roomRef, {
        members: arrayUnion(user.uid),
        updatedAt: new Date()
      });

      // Also update user document to track joined rooms
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        roomsJoined: arrayUnion(roomId),
        currentRoomId: roomId,
        updatedAt: new Date()
      });

      Toast.show({ type: 'success', text1: `Joined ${(targetRoom as any).name || 'room'}` });
      // Redirect to home page instead of room detail page
      router.replace('/(main)/(tabs)/home');
      
    } catch (error: any) {
      console.error('Error joining room:', error);
      
      if (error?.code === 'permission-denied') {
        Toast.show({ type: 'error', text1: 'Permission denied' });
      } else if (error?.code === 'unavailable') {
        Toast.show({ type: 'error', text1: 'Network error. Try again.' });
      } else {
        Toast.show({ type: 'error', text1: 'Failed to join room. Try again.' });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Join or Create a Room</Text>
      <Text style={styles.subtitle}>
        Create a new room or join an existing one with an invite code
      </Text>
      
      <TouchableOpacity 
        style={styles.button}
        onPress={() => router.push('/create_room')}
      >
        <Text style={styles.buttonText}>Create New Room</Text>
      </TouchableOpacity>
      
      <View style={styles.separator}>
        <View style={styles.separatorLine} />
        <Text style={styles.separatorText}>OR</Text>
        <View style={styles.separatorLine} />
      </View>
      
      <View style={styles.joinSection}>
        <Text style={styles.sectionTitle}>Join with Invite Code</Text>
        <Text style={styles.sectionDescription}>
          Enter the invite code provided by the room admin
        </Text>
        
        <TextInput
          style={styles.input}
          placeholder="Enter invite code"
          value={inviteCode}
          onChangeText={setInviteCode}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        
        <TouchableOpacity 
          style={[styles.button, styles.joinButton, loading && styles.disabledButton]}
          onPress={handleJoinRoom}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Join Room</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.infoBox}>
        <Text style={styles.infoTitle}>How it works</Text>
        <View style={styles.infoItem}>
          <Text style={styles.infoBullet}>•</Text>
          <Text style={styles.infoText}>Create a room to start tracking expenses with others</Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.infoBullet}>•</Text>
          <Text style={styles.infoText}>Share the invite code with people you want to join</Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.infoBullet}>•</Text>
          <Text style={styles.infoText}>All room members can add and view expenses</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 8,
    color: '#1a1a1a',
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 40,
    color: '#666',
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 18,
    borderRadius: 14,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  joinButton: {
    backgroundColor: '#34C759',
    shadowColor: '#34C759',
  },
  disabledButton: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 30,
  },
  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e0e0e0',
  },
  separatorText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
    marginHorizontal: 16,
  },
  joinSection: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#1a1a1a',
  },
  sectionDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    marginBottom: 20,
    textAlign: 'center',
    fontWeight: '600',
  },
  infoBox: {
    backgroundColor: '#f0f8ff',
    borderRadius: 12,
    padding: 20,
    marginTop: 20,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#007AFF',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  infoBullet: {
    color: '#007AFF',
    marginRight: 8,
    fontSize: 16,
    marginTop: 2,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: '#444',
    lineHeight: 20,
  },
});