import { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, Text, View, Platform, Alert, StatusBar } from 'react-native';
import { useGlobalState } from './context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function ModalScreen() {
  const { serverIp, setServerIp } = useGlobalState();
  const [ipInput, setIpInput] = useState(serverIp);

  const handleSave = () => {
    if (!ipInput.trim()) {
      Alert.alert("Error", "IP Server tidak boleh kosong");
      return;
    }
    setServerIp(ipInput.trim());
    router.back();
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <Ionicons name="server" size={26} color="#34d399" />
        </View>
        <Text style={styles.title}>Konfigurasi Server</Text>
        <Text style={styles.subtitle}>Masukkan IP Address komputer yang menjalankan backend Flask agar aplikasi bisa terhubung.</Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>IP ADDRESS SERVER</Text>
        <View style={styles.inputRow}>
          <Ionicons name="wifi" size={18} color="rgba(255,255,255,0.3)" style={{ marginRight: 10 }} />
          <TextInput
            style={styles.input}
            value={ipInput}
            onChangeText={setIpInput}
            placeholder="Contoh: 192.168.1.15"
            placeholderTextColor="rgba(255,255,255,0.2)"
            keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
            autoCapitalize="none"
          />
        </View>

        <Text style={styles.helpText}>
          💡 Cara cek IP: buka CMD / Terminal lalu ketik <Text style={{ color: '#34d399', fontFamily: 'monospace' }}>ipconfig</Text> (Windows). Cari IPv4 Address di bagian Wi-Fi.
        </Text>

        <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
          <Text style={styles.saveBtnText}>Simpan Pengaturan</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.noteCard}>
        <Ionicons name="information-circle-outline" size={16} color="rgba(255,255,255,0.3)" style={{ marginRight: 8, marginTop: 1 }} />
        <Text style={styles.noteText}>Pastikan HP dan Laptop terhubung ke jaringan Wi-Fi yang sama.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a', padding: 20, paddingTop: 30 },
  header: { alignItems: 'center', marginBottom: 36 },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: 'rgba(5,150,105,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(5,150,105,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: { fontSize: 22, fontWeight: '800', color: '#f0fdf4', marginBottom: 8 },
  subtitle: { fontSize: 14, color: 'rgba(255,255,255,0.4)', textAlign: 'center', lineHeight: 20 },
  form: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.3)',
    letterSpacing: 0.8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
  },
  input: { flex: 1, color: '#f0fdf4', fontSize: 16, fontFamily: 'monospace' },
  helpText: { fontSize: 12, color: 'rgba(255,255,255,0.3)', lineHeight: 18 },
  saveBtn: {
    backgroundColor: '#059669',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 20,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  noteText: { flex: 1, color: 'rgba(255,255,255,0.3)', fontSize: 12, lineHeight: 18 },
});
