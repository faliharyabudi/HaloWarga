import React, { useState } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Alert, ActivityIndicator, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Rect, Path, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useGlobalState } from './context';
import { router } from 'expo-router';

function HaloWargaLogo({ size = 52 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Defs>
        <LinearGradient id="lgGrad" x1="0" y1="0" x2="32" y2="32">
          <Stop offset="0" stopColor="#059669" />
          <Stop offset="1" stopColor="#0d9488" />
        </LinearGradient>
      </Defs>
      <Rect width="32" height="32" rx="8" fill="url(#lgGrad)" />
      <Path d="M8 16C8 11.58 11.58 8 16 8C20.42 8 24 11.58 24 16" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      <Circle cx="12" cy="16" r="2" fill="white" />
      <Circle cx="20" cy="16" r="2" fill="white" />
      <Path d="M12 22C12 22 14 24 16 24C18 24 20 22 20 22" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

export default function LoginScreen() {
  const { serverIp } = useGlobalState();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      Alert.alert("Error", "Username dan password harus diisi");
      return;
    }
    
    setIsLoading(true);
    
    // Create a controller to handle timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

    try {
      console.log(`Attempting login to http://${serverIp}:5000/api/login`);
      const response = await fetch(`http://${serverIp}:5000/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.indexOf("application/json") !== -1) {
        const data = await response.json();
        if (response.ok && data.success) {
          router.replace('/(admin)/faq');
        } else {
          Alert.alert("Gagal Login", data.message || "Username atau password salah");
        }
      } else {
        const text = await response.text();
        console.error("Non-JSON response:", text);
        Alert.alert("Error Server", "Server tidak memberikan respon JSON. Pastikan backend Flask berjalan.");
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      console.error("Login error:", err);
      if (err.name === 'AbortError') {
        Alert.alert("Timeout", "Koneksi ke server terlalu lama. Pastikan IP Server sudah benar dan HP terhubung ke Wi-Fi yang sama.");
      } else {
        Alert.alert("Error Koneksi", "Gagal terhubung ke server. Pastikan IP Server sudah diatur di pengaturan (⚙️) dan backend Flask sedang berjalan.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar barStyle="light-content" backgroundColor="#0a0a0a" />

      {/* Back */}
      <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
        <Ionicons name="chevron-back" size={26} color="#f0fdf4" />
      </TouchableOpacity>

      <View style={styles.content}>
        {/* Logo */}
        <View style={styles.logoWrap}>
          <HaloWargaLogo size={64} />
        </View>

        {/* Badge */}
        <View style={styles.badge}>
          <Ionicons name="shield-checkmark" size={13} color="#34d399" style={{ marginRight: 5 }} />
          <Text style={styles.badgeText}>Admin Access</Text>
        </View>

        <Text style={styles.title}>Login Admin</Text>
        <Text style={styles.subtitle}>Masuk untuk mengelola layanan HaloWarga</Text>

        {/* Form */}
        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Ionicons name="person-outline" size={18} color="rgba(255,255,255,0.3)" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              placeholderTextColor="rgba(255,255,255,0.25)"
            />
          </View>

          <View style={styles.inputGroup}>
            <Ionicons name="lock-closed-outline" size={18} color="rgba(255,255,255,0.3)" style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPass}
              placeholderTextColor="rgba(255,255,255,0.25)"
            />
            <TouchableOpacity onPress={() => setShowPass(!showPass)} style={{ padding: 4 }}>
              <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color="rgba(255,255,255,0.3)" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.loginBtn, isLoading && styles.loginBtnDisabled]}
            onPress={handleLogin}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.loginBtnText}>Masuk</Text>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.hint}>Default: admin / 12345</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  backBtn: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 55 : 35,
    left: 16,
    padding: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    zIndex: 10,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    marginTop: -20,
  },
  logoWrap: {
    marginBottom: 20,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: 'rgba(5, 150, 105, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(5, 150, 105, 0.15)',
    borderRadius: 100,
    marginBottom: 18,
  },
  badgeText: { color: '#34d399', fontSize: 12, fontWeight: '600' },
  title: { fontSize: 30, fontWeight: '800', color: '#f0fdf4', letterSpacing: -1, marginBottom: 6 },
  subtitle: { fontSize: 14, color: 'rgba(255,255,255,0.4)', marginBottom: 36, textAlign: 'center' },
  form: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 20,
    gap: 14,
  },
  inputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 14,
    height: 52,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, height: '100%', color: '#f0fdf4', fontSize: 15 },
  loginBtn: {
    backgroundColor: '#059669',
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 5,
    marginTop: 4,
  },
  loginBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.08)', shadowOpacity: 0 },
  loginBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  hint: { marginTop: 20, color: 'rgba(255,255,255,0.2)', fontSize: 12 },
});
