import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, FlatList, ActivityIndicator, Alert, TouchableOpacity, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useGlobalState } from '../context';

interface HistoryItem {
  id: number;
  user_message: string;
  bot_reply: string;
  timestamp: string;
}

export default function HistoryScreen() {
  const { serverIp } = useGlobalState();
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => { fetchHistory(); }, []);

  const fetchHistory = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`http://${serverIp}:5000/api/history`);
      const data = await response.json();
      if (data.success) setHistory(data.data);
    } catch {
      Alert.alert("Error", "Gagal mengambil data riwayat");
    } finally {
      setIsLoading(false);
    }
  };

  const renderItem = ({ item }: { item: HistoryItem }) => {
    let dateString = '';
    let timeString = '';
    try {
      const date = new Date(item.timestamp);
      dateString = date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
      timeString = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } catch { dateString = item.timestamp; }

    return (
      <View style={styles.card}>
        <View style={styles.timestampRow}>
          <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.25)" />
          <Text style={styles.timestampText}>{dateString}  {timeString}</Text>
        </View>
        <View style={styles.userBubble}>
          <Text style={styles.labelUser}>Warga</Text>
          <Text style={styles.userMsg}>{item.user_message}</Text>
        </View>
        <View style={styles.botBubble}>
          <Text style={styles.labelBot}>HaloWarga Bot</Text>
          <Text style={styles.botMsg}>{item.bot_reply}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.topBar}>
        <Text style={styles.topBarText}>200 riwayat percakapan terakhir</Text>
        <TouchableOpacity onPress={fetchHistory} style={styles.refreshBtn}>
          <Ionicons name="refresh" size={20} color="#34d399" />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#059669" style={{ marginTop: 60 }} />
      ) : history.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="chatbubbles-outline" size={48} color="rgba(255,255,255,0.1)" />
          <Text style={styles.emptyText}>Belum ada riwayat percakapan.</Text>
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={item => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  topBarText: { color: 'rgba(255,255,255,0.3)', fontSize: 13 },
  refreshBtn: {
    padding: 8,
    borderRadius: 9,
    backgroundColor: 'rgba(5,150,105,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(5,150,105,0.15)',
  },
  list: { padding: 15 },
  card: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    gap: 10,
  },
  timestampRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  timestampText: { color: 'rgba(255,255,255,0.25)', fontSize: 11 },
  userBubble: {
    backgroundColor: 'rgba(5, 150, 105, 0.08)',
    borderLeftWidth: 3,
    borderLeftColor: '#059669',
    padding: 10,
    borderRadius: 8,
  },
  labelUser: { color: '#34d399', fontSize: 11, fontWeight: '700', marginBottom: 3 },
  userMsg: { color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 19 },
  botBubble: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderLeftWidth: 3,
    borderLeftColor: 'rgba(255,255,255,0.15)',
    padding: 10,
    borderRadius: 8,
  },
  labelBot: { color: 'rgba(255,255,255,0.3)', fontSize: 11, fontWeight: '700', marginBottom: 3 },
  botMsg: { color: 'rgba(255,255,255,0.5)', fontSize: 13, lineHeight: 19 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 100 },
  emptyText: { color: 'rgba(255,255,255,0.2)', fontSize: 15 },
});
