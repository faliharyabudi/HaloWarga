import React, { useState, useRef, useEffect } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, FlatList, KeyboardAvoidingView, Platform, ActivityIndicator, StatusBar, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Rect, Path, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useGlobalState } from './context';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

function HaloWargaIcon({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Defs>
        <LinearGradient id="iconGrad" x1="0" y1="0" x2="32" y2="32">
          <Stop offset="0" stopColor="#059669" />
          <Stop offset="1" stopColor="#0d9488" />
        </LinearGradient>
      </Defs>
      <Rect width="32" height="32" rx="8" fill="url(#iconGrad)" />
      <Path d="M8 16C8 11.58 11.58 8 16 8C20.42 8 24 11.58 24 16" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      <Circle cx="12" cy="16" r="2" fill="white" />
      <Circle cx="20" cy="16" r="2" fill="white" />
      <Path d="M12 22C12 22 14 24 16 24C18 24 20 22 20 22" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

interface Message {
  id: string;
  text: string;
  isUser: boolean;
  accuracy?: number;
  time: string;
}

function getTime() {
  const now = new Date();
  return `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}`;
}

const STORAGE_KEY = '@halowarga_chat_history';
const INITIAL_MSG: Message = {
  id: '1',
  text: 'Halo! Saya **HaloWarga**, chatbot pelayanan desa. Silakan tanyakan informasi tentang layanan desa seperti surat-menyurat, jadwal, atau kontak kantor desa.',
  isUser: false,
  time: getTime(),
};

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const { serverIp } = useGlobalState();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const textInputRef = useRef<TextInput>(null);

  const suggestions = ['Jam buka kantor desa', 'Syarat surat domisili', 'Jadwal posyandu', 'Cara membuat KTP'];

  // Muat riwayat chat saat komponen dibuka
  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);
      if (saved) {
        setMessages(JSON.parse(saved));
      } else {
        setMessages([INITIAL_MSG]);
      }
    } catch (e) {
      console.log('Error loading history', e);
      setMessages([INITIAL_MSG]);
    }
  };

  const saveHistory = async (newMessages: Message[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newMessages));
    } catch (e) {
      console.log('Error saving history', e);
    }
  };

  const clearHistory = () => {
    Alert.alert('Hapus Riwayat', 'Apakah Anda yakin ingin menghapus semua riwayat chat?', [
      { text: 'Batal', style: 'cancel' },
      { 
        text: 'Hapus', 
        style: 'destructive',
        onPress: async () => {
          const resetMsgs = [{...INITIAL_MSG, time: getTime()}];
          setMessages(resetMsgs);
          await saveHistory(resetMsgs);
        }
      }
    ]);
  };

  const handleEditMessage = (text: string) => {
    Alert.alert('Edit Pesan', 'Salin pesan ini ke kolom input untuk dikirim ulang?', [
      { text: 'Batal', style: 'cancel' },
      { 
        text: 'Ya', 
        onPress: () => {
          setInputText(text);
          setTimeout(() => textInputRef.current?.focus(), 100);
        }
      }
    ]);
  };

  const sendMessage = async (text?: string) => {
    const userMessage = (text || inputText).trim();
    if (!userMessage) return;

    const newUserMsg: Message = { id: Date.now().toString(), text: userMessage, isUser: true, time: getTime() };
    
    // Update State & Storage
    let currentMsgs = [...messages, newUserMsg];
    setMessages(currentMsgs);
    saveHistory(currentMsgs);
    
    setInputText('');
    setIsLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(`http://${serverIp}:5000/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ message: userMessage }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.indexOf("application/json") !== -1) {
        const data = await response.json();
        
        const newBotMsg: Message = {
          id: (Date.now() + 1).toString(),
          text: data.reply || 'Respons tidak valid dari server.',
          isUser: false,
          accuracy: data.accuracy,
          time: getTime(),
        };
        
        currentMsgs = [...currentMsgs, newBotMsg];
        setMessages(currentMsgs);
        saveHistory(currentMsgs);
        
      } else {
        throw new Error("Invalid format");
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      let errorMsg = 'Maaf, gagal terhubung ke server. Pastikan IP Server sudah benar di pengaturan (⚙️) dan backend Flask sedang berjalan.';
      
      if (err.name === 'AbortError') {
        errorMsg = 'Koneksi ke server timeout (10 detik). Pastikan backend Flask aktif dan HP Anda di Wi-Fi yang sama.';
      }
      
      const newBotMsg: Message = {
        id: (Date.now() + 1).toString(),
        text: errorMsg,
        isUser: false,
        time: getTime(),
      };
      
      currentMsgs = [...currentMsgs, newBotMsg];
      setMessages(currentMsgs);
      saveHistory(currentMsgs);
      
    } finally {
      setIsLoading(false);
    }
  };

  const renderMessage = ({ item }: { item: Message }) => {
    return (
      <View style={[styles.messageRow, item.isUser ? styles.rowUser : styles.rowBot]}>
        {!item.isUser && (
          <View style={styles.botAvatar}>
            <HaloWargaIcon size={20} />
          </View>
        )}
        {item.isUser ? (
          <TouchableOpacity 
            activeOpacity={0.7} 
            onLongPress={() => handleEditMessage(item.text)}
            style={[styles.bubble, styles.bubbleUser]}
          >
            <Text style={[styles.bubbleText, styles.textUser]}>{item.text}</Text>
            <View style={styles.bubbleMeta}>
              <Text style={styles.timeText}>{item.time}</Text>
            </View>
          </TouchableOpacity>
        ) : (
          <View style={[styles.bubble, styles.bubbleBot]}>
            <Text style={[styles.bubbleText, styles.textBot]}>
              {item.text}
            </Text>
            <View style={styles.bubbleMeta}>
              <Text style={styles.timeText}>{item.time}</Text>
              {item.accuracy !== undefined && item.accuracy > 0 && (
                <View style={styles.accuracyBadge}>
                  <Text style={styles.accuracyText}>Akurasi {item.accuracy}%</Text>
                </View>
              )}
            </View>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0a0a0a" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color="#f0fdf4" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <HaloWargaIcon size={36} />
          <View style={styles.headerInfo}>
            <Text style={styles.headerName}>HaloWarga Bot</Text>
            <View style={styles.onlineRow}>
              <View style={styles.onlineDot} />
              <Text style={styles.onlineText}>Online - Siap Membantu</Text>
            </View>
          </View>
        </View>
        <View style={{flexDirection: 'row', gap: 8}}>
          <TouchableOpacity onPress={clearHistory} style={styles.settingsBtn}>
            <Ionicons name="trash-outline" size={22} color="rgba(255,100,100,0.6)" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/modal')} style={styles.settingsBtn}>
            <Ionicons name="settings-outline" size={22} color="rgba(255,255,255,0.4)" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={item => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
        />

        {/* Typing Indicator */}
        {isLoading && (
          <View style={styles.typingRow}>
            <View style={styles.botAvatar}>
              <HaloWargaIcon size={20} />
            </View>
            <View style={[styles.bubble, styles.bubbleBot, { paddingVertical: 12 }]}>
              <View style={styles.typingDots}>
                <View style={[styles.dot, styles.dot1]} />
                <View style={[styles.dot, styles.dot2]} />
                <View style={[styles.dot, styles.dot3]} />
              </View>
            </View>
          </View>
        )}

        {/* Suggestions */}
        {messages.length <= 1 && !isLoading && (
          <View style={styles.suggestionsContainer}>
            {suggestions.map((s, i) => (
              <TouchableOpacity key={i} style={styles.chip} onPress={() => sendMessage(s)}>
                <Text style={styles.chipText}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Input */}
        <View style={[styles.inputContainer, { paddingBottom: Math.max(insets.bottom, 16) + 10 }]}>
          <TextInput
            ref={textInputRef}
            style={styles.input}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Ketik pertanyaan Anda..."
            placeholderTextColor="rgba(255,255,255,0.25)"
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
            onPress={() => sendMessage()}
            disabled={!inputText.trim() || isLoading}
            hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
          >
            <Ionicons name="send" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },

  // Header
  header: {
    backgroundColor: 'rgba(10,10,10,0.95)',
    paddingTop: Platform.OS === 'ios' ? 50 : 35,
    paddingBottom: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  backBtn: { padding: 6, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.04)' },
  settingsBtn: { padding: 6, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.04)' },
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginHorizontal: 12 },
  headerInfo: { flex: 1 },
  headerName: { fontSize: 16, fontWeight: '700', color: '#f0fdf4' },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#34d399' },
  onlineText: { fontSize: 11, color: 'rgba(255,255,255,0.4)' },

  // Messages
  messageList: { padding: 16, paddingBottom: 8, flexGrow: 1 },
  messageRow: { flexDirection: 'row', marginBottom: 16, maxWidth: '85%', alignItems: 'flex-start' },
  rowUser: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  rowBot: { alignSelf: 'flex-start' },
  botAvatar: {
    width: 34,
    height: 34,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    marginTop: 2,
  },
  bubble: { padding: 14, borderRadius: 16, maxWidth: '100%' },
  bubbleBot: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderBottomLeftRadius: 4,
  },
  bubbleUser: {
    backgroundColor: '#059669',
    borderBottomRightRadius: 4,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  bubbleText: { fontSize: 14, lineHeight: 21 },
  textBot: { color: 'rgba(255,255,255,0.7)' },
  textUser: { color: '#fff' },
  bubbleMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 6, gap: 8 },
  timeText: { fontSize: 10, color: 'rgba(255,255,255,0.25)' },
  accuracyBadge: {
    backgroundColor: 'rgba(5, 150, 105, 0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  accuracyText: { fontSize: 10, color: '#34d399' },

  // Typing
  typingRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  typingDots: { flexDirection: 'row', gap: 4, paddingVertical: 2 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dot1: {}, dot2: {}, dot3: {},

  // Suggestions
  suggestionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 100,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  chipText: { color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: '500' },

  // Input
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: Platform.OS === 'ios' ? 30 : 16,
    backgroundColor: '#111',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
    gap: 12,
  },
  input: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 12,
    color: '#f0fdf4',
    fontSize: 16,
    minHeight: 48,
    maxHeight: 120,
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  sendBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.08)', shadowOpacity: 0, elevation: 0 },
});
