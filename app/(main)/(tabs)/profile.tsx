import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage'; // Add this import
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { getAuth, signOut, updateProfile } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { db } from '../../../firebase.config';

const Profile = () => {
  const router = useRouter();
  const auth = getAuth();
  const user = auth.currentUser;
  
  type Room = {
    id: string;
    name?: string;
    balance?: number;
    members?: string[];
    createdBy?: string;
    inviteCode?: string;
  };

  type UserData = {
    isAdmin: boolean;
    username: string;
    email: string;
    roomsJoined: string[];
    createdAt: any;
    photoURL?: string;
  };

  const [userData, setUserData] = useState<UserData>({
    isAdmin: false,
    username: '',
    email: user?.email || '',
    roomsJoined: [],
    createdAt: null,
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [userRooms, setUserRooms] = useState<Room[]>([]);
  const [roomInvites, setRoomInvites] = useState<Room[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [localProfileImage, setLocalProfileImage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null);

  // Key for storing profile image in AsyncStorage
  const PROFILE_IMAGE_KEY = `profile_image_${user?.uid}`;

  // Load profile image from local storage on component mount
  useEffect(() => {
    const loadProfileImage = async () => {
      try {
        const imageUri = await AsyncStorage.getItem(PROFILE_IMAGE_KEY);
        if (imageUri) {
          setLocalProfileImage(imageUri);
        }
      } catch (error) {
        console.error('Error loading profile image from storage:', error);
      }
    };

    if (user) {
      loadProfileImage();
    }
  }, [user, PROFILE_IMAGE_KEY]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      setError(null);
      await fetchUserData();
      await fetchUserRooms();
      // Reload local profile image
      try {
        if (user) {
          const imageUri = await AsyncStorage.getItem(PROFILE_IMAGE_KEY);
          setLocalProfileImage(imageUri);
        }
      } catch {}
    } finally {
      setRefreshing(false);
    }
  };

  const fetchUserData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      setError('No user logged in');
      return;
    }
    
    try {
      setError(null);
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        setUserData(prev => ({
          ...prev,
          ...data
        }));
        setCurrentRoomId((data as any).currentRoomId || null);
      } else {
        setError('User document not found');
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
      setError('Failed to load user data');
      Alert.alert('Error', 'Failed to load user data');
    } finally {
      setLoading(false);
    }
  }, [user]);

  const fetchUserRooms = useCallback(async () => {
    if (!user) {
      setError('No user logged in');
      return;
    }
    
    try {
      setError(null);
      const roomsQuery = query(
        collection(db, 'rooms'),
        where('members', 'array-contains', user.uid)
      );
      const roomsSnapshot = await getDocs(roomsQuery);
      const rooms = roomsSnapshot.docs.map(d => ({
        id: d.id,
        ...(d.data() as Partial<Room>),
      })) as Room[];
      
      setUserRooms(rooms);
      
      const adminRooms = rooms.filter(room => room.createdBy === user.uid);
      setRoomInvites(adminRooms);
      
    } catch (error) {
      console.error('Error fetching user rooms:', error);
      setError('Failed to load room data');
    }
  }, [user]);

  useEffect(() => {
    fetchUserData();
    fetchUserRooms();
  }, [fetchUserData, fetchUserRooms]);

  const setActiveRoom = async (roomId: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        currentRoomId: roomId,
        updatedAt: new Date()
      });
      setCurrentRoomId(roomId);
      Alert.alert('Active room updated');
    } catch (e) {
      console.error('Failed to set active room', e);
      Alert.alert('Error', 'Could not set active room');
    }
  };

  const pickImage = async () => {
    if (!user) {
      Alert.alert('Error', 'No user logged in');
      return;
    }
    
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Please allow access to your photos to upload a profile picture.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled) {
        await saveImageLocally(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const saveImageLocally = async (uri: string) => {
    if (!user) return;
    
    setUploading(true);
    
    try {
      // Save image URI to local storage
      await AsyncStorage.setItem(PROFILE_IMAGE_KEY, uri);
      
      // Update local state
      setLocalProfileImage(uri);
      
      // Also update Firebase user profile (optional - for display name consistency)
      try {
        await updateProfile(user, {
          displayName: userData.username || user.displayName
        });
        
        await updateDoc(doc(db, 'users', user.uid), {
          updatedAt: new Date()
        });
      } catch {
        console.log('Firebase profile update skipped (storage not available)');
      }
      
      Alert.alert('Success', 'Profile picture updated successfully!');
      
    } catch (error) {
      console.error('Error saving image locally:', error);
      Alert.alert('Error', 'Failed to save profile picture');
    } finally {
      setUploading(false);
    }
  };

  // Clear local profile image when user signs out
  const handleSignOut = async () => {
    try {
      // Clear local profile image
      if (user) {
        await AsyncStorage.removeItem(PROFILE_IMAGE_KEY);
      }
      
      await signOut(auth);
      router.replace('/(auth)/login');
    } catch (error) {
      console.error('Error signing out:', error);
      Alert.alert('Error', 'Failed to sign out');
    }
  };

  const confirmAndSignOut = () => {
    Alert.alert(
      'Sign out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: handleSignOut },
      ]
    );
  };

  const copyToClipboard = async (text: string, roomName?: string) => {
    try {
      await Clipboard.setStringAsync(text);
      Alert.alert('Copied!', `Invite code for ${roomName} copied to clipboard`);
    } catch (error) {
      console.error('Error copying to clipboard:', error);
      Alert.alert('Error', 'Failed to copy to clipboard');
    }
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'Unknown';
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch (error) {
      console.error('Error formatting date:', error);
      return 'Invalid date';
    }
  };

  // Get profile image source - prioritize local storage, fallback to Firebase URL
  const getProfileImageSource = () => {
    if (localProfileImage) {
      return { uri: localProfileImage };
    }
    if (user?.photoURL) {
      return { uri: user.photoURL };
    }
    return { uri: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?ixlib=rb-4.0.3&auto=format&fit=crop&w=200&q=80' };
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Ionicons name="person-circle" size={64} color="#007AFF" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container} 
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl 
          refreshing={refreshing} 
          onRefresh={onRefresh}
          colors={["#007AFF"]}
          tintColor={'#007AFF'}
        />
      }
    >
      {error && (
        <View style={styles.errorContainer}>
          <Ionicons name="warning" size={20} color="#FF3B30" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => { setError(null); fetchUserData(); fetchUserRooms(); }}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Header Section */}
      <View style={styles.header}>
        <View style={styles.avatarContainer}>
          {uploading ? (
            <View style={[styles.avatar, styles.uploadingAvatar]}>
              <ActivityIndicator size="large" color="#007AFF" />
            </View>
          ) : (
            <Image
              source={getProfileImageSource()}
              style={styles.avatar}
              onError={() => console.log("Failed to load profile image")}
            />
          )}
          <TouchableOpacity 
            style={styles.editButton}
            onPress={pickImage}
            disabled={uploading}
          >
            <Ionicons name="camera" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
        
        <Text style={styles.userName}>
          {userData.username || user?.displayName || 'User'}
        </Text>
        <Text style={styles.userEmail}>
          {userData.email || user?.email}
        </Text>
        
        <Text style={styles.memberSince}>
          Member since: {formatDate(userData.createdAt)}
        </Text>
        
        <View style={styles.statsContainer}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{userData.roomsJoined?.length || 0}</Text>
            <Text style={styles.statLabel}>Rooms</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{userRooms.length}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{roomInvites.length}</Text>
            <Text style={styles.statLabel}>Admin</Text>
          </View>
        </View>
      </View>

      {/* Room Invites Section */}
      {roomInvites && roomInvites.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your Room Invite Codes</Text>
          <View style={styles.adminCard}>
            <View style={styles.adminHeader}>
              <Ionicons name="key" size={24} color="#007AFF" />
              <Text style={styles.adminTitle}>Invite Codes</Text>
            </View>
            
            {roomInvites.map((room, index) => (
              <View key={room.id || index}>
                <TouchableOpacity style={styles.inviteItem} onPress={() => router.push({ pathname: '/(main)/room/[id]', params: { id: room.id } })}>
                  <View style={styles.inviteInfo}>
                    <Text style={styles.inviteLabel}>{room.name || 'Unnamed Room'}</Text>
                    <Text style={styles.roomDetails}>
                      Members: {room.members?.length || 0} • Admin: You
                    </Text>
                    
                    <Text style={styles.inviteCode}>{room.inviteCode || 'No code available'}</Text>
                  </View>
                  <TouchableOpacity 
                    style={styles.copyButton}
                    onPress={() => copyToClipboard(room.inviteCode || '', room.name)}
                    disabled={!room.inviteCode}
                  >
                    <Ionicons name="copy" size={20} color={room.inviteCode ? "#007AFF" : "#999"} />
                  </TouchableOpacity>
                </TouchableOpacity>
                {index !== roomInvites.length - 1 && (
                  <View style={styles.inviteDivider} />
                )}
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your Room Invite Codes</Text>
          <View style={styles.emptyState}>
            <Ionicons name="key-outline" size={48} color="#CCC" />
            <Text style={styles.emptyStateText}>{'You don\'t have any rooms with invite codes yet'}</Text>
            <Text style={styles.emptyStateSubtext}>Create a room to generate invite codes</Text>
          </View>
        </View>
      )}

      {/* Your Rooms Section */}
      {userRooms && userRooms.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your Rooms</Text>
          <View style={styles.roomsCard}>
            {userRooms.map((room, index) => (
              <View key={room.id || index}>
                <TouchableOpacity 
                  style={styles.roomItem}
                  onPress={() => router.push({ pathname: '/(main)/room/[id]', params: { id: room.id } })}
                >
                  <View style={styles.roomInfo}>
                    <Text style={styles.roomName}>{room.name || 'Unnamed Room'}</Text>
                    <Text style={styles.roomDetails}>
                      {room.members?.length || 0} members • {room.createdBy === user?.uid ? 'Admin' : 'Member'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {currentRoomId === room.id ? (
                      <View style={{
                        backgroundColor: '#E8F5E9',
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 6,
                      }}>
                        <Text style={{ color: '#4CAF50', fontWeight: '600' }}>Active</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={() => setActiveRoom(room.id)}
                        style={{
                          backgroundColor: '#007AFF',
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 8,
                        }}
                      >
                        <Text style={{ color: '#fff', fontWeight: '600' }}>
                          Set Active
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
                {index !== userRooms.length - 1 && (
                  <View style={styles.roomDivider} />
                )}
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your Rooms</Text>
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={48} color="#CCC" />
            <Text style={styles.emptyStateText}>{'You haven\'t joined any rooms yet'}</Text>
            <Text style={styles.emptyStateSubtext}>Join a room to start tracking expenses</Text>
          </View>
        </View>
      )}

      {/* Account Settings */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account Settings</Text>
        
        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(main)/settings/edit-profile')}>
          <Ionicons name="person-outline" size={24} color="#666" />
          <Text style={styles.menuText}>Edit Profile</Text>
          <Ionicons name="chevron-forward" size={20} color="#999" />
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(main)/settings/notifications')}>
          <Ionicons name="notifications-outline" size={24} color="#666" />
          <Text style={styles.menuText}>Notifications</Text>
          <Ionicons name="chevron-forward" size={20} color="#999" />
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(main)/settings/privacy')}>
          <Ionicons name="lock-closed-outline" size={24} color="#666" />
          <Text style={styles.menuText}>Privacy & Security</Text>
          <Ionicons name="chevron-forward" size={20} color="#999" />
        </TouchableOpacity>
        
        <TouchableOpacity style={[styles.menuItem, { borderBottomWidth: 0 }]} onPress={() => router.push('/(main)/settings/help')}>
          <Ionicons name="help-circle-outline" size={24} color="#666" />
          <Text style={styles.menuText}>Help & Support</Text>
          <Ionicons name="chevron-forward" size={20} color="#999" />
        </TouchableOpacity>
      </View>

      {/* Sign Out Button */}
      <TouchableOpacity style={styles.signOutButton} onPress={confirmAndSignOut}>
        <Ionicons name="log-out-outline" size={24} color="#FF3B30" />
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>

      <View style={styles.footer}>
        <Text style={styles.versionText}>XPENSETRACKER v1.0.0</Text>
      </View>
    </ScrollView>
  );
};

// Your styles remain exactly the same
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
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
  },
  retryText: {
    color: '#007AFF',
    fontWeight: 'bold',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    padding: 20,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  header: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#fff',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    marginBottom: 16,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: '#007AFF',
  },
  uploadingAvatar: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
  },
  editButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#007AFF',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  userName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
    textAlign: 'center',
  },
  userEmail: {
    fontSize: 16,
    color: '#666',
    marginBottom: 8,
    textAlign: 'center',
  },
  memberSince: {
    fontSize: 14,
    color: '#999',
    marginBottom: 20,
    textAlign: 'center',
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: 20,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 4,
  },
  statLabel: {
    paddingHorizontal:5,
    fontSize: 14,
    color: '#666',
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: '#EEE',
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  adminCard: {
    backgroundColor: '#F0F8FF',
    borderRadius: 12,
    padding: 16,
  },
  roomsCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    overflow: 'hidden',
  },
  adminHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  adminTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
    marginLeft: 8,
  },
  inviteItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  inviteInfo: {
    flex: 1,
  },
  inviteLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  roomDetails: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  inviteCode: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#007AFF',
    marginTop: 4,
  },
  inviteDivider: {
    height: 1,
    backgroundColor: '#E1F0FF',
    marginVertical: 8,
  },
  roomItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    justifyContent: 'space-between',
  },
  roomInfo: {
    flex: 1,
  },
  roomName: {
  
    fontSize: 16,
    fontWeight: 'bold',
    color: '#007AFF',
    
    marginBottom: 4,
  },
  roomBalance: {
    fontSize: 14,
    fontWeight: '500',
  },
  roomDivider: {
    height: 1,
    backgroundColor: '#F0F0F0',
    marginLeft: 16,
  },
  copyButton: {
    padding: 8,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  menuText: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    marginLeft: 16,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 24,
    padding: 16,
    borderRadius: 12,
  },
  signOutText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FF3B30',
    marginLeft: 8,
  },
  footer: {
    alignItems: 'center',
    padding: 24,
  },
  versionText: {
    fontSize: 14,
    color: '#999',
    marginBottom: 8,
    paddingHorizontal:5,
  },
  emptyState: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#666',
    marginTop: 12,
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 4,
    textAlign: 'center',
  },
});

export default Profile;