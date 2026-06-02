import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Alert, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Rect, Path, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { router } from 'expo-router';

function HaloWargaLogo({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Defs>
        <LinearGradient id="setGrad" x1="0" y1="0" x2="32" y2="32">
          <Stop offset="0" stopColor="#059669" />
          <Stop offset="1" stopColor="#0d9488" />
        </LinearGradient>
      </Defs>
      <Rect width="32" height="32" rx="8" fill="url(#setGrad)" />
      <Path d="M8 16C8 11.58 11.58 8 16 8C20.42 8 24 11.58 24 16" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      <Circle cx="12" cy="16" r="2" fill="white" />
      <Circle cx="20" cy="16" r="2" fill="white" />
      <Path d="M12 22C12 22 14 24 16 24C18 24 20 22 20 22" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

export default function SettingsScreen() {
  const handleLogout = () => {
    Alert.alert("Konfirmasi Logout", "Yakin ingin keluar dari Dashboard Admin?", [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: () => router.replace('/') }
    ]);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.avatarWrap}>
          <HaloWargaLogo size={46} />
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.adminName}>Administrator</Text>
          <Text style={styles.adminRole}>Pengelola Sistem HaloWarga</Text>
        </View>
        <View style={styles.onlinePill}>
          <View style={styles.onlineDot} />
          <Text style={styles.onlineText}>Aktif</Text>
        </View>
      </View>

      {/* Menu Section */}
      <Text style={styles.sectionLabel}>SISTEM</Text>
      <View style={styles.menuCard}>
        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/modal')}>
          <View style={[styles.menuIcon, { backgroundColor: 'rgba(5,150,105,0.12)' }]}>
            <Ionicons name="server-outline" size={20} color="#34d399" />
          </View>
          <View style={styles.menuContent}>
            <Text style={styles.menuTitle}>Konfigurasi Server</Text>
            <Text style={styles.menuSub}>Atur IP Address backend</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.2)" />
        </TouchableOpacity>

        <View style={styles.separator} />

        <View style={[styles.menuItem]}>
          <View style={[styles.menuIcon, { backgroundColor: 'rgba(255,255,255,0.05)' }]}>
            <Ionicons name="information-circle-outline" size={20} color="rgba(255,255,255,0.4)" />
          </View>
          <View style={styles.menuContent}>
            <Text style={styles.menuTitle}>Versi Aplikasi</Text>
            <Text style={styles.menuSub}>HaloWarga Mobile v1.0</Text>
          </View>
        </View>
      </View>

      {/* Logout */}
      <Text style={styles.sectionLabel}>AKUN</Text>
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Ionicons name="log-out-outline" size={20} color="#f87171" style={{ marginRight: 10 }} />
        <Text style={styles.logoutText}>Keluar dari Akun Admin</Text>
      </TouchableOpacity>

      <Text style={styles.footer}>© 2026 HaloWarga - QCaw Tim</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a', padding: 16 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
    gap: 14,
  },
  avatarWrap: {
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  profileInfo: { flex: 1 },
  adminName: { fontSize: 17, fontWeight: '700', color: '#f0fdf4' },
  adminRole: { fontSize: 12, color: 'rgba(255,255,255,0.35)', marginTop: 2 },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(5, 150, 105, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(5, 150, 105, 0.15)',
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399' },
  onlineText: { color: '#34d399', fontSize: 11, fontWeight: '600' },
  sectionLabel: {
    color: 'rgba(255,255,255,0.25)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 8,
    marginLeft: 4,
  },
  menuCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    marginBottom: 24,
    overflow: 'hidden',
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
  menuIcon: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  menuContent: { flex: 1 },
  menuTitle: { color: '#f0fdf4', fontSize: 15, fontWeight: '600' },
  menuSub: { color: 'rgba(255,255,255,0.35)', fontSize: 12, marginTop: 2 },
  separator: { height: 1, backgroundColor: 'rgba(255,255,255,0.06)', marginLeft: 70 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.15)',
  },
  logoutText: { color: '#f87171', fontWeight: '700', fontSize: 16 },
  footer: { position: 'absolute', bottom: 30, alignSelf: 'center', color: 'rgba(255,255,255,0.15)', fontSize: 11 },
});
